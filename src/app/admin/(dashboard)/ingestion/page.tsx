import Link from "next/link";
import { getPendingCandidateCards, getPendingCandidateCounts, getSourceStates, type CandidateCard as CandidateCardData } from "@/lib/ingestion/queries";
import { sourceNames } from "@/lib/ingestion/sources";
import { sourceHealth, type SourceHealth } from "@/lib/ingestion/source-health";
import { getCategories, getResourcesByIds, type Category, type Resource } from "@/lib/resources";
import { approveCandidate, rejectAllFromSource, rejectCandidate } from "./actions";

const PAGE_LIMIT = 50;
const COST_TYPES = ["free", "discount", "stipend", "scholarship", "credits", "trial"] as const;

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const HEALTH_LABEL: Record<SourceHealth["health"], string> = {
  healthy: "Healthy",
  failing: "Failing",
  stale: "Stale",
  never_run: "Not run yet",
};

const HEALTH_CLASS: Record<SourceHealth["health"], string> = {
  healthy: "text-emerald-700 dark:text-emerald-400",
  failing: "text-destructive font-medium",
  stale: "text-amber-700 dark:text-amber-400",
  never_run: "text-muted-foreground",
};

const HEALTH_PRIORITY: Record<SourceHealth["health"], number> = {
  failing: 0,
  stale: 1,
  healthy: 2,
  never_run: 3,
};

function buildIngestionHref(params: { source?: string; tab?: "new" | "duplicates" }): string {
  const search = new URLSearchParams();
  if (params.source) search.set("source", params.source);
  if (params.tab) search.set("tab", params.tab);
  const qs = search.toString();
  return qs ? `/admin/ingestion?${qs}` : "/admin/ingestion";
}

