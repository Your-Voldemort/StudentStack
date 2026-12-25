import { describe, expect, it } from "vitest";
import { PILOT_VERIFICATION } from "../src/lib/verification-details";
import type { NormalizedResource } from "./normalize-data";
import { RESOURCE_CONFLICT_SET, toResourceRow } from "./seed-rows";

const offer = (slug: string): NormalizedResource => ({
  slug, name: "Offer", tagline: null, description: "Details", url: "https://example.com", hasStaticClaimUrl: true,
  categorySlug: "tools", tags: [], region: "Global", regions: [], regionLocked: false, costType: "free",
  verificationNeeded: "none", status: "active",
});

describe("seeding verification facts", () => {
  it("never turns a guessed “none” into a reviewed fact", () => {
    expect(toResourceRow(offer("some-offer"), 1, new Date())).toMatchObject({
      verificationNeeded: "none",
      verificationDetails: null,
    });
  });

  it("gives a new row its pilot facts", () => {
    expect(toResourceRow(offer("figma"), 1, new Date()).verificationDetails).toEqual(PILOT_VERIFICATION.figma);
  });

  it("never touches the facts on a row that already exists", () => {
    expect(Object.keys(RESOURCE_CONFLICT_SET)).toContain("verificationNeeded");
    expect(Object.keys(RESOURCE_CONFLICT_SET)).not.toContain("verificationDetails");
  });
});
