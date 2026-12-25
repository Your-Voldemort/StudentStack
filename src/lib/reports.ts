// Report rules shared by the API, the form and the admin page (issues #76, #147).

export const REPORT_KINDS = [
  "dead-link",
  "offer-expired",
  "wrong-info",
  "unexpected-charge",
  "misleading-fee",
  "suspected-scam",
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_KIND_LABEL: Record<ReportKind, string> = {
  "dead-link": "Dead link",
  "offer-expired": "Offer expired",
  "wrong-info": "Wrong info",
  "unexpected-charge": "Unexpected charge to apply",
  "misleading-fee": "Misleading fee",
  "suspected-scam": "Might be a scam",
};

export function isReportKind(value: unknown): value is ReportKind {
  return typeof value === "string" && (REPORT_KINDS as readonly string[]).includes(value);
}

export const MAX_NOTE_LENGTH = 500;
/** Notes kept per open report. Later reports still raise the count. */
export const MAX_NOTES = 5;
/** Only moves a report up the admin list. Nothing public ever depends on it. */
export const PRIORITY_REPORTS = 3;

export const REPORT_OUTCOMES = ["dismissed", "confirmed", "edited", "hidden"] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

export const OUTCOME_LABEL: Record<ReportOutcome, string> = {
  dismissed: "Dismissed",
  confirmed: "Confirmed, listing unchanged",
  edited: "Confirmed, listing sent for editing",
  hidden: "Listing hidden",
};

export function parseDecision(
  formData: FormData,
): { ok: true; outcome: ReportOutcome; note: string | null; seen: number } | { ok: false } {
  const outcome = formData.get("outcome");
  const note = String(formData.get("note") ?? "").trim();
  const seen = Number(formData.get("seen"));
  if (!(REPORT_OUTCOMES as readonly unknown[]).includes(outcome) || note.length > 300) return { ok: false };
  if (!Number.isSafeInteger(seen) || seen < 1) return { ok: false };
  // Taking a listing down always needs a reason someone else can read.
  if (outcome === "hidden" && !note) return { ok: false };
  return { ok: true, outcome: outcome as ReportOutcome, note: note || null, seen };
}