export default async function IngestionReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; tab?: string }>;
}) {
  const { source, tab } = await searchParams;
  const [counts, states, categories] = await Promise.all([
    getPendingCandidateCounts(),
    getSourceStates(),
    getCategories(),
  ]);
  if (counts === null) return <p role="alert">Unable to load the ingestion review queue. Please try again.</p>;
  const health = sourceHealth(sourceNames(), states);

  const pendingBySource = new Map<string, number>();
  let allFresh = 0;
  let allDuplicates = 0;
  let fresh = 0;
  let possibleDuplicates = 0;
  for (const c of counts) {
    if (c.matchType !== "new" && c.matchType !== "possible_duplicate") continue;
    pendingBySource.set(c.sourceName, (pendingBySource.get(c.sourceName) ?? 0) + c.count);
    if (c.matchType === "new") {
      allFresh += c.count;
      if (!source || c.sourceName === source) fresh += c.count;
    } else {
      allDuplicates += c.count;
      if (!source || c.sourceName === source) possibleDuplicates += c.count;
    }
  }

  const activeTab: "new" | "duplicates" =
    tab === "duplicates" || (tab !== "new" && fresh === 0 && possibleDuplicates > 0)
      ? "duplicates"
      : "new";

  const candidates = await getPendingCandidateCards(activeTab === "new" ? "new" : "possible_duplicate", source);
  if (candidates === null) return <p role="alert">Unable to load the ingestion review queue. Please try again.</p>;
  const matched =
    activeTab === "duplicates" && candidates.length > 0
      ? await getResourcesByIds(
          candidates.flatMap((c) => (c.matchedResourceId ? [c.matchedResourceId] : [])),
        )
      : [];
  const resourceById = new Map(matched.map((r) => [r.id, r]));

  const failingCount = health.filter((s) => s.health === "failing").length;
  const staleCount = health.filter((s) => s.health === "stale").length;
  const healthyCount = health.filter((s) => s.health === "healthy").length;

  // Sort sources so failing, stale, or sources with pending items appear first.
  const sortedHealth = [...health].sort((a, b) => {
    const rankDiff = HEALTH_PRIORITY[a.health] - HEALTH_PRIORITY[b.health];
    if (rankDiff !== 0) return rankDiff;
    const pendingDiff = (pendingBySource.get(b.name) ?? 0) - (pendingBySource.get(a.name) ?? 0);
    if (pendingDiff !== 0) return pendingDiff;
    return a.name.localeCompare(b.name);
  });

  const activeSourcesWithPending = [...pendingBySource.entries()].sort((a, b) => b[1] - a[1]);
  const totalPending = allFresh + allDuplicates;
  const selectedSourcePending = source ? (pendingBySource.get(source) ?? 0) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Ingestion review</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {totalPending === 0
              ? "All caught up — no pending candidates in the queue."
              : `${allFresh} new, ${allDuplicates} possible duplicates across ${activeSourcesWithPending.length} ${activeSourcesWithPending.length === 1 ? "source" : "sources"}.`}
          </p>
        </div>
      </div>

      {/* Collapsible Source Health Drawer — auto-opens only when a source is failing */}
      <details className="border-line rounded-lg border px-4 py-3" open={failingCount > 0}>
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-medium select-none">
          <div className="flex flex-wrap items-center gap-3">
            <span>Source health ({health.length})</span>
            <span className="text-muted-foreground text-xs font-normal">
              {healthyCount} healthy
              {failingCount > 0 ? (
                <span className="text-destructive font-semibold"> · {failingCount} failing</span>
              ) : null}
              {staleCount > 0 ? (
                <span className="text-amber-700 dark:text-amber-400"> · {staleCount} stale</span>
              ) : null}
            </span>
          </div>
          <span className="text-muted-foreground text-xs">Toggle details</span>
        </summary>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr className="border-line border-b">
                <th scope="col" className="py-2 pr-3 font-medium">Source</th>
                <th scope="col" className="py-2 pr-3 font-medium">Health</th>
                <th scope="col" className="py-2 pr-3 font-medium">Last run</th>
                <th scope="col" className="py-2 pr-3 font-medium">Fetched / queued</th>
                <th scope="col" className="py-2 pr-3 font-medium">Pending</th>
                <th scope="col" className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedHealth.map((s) => {
                const pending = pendingBySource.get(s.name) ?? 0;
                return (
                  <tr key={s.name} className="border-line border-b align-top">
                    <td className="py-2 pr-3 font-mono text-xs">{s.name}</td>
                    <td className={`py-2 pr-3 ${HEALTH_CLASS[s.health]}`}>
                      {HEALTH_LABEL[s.health]}
                      {s.lastStatus === "unchanged" ? (
                        <span className="text-muted-foreground font-normal"> (unchanged)</span>
                      ) : null}
                      {s.lastError ? (
                        <p className="text-muted-foreground max-w-xs truncate text-xs font-normal" title={s.lastError}>
                          {s.lastError}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-xs">{s.lastRunAt ? dateTime.format(s.lastRunAt) : "—"}</td>
                    <td className="py-2 pr-3 text-xs">
                      {s.lastRunAt ? `${s.lastFetched} / ${s.lastQueued}` : "—"}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {pending > 0 ? (
                        <Link
                          href={buildIngestionHref({ source: s.name, tab: activeTab })}
                          className="font-medium underline"
                        >
                          {pending}
                        </Link>
                      ) : (
                        0
                      )}
                    </td>
                    <td className="py-2">
                      {pending > 0 ? (
                        <form action={rejectAllFromSource.bind(null, s.name)}>
                          <button type="submit" className="text-destructive text-xs underline">
                            Reject all {pending}
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>

      {/* Quick Source Filter Chips (only shown when there are pending items or an active filter) */}
      {(activeSourcesWithPending.length > 0 || source) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs" role="navigation" aria-label="Filter by source">
            <Link
              href={buildIngestionHref({ tab: activeTab })}
              className={`rounded-full border px-3 py-1 font-medium transition-colors ${
                !source ? "bg-foreground text-background border-transparent" : "border-line hover:bg-muted/50"
              }`}
            >
              All sources ({totalPending})
            </Link>
            {activeSourcesWithPending.map(([sourceName, count]) => {
              const isSelected = source === sourceName;
              return (
                <Link
                  key={sourceName}
                  href={buildIngestionHref({ source: isSelected ? undefined : sourceName, tab: activeTab })}
                  className={`rounded-full border px-3 py-1 font-mono transition-colors ${
                    isSelected ? "bg-foreground text-background border-transparent" : "border-line hover:bg-muted/50"
                  }`}
                >
                  {sourceName} ({count})
                </Link>
              );
            })}
            {source && !pendingBySource.has(source) && (
              <span className="border-line inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono">
                {source} (0)
                <Link href={buildIngestionHref({ tab: activeTab })} className="underline">
                  Clear
                </Link>
              </span>
            )}
          </div>

          {source && selectedSourcePending > 0 && (
            <form action={rejectAllFromSource.bind(null, source)}>
              <button type="submit" className="text-destructive text-xs font-medium underline">
                Reject all {selectedSourcePending} from {source}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Queue Tabs: New Candidates vs Duplicates & Updates */}
      <div className="border-line flex items-center gap-6 border-b text-sm">
        <Link
          href={buildIngestionHref({ source, tab: "new" })}
          aria-current={activeTab === "new" ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2.5 font-medium transition-colors ${
            activeTab === "new"
              ? "border-foreground text-foreground"
              : "text-muted-foreground hover:text-foreground border-transparent"
          }`}
        >
          New candidates ({fresh})
        </Link>
        <Link
          href={buildIngestionHref({ source, tab: "duplicates" })}
          aria-current={activeTab === "duplicates" ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2.5 font-medium transition-colors ${
            activeTab === "duplicates"
              ? "border-foreground text-foreground"
              : "text-muted-foreground hover:text-foreground border-transparent"
          }`}
        >
          Duplicates &amp; updates ({possibleDuplicates})
        </Link>
      </div>

      {/* Active Tab Content */}
      {activeTab === "new" ? (
        <section aria-label="New candidates">
          {candidates.length === 0 ? (
            <p className="text-muted-foreground py-6 text-sm">
              No new candidates waiting for review{source ? ` from ${source}` : ""}.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {candidates.map((c) => (
                <CandidateCard key={c.id} candidate={c} categories={categories} />
              ))}
            </div>
          )}
          {fresh > PAGE_LIMIT && (
            <p className="text-muted-foreground mt-3 text-sm">
              Showing {PAGE_LIMIT} of {fresh}. Approve or reject these to see more, or filter by source above.
            </p>
          )}
        </section>
      ) : (
        <section aria-label="Possible duplicates and updates">
          {candidates.length === 0 ? (
            <p className="text-muted-foreground py-6 text-sm">
              No duplicate or update candidates waiting for review{source ? ` from ${source}` : ""}.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {candidates.map((c) => {
                const existing = c.matchedResourceId ? resourceById.get(c.matchedResourceId) : undefined;
                return <DuplicateCard key={c.id} candidate={c} existing={existing} />;
              })}
            </div>
          )}
          {possibleDuplicates > PAGE_LIMIT && (
            <p className="text-muted-foreground mt-3 text-sm">
              Showing {PAGE_LIMIT} of {possibleDuplicates}.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function candidateFacts(candidate: CandidateCardData): string[] {
  return [
    candidate.kind && candidate.kind !== "perk" ? candidate.kind : null,
    candidate.region ? `Region: ${candidate.region}` : null,
    candidate.amount,
    candidate.provider ? `by ${candidate.provider}` : null,
    candidate.opensAt ? `opens ${dateOnly.format(candidate.opensAt)}` : null,
    candidate.deadline ? `deadline ${dateOnly.format(candidate.deadline)}` : null,
  ].filter((f): f is string => Boolean(f));
}

function CandidateCard({
  candidate,
  categories,
}: {
  candidate: CandidateCardData;
  categories: Category[];
}) {
  const facts = candidateFacts(candidate);
  const defaultCategoryId =
    categories.find((c) => c.slug === candidate.categorySlug)?.id ?? categories[0]?.id;

  return (
    <div className="border-line flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{candidate.name}</h3>
            <span className="border-line text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-xs">
              {candidate.sourceName}
            </span>
          </div>
          {candidate.tagline && <p className="text-muted-foreground mt-0.5 text-sm">{candidate.tagline}</p>}
        </div>
        {candidate.url && (
          <a
            href={candidate.url}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground max-w-xs truncate text-xs underline"
          >
            {candidate.url}
          </a>
        )}
      </div>

      <p className="text-muted-foreground line-clamp-3 text-sm">{candidate.description}</p>

      {facts.length > 0 && (
        <p className="text-muted-foreground text-xs font-medium">{facts.join(" · ")}</p>
      )}

      {/* Inline 1-step approve bar + full edit / reject actions */}
      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm">
        <form
          action={approveCandidate.bind(null, candidate.id)}
          className="flex flex-wrap items-center gap-2"
        >
          <select
            name="categoryId"
            defaultValue={defaultCategoryId}
            aria-label={`Category for ${candidate.name}`}
            className="border-line bg-background rounded border px-2.5 py-1 text-xs"
          >
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            name="costType"
            defaultValue={candidate.costType ?? "free"}
            aria-label={`Cost type for ${candidate.name}`}
            className="border-line bg-background rounded border px-2.5 py-1 text-xs"
          >
            {COST_TYPES.map((cost) => (
              <option key={cost} value={cost}>
                {cost}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="bg-orange rounded-md px-3 py-1 text-xs font-medium"
          >
            Approve
          </button>
        </form>

        <div className="flex items-center gap-4 text-xs">
          <Link href={`/admin/resources/new?candidateId=${candidate.id}`} className="underline">
            Edit full details
          </Link>
          <form action={rejectCandidate.bind(null, candidate.id)}>
            <button type="submit" className="text-destructive underline">
              Reject
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function DuplicateCard({
  candidate,
  existing,
}: {
  candidate: CandidateCardData;
  existing?: Resource;
}) {
  const facts = candidateFacts(candidate);
  const isWatchUpdate = candidate.sourceName.startsWith("watch:");

  return (
    <div className="border-line flex flex-col gap-3 rounded-lg border p-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              {isWatchUpdate ? "Detected page change" : candidate.sourceName.startsWith("github:") ? "Upstream listing to review" : "Incoming duplicate"}
            </span>
            <span className="border-line text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-xs">
              {candidate.sourceName}
            </span>
          </div>
          <p className="font-semibold">{candidate.name}</p>
          {candidate.tagline && <p className="text-muted-foreground text-sm">{candidate.tagline}</p>}
          <p className="text-muted-foreground mt-1 line-clamp-3 text-sm">{candidate.description}</p>
          {facts.length > 0 && <p className="mt-1 text-xs">{facts.join(" · ")}</p>}
          {candidate.url && (
            <a
              href={candidate.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block truncate text-xs underline"
            >
              {candidate.url}
            </a>
          )}
        </div>

        <div className="border-line bg-muted/20 flex flex-col justify-between rounded-md border p-3 text-sm">
          <div>
            <p className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">
              Currently listed resource
            </p>
            {existing ? (
              <>
                <p className="font-semibold">{existing.name}</p>
                {existing.tagline && <p className="text-muted-foreground text-sm">{existing.tagline}</p>}
                <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">{existing.description}</p>
                {existing.url && (
                  <a
                    href={existing.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-muted-foreground mt-1 block truncate text-xs underline"
                  >
                    {existing.url}
                  </a>
                )}
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Matched resource no longer exists.</p>
            )}
          </div>
        </div>
      </div>

      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {existing && (
            <Link
              href={`/admin/resources/${existing.id}`}
              className="bg-orange rounded-md px-3 py-1 font-medium"
            >
              Edit existing resource
            </Link>
          )}
          <Link href={`/admin/resources/new?candidateId=${candidate.id}`} className="underline">
            Add as separate offer
          </Link>
        </div>

        <form action={rejectCandidate.bind(null, candidate.id)}>
          <button type="submit" className="text-destructive font-medium underline">
            Dismiss {isWatchUpdate ? "update" : "duplicate"}
          </button>
        </form>
      </div>
    </div>
  );
}
