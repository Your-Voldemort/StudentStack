import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verify: vi.fn(), select: vi.fn() }));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: mocks.verify }));
vi.mock("@/db", () => ({ db: { select: mocks.select }, schema: { feedback: {} } }));
import FeedbackInbox from "./page";

describe("feedback inbox authorization", () => {
  it("does not query private feedback when authorization fails", async () => {
    mocks.verify.mockRejectedValueOnce(new Error("redirect"));
    await expect(FeedbackInbox({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect");
    expect(mocks.select).not.toHaveBeenCalled();
  });
});
