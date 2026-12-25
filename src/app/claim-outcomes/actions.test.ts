import { beforeEach, describe, expect, it, vi } from "vitest";
import { isApprovedResource } from "@/lib/bookmarks";
import { deleteClaimReport, saveClaimReport } from "@/lib/claim-outcome-store";
import { deleteMyClaimReport, submitClaimReport } from "./actions";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => ({ auth: { getUser } }) }));
vi.mock("@/lib/bookmarks", () => ({ isApprovedResource: vi.fn() }));
vi.mock("@/lib/claim-outcome-store", () => ({ deleteClaimReport: vi.fn(), saveClaimReport: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "me@ox.ac.uk" } } });
  vi.mocked(isApprovedResource).mockResolvedValue(true);
  vi.mocked(saveClaimReport).mockResolvedValue(true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("submitClaimReport", () => {
  it("saves the answer under the session's user, and nothing else about them", async () => {
    expect(await submitClaimReport(3, "worked")).toEqual({ ok: true });
    expect(saveClaimReport).toHaveBeenCalledWith("user-1", 3, "worked");
    expect(JSON.stringify(vi.mocked(saveClaimReport).mock.calls)).not.toContain("ox.ac.uk");
  });

  it("needs a sign-in, a real offer and a known answer", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await submitClaimReport(3, "worked")).ok).toBe(false);
    for (const id of [0, -1, 1.5, "3" as never, NaN]) expect((await submitClaimReport(id, "worked")).ok).toBe(false);
    expect((await submitClaimReport(3, "scam")).ok).toBe(false);
    expect((await submitClaimReport(3, "x".repeat(9999))).ok).toBe(false);
    expect(isApprovedResource).not.toHaveBeenCalled();
    vi.mocked(isApprovedResource).mockResolvedValue(false);
    expect(await submitClaimReport(3, "worked")).toEqual({ ok: false, error: "That offer no longer exists." });
    expect(saveClaimReport).not.toHaveBeenCalled();
  });

  it("explains the daily limit and a failed save", async () => {
    vi.mocked(saveClaimReport).mockResolvedValueOnce(false);
    expect(await submitClaimReport(3, "worked")).toEqual({ ok: false, error: "You can report on 20 offers a day. Try again tomorrow." });
    vi.mocked(saveClaimReport).mockRejectedValueOnce(new Error("db"));
    expect((await submitClaimReport(3, "worked")).ok).toBe(false);
  });
});

describe("deleteMyClaimReport", () => {
  it("removes the student's own answer, even once the offer is gone", async () => {
    vi.mocked(isApprovedResource).mockResolvedValue(false);
    expect(await deleteMyClaimReport(3)).toEqual({ ok: true });
    expect(deleteClaimReport).toHaveBeenCalledWith("user-1", 3);
  });

  it("needs a sign-in and a valid id, and reports a failure", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await deleteMyClaimReport(3)).ok).toBe(false);
    expect((await deleteMyClaimReport(0)).ok).toBe(false);
    expect(deleteClaimReport).not.toHaveBeenCalled();
    vi.mocked(deleteClaimReport).mockRejectedValueOnce(new Error("db"));
    expect((await deleteMyClaimReport(3)).ok).toBe(false);
  });
});
