import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CandidateRow, SourceRunSummary } from "./run-ingestion";
import { urlMatchKey } from "@/lib/submissions";

export async function getExistingCandidateKeys(): Promise<Set<string>> {
  const rows = await db
    .select({
      sourceName: schema.ingestionCandidates.sourceName,
      externalId: schema.ingestionCandidates.externalId,
    })
    .from(schema.ingestionCandidates);
  return new Set(
    rows.filter((r): r is { sourceName: string; externalId: string } => Boolean(r.externalId)).map(
      (r) => `${r.sourceName}:${r.externalId}`,
    ),
  );
}

// Every candidate still waiting for review, as urlMatchKey()s (issue #40).
export async function getPendingCandidateUrlKeys(): Promise<Set<string>> {
  const rows = await db
    .select({ url: schema.ingestionCandidates.url })
    .from(schema.ingestionCandidates)
    .where(eq(schema.ingestionCandidates.status, "pending"));
  return new Set(rows.flatMap((r) => (r.url ? [urlMatchKey(r.url)] : [])));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function insertCandidates(rows: CandidateRow[], connection: typeof db | Transaction = db): Promise<void> {
  if (!rows.length) return;
  await connection.insert(schema.ingestionCandidates).values(
    rows.map((r) => ({
      sourceName: r.sourceName,
      externalId: r.externalId ?? null,
      name: r.name,
      tagline: r.tagline ?? null,
      description: r.description,
      url: r.url ?? null,
      categorySlug: r.categorySlug ?? null,
      tags: r.tags ?? [],
      region: r.region ?? null,
      costType: r.costType ?? null,
      kind: r.kind ?? null,
      deadline: r.deadline ?? null,
      opensAt: r.opensAt ?? null,
      amount: r.amount ?? null,
      provider: r.provider ?? null,
      matchType: r.matchType,
      matchedResourceId: r.matchedResourceId,
      rawPayload: r.rawPayload,
      status: "pending" as const,
    })),
  );
}

export type PendingCandidate = typeof schema.ingestionCandidates.$inferSelect;

const candidateCardFields = {
  id: schema.ingestionCandidates.id,
  sourceName: schema.ingestionCandidates.sourceName,
  name: schema.ingestionCandidates.name,
  tagline: schema.ingestionCandidates.tagline,
  description: schema.ingestionCandidates.description,
  url: schema.ingestionCandidates.url,
  categorySlug: schema.ingestionCandidates.categorySlug,
  region: schema.ingestionCandidates.region,
  costType: schema.ingestionCandidates.costType,
  kind: schema.ingestionCandidates.kind,
  deadline: schema.ingestionCandidates.deadline,
  opensAt: schema.ingestionCandidates.opensAt,
  amount: schema.ingestionCandidates.amount,
  provider: schema.ingestionCandidates.provider,
  matchedResourceId: schema.ingestionCandidates.matchedResourceId,
};

export type CandidateCard = Pick<PendingCandidate, keyof typeof candidateCardFields>;

export async function getPendingCandidateCounts(): Promise<{
  sourceName: string;
  matchType: PendingCandidate["matchType"];
  count: number;
}[] | null> {
  if (!process.env.POSTGRES_URL) return null;
  try {
    const rows = await db.select({
      sourceName: schema.ingestionCandidates.sourceName,
      matchType: schema.ingestionCandidates.matchType,
      count: sql<number>`count(*)`,
    }).from(schema.ingestionCandidates)
      .where(eq(schema.ingestionCandidates.status, "pending"))
      .groupBy(schema.ingestionCandidates.sourceName, schema.ingestionCandidates.matchType);
    return rows.map((row) => ({ ...row, count: Number(row.count) }));
  } catch (error) {
    console.warn("[StudentStack DB] getPendingCandidateCounts query failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function getPendingCandidateCards(
  matchType: PendingCandidate["matchType"],
  source?: string,
): Promise<CandidateCard[] | null> {
  if (!process.env.POSTGRES_URL) return null;
  try {
    return await db.select(candidateCardFields).from(schema.ingestionCandidates)
      .where(and(
        eq(schema.ingestionCandidates.status, "pending"),
        eq(schema.ingestionCandidates.matchType, matchType),
        source ? eq(schema.ingestionCandidates.sourceName, source) : undefined,
      ))
      .orderBy(schema.ingestionCandidates.id)
      .limit(50);
  } catch (error) {
    console.warn("[StudentStack DB] getPendingCandidateCards query failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function getPendingCandidates(): Promise<{
  fresh: PendingCandidate[];
  possibleDuplicates: PendingCandidate[];
}> {
  if (!process.env.POSTGRES_URL) return { fresh: [], possibleDuplicates: [] };
  try {
    const rows = await db
      .select()
      .from(schema.ingestionCandidates)
      .where(eq(schema.ingestionCandidates.status, "pending"));
    return {
      fresh: rows.filter((r) => r.matchType === "new"),
      possibleDuplicates: rows.filter((r) => r.matchType === "possible_duplicate"),
    };
  } catch (error) {
    console.warn("[StudentStack DB] getPendingCandidates query failed:", error instanceof Error ? error.message : error);
    return { fresh: [], possibleDuplicates: [] };
  }
}

export async function getPendingCandidatesCount(): Promise<number> {
  if (!process.env.POSTGRES_URL) return 0;
  try {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.ingestionCandidates)
      .where(eq(schema.ingestionCandidates.status, "pending"));
    return Number(row?.count ?? 0);
  } catch {
    return 0;
  }
}

export async function getCandidateById(id: number): Promise<PendingCandidate | undefined> {
  const [row] = await db.select().from(schema.ingestionCandidates).where(eq(schema.ingestionCandidates.id, id));
  return row;
}

export async function markCandidateReviewed(id: number, status: "approved" | "rejected"): Promise<void> {
  await db
    .update(schema.ingestionCandidates)
    .set({ status, reviewedAt: new Date() })
    .where(eq(schema.ingestionCandidates.id, id));
}

// Source state (issues #83, #40): fingerprints for change detection and
// the last run's outcome for source health.
export type SourceState = typeof schema.ingestionSources.$inferSelect;

export async function getSourceStates(): Promise<SourceState[]> {
  if (!process.env.POSTGRES_URL) return [];
  try {
    return await db.select().from(schema.ingestionSources);
  } catch (error) {
    console.warn("[StudentStack DB] getSourceStates query failed:", error instanceof Error ? error.message : error);
    return [];
  }
}

export async function saveSourceRuns(summary: SourceRunSummary[], now = new Date(), connection: typeof db | Transaction = db): Promise<void> {
  for (const run of summary) {
    const status = run.error ? "error" : run.unchanged ? "unchanged" : "ok";
    const fields = {
      lastRunAt: now,
      lastStatus: status as SourceState["lastStatus"],
      lastError: run.error ?? null,
      lastFetched: run.fetched,
      lastQueued: run.queued,
      // Keep the old fingerprint when a run fails, so the next run retries.
      ...(run.error ? {} : { lastVersion: run.version ?? null, lastSuccessAt: now }),
    };
    await connection
      .insert(schema.ingestionSources)
      .values({ name: run.sourceName, ...fields })
      .onConflictDoUpdate({ target: schema.ingestionSources.name, set: fields });
  }
}

// Coordinate the old twice-weekly cron with the Actions worker during rollout.
// Network I/O stays outside the lock; queued rows and the ownership checkpoint commit together.
export async function lockIngestionSource(tx: Transaction, name: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${name}, 0))`);
}

export async function saveCronIngestion(rows: CandidateRow[], runs: SourceRunSummary[]) {
  return db.transaction(async (tx) => {
    const transferred = new Set<string>();
    for (const run of runs.filter((r) => r.sourceName.startsWith("github:"))) {
      await lockIngestionSource(tx, run.sourceName);
      const [state] = await tx.select({ version: schema.ingestionSources.lastVersion })
        .from(schema.ingestionSources).where(eq(schema.ingestionSources.name, run.sourceName));
      if (state?.version?.startsWith("actions:")) transferred.add(run.sourceName);
    }
    const saved = rows.filter((r) => !transferred.has(r.sourceName));
    const sources = runs.filter((r) => !transferred.has(r.sourceName));
    await insertCandidates(saved, tx);
    await saveSourceRuns(sources, new Date(), tx);
    return { sources, queued: saved.length };
  });
}

export async function rejectPendingFromSource(sourceName: string): Promise<number> {
  const rows = await db
    .update(schema.ingestionCandidates)
    .set({ status: "rejected", reviewedAt: new Date() })
    .where(and(eq(schema.ingestionCandidates.sourceName, sourceName), eq(schema.ingestionCandidates.status, "pending")))
    .returning({ id: schema.ingestionCandidates.id });
  return rows.length;
}
