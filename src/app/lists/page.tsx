import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/home/site-chrome";
import { trackerFiles } from "@/lib/github-trackers";
import { reviewFiles } from "@/lib/ingestion/sources/github";
import { getSiteUrl } from "@/lib/site";
import { getListState, type ListSnapshot } from "./list-state";
import styles from "@/components/home/brand.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "GitHub lists for students | StudentStack",
  description: "Browse community-maintained internship trackers, graduate job lists and student resource collections on GitHub.",
  alternates: { canonical: `${getSiteUrl()}/lists` },
};

const sections = [
  {
    title: "Internship and graduate job trackers",
    description: "Counts reflect the source at its last successful check. Open the original list to find application links and confirm availability.",
    files: trackerFiles.map((file) => ({ ...file, countLabel: file.count ? file.countLabel : null })),
  },
  {
    title: "Student resource lists",
    description: "Explore sources for fellowships, hackathons, grants and perks. Individual opportunities appear in the directory after review.",
    files: reviewFiles.map((file) => ({ ...file, countLabel: null, intervalMinutes: 24 * 60 })),
  },
];

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "UTC", timeZoneName: "short",
});

function Timestamp({ date }: { date: Date }) {
  return <time dateTime={date.toISOString()}>{timestamp.format(date)}</time>;
}

function SnapshotDetails({ snapshot, repo, countLabel, stale }: {
  snapshot: ListSnapshot; repo: string; countLabel: string | null; stale: boolean;
}) {
  return (
    <>
      {countLabel && (
        <p className="font-semibold text-[var(--ink)]">
          {snapshot.listingCount === null ? "Count unavailable" : `${snapshot.listingCount.toLocaleString("en-US")} ${countLabel}`}
        </p>
      )}
      {stale && <p className="font-semibold">Refresh overdue · showing the saved snapshot</p>}
      <p>
        Source updated:{" "}
        <a className="underline underline-offset-2" href={`https://github.com/${repo}/commit/${snapshot.sha}`}>
          <Timestamp date={snapshot.sourceUpdatedAt} />
        </a>
      </p>
      <p>Last successful check: <Timestamp date={snapshot.lastCheckedAt} /></p>
    </>
  );
}

export default async function ListsPage() {
  const names = sections.flatMap((section) => section.files.map((file) => file.name));
  const { snapshots, failedNames } = await getListState(names);
  // eslint-disable-next-line react-hooks/purity -- one clock reading for the request-time snapshot labels
  const now = Date.now();
  return (
    <div className={styles.root}>
      <SiteHeader />
      <main className={`${styles.wrap} py-8 sm:py-12`}>
        <header>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Community sources</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">GitHub lists for students</h1>
          <p className="mt-2 max-w-prose text-[var(--muted)]">
            Find an internship, a graduate job or a student perk in lists maintained by the people who publish them.
            For offers reviewed by StudentStack, visit the <Link className="underline" href="/directory">directory</Link>.
          </p>
        </header>
        {snapshots === null && (
          <p className="mt-6 rounded-lg bg-[var(--surface)] p-4">Saved snapshots are unavailable. You can still browse every source below.</p>
        )}
        {sections.map(({ title, description, files }) => (
          <section key={title} className="mt-9">
            <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
            <p className="mt-1 max-w-prose text-sm text-[var(--muted)]">{description}</p>
            <ul className="mt-4 border-t border-[var(--line)]">
              {files.map((file) => {
                const snapshot = snapshots?.get(file.name);
                const stale = !!snapshot && now - snapshot.lastCheckedAt.getTime() > Math.max(60, file.intervalMinutes * 2) * 60_000;
                return (
                  <li key={file.name} className="grid gap-2 border-b border-[var(--line)] py-4 md:grid-cols-[3fr_2fr] md:gap-8">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold">
                        <a href={`https://github.com/${file.repo}`} className="underline decoration-[var(--amber-deep)] underline-offset-4">
                          {file.title} <span aria-hidden="true">↗</span>
                        </a>
                      </h3>
                      <p className="mt-1 text-sm">{file.summary}</p>
                      <p className="mt-1 text-xs break-words text-[var(--muted)]">Source: {file.repo}</p>
                    </div>
                    <div className="self-center text-sm text-[var(--muted)]">
                      {failedNames.has(file.name) && <p className="font-semibold">Latest source check failed.</p>}
                      {!file.countLabel && <p>No listing count tracked</p>}
                      {snapshot ? (
                        <SnapshotDetails snapshot={snapshot} repo={file.repo} countLabel={file.countLabel} stale={stale} />
                      ) : snapshots !== null && <p>No successful snapshot yet.</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <aside className="mt-8 max-w-prose text-sm text-[var(--muted)]" aria-label="Sources and licensing">
          Counts are calculated by StudentStack. Apply Guy publishes its feed under{" "}
          <a className="underline" href="https://github.com/ApplyGuy/2027-Internships/blob/main/LICENSE">CC BY 4.0</a>.
          Regional jobs data © Workopia. See each linked repository for its reuse terms.
          {" "}<a className="underline" href="https://github.com/Your-Voldemort/StudentStack/blob/main/docs/2026-09-18-github-resource-repos.md">
            Browse the full source inventory
          </a>.
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
