import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/test/fake-db";
import { fetchOfficialPage } from "./fetch-page";
import { runDeadlineWatch } from "./run";
import { closeObservation, recordReading } from "./store";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  const db = new Proxy(fakeDb.db as object, {
    get: (target, key) =>
      key === "transaction" ? (run: (tx: unknown) => unknown) => run(fakeDb.db) : Reflect.get(target, key),
  });
  return { db, schema: await import("@/db/schema") };
});
vi.mock("./fetch-page", () => ({ fetchOfficialPage: vi.fn() }));

const entry = { slug: "offer", name: "Offer", url: "https://example.org/dates", label: "Closing date:" };
const good = { slug: "offer", url: entry.url, baselineText: "Closing date: 5 January 2027", lastCheckedAt: new Date("2026-12-01") };
const page = (text: string) => ({ ok: true as const, html: `<p>${text}</p>` });

// Writes in order: [method, values], skipping reads.
const writes = () =>
  fakeDb.queries.flatMap((q) => {
    const data = q.find((c) => c.method === "values" || c.method === "set");
    return data ? [[q[0].method, data.args[0] as Record<string, unknown>] as const] : [];
  });
const saved = () => writes().at(-1)![1];

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Runs one check against a stored state. */
async function check(state: Record<string, unknown>, text: string, more: unknown[] = []) {
  vi.mocked(fetchOfficialPage).mockResolvedValue(page(text));
  fakeDb.queue([], [state], ...more);
  return runDeadlineWatch([entry]);
}

describe("runDeadlineWatch", () => {
  it("saves a first read as the baseline, without an alert", async () => {
    expect(await check({ ...good, baselineText: null, lastCheckedAt: null }, good.baselineText)).toMatchObject({ baseline: 1, changed: 0 });
    expect(writes().map(([method]) => method)).toEqual(["insert", "update"]);
    expect(saved()).toMatchObject({ baselineText: good.baselineText, lastOutcome: "baseline" });
  });

  it("queues nothing while the text is the same", async () => {
    expect(await check(good, "Closing  Date: 5 january 2027.")).toMatchObject({ unchanged: 1 });
    expect(saved()).not.toHaveProperty("baselineText");
  });

  it("queues a change with both texts, then moves the baseline", async () => {
    expect(await check(good, "Closing date: 9 March 2027, 5pm", [[{ id: 7 }]])).toMatchObject({ changed: 1 });
    const [, [method, observation], [, state]] = writes();
    expect(method).toBe("insert");
    expect(observation).toMatchObject({
      slug: "offer", resourceId: 7, url: entry.url, parsedDate: "2027-03-09", statesTime: true,
      previousText: good.baselineText, currentText: "Closing date: 9 March 2027, 5pm",
    });
    expect(state).toMatchObject({ baselineText: "Closing date: 9 March 2027, 5pm", lastOutcome: "changed" });
    // Only its own two tables are written: never a listing, date, status or feed.
    const { schema } = await import("@/db");
    const tables = fakeDb.queries.filter((q) => ["insert", "update", "delete"].includes(q[0].method)).map((q) => q[0].args[0]);
    expect(tables.every((t) => t === schema.deadlineWatchSources || t === schema.deadlineObservations)).toBe(true);
  });

  it("treats a new address as a new baseline", async () => {
    expect(await check({ ...good, url: "https://example.org/old" }, "Closing date: 9 March 2027")).toMatchObject({ baseline: 1 });
  });

  it.each([
    ["a blocked page", { ok: false as const, reason: "http_status" as const, httpStatus: 403 }, "http_status 403"],
    ["a timeout", { ok: false as const, reason: "timeout" as const }, "timeout"],
    ["a bot check", page("Just a moment... verify you are human"), "blocked"],
    ["several dates", page("Closing date: 5 January 2027 or 9 March 2027"), "several_dates"],
    ["a missing date", page("Closing date: soon"), "no_date"],
  ])("keeps the good text after %s", async (_name, result, problem) => {
    vi.mocked(fetchOfficialPage).mockResolvedValue(result);
    fakeDb.queue([], [good]);
    expect(await runDeadlineWatch([entry])).toMatchObject({ inconclusive: 1, changed: 0 });
    expect(saved()).toMatchObject({ lastOutcome: "inconclusive", lastProblem: problem });
    expect(saved()).not.toHaveProperty("baselineText");
    expect(saved()).not.toHaveProperty("lastSuccessAt");
    expect(writes()).toHaveLength(2);
  });

  it("leaves the baseline for the next run when saving fails, and still checks the other pages", async () => {
    vi.mocked(fetchOfficialPage).mockResolvedValue(page("Closing date: 9 March 2027"));
    fakeDb.queue(new Error("password=secret"));
    expect(await runDeadlineWatch([entry])).toMatchObject({ failed: 1, changed: 0 });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret");
    vi.mocked(fetchOfficialPage).mockRejectedValueOnce(new Error("boom")).mockResolvedValue(page(good.baselineText));
    fakeDb.reset();
    fakeDb.queue([], [good]);
    expect(await runDeadlineWatch([entry, { ...entry, slug: "other" }])).toMatchObject({ failed: 1, unchanged: 1 });
  });

  it("drops a slow run's older page", async () => {
    fakeDb.queue([], [{ ...good, lastCheckedAt: new Date("2026-12-10") }]);
    const reading = { ok: true as const, text: "Closing date: 1 May 2026", date: "2026-05-01", statesTime: false };
    expect(await recordReading(entry, reading, new Date("2026-12-09"))).toBe("superseded");
    expect(writes()).toHaveLength(1);
  });

  it("fetches only the given pages, at most three at a time", async () => {
    let active = 0;
    let peak = 0;
    vi.mocked(fetchOfficialPage).mockImplementation(async () => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return { ok: false, reason: "timeout" };
    });
    const list = Array.from({ length: 8 }, (_, i) => ({ ...entry, slug: `s${i}`, url: `https://example.org/${i}` }));
    await runDeadlineWatch(list);
    expect(peak).toBe(3);
    expect(vi.mocked(fetchOfficialPage).mock.calls.map(([url]) => url).sort()).toEqual(list.map((w) => w.url));
  });
});

it("closes only an observation that is still pending", async () => {
  fakeDb.queue([{ id: 4 }], []);
  expect(await closeObservation(4, "reviewed", "admin@example.com")).toBe(true);
  expect(await closeObservation(4, "dismissed", "admin@example.com")).toBe(false);
  expect(new PgDialect().sqlToQuery(fakeDb.call(0, "where")!.args[0] as SQL).params).toEqual([4, "pending"]);
});
