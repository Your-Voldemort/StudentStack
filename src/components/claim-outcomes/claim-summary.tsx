import {
  CLAIM_OUTCOME_LABELS,
  CLAIM_WINDOW_DAYS,
  MIN_STUDENTS,
  type ClaimOutcome,
  type ClaimSummary,
} from "@/lib/claim-outcomes";

// The form speaks as the student ("my region"); the summary is about others.
const PUBLIC_LABELS: Record<ClaimOutcome, string> = {
  ...CLAIM_OUTCOME_LABELS,
  region_unavailable: "Not available in their region",
  unexpected_payment: "Asked for a card or payment they didn’t expect",
  other: "Something else, or not sure",
};

// Public, rough results of student reports (issue #149). Always says that
// they are self-reported and which period they cover.
export function ClaimSummarySection({ summary }: { summary: ClaimSummary | null }) {
  if (!summary) {
    return (
      <p className="text-sm text-(--d-ink-secondary)">
        Not enough recent reports to show yet. Results appear once at least {MIN_STUDENTS} students have reported in the
        last {CLAIM_WINDOW_DAYS} days.
      </p>
    );
  }
  return (
    <div>
      <p>
        At least {summary.atLeast} students told us what happened in the last {CLAIM_WINDOW_DAYS} days.
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {summary.shares.map(({ outcome, share }) => (
          <li key={outcome}>
            <strong>{share}:</strong> {PUBLIC_LABELS[outcome]}
          </li>
        ))}
      </ul>
      {summary.someLeftOut ? (
        <p className="mt-1 text-sm text-(--d-ink-secondary)">Other answers were too rare to show.</p>
      ) : null}
      <p className="mt-3 text-sm text-(--d-ink-secondary)">
        Rough figures, reported by students themselves. We don&apos;t check these reports, and they don&apos;t show whether
        you qualify or whether it will work for you.
      </p>
    </div>
  );
}
