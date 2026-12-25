import Link from "next/link";
import { feeAnswerText } from "@/lib/submissions";
import { getContributorHistory, getPendingSubmissions } from "@/lib/resources";
import { groupByDomain, MAX_DOMAIN_BATCH } from "@/lib/submission-domains";
import { rejectDomainSubmissions } from "./actions";

export const dynamic = "force-dynamic";

const submittedDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function DomainReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ domain?: string; rejected?: string; error?: string }>;
}) {
  const { domain, rejected, error } = await searchParams;
  const groups = groupByDomain(await getPendingSubmissions());
  const all = groups.find((group) => group.domain === domain)?.submissions ?? [];
  const batch = all.slice(0, MAX_DOMAIN_BATCH);
  const history = await getContributorHistory(batch.flatMap((s) => s.submittedBy ?? []));

  return (
    <div>
      <Link href="/admin" className="text-sm underline">
        Back to the review queue
      </Link>
      <h1 className="mt-4 mb-2 text-lg font-bold">Pending submissions by domain</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        Domains match exactly, apart from a leading “www.”. Subdomains are listed separately. Many submissions from
        one domain is not proof of spam, so read them before rejecting.
      </p>

      {rejected !== undefined && (
        <p role="status" className="border-line mb-6 border px-4 py-3 text-sm">
          Rejected {Number(rejected) || 0} submission{Number(rejected) === 1 ? "" : "s"}.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive mb-6 text-sm">
          Nothing was rejected. Select between 1 and {MAX_DOMAIN_BATCH} submissions and tick the confirmation box.
        </p>
      )}

      {domain && batch.length === 0 && <p className="mb-6 text-sm">No submissions from {domain} are waiting.</p>}

      {domain && batch.length > 0 && (
        <form action={rejectDomainSubmissions.bind(null, domain)} className="mb-10">
          <h2 className="mb-3 font-bold">
            {domain}: {all.length} waiting
          </h2>
          {all.length > batch.length && (
            <p className="mb-3 text-sm">
              Showing the newest {batch.length}. Review the rest after these.
            </p>
          )}
          <ul className="border-line divide-line divide-y border-y">
            {batch.map((submission) => {
              const past = history.get(submission.submittedBy ?? "");
              return (
                <li key={submission.id} className="py-3">
                  <label className="flex items-start gap-3 text-sm">
                    <input type="checkbox" name="id" value={submission.id} defaultChecked className="mt-1" />
                    <span className="min-w-0">
                      <span className="font-medium">{submission.name}</span>
                      <span className="text-muted-foreground block break-all">{submission.url}</span>
                      <span className="block">{submission.description}</span>
                      <span className="block">{feeAnswerText(submission.submitterFeeAnswer)}</span>
                      <span className="text-muted-foreground block text-xs">
                        Sent {submittedDate.format(submission.createdAt)} · this contributor has {past?.approved ?? 0}{" "}
                        approved and {past?.pending ?? 0} waiting
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <label className="mt-4 flex items-center gap-3 text-sm">
            <input type="checkbox" name="confirm" value="yes" required />
            Permanently reject the selected submissions
          </label>
          <button type="submit" className="text-destructive mt-3 text-sm underline">
            Reject selected
          </button>
        </form>
      )}

      <h2 className="mb-3 font-bold">All domains</h2>
      {groups.length === 0 ? (
        <p className="text-muted-foreground text-sm">No submissions are waiting for review.</p>
      ) : (
        <ul className="text-sm">
          {groups.map((group) => (
            <li key={group.domain} className="py-1">
              <Link href={`/admin/submissions?domain=${encodeURIComponent(group.domain)}`} className="underline">
                {group.domain}
              </Link>{" "}
              ({group.submissions.length})
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
