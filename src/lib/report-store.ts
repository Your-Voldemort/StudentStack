import "server-only";
import { and, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { MAX_NOTES, type ReportKind, type ReportOutcome } from "@/lib/reports";

const reports = schema.resourceReports;
const resources = schema.resources;

export const REPORT_PAGE_SIZE = 50;

/**
 * Adds a report. There is at most one open row per resource and kind: repeats
 * raise its count in one statement, so a burst can't fill the admin queue.
 */
export async function recordReport(
  target: { id: number; slug: string; name: string },
  kind: ReportKind,
  note: string,
): Promise<void> {
  await db
    .insert(reports)
    .values({
      resourceId: target.id,
      resourceSlug: target.slug,
      resourceName: target.name,
      kind,
      notes: note ? [note] : [],
    })
    .onConflictDoUpdate({
      target: [reports.resourceId, reports.kind],
      targetWhere: sql`outcome is null`,
      set: {
        reportCount: sql`least(${reports.reportCount} + 1, 1000000)`,
        lastReportedAt: sql`now()`,
        notes: sql`case when jsonb_array_length(${reports.notes}) < ${sql.raw(String(MAX_NOTES))} and not ${reports.notes} @> excluded.notes then ${reports.notes} || excluded.notes else ${reports.notes} end`,
      },
    });
}

const reportColumns = {
  id: reports.id,
  kind: reports.kind,
  notes: reports.notes,
  reportCount: reports.reportCount,
  resourceId: reports.resourceId,
  resourceSlug: reports.resourceSlug,
  resourceName: reports.resourceName,
  createdAt: reports.createdAt,
  lastReportedAt: reports.lastReportedAt,
  outcome: reports.outcome,
  decisionNote: reports.decisionNote,
  reviewedBy: reports.reviewedBy,
  reviewedAt: reports.reviewedAt,
  url: resources.url,
  approved: resources.approved,
  applicationFee: resources.applicationFee,
};

/** Most-reported first, then newest. */
export async function getOpenReports() {
  return db
    .select(reportColumns)
    .from(reports)
    .leftJoin(resources, eq(reports.resourceId, resources.id))
    .where(sql`${reports.outcome} is null`)
    .orderBy(desc(reports.reportCount), desc(reports.lastReportedAt))
    .limit(REPORT_PAGE_SIZE);
}

export async function getClosedReports() {
  return db
    .select(reportColumns)
    .from(reports)
    .leftJoin(resources, eq(reports.resourceId, resources.id))
    .where(isNotNull(reports.outcome))
    .orderBy(desc(reports.reviewedAt))
    .limit(REPORT_PAGE_SIZE);
}

export type AdminReport = Awaited<ReturnType<typeof getOpenReports>>[number];

export async function countOpenReports(): Promise<number> {
  if (!process.env.POSTGRES_URL) return 0;
  const [row] = await db.select({ count: count() }).from(reports).where(sql`${reports.outcome} is null`);
  return Number(row?.count ?? 0);
}

/** The report if it is still open and nothing was added since the admin loaded the page. */
export async function getOpenReport(id: number, seen: number): Promise<{ id: number; resourceId: number | null } | null> {
  const [row] = await db
    .select({ id: reports.id, resourceId: reports.resourceId })
    .from(reports)
    .where(and(eq(reports.id, id), sql`${reports.outcome} is null`, eq(reports.reportCount, seen)))
    .limit(1);
  return row ?? null;
}

/** Records the decision. The closed row stays as the record of who decided what. */
export async function closeReport(
  id: number,
  seen: number,
  decision: { outcome: ReportOutcome; note: string | null; admin: string },
): Promise<boolean> {
  const rows = await db
    .update(reports)
    .set({
      outcome: decision.outcome,
      decisionNote: decision.note,
      reviewedBy: decision.admin,
      reviewedAt: new Date(),
    })
    .where(and(eq(reports.id, id), sql`${reports.outcome} is null`, eq(reports.reportCount, seen)))
    .returning({ id: reports.id });
  return rows.length > 0;
}

/**
 * Takes a live listing down. It uses `approved = false`, which every public
 * query already checks; `hiddenReason` keeps it out of the submission queue.
 */
export async function hideListing(resourceId: number, reason: string): Promise<boolean> {
  const rows = await db
    .update(resources)
    .set({ approved: false, hiddenReason: reason, hiddenAt: new Date(), updatedAt: new Date() })
    .where(and(eq(resources.id, resourceId), eq(resources.approved, true)))
    .returning({ id: resources.id });
  return rows.length > 0;
}

export async function restoreHiddenListing(resourceId: number): Promise<boolean> {
  const rows = await db
    .update(resources)
    .set({ approved: true, hiddenReason: null, hiddenAt: null, updatedAt: new Date() })
    .where(and(eq(resources.id, resourceId), isNotNull(resources.hiddenReason)))
    .returning({ id: resources.id });
  return rows.length > 0;
}

export async function getHiddenListings() {
  return db
    .select({
      id: resources.id,
      name: resources.name,
      hiddenReason: resources.hiddenReason,
      hiddenAt: resources.hiddenAt,
    })
    .from(resources)
    .where(isNotNull(resources.hiddenReason))
    .orderBy(desc(resources.hiddenAt));
}
