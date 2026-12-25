import { beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_RESOURCES } from "@/lib/mock-data";
import { getAllResources, type Resource } from "@/lib/resources";
import { generateMetadata } from "./page";

vi.mock("@/lib/resources", () => ({ getAllResources: vi.fn(), getAllTags: vi.fn(), getCategories: vi.fn() }));
vi.mock("@/lib/fonts", () => ({ passFontVariables: "" }));
vi.mock("@/components/directory/directory-client", () => ({ DirectoryClient: () => null }));
vi.mock("@/components/home/site-chrome", () => ({ SiteHeader: () => null }));

const offer = (id: number, status: Resource["status"]): Resource => ({
  ...MOCK_RESOURCES[0],
  id,
  slug: `offer-${id}`,
  status,
  description: "Requires GitHub Student Pack",
  categorySlug: "ai-and-machine-learning",
});

const metadataFor = (preset: string) => generateMetadata({ params: Promise.resolve({ preset }) });

beforeEach(() => {
  vi.mocked(getAllResources).mockResolvedValue([
    offer(1, "active"),
    offer(2, "active"),
    offer(3, "broken"),
    offer(4, "expired"),
  ]);
});

describe("preset page metadata", () => {
  // One preset that filters by field, one that goes through text search.
  it.each(["ai-tools", "github-student-pack"])("counts only active offers for /%s", async (preset) => {
    const { description } = await metadataFor(preset);
    expect(description).toMatch(/ 2 resources currently match\.$/);
  });

  it("returns no metadata for an unknown preset", async () => {
    expect(await metadataFor("not-a-preset")).toEqual({});
  });
});
