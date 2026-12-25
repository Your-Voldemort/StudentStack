import "server-only";
import { createHash } from "node:crypto";
import { and, count, desc, eq, gte, lt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  CLAIM_WINDOW_DAYS,
  MAX_REPORTS_PER_DAY,
  summarizeClaims,
  type ClaimOutcome,
  type ClaimSummary,
} from "@/lib/claim-outcomes";

const outcomes = schema.claimOutcomes;
const resources = schema.resources;
const DAY_MS = 86_400_000;

function windowStart(now: Date): Date {
  return new Date(now.getTime() - CLAIM_WINDOW_DAYS * DAY_MS);
}

export async function getClaimSummary(resourceId: number, now = new Date()): Promise<ClaimSummary | null> {
  if (!process.env.POSTGRES_URL) return null;
  try {
    const rows = await db
      .select({ outcome: outcomes.outcome, count: count() })
      .from(outcomes)
      .where(and(eq(outcomes.resourceId, resourceId), gte(outcomes.reportedAt, windowStart(now))))
      .groupBy(outcomes.outcome);
    return summarizeClaims(rows.map((row) => ({ ...row, count: Number(row.count) })));
  } catch (error) {
    console.warn("[claim-outcomes] summary failed:", error instanceof Error ? error.name : "unknown error");
    return null;
  }
}

export async function getOwnClaimReport(userId: string, resourceId: number, now = new Date()): Promise<ClaimOutcome | null> {
  const [row] = await db
    .select({ outcome: outcomes.outcome })
    .from(outcomes)
    .where(
      and(eq(outcomes.userId, userId), eq(outcomes.resourceId, resourceId), gte(outcomes.reportedAt, windowStart(now))),
    )
    .limit(1);
  return row?.outcome ?? null;
}

/** False when the account has already reported on too many other offers today. */
export async function saveClaimReport(
  userId: string,
  resourceId: number,
  outcome: ClaimOutcome,
  now = new Date(),
): Promise<boolean> {
  const [recent] = await db
    .select({ count: count() })
    .from(outcomes)
    .where(
      and(
        eq(outcomes.userId, userId),
        ne(outcomes.resourceId, resourceId),
        gte(outcomes.reportedAt, new Date(now.getTime() - DAY_MS)),
      ),
    );
  if (Number(recent?.count ?? 0) >= MAX_REPORTS_PER_DAY) return false;
  // One row per student and offer, so sending it again only replaces the answer.
  await db
    .insert(outcomes)
    .values({ userId, resourceId, outcome, reportedAt: now })
    .onConflictDoUpdate({
      target: [outcomes.resourceId, outcomes.userId],
      set: { outcome, reportedAt: now },
    });
  return true;
}

export async function deleteClaimReport(userId: string, resourceId: number): Promise<void> {
  await db.delete(outcomes).where(and(eq(outcomes.userId, userId), eq(outcomes.resourceId, resourceId)));
}

/** Retention: reports that no longer count are deleted by the weekly cron. */
export async function deleteOldClaimReports(now = new Date()): Promise<number> {
  const rows = await db
    .delete(outcomes)
    .where(lt(outcomes.reportedAt, windowStart(now)))
    .returning({ id: outcomes.id });
  return rows.length;
}

// Lets a moderator see that reports share an account without seeing whose it is.
function accountLabel(userId: string): string {
  return createHash("sha256").update(`claim-outcome:${userId}`).digest("hex").slice(0, 8);
}

export async function getClaimReportsForAdmin(slug?: string) {
  const rows = await db
    .select({
      id: outcomes.id,
      outcome: outcomes.outcome,
      reportedAt: outcomes.reportedAt,
      userId: outcomes.userId,
      slug: resources.slug,
      name: resources.name,
    })
    .from(outcomes)
    .innerJoin(resources, eq(outcomes.resourceId, resources.id))
    .where(slug ? eq(resources.slug, slug) : undefined)
    .orderBy(desc(outcomes.reportedAt))
    .limit(100);
  return rows.map(({ userId, ...row }) => ({ ...row, account: accountLabel(userId) }));
}

export type AdminClaimReport = Awaited<ReturnType<typeof getClaimReportsForAdmin>>[number];

/** Removes one report, or every report from the account that sent it. The offer is never touched. */
export async function removeClaimReports(id: number, scope: "one" | "account"): Promise<number> {
  const [report] = await db.select({ userId: outcomes.userId }).from(outcomes).where(eq(outcomes.id, id)).limit(1);
  if (!report) return 0;
  const rows = await db
    .delete(outcomes)
    .where(scope === "account" ? eq(outcomes.userId, report.userId) : eq(outcomes.id, id))
    .returning({ id: outcomes.id });
  return rows.length;
}
