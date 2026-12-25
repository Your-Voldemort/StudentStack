import { describe, expect, it } from "vitest";
import {
  CLAIM_OUTCOMES,
  MIN_STUDENTS,
  isClaimOutcome,
  summarizeClaims,
  type ClaimOutcome,
  type OutcomeCount,
} from "./claim-outcomes";

type Counts = Partial<Record<ClaimOutcome, number>>;
const rows = (counts: Counts): OutcomeCount[] =>
  Object.entries(counts).map(([outcome, count]) => ({ outcome: outcome as ClaimOutcome, count }));

it("accepts only the listed outcomes", () => {
  expect(CLAIM_OUTCOMES.every(isClaimOutcome)).toBe(true);
  expect(["verified", "", undefined, null, ["worked"], "Worked"].some(isClaimOutcome)).toBe(false);
});

describe("summarizeClaims", () => {
  it("shows nothing below the minimum", () => {
    expect(summarizeClaims([])).toBeNull();
    expect(summarizeClaims(rows({ worked: MIN_STUDENTS - 1 }))).toBeNull();
    expect(summarizeClaims(rows({ worked: MIN_STUDENTS }))).toMatchObject({ atLeast: 10 });
  });

  it("includes good and bad outcomes, and leaves out rare ones", () => {
    expect(summarizeClaims(rows({ worked: 5, verification_rejected: 12, region_unavailable: 2 }))).toEqual({
      atLeast: 15,
      shares: [
        { outcome: "verification_rejected", share: "Many" },
        { outcome: "worked", share: "A few" },
      ],
      someLeftOut: true,
    });
  });

  it("shows nothing when every outcome is rare", () => {
    expect(summarizeClaims(rows(Object.fromEntries(CLAIM_OUTCOMES.map((o) => [o, 2]))))).toBeNull();
  });

  it("doesn't say that everyone gave the same answer, or which of two similar answers is larger", () => {
    expect(summarizeClaims(rows({ worked: 24 }))).toMatchObject({ atLeast: 20, shares: [{ outcome: "worked", share: "Most" }] });
    expect(summarizeClaims(rows({ worked: 9, other: 10 }))).toEqual(summarizeClaims(rows({ worked: 10, other: 9 })));
  });

  // For every combination of real answers up to a size, at least one other
  // combination must give the same public summary. Totals near the edge of the
  // grid are skipped, because their matches lie outside it.
  describe("never pins down the real answers", () => {
    const check = (combinations: Iterable<OutcomeCount[]>, maxTotal: number) => {
      const fits = new Map<string, number>();
      for (const combination of combinations) {
        const summary = summarizeClaims(combination);
        if (summary) fits.set(JSON.stringify(summary), (fits.get(JSON.stringify(summary)) ?? 0) + 1);
      }
      expect(fits.size).toBeGreaterThan(5);
      expect([...fits].filter(([key, n]) => n === 1 && JSON.parse(key).atLeast < maxTotal)).toEqual([]);
    };

    it("for three outcomes", () => {
      function* all() {
        for (let a = 0; a <= 24; a++)
          for (let b = 0; b <= 24; b++) for (let c = 0; c <= 24; c++) yield rows({ worked: a, verification_rejected: b, other: c });
      }
      check(all(), 20);
    });

    it("for four outcomes", () => {
      function* all() {
        for (let a = 0; a <= 16; a++)
          for (let b = 0; b <= 16; b++)
            for (let c = 0; c <= 16; c++)
              for (let d = 0; d <= 16; d++) yield rows({ worked: a, verification_rejected: b, region_unavailable: c, other: d });
      }
      check(all(), 15);
    }, 20_000);
  });
});
