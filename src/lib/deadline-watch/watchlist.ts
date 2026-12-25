// Official pages checked for a changed deadline (issue #143). This list is the
// only thing the job ever fetches. See "Deadline watch" in CONTRIBUTING.md
// before editing it.

export type WatchedDeadline = {
  /** Slug of the listing the deadline belongs to. */
  slug: string;
  name: string;
  /** https page on the provider's own site. */
  url: string;
  /**
   * The words right before the date, exactly as the page shows them. Be
   * specific: they must pick out this one deadline among any others.
   */
  label: string;
};

// Each page was read on 2026-12-26 and states one full date after its label.
// Left out: Google Summer of Code gives no year, and Gates Cambridge lists
// different deadlines for different courses.
export const WATCHED_DEADLINES: readonly WatchedDeadline[] = [
  {
    slug: "knight-hennessy-scholars",
    name: "Knight-Hennessy Scholars",
    url: "https://knight-hennessy.stanford.edu/admission/preparing-your-applications/application-deadlines",
    label: "The Knight-Hennessy Scholars application deadline is",
  },
  {
    slug: "rhodes-scholarship-india",
    name: "Rhodes Scholarship (India)",
    url: "https://www.rhodeshouse.ox.ac.uk/scholarships/applications/india/",
    label: "Closing date:",
  },
  {
    slug: "young-india-fellowship",
    name: "Young India Fellowship, final round",
    url: "https://www.ashoka.edu.in/yif-faqs/",
    label: "Round 2 Deadline:",
  },
];
