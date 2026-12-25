import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { schema } from "@/db";
import { fakeDb } from "@/test/fake-db";
import {
  deleteClaimReport,
  deleteOldClaimReports,
  getClaimReportsForAdmin,
  getClaimSummary,
  getOwnClaimReport,
  removeClaimReports,
  saveClaimReport,
} from "./claim-outcome-store";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});

const USER = "00000000-0000-0000-0000-000000000001";
const now = new Date("2026-12-26T12:00:00Z");
const cutoff = "2026-06-29T12:00:00.000Z"; // 180 days earlier
const params = (i: number) => new PgDialect().sqlToQuery(fakeDb.call(i, "where")!.args[0] as SQL).params;

beforeEach(() => {
  fakeDb.reset();
  vi.stubEnv("POSTGRES_URL", "postgres://test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("summarises only the last 180 days, and shows nothing if the query fails or there is no database", async () => {
  fakeDb.queue([{ outcome: "worked", count: "12" }]);
  expect(await getClaimSummary(3, now)).toMatchObject({ atLeast: 10 });
  expect(params(0)).toEqual([3, cutoff]);
  expect(Object.keys(fakeDb.call(0, "select")!.args[0] as object)).toEqual(["outcome", "count"]);
  fakeDb.queue(new Error("host=secret"));
  expect(await getClaimSummary(3, now)).toBeNull();
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("secret");
  vi.stubEnv("POSTGRES_URL", "");
  expect(await getClaimSummary(3, now)).toBeNull();
});

it("replaces a student's answer, and writes only to its own table", async () => {
  fakeDb.queue([{ count: "19" }]);
  expect(await saveClaimReport(USER, 3, "worked", now)).toBe(true);
  expect(fakeDb.call(1, "insert")!.args[0]).toBe(schema.claimOutcomes);
  expect(fakeDb.call(1, "values")!.args[0]).toEqual({ userId: USER, resourceId: 3, outcome: "worked", reportedAt: now });
  const conflict = fakeDb.call(1, "onConflictDoUpdate")!.args[0] as { target: unknown[]; set: object };
  expect(conflict.target).toEqual([schema.claimOutcomes.resourceId, schema.claimOutcomes.userId]);
  expect(conflict.set).toEqual({ outcome: "worked", reportedAt: now });
  expect(fakeDb.queries).toHaveLength(2);
});

it("stops an account at 20 other offers a day", async () => {
  fakeDb.queue([{ count: "20" }]);
  expect(await saveClaimReport(USER, 3, "worked", now)).toBe(false);
  expect(fakeDb.queries).toHaveLength(1);
  expect(params(0)).toEqual([USER, 3, "2026-12-25T12:00:00.000Z"]);
});

it("reads and deletes only the student's own answer", async () => {
  fakeDb.queue([{ outcome: "other" }], []);
  expect(await getOwnClaimReport(USER, 3, now)).toBe("other");
  await deleteClaimReport(USER, 3);
  expect(params(0)).toEqual([USER, 3, cutoff]);
  expect([fakeDb.methods(1)[0], params(1)]).toEqual(["delete", [USER, 3]]);
});

it("deletes reports that are past the window", async () => {
  fakeDb.queue([{ id: 1 }, { id: 2 }]);
  expect(await deleteOldClaimReports(now)).toBe(2);
  expect(params(0)).toEqual([cutoff]);
});

it("gives moderators an account code, never the user id", async () => {
  const row = { id: 1, outcome: "worked", reportedAt: now, slug: "a", name: "A" };
  fakeDb.queue([{ ...row, userId: USER }, { ...row, id: 2, userId: USER }, { ...row, id: 3, userId: USER.replace(/1$/, "2") }]);
  const reports = await getClaimReportsForAdmin();
  expect(JSON.stringify(reports)).not.toContain("00000000-0000");
  expect(reports[0].account).toMatch(/^[0-9a-f]{8}$/);
  expect(reports[0].account).toBe(reports[1].account);
  expect(reports[0].account).not.toBe(reports[2].account);
});

it("removes one report or a whole account's, and copes with one that is gone", async () => {
  fakeDb.queue([{ userId: USER }], [{ id: 5 }], [{ userId: USER }], [{ id: 5 }, { id: 6 }], []);
  expect(await removeClaimReports(5, "one")).toBe(1);
  expect(params(1)).toEqual([5]);
  expect(await removeClaimReports(5, "account")).toBe(2);
  expect(params(3)).toEqual([USER]);
  expect(await removeClaimReports(9, "account")).toBe(0);
  expect(fakeDb.queries).toHaveLength(5);
});
