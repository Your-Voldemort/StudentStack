import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { verifyAdmin } from "@/lib/admin/auth";
import { getClaimReportsForAdmin, removeClaimReports } from "@/lib/claim-outcome-store";
import { removeReports } from "./actions";
import ClaimOutcomesPage from "./page";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("@/lib/claim-outcome-store", () => ({ getClaimReportsForAdmin: vi.fn(), removeClaimReports: vi.fn() }));

const open = async (query = {}) => render(await ClaimOutcomesPage({ searchParams: Promise.resolve(query) }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
  vi.mocked(removeClaimReports).mockResolvedValue(2);
  vi.mocked(getClaimReportsForAdmin).mockResolvedValue([
    { id: 5, outcome: "verification_rejected", reportedAt: new Date("2026-12-26T10:00:00Z"), slug: "offer", name: "<b>Offer</b>", account: "a1b2c3d4" },
  ]);
});

it("is for admins only", async () => {
  vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
  await expect(open()).rejects.toThrow("/admin/login");
  await expect(removeReports(5, "account")).rejects.toThrow("/admin/login");
  expect(getClaimReportsForAdmin).not.toHaveBeenCalled();
  expect(removeClaimReports).not.toHaveBeenCalled();
});

it("shows each report as text, with ways to remove it", async () => {
  const { container } = await open({ offer: "offer", removed: "2" });
  expect(getClaimReportsForAdmin).toHaveBeenCalledWith("offer");
  expect(screen.getByRole("link", { name: "<b>Offer</b>" })).not.toBeNull();
  expect(container.querySelector("b")).toBeNull();
  expect(screen.getByText("Verification was rejected")).not.toBeNull();
  expect(screen.getByRole("button", { name: "All from a1b2c3d4" })).not.toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Removed 2 reports. No offer was changed.");
});

it("removes what was asked, and refuses anything else", async () => {
  await expect(removeReports(5, "account")).rejects.toThrow("removed=2");
  expect(removeClaimReports).toHaveBeenCalledWith(5, "account");
  await expect(removeReports(0, "one")).rejects.toThrow("Invalid removal");
  await expect(removeReports(5, "all" as "one")).rejects.toThrow("Invalid removal");
  expect(removeClaimReports).toHaveBeenCalledTimes(1);
});
