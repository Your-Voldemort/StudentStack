import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { fakeDb } from "@/test/fake-db";
import { dnsResolver } from "@/lib/ssrf";
import { notifyBrokenLinks } from "@/lib/admin-notify";
import { flagshipsNeedingRefresh } from "@/lib/flagship-freshness";
import { deleteOldClaimReports } from "@/lib/claim-outcome-store";
import { GET } from "./route";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/claim-outcome-store", () => ({ deleteOldClaimReports: vi.fn(async () => 0) }));
vi.mock("@/lib/admin-notify", () => ({ notifyBrokenLinks: vi.fn(async () => ({ sent: true })) }));
vi.mock("@/lib/flagship-freshness", () => ({ flagshipsNeedingRefresh: vi.fn(() => []) }));

type Row = {
  id: number;
  url: string;
  status: "active" | "broken" | "expired";
  consecutiveFailures: number;
  lastVerifiedAt?: Date;
};

const row = (over: Partial<Row> = {}): Row => ({
  id: 1,
  url: "https://offer.example/claim",
  status: "active",
  consecutiveFailures: 0,
  ...over,
});

const fetchMock = vi.fn();
const respond = (status: number) => fetchMock.mockImplementation(async () => new Response(null, { status }));

function callCron(authorization = "Bearer test-secret") {
  return GET(new Request("https://site.example/api/cron/link-health", { headers: { authorization } }));
}

/** One weekly run over `rows`; writes each update back so runs can be chained. */
async function run(rows: Row[], pastDeadline: unknown[] = []) {
  fakeDb.reset();
  fakeDb.queue(pastDeadline, ...pastDeadline.map(() => []), rows);
  const response = await callCron();
  const updates = fakeDb.queries
    .filter((q) => q[0].method === "update")
    .map((q) => ({
      id: new PgDialect().sqlToQuery(q.find((c) => c.method === "where")!.args[0] as never).params[0],
      set: q.find((c) => c.method === "set")!.args[0] as Partial<Row>,
    }));
  for (const update of updates) {
    const target = rows.find((r) => r.id === update.id);
    if (target) Object.assign(target, update.set);
  }
  return { summary: await response.json(), updates };
}

