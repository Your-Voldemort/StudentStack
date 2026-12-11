import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/test/fake-db";
import { verifyAdmin } from "@/lib/admin/auth";
import { updateFeedbackStatus } from "./actions";

vi.mock("@/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb.db,
  schema: await import("@/db/schema"),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
});

describe("feedback status updates", () => {
  it.each(["inbox", "resolved", "later", "deleted"])("saves %s", async (status) => {
    await updateFeedbackStatus(1, status);
    expect(fakeDb.call(0, "set")?.args[0]).toEqual({ status });
  });

  it("rejects invalid status and id", async () => {
    await expect(updateFeedbackStatus(1, "bad")).rejects.toThrow();
    await expect(updateFeedbackStatus(0, "inbox")).rejects.toThrow();
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("does not update for an unauthorized user", async () => {
    vi.mocked(verifyAdmin).mockRejectedValueOnce(new Error("unauthorized"));
    await expect(updateFeedbackStatus(1, "deleted")).rejects.toThrow();
    expect(fakeDb.queries).toHaveLength(0);
  });
});
