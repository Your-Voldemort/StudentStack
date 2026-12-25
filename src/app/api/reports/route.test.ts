import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { REPORT_KINDS } from "@/lib/reports";
import { fakeDb } from "@/test/fake-db";
import { POST } from "./route";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const target = { id: 3, slug: "figma", name: "Figma" };

// Each request comes from its own client unless a test names one.
let client = 0;
function post(body: unknown, from = `client-${++client}`) {
  return POST(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": from },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

// Query 0 looks the resource up, query 1 stores the report.
const stored = () => fakeDb.call(1, "values")?.args[0] as Record<string, unknown>;

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
});

describe("POST /api/reports validation", () => {
  it("rejects a body that isn't JSON", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid JSON body" });
  });

  it.each([null, {}, { resourceId: 0 }, { resourceId: -2 }, { resourceId: 1.5 }, { resourceId: "abc" }])(
    "rejects body %j without a positive integer resource id",
    async (body) => {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid resource id" });
    },
  );

  it("rejects an unknown report kind and an oversized body", async () => {
    const res = await post({ resourceId: 3, kind: "spam" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/dead-link, offer-expired, wrong-info/);
    expect((await post({ resourceId: 3, kind: "dead-link", note: "x".repeat(6000) })).status).toBe(413);
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("404s unless the resource exists and is live", async () => {
    fakeDb.queue([]);
    expect((await post({ resourceId: 99, kind: "dead-link" })).status).toBe(404);
    expect(fakeDb.queries).toHaveLength(1);
    const where = new PgDialect().sqlToQuery(fakeDb.call(0, "where")!.args[0] as SQL);
    expect(where.sql).toContain('"approved" = ');
    expect(where.params).toEqual([99, true]);
  });

  it("limits a burst from one client", async () => {
    for (let i = 0; i < 10; i++) expect((await post("not json", "burst")).status).toBe(400);
    const res = await post({ resourceId: 3, kind: "dead-link" }, "burst");
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).not.toBeNull();
    expect(fakeDb.queries).toHaveLength(0);
  });
});

describe("POST /api/reports", () => {
  it.each(REPORT_KINDS)("attaches a %s report to the resource, never to the directory", async (kind) => {
    fakeDb.queue([target]);
    const res = await post({ resourceId: "3", kind, note: "  Asked for ₹500.  ", url: "https://evil.example" });
    expect(await res.json()).toEqual({ ok: true });
    expect(stored()).toEqual({ resourceId: 3, resourceSlug: "figma", resourceName: "Figma", kind, notes: ["Asked for ₹500."] });
    expect(fakeDb.queries).toHaveLength(2);
    expect(fakeDb.methods(1)).toEqual(["insert", "values", "onConflictDoUpdate"]);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/reports");
  });

  it("omits an empty or non-string note and caps long ones", async () => {
    fakeDb.queue([target]);
    await post({ resourceId: 3, kind: "dead-link", note: 42 });
    expect(stored().notes).toEqual([]);
    fakeDb.reset();
    fakeDb.queue([target]);
    await post({ resourceId: 3, kind: "wrong-info", note: "x".repeat(800) });
    expect(stored().notes).toEqual(["x".repeat(500)]);
  });
});
