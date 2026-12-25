import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAdmin } from "@/lib/admin/auth";
import * as store from "@/lib/report-store";
import { decideReport, restoreListing } from "./actions";
import ReportsPage from "./page";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("@/lib/report-store", () => ({
  closeReport: vi.fn(), getOpenReport: vi.fn(), hideListing: vi.fn(), restoreHiddenListing: vi.fn(),
  getOpenReports: vi.fn(), getClosedReports: vi.fn(), getHiddenListings: vi.fn(),
}));

const form = (outcome: string, note = "", seen = "2") => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ outcome, note, seen })) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
  vi.mocked(store.getOpenReport).mockResolvedValue({ id: 1, resourceId: 7 });
  vi.mocked(store.closeReport).mockResolvedValue(true);
  vi.mocked(store.hideListing).mockResolvedValue(true);
  vi.mocked(store.restoreHiddenListing).mockResolvedValue(true);
  vi.mocked(store.getOpenReports).mockResolvedValue([]);
  vi.mocked(store.getClosedReports).mockResolvedValue([]);
  vi.mocked(store.getHiddenListings).mockResolvedValue([]);
});
const nothingChanged = () => {
  expect(store.closeReport).not.toHaveBeenCalled();
  expect(store.hideListing).not.toHaveBeenCalled();
  expect(store.restoreHiddenListing).not.toHaveBeenCalled();
};

describe("decideReport", () => {
  it("does nothing for someone who isn't an admin", async () => {
    vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(decideReport(1, form("hidden", "Fake site"))).rejects.toThrow("/admin/login");
    await expect(restoreListing(7)).rejects.toThrow("/admin/login");
    nothingChanged();
  });

  it.each([
    ["no decision", form("")],
    ["an unknown decision", form("delete")],
    ["hiding without a reason", form("hidden", "  ")],
    ["a very long reason", form("dismissed", "x".repeat(301))],
    ["a bad count", form("dismissed", "", "all")],
  ])("changes nothing with %s", async (_name, data) => {
    await expect(decideReport(1, data)).rejects.toThrow("error=decision");
    nothingChanged();
  });

  it("asks the admin to look again when the report changed or is closed", async () => {
    vi.mocked(store.getOpenReport).mockResolvedValue(null);
    await expect(decideReport(1, form("dismissed"))).rejects.toThrow("error=changed");
    nothingChanged();
  });

  it.each(["dismissed", "confirmed"])("records %s without touching the listing", async (outcome) => {
    await expect(decideReport(1, form(outcome, "Checked"))).rejects.toThrow(`done=${outcome}`);
    expect(store.closeReport).toHaveBeenCalledWith(1, 2, { outcome, note: "Checked", admin: "admin@example.com" });
    expect(store.hideListing).not.toHaveBeenCalled();
  });

  it("opens the listing after an edit decision", async () => {
    await expect(decideReport(1, form("edited"))).rejects.toThrow("NEXT_REDIRECT:/admin/resources/7");
    expect(store.hideListing).not.toHaveBeenCalled();
  });

  it("hides only on an explicit decision, and keeps the report open if that fails", async () => {
    await expect(decideReport(1, form("hidden", "Asks for bank details"))).rejects.toThrow("done=hidden");
    expect(store.hideListing).toHaveBeenCalledWith(7, "Asks for bank details");
    vi.mocked(store.closeReport).mockClear();
    vi.mocked(store.hideListing).mockResolvedValue(false);
    await expect(decideReport(1, form("hidden", "Again"))).rejects.toThrow("error=gone");
    expect(store.closeReport).not.toHaveBeenCalled();
  });

  it("can't hide or edit a deleted listing, but can dismiss its report", async () => {
    vi.mocked(store.getOpenReport).mockResolvedValue({ id: 1, resourceId: null });
    await expect(decideReport(1, form("hidden", "x"))).rejects.toThrow("error=gone");
    await expect(decideReport(1, form("edited"))).rejects.toThrow("error=gone");
    await expect(decideReport(1, form("dismissed"))).rejects.toThrow("done=dismissed");
  });

  it("restores a hidden listing", async () => {
    await expect(restoreListing(7)).rejects.toThrow("done=restored");
    vi.mocked(store.restoreHiddenListing).mockResolvedValue(false);
    await expect(restoreListing(7)).rejects.toThrow("error=gone");
  });
});

describe("ReportsPage", () => {
  const report: store.AdminReport = {
    id: 1, kind: "suspected-scam", notes: ["<script>alert(1)</script>", "Asked for ₹500"], reportCount: 3, resourceId: 7,
    resourceSlug: "offer", resourceName: "Offer", createdAt: new Date("2026-12-01"), lastReportedAt: new Date("2026-12-20"),
    outcome: null, decisionNote: null, reviewedBy: null, reviewedAt: null, url: "https://example.com", approved: true,
    applicationFee: { outcome: "required", amount: 500, currency: "INR", sourceUrl: "https://example.com/fees", checkedOn: "2026-12-10" },
  };
  const open = async (query = {}) => render(await ReportsPage({ searchParams: Promise.resolve(query) }));

  it("shows the resource, reason, notes as text, and evidence", async () => {
    vi.mocked(store.getOpenReports).mockResolvedValue([report, { ...report, id: 2, reportCount: 2, applicationFee: null, notes: [] }]);
    const { container } = await open();
    const [first, second] = within(screen.getByRole("region", { name: "Open (2)" })).getAllByRole("heading", { level: 3 }).map((h) => h.closest("li")!);
    expect(first.textContent).toContain("Might be a scam: Offer");
    expect(first.textContent).toContain("Review first");
    expect(first.textContent).toContain("<script>alert(1)</script>");
    expect(first.textContent).toContain("The application fee is INR 500.");
    expect(within(first).getByRole("link", { name: "Public page" }).getAttribute("href")).toBe("/r/offer");
    expect(within(first).getByRole("link", { name: "Fee source" }).getAttribute("href")).toBe("https://example.com/fees");
    expect(container.querySelector("script")).toBeNull();
    expect(second.textContent).not.toContain("Review first");
    expect(second.textContent).toContain("Application fee not reviewed");
  });

  it("lists hidden listings with a way back, and explains past decisions", async () => {
    vi.mocked(store.getHiddenListings).mockResolvedValue([{ id: 7, name: "Offer", hiddenReason: "Fake site", hiddenAt: new Date("2026-12-21") }]);
    vi.mocked(store.getClosedReports).mockResolvedValue([
      { ...report, outcome: "hidden", decisionNote: "Fake site", reviewedBy: "admin@example.com", reviewedAt: new Date("2026-12-21"), approved: false },
    ]);
    await open({ done: "hidden" });
    expect(screen.getByRole("status").textContent).toContain("restore it below");
    expect(screen.getByText(/Hidden on 21 Dec 2026/).textContent).toContain("Fake site");
    expect(screen.getByRole("button", { name: "Restore Offer" })).not.toBeNull();
    expect(screen.getByRole("region", { name: "Recent decisions" }).textContent).toContain(
      "Listing hidden by admin@example.com on 21 Dec 2026: Fake site",
    );
  });

  it("is closed to anyone who isn't an admin", async () => {
    vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(open()).rejects.toThrow("/admin/login");
    expect(store.getOpenReports).not.toHaveBeenCalled();
  });
});