beforeEach(() => {
  vi.clearAllMocks();
  fakeDb.reset();
  fetchMock.mockReset();
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(dnsResolver, "resolveHost").mockImplementation(async (host) => [
    { address: host === "internal.example" ? "10.0.0.5" : "93.184.216.34", family: 4 },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/cron/link-health", () => {
  it("rejects a wrong or unconfigured secret without touching the database", async () => {
    expect((await callCron("Bearer nope")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await callCron("Bearer ")).status).toBe(401);
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("only selects approved, unexpired resources with a static claim URL", async () => {
    await run([]);
    const { sql, params } = new PgDialect().sqlToQuery(fakeDb.call(1, "where")!.args[0] as never);
    expect(sql).toContain('"url" is not null');
    expect(sql).toContain('"has_static_claim_url" = ');
    expect(sql).toContain('"approved" = ');
    expect(sql).toContain('"status" <> ');
    expect(params).toEqual([true, true, "expired"]);
  });

  it.each([401, 403, 429, 500, 503])("leaves an active offer alone after repeated HTTP %i", async (status) => {
    respond(status);
    const offer = row();
    for (let week = 0; week < 3; week++) {
      const { summary, updates } = await run([offer]);
      expect(summary).toMatchObject({ checked: 1, healthy: 0, broken: 0, inconclusive: 1, rejected: 0, newlyBroken: 0 });
      expect(updates).toEqual([{ id: 1, set: { consecutiveFailures: 0 } }]);
    }
    expect(offer.status).toBe("active");
    expect(offer.lastVerifiedAt).toBeUndefined();
    expect(notifyBrokenLinks).not.toHaveBeenCalled();
  });

  it.each([
    ["network errors", () => fetchMock.mockRejectedValue(new TypeError("fetch failed"))],
    ["timeouts", () => fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
    ["DNS failures", () => vi.spyOn(dnsResolver, "resolveHost").mockRejectedValue(new Error("EAI_AGAIN"))],
  ])("treats %s as inconclusive", async (_name, arrange) => {
    arrange();
    const { summary, updates } = await run([row({ consecutiveFailures: 1 })]);
    expect(summary).toMatchObject({ inconclusive: 1, broken: 0, rejected: 0 });
    expect(updates).toEqual([{ id: 1, set: { consecutiveFailures: 0 } }]);
  });

  it("marks an offer broken on the second consecutive 404, alerts once, and never expires it", async () => {
    respond(404);
    const offer = row();

    expect((await run([offer])).summary).toMatchObject({ broken: 1, newlyBroken: 0 });
    expect(offer).toMatchObject({ status: "active", consecutiveFailures: 1 });
    expect(notifyBrokenLinks).not.toHaveBeenCalled();

    expect((await run([offer])).summary).toMatchObject({ broken: 1, newlyBroken: 1 });
    expect(offer).toMatchObject({ status: "broken", consecutiveFailures: 2 });
    expect(notifyBrokenLinks).toHaveBeenCalledExactlyOnceWith(
      [{ id: 1, url: offer.url, previousStatus: "active", newStatus: "broken" }],
      expect.objectContaining({ newlyBroken: 1 }),
      { flagshipRefresh: [] },
    );

    expect((await run([offer])).summary).toMatchObject({ broken: 1, newlyBroken: 0 });
    expect(offer.status).toBe("broken");
    expect(offer.lastVerifiedAt).toBeUndefined();
    expect(notifyBrokenLinks).toHaveBeenCalledTimes(1);
  });

  it.each([429, 200])("does not count 404 -> %i -> 404 as consecutive", async (between) => {
    const offer = row();
    for (const status of [404, between, 404]) {
      respond(status);
      await run([offer]);
    }
    expect(offer).toMatchObject({ status: "active", consecutiveFailures: 1 });
    expect(notifyBrokenLinks).not.toHaveBeenCalled();
  });

  it("heals a broken offer and records the verification time", async () => {
    respond(200);
    const { summary, updates } = await run([row({ status: "broken", consecutiveFailures: 2 })]);
    expect(summary).toMatchObject({ healthy: 1, newlyBroken: 0 });
    expect(updates[0].set).toEqual({ status: "active", consecutiveFailures: 0, lastVerifiedAt: new Date(summary.checkedAt) });
  });

  it("never fetches an unsafe URL or redirect target, and reports it for the operator", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 302, headers: { location: "http://internal.example/x" } }));
    const { summary, updates } = await run([
      row({ id: 1, url: "http://internal.example/admin" }),
      row({ id: 2, url: "https://offer.example/redirects-inside" }),
    ]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["https://offer.example/redirects-inside"]);
    expect(summary).toMatchObject({ checked: 2, healthy: 0, broken: 0, inconclusive: 0, rejected: 2 });
    expect(updates.map((u) => u.set)).toEqual([{ consecutiveFailures: 0 }, { consecutiveFailures: 0 }]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("resource 1 inconclusive (blocked_address)"));
  });

  it("puts every mixed result in exactly one count", async () => {
    const statuses: Record<string, number> = { "/ok": 200, "/gone": 410, "/limited": 429 };
    fetchMock.mockImplementation(async (url: string) => new Response(null, { status: statuses[new URL(url).pathname] }));
    const { summary } = await run([
      row({ id: 1, url: "https://offer.example/ok" }),
      row({ id: 2, url: "https://offer.example/gone", consecutiveFailures: 1 }),
      row({ id: 3, url: "https://offer.example/limited" }),
      row({ id: 4, url: "http://internal.example/" }),
    ]);
    expect(summary).toMatchObject({ checked: 4, healthy: 1, broken: 1, inconclusive: 1, rejected: 1, newlyBroken: 1 });
  });

  it("deletes old claim reports, and still checks links if that fails (issue #149)", async () => {
    respond(200);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(deleteOldClaimReports).mockRejectedValueOnce(new Error("db"));
    expect((await run([row()])).summary).toMatchObject({ healthy: 1 });
    expect(deleteOldClaimReports).toHaveBeenCalledOnce();
    vi.mocked(deleteOldClaimReports).mockClear();
    expect((await callCron("Bearer wrong")).status).toBe(401);
    expect(deleteOldClaimReports).not.toHaveBeenCalled();
  });

  it("still expires or rolls over passed deadlines, whatever the links do", async () => {
    const deadline = new Date("2020-01-01");
    const { updates } = await run([], [
      { id: 7, deadline, recurrence: null, status: "active" },
      { id: 8, deadline, recurrence: "annual, opens Feb", status: "active" },
    ]);
    expect(updates[0]).toMatchObject({ id: 7, set: { status: "expired" } });
    expect(updates[1]).toMatchObject({ id: 8, set: { deadline: null, deadlineDetails: null } });
    expect(updates[1].set).not.toHaveProperty("status");
  });

  it("sends the curated-program reminder without flagging inconclusive links", async () => {
    respond(429);
    const entry = { slug: "gsoc", name: "GSoC", source: "https://example.com", reasons: [] };
    vi.mocked(flagshipsNeedingRefresh).mockReturnValueOnce([entry]);
    await run([row()]);
    expect(notifyBrokenLinks).toHaveBeenCalledWith([], expect.objectContaining({ inconclusive: 1, newlyBroken: 0 }), {
      flagshipRefresh: [entry],
    });
  });
});
