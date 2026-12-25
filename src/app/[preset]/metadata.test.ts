import { expect, it, vi } from "vitest";
import { PRESETS } from "@/lib/presets";
import { generateMetadata } from "./page";

vi.mock("@/lib/resources", () => ({ getAllResources: async () => [], getAllTags: vi.fn(), getCategories: vi.fn() }));
vi.mock("@/lib/fonts", () => ({ passFontVariables: "" }));
vi.mock("@/components/directory/directory-client", () => ({ DirectoryClient: () => null }));
vi.mock("@/components/home/site-chrome", () => ({ SiteHeader: () => null }));

const titleOf = async (preset: string) => (await generateMetadata({ params: Promise.resolve({ preset }) })).title;

it("gives the no-card preset its exact page title", async () => {
  expect(await titleOf("no-credit-card-needed")).toBe(
    "Student offers listed as not needing a credit card | StudentStack",
  );
});

it("gives every preset a different page title", async () => {
  const titles = await Promise.all(PRESETS.map((p) => titleOf(p.slug)));
  expect(new Set(titles).size).toBe(PRESETS.length);
});
