type TrackerFile = {
  name: string;
  repo: string;
  branch: string;
  path: string;
  title: string;
  summary: string;
  intervalMinutes: number;
  countLabel: string;
  count?: (body: string) => number;
};

// A changed feed shape must fail the refresh, not replace a good snapshot
// with a plausible-looking zero. An actual empty feed is a valid count.
function countSimplifyListings(body: string): number {
  const rows: unknown = JSON.parse(body);
  if (!Array.isArray(rows)) throw new Error("Expected a Simplify listings array");
  const ids = new Set<string>();
  for (const row of rows) {
    if (
      typeof row?.active !== "boolean" || typeof row.is_visible !== "boolean" ||
      !Array.isArray(row.terms) || typeof row.id !== "string" || !row.id.trim()
    ) {
      throw new Error("Invalid Simplify listing");
    }
    if (row.active && row.is_visible && row.terms.includes("Summer 2027")) ids.add(row.id.trim());
  }
  return ids.size;
}

function countApplyGuyRows(body: string): number {
  const feed = JSON.parse(body);
  if (!Array.isArray(feed?.jobs)) throw new Error("Expected an Apply Guy jobs array");
  for (const job of feed.jobs) {
    if (typeof job?.id !== "string" || !job.id.trim()) throw new Error("Invalid Apply Guy job row");
  }
  return feed.jobs.length;
}

const workopiaRegions = [
  { key: "us", repo: "US-New-Grad-Internship-Jobs", title: "United States", summary: "New-grad roles, internships and entry-level jobs across the US." },
  { key: "uk", repo: "UK-Graduate-Jobs", title: "United Kingdom", summary: "UK graduate schemes, apprenticeships and internships." },
  { key: "au", repo: "Australia-Graduate-Jobs", title: "Australia", summary: "Graduate programs, internships and entry-level positions in Australia." },
  { key: "sg", repo: "Singapore-Graduate-Internship-Jobs", title: "Singapore", summary: "Internships and graduate jobs in Singapore." },
  { key: "hk", repo: "Hong-Kong-Graduate-Internship-Jobs", title: "Hong Kong", summary: "Internships and graduate jobs in Hong Kong." },
];

export const trackerFiles: TrackerFile[] = [
  {
    name: "tracker:simplify-summer-2027",
    repo: "SimplifyJobs/Summer2027-Internships",
    branch: "dev",
    path: ".github/scripts/listings.json",
    title: "Summer 2027 tech internships",
    summary: "Pitt Computer Science Club and Simplify track summer roles across software, data, hardware, product and quant.",
    intervalMinutes: 15,
    countLabel: "active, visible Summer 2027 listings",
    count: countSimplifyListings,
  },
  {
    name: "tracker:applyguy-2027-internships",
    repo: "ApplyGuy/2027-Internships",
    branch: "main",
    path: "data/internships.json",
    title: "US software and product internships",
    summary: "Apply Guy lists US internships and co-ops across recruiting seasons. Check the season on each posting.",
    intervalMinutes: 15,
    countLabel: "listed rows",
    count: countApplyGuyRows,
  },
  ...workopiaRegions.map((region) => ({
    name: `tracker:workopia-${region.key}`,
    repo: `workopia/${region.repo}`,
    branch: "main",
    path: "README.md",
    title: `${region.title} graduate jobs`,
    summary: region.summary,
    intervalMinutes: 24 * 60,
    // These READMEs mix selected rows and wider Workopia search totals.
    countLabel: "Link only",
  })),
];
