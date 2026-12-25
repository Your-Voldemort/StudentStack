import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAdmin } from "@/lib/admin/auth";
import * as store from "@/lib/deadline-watch/store";
import { reviewObservation } from "./actions";
import DeadlineWatchPage from "./page";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("@/lib/deadline-watch/store", () => ({ closeObservation: vi.fn(), getObservations: vi.fn(), getWatchStates: vi.fn() }));

const item: store.DeadlineObservation = {
  id: 4, slug: "knight-hennessy-scholars", resourceId: 7, url: "https://example.org/dates",
  previousText: "Closing date: 5 January 2027", currentText: "Closing date: 9 March 2027 <script>alert(1)</script>",
  parsedDate: "2027-03-09", statesTime: false, observedAt: new Date("2026-12-26T04:00:00Z"), status: "pending",
  reviewedBy: null, reviewedAt: null, resourceName: "Knight-Hennessy", deadline: new Date("2027-01-05T12:00:00Z"), deadlineDetails: null,
};
const open = async (query = {}) => render(await DeadlineWatchPage({ searchParams: Promise.resolve(query) }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
  vi.mocked(store.closeObservation).mockResolvedValue(true);
  vi.mocked(store.getObservations).mockImplementation(async (status) => (status === "pending" ? [item] : []));
  vi.mocked(store.getWatchStates).mockResolvedValue([]);
});

describe("reviewObservation", () => {
  it("is for admins only, and accepts only a review", async () => {
    vi.mocked(verifyAdmin).mockRejectedValueOnce(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(reviewObservation(4, "reviewed")).rejects.toThrow("/admin/login");
    await expect(reviewObservation(0, "reviewed")).rejects.toThrow("Invalid review");
    await expect(reviewObservation(4, "approved" as "reviewed")).rejects.toThrow("Invalid review");
    expect(store.closeObservation).not.toHaveBeenCalled();
  });

  it("records who closed it, or says it was already closed", async () => {
    await expect(reviewObservation(4, "dismissed")).rejects.toThrow("done=dismissed");
    expect(store.closeObservation).toHaveBeenCalledWith(4, "dismissed", "admin@example.com");
    vi.mocked(store.closeObservation).mockResolvedValue(false);
    await expect(reviewObservation(4, "reviewed")).rejects.toThrow("error=closed");
  });
});

describe("DeadlineWatchPage", () => {
  it("shows both texts as plain text, our date, and where to fix it", async () => {
    const { container } = await open();
    const section = within(screen.getByRole("region", { name: "To review (1)" }));
    expect(section.getByText("Closing date: 5 January 2027")).not.toBeNull();
    expect(section.getByText("Closing date: 9 March 2027 <script>alert(1)</script>")).not.toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(section.getByText("Mar 9, 2027")).not.toBeNull();
    expect(section.getByText("Jan 5, 2027")).not.toBeNull();
    expect(section.getByRole("link", { name: "Edit listing" }).getAttribute("href")).toBe("/admin/resources/7");
    expect(section.getByRole("link", { name: "Official page" }).getAttribute("rel")).toBe("noopener noreferrer");
    expect(section.getByText("src/lib/flagship-opportunities.ts")).not.toBeNull();
    expect(section.getAllByRole("button").map((b) => b.textContent)).toEqual(["Mark as reviewed", "Dismiss"]);
  });

  it("explains an inconclusive check and keeps showing the good text", async () => {
    vi.mocked(store.getObservations).mockResolvedValue([]);
    vi.mocked(store.getWatchStates).mockResolvedValue([
      {
        slug: "rhodes-scholarship-india", url: "https://example.org", baselineText: "Closing date: 23 July 2026", baselineAt: new Date("2026-12-01"),
        lastCheckedAt: new Date("2026-12-26"), lastSuccessAt: new Date("2026-12-01"), lastOutcome: "inconclusive", lastProblem: "http_status 403", lastProblemText: null,
      },
    ]);
    await open();
    const pages = screen.getByRole("region", { name: /Watched pages/ });
    expect(pages.textContent).toContain("Inconclusive: The site returned an error (HTTP 403).");
    expect(pages.textContent).toContain("Last good text: Closing date: 23 July 2026");
    expect(pages.textContent).toContain("Not checked yet.");
  });

  it("is closed to anyone who isn't an admin", async () => {
    vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(open()).rejects.toThrow("/admin/login");
    expect(store.getObservations).not.toHaveBeenCalled();
  });
});
