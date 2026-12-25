import Link from "next/link";
import { verifyAdmin } from "@/lib/admin/auth";
import { getObservations, getWatchStates, type DeadlineObservation, type WatchProblem } from "@/lib/deadline-watch/store";
import { WATCHED_DEADLINES } from "@/lib/deadline-watch/watchlist";
import { formatDeadline } from "@/lib/deadlines";
import { FLAGSHIP_OPPORTUNITIES } from "@/lib/flagship-opportunities";
import { formatCalendarDate } from "@/lib/time-zones";
import { reviewObservation } from "./actions";

export const dynamic = "force-dynamic";

const PROBLEMS: Record<WatchProblem, string> = {
  blocked: "The site showed a bot check instead of the page.",
  login_wall: "The page asks for a sign-in.",
  no_statement: "The label we look for is no longer on the page.",
  several_statements: "The label appears more than once with different text.",
  no_date: "No complete date after the label.",
  several_dates: "More than one date after the label.",
  unclear_date: "The date is written in numbers, so the day and month are unclear.",
  http_status: "The site returned an error",
  redirected_away: "The page now redirects to another site.",
  too_many_redirects: "The page redirects too many times.",
  refused_address: "The address is not a public website.",
  not_html: "The page is not a web page any more.",
  too_large: "The page is too large to read.",
  timeout: "The site took too long to answer.",
  network_error: "The site could not be reached.",
};

function problemText(stored: string): string {
  const [reason, status] = stored.split(" ");
  const text = PROBLEMS[reason as WatchProblem] ?? "Unknown problem.";
  return status ? `${text} (HTTP ${status}).` : text;
}

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const at = (date: Date) => `${dateTime.format(date)} UTC`;

const watched = new Map(WATCHED_DEADLINES.map((entry) => [entry.slug, entry]));
const curated = new Set(FLAGSHIP_OPPORTUNITIES.map((entry) => entry.slug));

const DONE: Record<string, string> = {
  reviewed: "Marked as reviewed. No listing was changed.",
  dismissed: "Dismissed. No listing was changed.",
};

function Evidence({ item }: { item: DeadlineObservation }) {
  return (
    <>
      <h3 className="font-medium">{item.resourceName ?? watched.get(item.slug)?.name ?? item.slug}</h3>
      <p className="text-muted-foreground text-xs">Seen on {at(item.observedAt)}</p>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">Before</dt>
          <dd className="border-line mt-1 border-l-2 pl-3 [overflow-wrap:anywhere]">{item.previousText}</dd>
        </div>
        <div>
          <dt className="font-medium">Now</dt>
          <dd className="border-line mt-1 border-l-2 pl-3 [overflow-wrap:anywhere]">{item.currentText}</dd>
        </div>
      </dl>
    </>
  );
}

// Possible deadline changes on official pages (issue #143). Page text is shown
// as evidence only; nothing here changes a listing.
export default async function DeadlineWatchPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  await verifyAdmin();
  const { done, error } = await searchParams;
  const [pending, closed, states] = await Promise.all([getObservations("pending"), getObservations("closed"), getWatchStates()]);
  const stateBySlug = new Map(states.map((state) => [state.slug, state]));

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Deadline watch</h1>
      <p className="text-muted-foreground mb-6 max-w-2xl text-sm">
        The wording changed on these official pages. Open the page and check it yourself before you change a date.
        Reviewing an item here never edits a listing.
      </p>
      {done && DONE[done] ? (
        <p role="status" className="border-line mb-6 border px-4 py-3 text-sm">
          {DONE[done]}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive mb-6 text-sm">
          Nothing changed. That item was already closed.
        </p>
      ) : null}

      <section aria-labelledby="to-review" className="mb-10">
        <h2 id="to-review" className="mb-3 text-lg font-bold">
          To review ({pending.length})
        </h2>
        {pending.length === 0 ? <p className="text-sm">No changes waiting.</p> : null}
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {pending.map((item) => (
            <li key={item.id} className="py-4">
              <Evidence item={item} />
              <p className="mt-3 text-sm">
                Date in the new text: <strong>{formatCalendarDate(item.parsedDate)}</strong>
                {item.statesTime ? ". It also gives a time: copy it with its time zone from the page." : ", with no time."}
                <br />
                Our listing says:{" "}
                <strong>
                  {item.deadline
                    ? formatDeadline({ deadline: item.deadline.getTime(), deadlineDetails: item.deadlineDetails })
                    : "no deadline"}
                </strong>
              </p>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <li>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline">
                    Official page
                  </a>
                </li>
                <li>
                  {item.resourceId ? (
                    <Link href={`/admin/resources/${item.resourceId}`} className="underline">
                      Edit listing
                    </Link>
                  ) : (
                    `No listing uses the slug ${item.slug}`
                  )}
                </li>
              </ul>
              {curated.has(item.slug) ? (
                <p className="mt-2 text-sm">
                  This is a curated program. If the date is right, also update <code>deadline</code> and{" "}
                  <code>verifiedOn</code> in <code>src/lib/flagship-opportunities.ts</code>, or the next seed can bring the
                  old date back.
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                <form action={reviewObservation.bind(null, item.id, "reviewed")}>
                  <button type="submit" className="bg-orange rounded-md px-3 py-1 font-medium">
                    Mark as reviewed
                  </button>
                </form>
                <form action={reviewObservation.bind(null, item.id, "dismissed")}>
                  <button type="submit" className="underline">
                    Dismiss
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="watched-pages" className="mb-10">
        <h2 id="watched-pages" className="mb-3 text-lg font-bold">
          Watched pages ({WATCHED_DEADLINES.length})
        </h2>
        <ul className="border-line divide-line divide-y border-y text-sm">
          {WATCHED_DEADLINES.map((entry) => {
            const state = stateBySlug.get(entry.slug);
            return (
              <li key={entry.slug} className="py-3 [overflow-wrap:anywhere]">
                <a href={entry.url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
                  {entry.name}
                </a>
                <p>
                  {!state?.lastCheckedAt ? (
                    "Not checked yet."
                  ) : state.lastProblem ? (
                    <>
                      <strong>Inconclusive:</strong> {problemText(state.lastProblem)}
                      {state.lastProblemText ? ` It says: ${state.lastProblemText}` : ""}
                    </>
                  ) : (
                    "Read successfully."
                  )}
                </p>
                {state?.baselineText ? <p>Last good text: {state.baselineText}</p> : null}
                {state?.lastCheckedAt ? (
                  <p className="text-muted-foreground text-xs">
                    Checked {at(state.lastCheckedAt)}. Last read successfully:{" "}
                    {state.lastSuccessAt ? at(state.lastSuccessAt) : "never"}.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="closed-changes">
        <h2 id="closed-changes" className="mb-3 text-lg font-bold">
          Recently closed
        </h2>
        {closed.length === 0 ? <p className="text-sm">Nothing closed yet.</p> : null}
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {closed.map((item) => (
            <li key={item.id} className="py-4">
              <Evidence item={item} />
              <p className="mt-2 text-sm">
                {item.status === "reviewed" ? "Reviewed" : "Dismissed"} by {item.reviewedBy}
                {item.reviewedAt ? ` on ${at(item.reviewedAt)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
