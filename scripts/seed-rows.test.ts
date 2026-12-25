import { describe, expect, it } from "vitest";
import { PILOT_CHECKOUT } from "../src/lib/checkout-constraints";
import { PILOT_VERIFICATION } from "../src/lib/verification-details";
import type { NormalizedResource } from "./normalize-data";
import { RESOURCE_CONFLICT_SET, toResourceRow } from "./seed-rows";

const offer = (slug: string): NormalizedResource => ({
  slug, name: "Offer", tagline: null, description: "Details", url: "https://example.com", hasStaticClaimUrl: true,
  categorySlug: "tools", tags: [], region: "Global", regions: [], regionLocked: false, costType: "free",
  verificationNeeded: "none", status: "active",
});

describe("seeding checkout requirements", () => {
  it("sets pilot values on new rows only, and never guesses from the region", () => {
    expect(toResourceRow({ ...offer("some-offer"), region: "IN", regions: ["IN"], regionLocked: true }, 1, new Date()).checkoutConstraints).toBeNull();
    expect(toResourceRow(offer("spotify-premium-student"), 1, new Date()).checkoutConstraints).toEqual(
      PILOT_CHECKOUT["spotify-premium-student"],
    );
    expect(Object.keys(RESOURCE_CONFLICT_SET)).not.toContain("checkoutConstraints");
  });

  it("never guesses a fee, and never undoes an admin's fee or hidden listing", () => {
    expect(toResourceRow(offer("some-offer"), 1, new Date()).applicationFee).toBeNull();
    for (const column of ["applicationFee", "approved", "hiddenReason", "hiddenAt"]) {
      expect(Object.keys(RESOURCE_CONFLICT_SET)).not.toContain(column);
    }
  });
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
