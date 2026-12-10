import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import IngestionReviewPage from "./page";
import { getPendingCandidateCards, getPendingCandidateCounts } from "@/lib/ingestion/queries";
import { getResourcesByIds } from "@/lib/resources";

vi.mock("@/lib/ingestion/queries", () => ({
  getPendingCandidateCounts: vi.fn(),
  getPendingCandidateCards: vi.fn(),
  getSourceStates: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/ingestion/sources", () => ({ sourceNames: () => [] }));
vi.mock("@/lib/resources", () => ({
  getCategories: vi.fn().mockResolvedValue([]),
  getResourcesByIds: vi.fn().mockResolvedValue([]),
}));
vi.mock("./actions", () => ({
  approveCandidate: vi.fn(),
  rejectCandidate: vi.fn(),
  rejectAllFromSource: vi.fn(),
}));

const card = (id: number, matchedResourceId: number | null = null) => ({
  id, sourceName: "a", name: `Candidate ${id}`, tagline: null, description: "Description",
  url: null, categorySlug: null, region: null, costType: null, kind: null, deadline: null,
  opensAt: null, amount: null, provider: null, matchedResourceId,
});
const renderPage = async (params: { source?: string; tab?: string }) =>
  renderToStaticMarkup(await IngestionReviewPage({ searchParams: Promise.resolve(params) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPendingCandidateCounts).mockResolvedValue([
    { sourceName: "a", matchType: "new", count: 75 },
    { sourceName: "b", matchType: "possible_duplicate", count: 2 },
  ]);
  vi.mocked(getPendingCandidateCards).mockResolvedValue([]);
  vi.mocked(getResourcesByIds).mockResolvedValue([]);
});

describe("ingestion review", () => {
  it("shows full counts but only the bounded cards for a large queue", async () => {
    vi.mocked(getPendingCandidateCards).mockResolvedValue(Array.from({ length: 50 }, (_, i) => card(i + 1)));
    const html = await renderPage({});
    expect(html).toContain("75 new, 2 possible duplicates");
    expect(html).toContain("Showing 50 of 75");
    expect(html).toContain("Candidate 50");
    expect(html).not.toContain("Candidate 51");
    expect(getPendingCandidateCards).toHaveBeenCalledWith("new", undefined);
  });

  it("defaults to duplicates for a source with only duplicates and looks up visible matches", async () => {
    vi.mocked(getPendingCandidateCards).mockResolvedValue([card(1, 7)]);
    vi.mocked(getResourcesByIds).mockResolvedValue([{ id: 7, name: "Existing resource" }] as never);
    const html = await renderPage({ source: "b" });
    expect(getPendingCandidateCards).toHaveBeenCalledWith("possible_duplicate", "b");
    expect(getResourcesByIds).toHaveBeenCalledWith([7]);
    expect(html).toContain("Existing resource");
    expect(html).toContain("All sources (77)");
  });

  it("honors an explicit new tab and displays a zero-count source", async () => {
    const html = await renderPage({ source: "b", tab: "new" });
    expect(getPendingCandidateCards).toHaveBeenCalledWith("new", "b");
    expect(html).toContain("No new candidates waiting for review from b");
    expect(getResourcesByIds).not.toHaveBeenCalled();
    const empty = await renderPage({ source: "missing" });
    expect(empty).toContain("missing (0)");
  });

  it("keeps mixed source counts scoped and displays missing matched resources", async () => {
    vi.mocked(getPendingCandidateCounts).mockResolvedValue([
      { sourceName: "a", matchType: "new", count: 4 },
      { sourceName: "a", matchType: "possible_duplicate", count: 3 },
      { sourceName: "b", matchType: "new", count: 20 },
    ]);
    vi.mocked(getPendingCandidateCards).mockResolvedValue([card(2, 9)]);
    const html = await renderPage({ source: "a", tab: "duplicates" });
    expect(html).toContain("New candidates (4)");
    expect(html).toContain("Duplicates &amp; updates (3)");
    expect(html).toContain("All sources (27)");
    expect(html).toContain("Matched resource no longer exists.");
    expect(html).toContain("Dismiss duplicate");
    expect(getResourcesByIds).toHaveBeenCalledWith([9]);
  });

  it("shows an error instead of false counts when the counts query fails", async () => {
    vi.mocked(getPendingCandidateCounts).mockResolvedValue(null);
    const html = await renderPage({});
    expect(html).toContain("Unable to load the ingestion review queue");
    expect(html).not.toContain("All caught up");
    expect(getPendingCandidateCards).not.toHaveBeenCalled();
  });

  it("shows the same error instead of a false empty queue when the cards query fails", async () => {
    vi.mocked(getPendingCandidateCards).mockResolvedValue(null);
    const html = await renderPage({});
    expect(html).toContain("Unable to load the ingestion review queue");
    expect(html).not.toContain("No new candidates waiting");
    expect(html).not.toContain("75 new");
  });
});
