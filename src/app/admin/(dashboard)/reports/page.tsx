import Link from "next/link";
import { verifyAdmin } from "@/lib/admin/auth";
import { feeText } from "@/lib/application-fee";
import { getClosedReports, getHiddenListings, getOpenReports, type AdminReport } from "@/lib/report-store";
import { OUTCOME_LABEL, PRIORITY_REPORTS, REPORT_KIND_LABEL, REPORT_OUTCOMES } from "@/lib/reports";
import { formatCheckedDate } from "@/lib/source-facts";
import { decideReport, restoreListing } from "./actions";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  decision: "Nothing changed. Choose a decision, and give a reason if you hide the listing.",
  changed: "Nothing was closed. This report was already handled, or someone reported it again since you opened the page. Read it again before deciding.",
  gone: "Nothing changed. That listing is no longer live, or was already restored.",
};
const DONE: Record<string, string> = {
  dismissed: "Report dismissed.",
  confirmed: "Report confirmed. The listing is unchanged.",
  hidden: "Listing hidden. You can restore it below.",
  restored: "Listing restored.",
};

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function ReportDetails({ report }: { report: AdminReport }) {
  const fee = report.applicationFee;
  return (
    <>
      <h3 className="font-medium">
        {REPORT_KIND_LABEL[report.kind]}: {report.resourceName}
      </h3>
      <p className="text-muted-foreground text-xs">
        Reported {report.reportCount} time{report.reportCount === 1 ? "" : "s"}, first on {date.format(report.createdAt)},
        last on {date.format(report.lastReportedAt)}
      </p>
      {report.notes.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {report.notes.map((note) => (
            <li key={note} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {note}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm">No notes.</p>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {report.resourceId ? (
          <>
            {report.approved ? (
              <li>
                <Link href={`/r/${report.resourceSlug}`} className="underline">
                  Public page
                </Link>
              </li>
            ) : (
              <li>Not live</li>
            )}
            <li>
              <Link href={`/admin/resources/${report.resourceId}`} className="underline">
                Edit listing
              </Link>
            </li>
          </>
        ) : (
          <li>Listing deleted ({report.resourceSlug})</li>
        )}
        {report.url ? (
          <li>
            <a href={report.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">
              Offer link
            </a>
          </li>
        ) : null}
        <li>
          {fee ? (
            <>
              {feeText(fee)}{" "}
              <a href={fee.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">
                Fee source
              </a>
              , checked {formatCheckedDate(fee.checkedOn)}
            </>
          ) : (
            "Application fee not reviewed"
          )}
        </li>
      </ul>
    </>
  );
}

// Reports from students (issue #147). Only admins ever see them.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  await verifyAdmin();
  const { done, error } = await searchParams;
  const [open, closed, hidden] = await Promise.all([getOpenReports(), getClosedReports(), getHiddenListings()]);

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Reports</h1>
      <p className="text-muted-foreground mb-6 max-w-2xl text-sm">
        A report is a lead, not proof. One person can report more than once, and a fee alone doesn&apos;t make an offer a
        scam. Check the provider&apos;s own page before you decide.
      </p>
      {done && DONE[done] ? (
        <p role="status" className="border-line mb-6 border px-4 py-3 text-sm">
          {DONE[done]}
        </p>
      ) : null}
      {error && ERRORS[error] ? (
        <p role="alert" className="text-destructive mb-6 text-sm">
          {ERRORS[error]}
        </p>
      ) : null}

      <section aria-labelledby="open-reports" className="mb-10">
        <h2 id="open-reports" className="mb-3 text-lg font-bold">
          Open ({open.length})
        </h2>
        {open.length === 0 ? <p className="text-sm">Nothing to review.</p> : null}
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {open.map((report) => (
            <li key={report.id} className="py-4">
              {report.reportCount >= PRIORITY_REPORTS ? <p className="mb-1 text-sm font-bold">Review first</p> : null}
              <ReportDetails report={report} />
              <form action={decideReport.bind(null, report.id)} className="mt-3 flex max-w-lg flex-col gap-3 text-sm">
                <input type="hidden" name="seen" value={report.reportCount} />
                <label className="flex flex-col gap-1">
                  Decision
                  <select name="outcome" required defaultValue="" className="border-line rounded border px-3 py-2">
                    <option value="" disabled>
                      Choose…
                    </option>
                    {REPORT_OUTCOMES.map((outcome) => (
                      <option key={outcome} value={outcome}>
                        {
                          {
                            dismissed: "Dismiss: no problem found",
                            confirmed: "Confirm: leave the listing as it is",
                            edited: "Confirm: edit the listing now",
                            hidden: "Confirm: hide the listing",
                          }[outcome]
                        }
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  Reason (needed to hide a listing, seen by admins only)
                  <textarea name="note" rows={2} maxLength={300} className="border-line rounded border px-3 py-2" />
                </label>
                <button type="submit" className="bg-orange self-start rounded-md px-4 py-2 font-medium">
                  Save decision
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hidden-listings" className="mb-10">
        <h2 id="hidden-listings" className="mb-3 text-lg font-bold">
          Hidden listings ({hidden.length})
        </h2>
        {hidden.length === 0 ? <p className="text-sm">No listing is hidden.</p> : null}
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {hidden.map((listing) => (
            <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{listing.name}</p>
                <p className="[overflow-wrap:anywhere]">
                  {listing.hiddenAt ? `Hidden on ${date.format(listing.hiddenAt)}: ` : ""}
                  {listing.hiddenReason}
                </p>
              </div>
              <form action={restoreListing.bind(null, listing.id)}>
                <button type="submit" aria-label={`Restore ${listing.name}`} className="underline">
                  Restore
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="closed-reports">
        <h2 id="closed-reports" className="mb-3 text-lg font-bold">
          Recent decisions
        </h2>
        {closed.length === 0 ? <p className="text-sm">No decisions yet.</p> : null}
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {closed.map((report) => (
            <li key={report.id} className="py-4">
              <ReportDetails report={report} />
              <p className="mt-2 text-sm [overflow-wrap:anywhere]">
                <strong>{report.outcome ? OUTCOME_LABEL[report.outcome] : ""}</strong> by {report.reviewedBy}
                {report.reviewedAt ? ` on ${date.format(report.reviewedAt)}` : ""}
                {report.decisionNote ? `: ${report.decisionNote}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
