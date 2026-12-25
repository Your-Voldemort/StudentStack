import { isPastDeadline } from "@/lib/deadlines";
import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { urlMatchKey } from "@/lib/submissions";
import { classifyMatch } from "./classify-match";
import type { CandidateFields } from "./types";

type Entries = Record<string, CandidateFields>;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Change = { kind: "added" | "changed" | "removed"; id: string; entry: CandidateFields };

export function diffEntries(previous: Entries | null, next: Entries): Change[] {
  const changes: Change[] = [];
  for (const [id, entry] of Object.entries(next)) {
    if (!previous?.[id]) {
      changes.push({ kind: "added", id, entry });
    } else if (!isDeepStrictEqual(JSON.parse(JSON.stringify(previous[id])), JSON.parse(JSON.stringify(entry)))) {
      // Postgres JSONB does not preserve key order and stores dates as strings.
      changes.push({ kind: "changed", id, entry });
    }
  }
  for (const [id, entry] of Object.entries(previous ?? {})) {
    if (!Object.hasOwn(next, id)) changes.push({ kind: "removed", id, entry });
  }
  return changes;
}

const withdrawn = '{"withdrawn":true}';

export async function queueGithubChanges(tx: Transaction, sourceName: string, previous: Entries | null, next: Entries) {
  const changes = diffEntries(previous, next);
  if (!changes.length) return 0;

  const candidates = schema.ingestionCandidates;
  const resources = schema.resources;
  const listed = await tx.select({ id: resources.id, name: resources.name, url: resources.url })
    .from(resources).where(eq(resources.approved, true));
  const history = await tx.select({
    id: candidates.id, key: candidates.externalId, source: candidates.sourceName,
    status: candidates.status, url: candidates.url, withdrawn: sql<boolean>`${candidates.rawPayload} = ${withdrawn}`,
  }).from(candidates).where(or(eq(candidates.sourceName, sourceName), eq(candidates.status, "pending")))
    .orderBy(desc(candidates.id));
  const seen = new Map<string, (typeof history)[number]>();
  const pendingUrls = new Set<string>();
  for (const row of history) {
    if (row.source === sourceName && row.key && !seen.has(row.key)) seen.set(row.key, row);
    if (row.status === "pending" && row.url) pendingUrls.add(urlMatchKey(row.url));
  }

  let queued = 0;
  for (const { kind, id, entry } of changes) {
    const prior = seen.get(id);
    const pending = prior?.status === "pending" ? prior : null;
    const match = classifyMatch(entry, listed);
    const matched = match.kind === "duplicate";
    const deadline = entry.deadline ? new Date(entry.deadline) : null;
    const expired = deadline !== null && isPastDeadline({ deadline: deadline.getTime() });
    // A withdrawn, unpublished proposal should no longer be approvable.
    // Only an exact published match warrants a closure review.
    if (!matched && (kind === "removed" || expired)) {
      if (pending) {
        await tx.update(candidates).set({ status: "rejected", reviewedAt: new Date(), rawPayload: withdrawn })
          .where(and(eq(candidates.id, pending.id), eq(candidates.status, "pending")));
      }
      continue;
    }
    if (previous === null && prior && !pending) continue; // preserve legacy review decisions on cutover
    if (!matched && prior?.status === "rejected" && !prior.withdrawn) continue;
    // An existing resource on the first import is just a duplicate. Once a
    // removal has been reviewed, its reappearance deserves a fresh proposal.
    if (matched && kind === "added" && (!previous || !prior)) continue;
    if (!pending && !matched && entry.url && pendingUrls.has(urlMatchKey(entry.url))) continue;

    const fields = {
      sourceName, externalId: id, name: entry.name, url: entry.url ?? null,
      description: kind === "removed"
        ? `Removed from the upstream list. Verify whether the published opportunity is still available.`
        : entry.description,
      tagline: entry.tagline ?? null, tags: entry.tags ?? [], categorySlug: entry.categorySlug ?? null,
      region: entry.region ?? null, kind: entry.kind ?? null, costType: entry.costType ?? null,
      provider: entry.provider ?? null, amount: entry.amount ?? null, deadline,
      opensAt: entry.opensAt ? new Date(entry.opensAt) : null,
      matchType: match.kind === "new" ? "new" as const : "possible_duplicate" as const,
      matchedResourceId: match.kind === "new" ? null : match.matchedResourceId,
      rawPayload: JSON.stringify({ change: kind, entry }),
    };
    if (pending) {
      await tx.update(candidates).set(fields).where(and(eq(candidates.id, pending.id), eq(candidates.status, "pending")));
    } else {
      await tx.insert(candidates).values(fields);
    }
    if (entry.url) pendingUrls.add(urlMatchKey(entry.url));
    queued++;
  }
  return queued;
}
