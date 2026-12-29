import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/test/fake-db";
import { SUBMISSION_ATTEMPTS, takeSubmissionAttempt } from "./submission-limit";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});

beforeEach(() => fakeDb.reset());

describe("takeSubmissionAttempt", () => {
  it("allows attempts up to the limit and refuses the next one", async () => {
    fakeDb.queue([{ attempts: SUBMISSION_ATTEMPTS, secondsLeft: "1200" }]);
    expect(await takeSubmissionAttempt("user-1")).toEqual({ ok: true });
    fakeDb.queue([{ attempts: SUBMISSION_ATTEMPTS + 1, secondsLeft: "1201.5" }]);
    expect(await takeSubmissionAttempt("user-1")).toEqual({ ok: false, retryAfterMinutes: 21 });
  });

  it("never tells a student to retry in zero minutes", async () => {
    fakeDb.queue([{ attempts: SUBMISSION_ATTEMPTS + 1, secondsLeft: "0.2" }]);
    expect(await takeSubmissionAttempt("user-1")).toEqual({ ok: false, retryAfterMinutes: 1 });
  });

  it("counts in one statement on the database clock, resetting after the window", async () => {
    fakeDb.queue([{ attempts: 1, secondsLeft: "3600" }]);
    await takeSubmissionAttempt("user-1");
    expect(fakeDb.queries).toHaveLength(1);
    expect(fakeDb.methods(0)).toEqual(["insert", "values", "onConflictDoUpdate", "returning"]);
    const { set } = fakeDb.call(0, "onConflictDoUpdate")!.args[0] as { set: Record<string, SQL> };
    const text = new PgDialect().sqlToQuery(set.attempts).sql;
    expect(text).toContain("<= now() - interval '60 minutes' then 1 else least(");
  });

  it("throws when the count can't be stored", async () => {
    fakeDb.queue(new Error("connection refused"));
    await expect(takeSubmissionAttempt("user-1")).rejects.toThrow("connection refused");
    fakeDb.queue([]);
    await expect(takeSubmissionAttempt("user-1")).rejects.toThrow("not recorded");
  });
});
