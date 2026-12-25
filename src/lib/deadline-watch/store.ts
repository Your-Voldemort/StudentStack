import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { FetchProblem } from "./fetch-page";
import { statementKey, type StatementProblem } from "./statement";
import type { WatchedDeadline } from "./watchlist";

const sources = schema.deadlineWatchSources;
const observations = schema.deadlineObservations;
const resources = schema.resources;

export type WatchProblem = FetchProblem | StatementProblem;
export type WatchOutcome = "baseline" | "unchanged" | "changed" | "inconclusive" | "superseded";
export type WatchReading =
  | { ok: true; text: string; date: string; statesTime: boolean }
  | { ok: false; reason: WatchProblem; httpStatus?: number; text?: string };

/**
 * Saves one check. The observation and the new baseline are written together, so
 * a crash leaves the old baseline and the next run finds the change again. The
 * row lock makes overlapping runs take turns; `fetchedAt` stops a slow run from
 * putting an older page back over a newer one.
 */
export async function recordReading(entry: WatchedDeadline, reading: WatchReading, fetchedAt: Date): Promise<WatchOutcome> {
  return db.transaction(async (tx) => {
    await tx.insert(sources).values({ slug: entry.slug, url: entry.url }).onConflictDoNothing();
    const [state] = await tx.select().from(sources).where(eq(sources.slug, entry.slug)).for("update");
    if (state.lastCheckedAt && state.lastCheckedAt > fetchedAt) return "superseded";

    const save = (fields: Partial<typeof sources.$inferInsert>) =>
      tx.update(sources).set({ lastCheckedAt: fetchedAt, ...fields }).where(eq(sources.slug, entry.slug));

    if (!reading.ok) {
      // Never touches the baseline: an error page must not replace good text.
      const status = reading.httpStatus ? ` ${reading.httpStatus}` : "";
      await save({ lastOutcome: "inconclusive", lastProblem: `${reading.reason}${status}`, lastProblemText: reading.text ?? null });
      return "inconclusive";
    }

    const checked = { lastProblem: null, lastProblemText: null, lastSuccessAt: fetchedAt };
    // A new address is a new source, so its first text is a baseline too.
    if (state.baselineText === null || state.url !== entry.url) {
      await save({ ...checked, lastOutcome: "baseline", url: entry.url, baselineText: reading.text, baselineAt: fetchedAt });
      return "baseline";
    }
    if (statementKey(state.baselineText) === statementKey(reading.text)) {
      await save({ ...checked, lastOutcome: "unchanged" });
      return "unchanged";
    }
    const [resource] = await tx.select({ id: resources.id }).from(resources).where(eq(resources.slug, entry.slug)).limit(1);
    await tx
      .insert(observations)
      .values({
        slug: entry.slug,
        resourceId: resource?.id ?? null,
        url: entry.url,
        previousText: state.baselineText,
        currentText: reading.text,
        parsedDate: reading.date,
        statesTime: reading.statesTime,
        observedAt: fetchedAt,
      })
      // A page that flips back and forth can't queue the same text twice.
      .onConflictDoNothing();
    await save({ ...checked, lastOutcome: "changed", baselineText: reading.text, baselineAt: fetchedAt });
    return "changed";
  });
}

export async function getWatchStates() {
  return db.select().from(sources);
}

const observationColumns = {
  id: observations.id,
  slug: observations.slug,
  resourceId: observations.resourceId,
  url: observations.url,
  previousText: observations.previousText,
  currentText: observations.currentText,
  parsedDate: observations.parsedDate,
  statesTime: observations.statesTime,
  observedAt: observations.observedAt,
  status: observations.status,
  reviewedBy: observations.reviewedBy,
  reviewedAt: observations.reviewedAt,
  resourceName: resources.name,
  deadline: resources.deadline,
  deadlineDetails: resources.deadlineDetails,
};

export async function getObservations(status: "pending" | "closed") {
  return db
    .select(observationColumns)
    .from(observations)
    .leftJoin(resources, eq(observations.resourceId, resources.id))
    .where(status === "pending" ? eq(observations.status, "pending") : gt(observations.reviewedAt, sql`now() - interval '180 days'`))
    .orderBy(desc(observations.observedAt))
    .limit(50);
}

export type DeadlineObservation = Awaited<ReturnType<typeof getObservations>>[number];

export async function countPendingObservations(): Promise<number> {
  if (!process.env.POSTGRES_URL) return 0;
  const [row] = await db.select({ count: count() }).from(observations).where(eq(observations.status, "pending"));
  return Number(row?.count ?? 0);
}

/** Closes a pending observation. Touches nothing else: no listing, date or feed. */
export async function closeObservation(id: number, status: "reviewed" | "dismissed", admin: string): Promise<boolean> {
  const rows = await db
    .update(observations)
    .set({ status, reviewedBy: admin, reviewedAt: new Date() })
    .where(and(eq(observations.id, id), eq(observations.status, "pending")))
    .returning({ id: observations.id });
  return rows.length > 0;
}
