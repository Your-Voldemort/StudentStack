// What happened when a student tried to claim an offer (issue #149). Reports
// are private and self-reported. Only the rough summary below is public, and
// nothing else in the app may read them: not status, eligibility, or ranking.

export const CLAIM_OUTCOMES = [
  "worked",
  "verification_rejected",
  "region_unavailable",
  "unexpected_payment",
  "benefit_not_applied",
  "other",
] as const;
export type ClaimOutcome = (typeof CLAIM_OUTCOMES)[number];

export const CLAIM_OUTCOME_LABELS: Record<ClaimOutcome, string> = {
  worked: "It worked",
  verification_rejected: "Verification was rejected",
  region_unavailable: "Not available in my region",
  unexpected_payment: "Asked for a card or payment I didn’t expect",
  benefit_not_applied: "Verified, but the benefit never arrived",
  other: "Something else, or not sure",
};

/** Reports count for this long, then the weekly cron deletes them. */
export const CLAIM_WINDOW_DAYS = 180;
/** Fewest students before anything is shown. */
export const MIN_STUDENTS = 10;
/** Outcomes with fewer reports than this are left out of the summary. */
export const MIN_PER_OUTCOME = 3;
/** Offers one account can report on in 24 hours. */
export const MAX_REPORTS_PER_DAY = 20;

export function isClaimOutcome(value: unknown): value is ClaimOutcome {
  return (CLAIM_OUTCOMES as readonly unknown[]).includes(value);
}

export type OutcomeCount = { outcome: ClaimOutcome; count: number };
export type OutcomeShare = { outcome: ClaimOutcome; share: "Most" | "Many" | "A few" };
export type ClaimSummary = { atLeast: number; shares: OutcomeShare[]; someLeftOut: boolean };

// Words, not percentages: with small groups, even percentages rounded to tens
// often fit only one set of answers ("80% and 30% of 10-14" is exactly 9 and 3).
// The test tries every combination to check that none can be worked out.
// The cutoffs matter: at 60% and 40%, for example, a 6 to 4 split stands out.
const SHARES = ["Most", "Many", "A few"] as const;
function describeShare(count: number, total: number): (typeof SHARES)[number] {
  const share = count / total;
  if (share >= 0.65) return "Most";
  return share >= 0.3 ? "Many" : "A few";
}

/**
 * The only form in which reports may leave the server for the public. Null when
 * there are too few. There is no breakdown by country or verification method on
 * purpose: next to the overall result, it can reveal exact answers.
 */
export function summarizeClaims(rows: OutcomeCount[]): ClaimSummary | null {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (total < MIN_STUDENTS) return null;
  const counts = CLAIM_OUTCOMES.map((outcome) => ({
    outcome,
    count: rows.find((row) => row.outcome === outcome)?.count ?? 0,
  }));
  // Sorted by word only. Sorting by count would show which of two is larger.
  const shares = counts
    .filter(({ count }) => count >= MIN_PER_OUTCOME)
    .map(({ outcome, count }) => ({ outcome, share: describeShare(count, total) }))
    .sort((a, b) => SHARES.indexOf(a.share) - SHARES.indexOf(b.share));
  if (shares.length === 0) return null;
  return {
    atLeast: Math.floor(total / 5) * 5,
    shares,
    someLeftOut: counts.some(({ count }) => count > 0 && count < MIN_PER_OUTCOME),
  };
}
