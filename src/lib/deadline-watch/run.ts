import { runWithConcurrency } from "@/lib/link-health";
import { fetchOfficialPage } from "./fetch-page";
import { readStatement } from "./statement";
import { recordReading, type WatchOutcome } from "./store";
import { WATCHED_DEADLINES, type WatchedDeadline } from "./watchlist";

export type WatchSummary = Record<WatchOutcome | "failed", number>;

const CONCURRENCY = 3;

/**
 * Compares each watched page with its last good text (issue #143) and queues a
 * change for an admin. It never edits a listing, a date, a status or a feed.
 */
export async function runDeadlineWatch(watchlist: readonly WatchedDeadline[] = WATCHED_DEADLINES): Promise<WatchSummary> {
  const summary: WatchSummary = { baseline: 0, unchanged: 0, changed: 0, inconclusive: 0, superseded: 0, failed: 0 };
  await runWithConcurrency([...watchlist], CONCURRENCY, async (entry) => {
    try {
      const fetchedAt = new Date();
      const page = await fetchOfficialPage(entry.url);
      const reading = page.ok ? readStatement(page.html, entry.label) : page;
      const outcome = await recordReading(entry, reading, fetchedAt);
      summary[outcome]++;
      if (!reading.ok) console.warn(`deadline-watch: ${entry.slug} inconclusive (${reading.reason}).`);
    } catch (error) {
      // Nothing was saved, so the next run compares with the same baseline.
      summary.failed++;
      console.error(`deadline-watch: ${entry.slug} failed:`, error instanceof Error ? error.name : "unknown error");
    }
  });
  console.log("deadline-watch run:", summary);
  return summary;
}
