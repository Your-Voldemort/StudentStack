import Link from "next/link";
import { verifyAdmin } from "@/lib/admin/auth";
import { getClaimReportsForAdmin } from "@/lib/claim-outcome-store";
import { CLAIM_OUTCOME_LABELS, CLAIM_WINDOW_DAYS } from "@/lib/claim-outcomes";
import { removeReports } from "./actions";

export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

// Moderation for claim outcome reports (issue #149).
export default async function ClaimOutcomesPage({
  searchParams,
}: {
  searchParams: Promise<{ offer?: string; removed?: string }>;
}) {
  await verifyAdmin();
  const { offer, removed } = await searchParams;
  const reports = await getClaimReportsForAdmin(offer);

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Claim reports</h1>
      <p className="text-muted-foreground mb-6 max-w-2xl text-sm">
        What students say happened when they claimed an offer. Remove reports only if they look like abuse, not because
        they are negative. The account code shows which reports come from the same person, but not who it is. Reports are
        deleted after {CLAIM_WINDOW_DAYS} days.
      </p>
      {removed !== undefined ? (
        <p role="status" className="border-line mb-6 border px-4 py-3 text-sm">
          Removed {Number(removed) || 0} report{Number(removed) === 1 ? "" : "s"}. No offer was changed.
        </p>
      ) : null}
      {offer ? (
        <p className="mb-4 text-sm">
          Showing one offer.{" "}
          <Link href="/admin/claim-outcomes" className="underline">
            Show all
          </Link>
        </p>
      ) : null}
      {reports.length === 0 ? (
        <p className="text-sm">No reports.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Newest claim reports, at most 100</caption>
            <thead>
              <tr className="border-line border-b">
                <th scope="col" className="py-2 pr-4">Offer</th>
                <th scope="col" className="py-2 pr-4">What happened</th>
                <th scope="col" className="py-2 pr-4">Account</th>
                <th scope="col" className="py-2 pr-4">Sent (UTC)</th>
                <th scope="col" className="py-2">Remove</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id} className="border-line border-b align-top">
                  <td className="py-2 pr-4">
                    <Link href={`/admin/claim-outcomes?offer=${encodeURIComponent(report.slug)}`} className="underline">
                      {report.name}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{CLAIM_OUTCOME_LABELS[report.outcome]}</td>
                  <td className="py-2 pr-4 font-mono text-xs">{report.account}</td>
                  <td className="py-2 pr-4">{dateTime.format(report.reportedAt)}</td>
                  <td className="py-2">
                    <div className="flex flex-col items-start gap-1">
                      <form action={removeReports.bind(null, report.id, "one")}>
                        <button type="submit" className="text-destructive underline">
                          This report
                        </button>
                      </form>
                      <form action={removeReports.bind(null, report.id, "account")}>
                        <button type="submit" className="text-destructive underline">
                          All from {report.account}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
