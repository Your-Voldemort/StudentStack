import type { CandidateFields } from "./types";
import { fetchText } from "./rss";

export type GithubFile = {
  name: string;
  repo: string;
  branch: string;
  path: string;
  intervalMinutes: number;
  count?: (body: string) => number;
  parse?: (body: string) => CandidateFields[];
};

export type FileVersion = { sha: string; etag: string | null; lastCheckedAt: Date };

export function isDue(intervalMinutes: number, lastCheck: Date | undefined, now: Date) {
  // The scheduler supplies the fast cadence; its start time can vary by a few minutes.
  return !lastCheck || intervalMinutes <= 15 || now.getTime() - lastCheck.getTime() >= intervalMinutes * 60_000;
}

// Only the metadata request carries the token. Read data at the exact SHA whose
// timestamp will be displayed, even if the branch advances during a run.
export async function readGithubFile(file: GithubFile, previous?: FileVersion, request: typeof fetch = fetch) {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  if (previous?.etag) headers["If-None-Match"] = previous.etag;
  const params = new URLSearchParams({ path: file.path, sha: file.branch, per_page: "1" });
  const response = await request(`https://api.github.com/repos/${file.repo}/commits?${params}`, {
    headers, signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 304 && previous) return { changed: false, sha: previous.sha, etag: previous.etag } as const;
  if (!response.ok) throw new Error(`GitHub commit lookup: HTTP ${response.status}`);
  const [commit] = await response.json();
  const sha = commit?.sha;
  const sourceUpdatedAt = new Date(commit?.commit?.committer?.date);
  if (typeof sha !== "string" || !/^[a-f0-9]{40}$/.test(sha) || !Number.isFinite(sourceUpdatedAt.getTime())) {
    throw new Error("Missing file revision or commit date");
  }
  const etag = response.headers.get("etag");
  if (sha === previous?.sha) return { changed: false, sha, etag } as const;

  let listingCount: number | null = null;
  let entries: Record<string, CandidateFields> | null = null;
  if (file.parse || file.count) {
    const body = await fetchText(`https://raw.githubusercontent.com/${file.repo}/${sha}/${file.path}`, request);
    if (file.parse) {
      entries = Object.fromEntries(file.parse(body).map((candidate) => {
        if (!candidate.externalId) throw new Error("Parsed row is missing a stable ID");
        return [candidate.externalId, candidate];
      }));
      if (!Object.keys(entries).length) throw new Error("No recognizable opportunity rows; retaining the previous list");
    } else if (file.count) {
      listingCount = file.count(body);
      if (!Number.isSafeInteger(listingCount) || listingCount < 0) throw new Error("Invalid listing count");
    }
  }
  return { changed: true, sha, sourceUpdatedAt, etag, listingCount, entries } as const;
}
