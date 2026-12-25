import Fuse from "fuse.js";
import { describe, expect, it } from "vitest";
import { applyFilters } from "./directory-filters";
import { MOCK_RESOURCES } from "./mock-data";
import { fullFilters, getPreset, PRESETS } from "./presets";
import type { Resource } from "./resources";

const offer = (id: number, creditCardRequired: boolean | null): Resource => ({
  ...MOCK_RESOURCES[0],
  id,
  slug: `offer-${id}`,
  creditCardRequired,
});

describe("presets", () => {
  it("gives every preset a unique slug and label", () => {
    expect(new Set(PRESETS.map((p) => p.slug)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((p) => p.label)).size).toBe(PRESETS.length);
  });

  it("returns undefined for an unknown slug", () => {
    expect(getPreset("not-a-preset")).toBeUndefined();
  });

  it("fills in the dimensions a preset leaves out", () => {
    expect(fullFilters({ creditCardRequired: ["no"] })).toEqual({
      search: "",
      category: [],
      region: "all",
      kind: [],
      costType: [],
      tags: [],
      verificationNeeded: [],
      creditCardRequired: ["no"],
      duration: [],
    });
  });
});

describe("no-edu-needed preset", () => {
  it("still follows the older field only, whatever has been reviewed", () => {
    const { filters } = getPreset("no-edu-needed")!;
    expect(filters).toEqual({ verificationNeeded: ["none"] });
    const list: Resource[] = [
      { ...offer(1, null), verificationNeeded: "none" as const },
      { ...offer(2, null), verificationNeeded: "edu_email" as const, verificationDetails: { outcome: "not_required" as const, requirements: [], sourceUrl: "https://example.com", checkedOn: "2026-12-25" } },
    ];
    expect(applyFilters(list, fullFilters(filters), new Fuse(list, { keys: ["name"] })).map((r) => r.id)).toEqual([1]);
  });
});

describe("no-credit-card-needed preset (issue #138)", () => {
  const preset = getPreset("no-credit-card-needed")!;
  const matches = (resources: Resource[]) =>
    applyFilters(resources, fullFilters(preset.filters), new Fuse(resources, { keys: ["name"] })).map((r) => r.id);

  it("only sets the existing credit-card filter", () => {
    expect(preset.label).toBe("No credit card needed");
    expect(preset.filters).toEqual({ creditCardRequired: ["no"] });
  });

  it("matches offers recorded as needing no card, not ones that need a card or are unknown", () => {
    expect(matches([offer(1, false), offer(2, true), offer(3, null)])).toEqual([1]);
  });

  it("matches nothing when no offer is confirmed", () => {
    expect(matches([offer(2, true), offer(3, null)])).toEqual([]);
  });
});
