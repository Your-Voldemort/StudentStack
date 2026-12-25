import { describe, expect, it } from "vitest";
import { CLAIM_GUIDES, getClaimGuide, isGuideStale } from "./claim-guides";
import { MOCK_RESOURCES } from "./mock-data";

describe("getClaimGuide", () => {
  it("finds a guide by resource slug", () => {
    expect(getClaimGuide("figma")).toBe(CLAIM_GUIDES.figma);
  });

  it.each(["jetbrains", "", "constructor"])("returns undefined for %j", (slug) => {
    expect(getClaimGuide(slug)).toBeUndefined();
  });
});

describe.each(Object.entries(CLAIM_GUIDES))("guide for %s", (slug, guide) => {
  it("belongs to a real resource", () => {
    expect(MOCK_RESOURCES.map((r) => r.slug)).toContain(slug);
  });

  it("has steps, https sources, and a real date that is not in the future", () => {
    expect(guide.steps.length).toBeGreaterThan(0);
    expect(guide.sources.length).toBeGreaterThan(0);
    for (const source of guide.sources) expect(new URL(source.url).protocol).toBe("https:");
    expect(new Date(`${guide.checkedOn}T00:00:00Z`).toISOString().slice(0, 10)).toBe(guide.checkedOn);
    // One day of slack for contributors ahead of UTC.
    expect(Date.parse(guide.checkedOn)).toBeLessThanOrEqual(Date.now() + 86_400_000);
  });
});

describe("isGuideStale", () => {
  const guide = { checkedOn: "2026-01-01" };

  it.each([
    ["the day it was checked", "2026-01-01T00:00:00Z", false],
    ["the end of day 180", "2026-06-30T23:59:59Z", false],
    ["the start of day 181", "2026-07-01T00:00:00Z", true],
  ])("on %s", (_name, now, stale) => {
    expect(isGuideStale(guide, new Date(now))).toBe(stale);
  });
});
