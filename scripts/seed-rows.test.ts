import { describe, expect, it } from "vitest";
import { FLAGSHIP_OPPORTUNITIES, flagshipDeadline } from "../src/lib/flagship-opportunities";
import { instantsFor } from "../src/lib/time-zones";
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

describe("seeding deadlines (issue #142)", () => {
  it("adds a time only where the curated entry confirms one", () => {
    const base = { deadline: "2026-12-01", source: "https://example.com" };
    expect(flagshipDeadline(base)).toEqual({ deadline: new Date("2026-12-01T12:00:00Z"), deadlineDetails: null });
    expect(
      flagshipDeadline({ ...base, deadlinePrecision: { precision: "time", time: "23:59", timeZone: "America/New_York", checkedOn: "2026-10-01" } }),
    ).toMatchObject({ deadline: new Date("2026-12-02T04:59:00Z"), deadlineDetails: { date: "2026-12-01", sourceUrl: "https://example.com" } });
    expect(toResourceRow({ ...offer("x"), deadline: new Date("2026-12-01T12:00:00Z") }, 1, new Date()).deadlineDetails).toBeNull();
  });

  it("keeps every curated time valid, unambiguous and on its own date", () => {
    for (const f of FLAGSHIP_OPPORTUNITIES) {
      const p = f.deadlinePrecision;
      if (!p) continue;
      expect(f.deadline, f.slug).toBeDefined();
      if (p.precision === "time") expect(instantsFor(f.deadline!, p.time, p.timeZone), f.slug).toHaveLength(1);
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
