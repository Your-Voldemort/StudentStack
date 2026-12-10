import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { fakeDb } from "@/test/fake-db";
import { getPendingCandidateCounts, getPendingCandidateCards } from "./queries";

vi.mock("@/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb.db,
  schema: await import("@/db/schema"),
}));

const dialect = new PgDialect();
const originalUrl = process.env.POSTGRES_URL;

beforeEach(() => {
  process.env.POSTGRES_URL = "postgres://test";
  fakeDb.reset();
});
afterEach(() => {
  if (originalUrl === undefined) delete process.env.POSTGRES_URL;
  else process.env.POSTGRES_URL = originalUrl;
});

describe("ingestion review queries", () => {
  it("groups all pending counts by source and match type", async () => {
    fakeDb.queue([{ sourceName: "a", matchType: "new", count: "75" }]);
    expect(await getPendingCandidateCounts()).toEqual([{ sourceName: "a", matchType: "new", count: 75 }]);
    expect(fakeDb.methods(0)).toContain("groupBy");
    expect(dialect.sqlToQuery(fakeDb.call(0, "where")!.args[0] as never).params).toEqual(["pending"]);
  });

  it("selects only review fields, filters the selected queue and source, and orders and limits in SQL", async () => {
    fakeDb.queue([]);
    await getPendingCandidateCards("possible_duplicate", "source-a");
    const fields = fakeDb.call(0, "select")!.args[0] as Record<string, unknown>;
    expect(fields).not.toHaveProperty("rawPayload");
    expect(fields).not.toHaveProperty("tags");
    expect(dialect.sqlToQuery(fakeDb.call(0, "where")!.args[0] as never).params)
      .toEqual(["pending", "possible_duplicate", "source-a"]);
    expect(fakeDb.call(0, "orderBy")!.args).toHaveLength(1);
    expect(fakeDb.call(0, "orderBy")!.args[0]).toBe((await import("@/db/schema")).ingestionCandidates.id);
    expect(fakeDb.call(0, "limit")!.args).toEqual([50]);
  });

  it("does not add a source predicate when all sources are selected", async () => {
    await getPendingCandidateCards("new");
    expect(dialect.sqlToQuery(fakeDb.call(0, "where")!.args[0] as never).params).toEqual(["pending", "new"]);
  });

  it("distinguishes failed queries and missing configuration from an empty queue", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fakeDb.queue(new Error("counts failed"), new Error("cards failed"));
    expect(await getPendingCandidateCounts()).toBeNull();
    expect(await getPendingCandidateCards("new")).toBeNull();
    delete process.env.POSTGRES_URL;
    expect(await getPendingCandidateCounts()).toBeNull();
    expect(await getPendingCandidateCards("new")).toBeNull();
    vi.restoreAllMocks();
  });
});
