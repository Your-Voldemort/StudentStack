import { eq, inArray } from "drizzle-orm";
import { db, schema } from "../src/db";
import { trackerFiles } from "../src/lib/github-trackers";
import { queueGithubChanges } from "../src/lib/ingestion/github-review";
import { isDue, readGithubFile, type GithubFile, type FileVersion } from "../src/lib/ingestion/github-sync";
import { lockIngestionSource, saveSourceRuns } from "../src/lib/ingestion/queries";
import { reviewFiles } from "../src/lib/ingestion/sources/github";

const snapshots = schema.githubListSnapshots;
const sources: GithubFile[] = [
  ...trackerFiles,
  ...reviewFiles.map((file) => ({ ...file, intervalMinutes: 24 * 60 })),
];

async function syncFile(file: GithubFile, previous?: FileVersion) {
  const checkedAt = new Date();
  const result = await readGithubFile(file, previous);
  return db.transaction(async (tx) => {
    await lockIngestionSource(tx, file.name);
    const [current] = await tx.select({ sha: snapshots.sha, lastCheckedAt: snapshots.lastCheckedAt })
      .from(snapshots).where(eq(snapshots.name, file.name));
    if (current?.sha !== previous?.sha || (current && current.lastCheckedAt >= checkedAt)) return "already synced";

    let queued = 0;
    let fetched = 0;
    if (result.changed) {
      if (result.entries) {
        const [baseline] = await tx.select({ entries: snapshots.entries }).from(snapshots).where(eq(snapshots.name, file.name));
        fetched = Object.keys(result.entries).length;
        // A renamed column can turn a whole table into apparent removals.
        if (baseline?.entries && fetched < Object.keys(baseline.entries).length / 2) {
          throw new Error("Opportunity count dropped by over half; inspect the parser and upstream file");
        }
        queued = await queueGithubChanges(tx, file.name, baseline?.entries ?? null, result.entries);
      }
      const fields = {
        etag: result.etag, sha: result.sha, sourceUpdatedAt: result.sourceUpdatedAt,
        listingCount: result.listingCount, entries: result.entries, lastCheckedAt: checkedAt,
      };
      await tx.insert(snapshots).values({ name: file.name, ...fields })
        .onConflictDoUpdate({ target: snapshots.name, set: fields });
    } else {
      await tx.update(snapshots).set({ etag: result.etag, lastCheckedAt: checkedAt }).where(eq(snapshots.name, file.name));
    }
    await saveSourceRuns([{
      sourceName: file.name, version: `actions:${result.sha}`,
      unchanged: !result.changed, fetched, queued, expired: 0, mappingErrors: 0, duplicates: 0,
    }], checkedAt, tx);
    return result.changed ? `updated (${queued} queued)` : "unchanged";
  });
}

async function main() {
  if (!process.env.POSTGRES_URL) throw new Error("Missing GitHub sync database credential");
  const metadata = await db.select({
    name: snapshots.name, etag: snapshots.etag, sha: snapshots.sha, lastCheckedAt: snapshots.lastCheckedAt,
  }).from(snapshots).where(inArray(snapshots.name, sources.map((source) => source.name)));
  const versions = new Map(metadata.map((row) => [row.name, row]));
  for (const file of sources) {
    const previous = versions.get(file.name);
    if (!isDue(file.intervalMinutes, previous?.lastCheckedAt, new Date())) continue;
    try {
      console.log(`${file.name}: ${await syncFile(file, previous)}`);
    } catch (error) {
      // Drizzle errors can contain bound parameters, including an entire snapshot.
      const message = error instanceof Error ? error.message.split("\n")[0].slice(0, 200) : "Sync failed";
      console.error(`${file.name}: ${message}`);
      process.exitCode = 1;
      await saveSourceRuns([{
        sourceName: file.name, error: message, fetched: 0, queued: 0, duplicates: 0, expired: 0, mappingErrors: 0,
      }]);
    }
  }
}

main().catch((error: Error) => {
  console.error(`GitHub sync failed: ${error.message.split("\n")[0].slice(0, 200)}`);
  process.exitCode = 1;
}).finally(() => db.$client.end());
