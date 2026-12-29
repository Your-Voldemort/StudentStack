import type { PendingSubmission } from "@/lib/resources";
import { submissionHost } from "@/lib/submissions";

// Batch review of pending submissions by domain (issue #148).
export const MAX_DOMAIN_BATCH = 25;

export type DomainGroup = { domain: string; submissions: PendingSubmission[] };

/**
 * Pending student submissions grouped by submissionHost(), largest first.
 * Reports share the queue but have no submitter, so they are left out.
 */
export function groupByDomain(pending: PendingSubmission[]): DomainGroup[] {
  const groups = new Map<string, PendingSubmission[]>();
  for (const submission of pending) {
    const domain = submission.submittedBy ? submissionHost(submission.url) : null;
    if (!domain) continue;
    groups.set(domain, [...(groups.get(domain) ?? []), submission]);
  }
  return [...groups]
    .map(([domain, submissions]) => ({ domain, submissions }))
    .sort((a, b) => b.submissions.length - a.submissions.length || a.domain.localeCompare(b.domain));
}

/** The ids ticked in the batch form, or null when the request isn't a valid batch. */
export function parseBatchIds(values: FormDataEntryValue[]): number[] | null {
  const ids = [...new Set(values.map(Number))];
  const valid = ids.every((id) => Number.isSafeInteger(id) && id > 0);
  return valid && ids.length > 0 && ids.length <= MAX_DOMAIN_BATCH ? ids : null;
}
