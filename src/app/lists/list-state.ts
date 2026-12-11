import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

const snapshots = schema.githubListSnapshots;
const sources = schema.ingestionSources;

export type ListSnapshot = Pick<
  typeof snapshots.$inferSelect,
  "name" | "sha" | "sourceUpdatedAt" | "lastCheckedAt" | "listingCount"
>;

export async function getListState(names: string[]) {
  if (!process.env.POSTGRES_URL) return { snapshots: null, failedNames: new Set<string>() };

  // A health-query failure must not hide successful snapshots. Select only
  // public fields: entries can be large and upstream errors can be sensitive.
  const [saved, failed] = await Promise.allSettled([
    db.select({
      name: snapshots.name,
      sha: snapshots.sha,
      sourceUpdatedAt: snapshots.sourceUpdatedAt,
      lastCheckedAt: snapshots.lastCheckedAt,
      listingCount: snapshots.listingCount,
    }).from(snapshots).where(inArray(snapshots.name, names)),
    db.select({ name: sources.name }).from(sources)
      .where(and(inArray(sources.name, names), eq(sources.lastStatus, "error"))),
  ]);
  return {
    snapshots: saved.status === "fulfilled" ? new Map(saved.value.map((row) => [row.name, row])) : null,
    failedNames: new Set(failed.status === "fulfilled" ? failed.value.map((row) => row.name) : []),
  };
}
