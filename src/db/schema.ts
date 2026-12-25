// Canonical schema per PRD §7 (PostgreSQL / Supabase target).
// Not wired to a live connection yet — see src/db/schema.sqlite.ts and
// PROGRESS.md for the local-dev stand-in and the two documented deviations
// (costType gains 'trial', url/hasStaticClaimUrl handle offers with no
// static claim link).
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  uuid,
  primaryKey,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { CandidateFields } from "../lib/ingestion/types";

// Structured eligibility for opportunities (issue #78). Every field is
// optional: an unset field means the opportunity is open on that axis.
export type ResourceEligibility = {
  levels?: ("UG" | "PG" | "PhD" | "HighSchool")[];
  countries?: string[]; // ISO 3166-1 alpha-2, e.g. ["IN"]
  states?: string[];
  minYear?: number;
  maxAge?: number;
  gender?: string;
  incomeCapInr?: number;
  fields?: string[]; // e.g. ["CS", "ECE"]
};

export type VerificationRequirement =
  | "academic_email"
  | "third_party_check"
  | "student_id"
  | "enrollment_document"
  | "github_education";

// What an official source says about verifying for an offer (issue #144).
// A missing optional field means "not confirmed", never "no restriction".
export type VerificationDetails = {
  outcome: "required" | "not_required";
  // Set only when there are two or more requirements: "all" are needed
  // together, or "any" one of them is enough.
  match?: "all" | "any";
  // Empty when verification is required but the source doesn't say how.
  requirements: VerificationRequirement[];
  verifier?: string; // e.g. "SheerID"
  emailDomains?: string[]; // "example.edu" exactly, or ".edu" for any address ending in it
  note?: string;
  sourceUrl: string;
  checkedOn: string; // YYYY-MM-DD
};

export type SourcedFact = {
  note?: string;
  sourceUrl: string;
  checkedOn: string; // YYYY-MM-DD
};

// Provider-stated checkout requirements (issue #146), each with its own
// source. A missing part means "not reviewed", never "no requirement".
export type CheckoutConstraints = {
  account?: SourcedFact &
    (
      | { rule: "countries"; countries: string[] } // ISO 3166-1 alpha-2; any one of them
      | { rule: "study_country" } // must match the country the student studies in
    );
  currency?: SourcedFact & { currencies: string[] }; // ISO 4217; any one of them
};

// What a provider says about paying to apply (issue #147). NULL = not reviewed.
export type ApplicationFee = SourcedFact & {
  outcome: "none" | "may_apply" | "required";
  amount?: number; // set together with currency, or not at all
  currency?: string; // ISO 4217
};

// How precisely the provider states the deadline (issue #142). NULL = not
// confirmed: only the UTC date of `deadline` means anything. `date` and `time`
// are what the provider writes; with a time, `deadline` is that exact instant.
export type DeadlineDetails = { date: string; sourceUrl: string; checkedOn: string } & (
  | { precision: "date" }
  | { precision: "time"; time: string; timeZone: string } // "23:59", "America/New_York" | "+05:30" | "UTC"
);

export const RESOURCE_KIND_VALUES = [
  "perk",
  "scholarship",
  "fellowship",
  "internship",
  "mentorship",
  "program",
] as const;

// Row-level security is on for every table, with no policies. The app reads
// and writes as the table owner over a direct Postgres connection, so it is
// unaffected; the policies-free RLS keeps these tables unreachable through
// Supabase's Data API with the public (publishable) key.
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}).enableRLS();

export const resources = pgTable("resources", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline"),
  description: text("description").notNull(),
  url: text("url"),
  hasStaticClaimUrl: boolean("has_static_claim_url").notNull().default(true),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
  tags: text("tags").array().notNull().default([]),
  region: text("region", { enum: ["IN", "Global"] })
    .notNull()
    .default("Global"),
  // Opportunity kind (issue #78), orthogonal to category. Existing rows are
  // all software perks, so the default keeps them unchanged.
  kind: text("kind", { enum: RESOURCE_KIND_VALUES }).notNull().default("perk"),
  // Raw region availability preserved from offers.json location data
  // (issue #74). Previously everything non-India collapsed to "Global",
  // which swallowed US/UK/EU-only offers. `regions` holds normalized
  // region codes (e.g. ["IN"], ["US"], ["GB"], or [] when unrestricted);
  // `regionLocked` is true when the offer is restricted to specific
  // geographies. "Works in India" = IN ∈ regions || !regionLocked.
  regions: text("regions").array().notNull().default([]),
  regionLocked: boolean("region_locked").notNull().default(false),
  costType: text("cost_type", {
    enum: ["free", "discount", "stipend", "scholarship", "credits", "trial"],
  }).notNull(),
  verificationNeeded: text("verification_needed", {
    enum: ["none", "edu_email", "github_student_pack", "student_id"],
  }),
  // Reviewed facts from an official source. NULL = not reviewed. Never filled
  // in from verificationNeeded, whose "none" is only a guess (issue #144).
  verificationDetails: jsonb("verification_details").$type<VerificationDetails>(),
  // Account region or currency needed to pay. NULL = not reviewed. Separate
  // from regions / regionLocked, which say where the offer is available.
  checkoutConstraints: jsonb("checkout_constraints").$type<CheckoutConstraints>(),
  applicationFee: jsonb("application_fee").$type<ApplicationFee>(),
  creditCardRequired: boolean("credit_card_required"),
  duration: text("duration", {
    enum: ["one_time", "one_year", "while_student", "lifetime"],
  }),
  deadline: timestamp("deadline"),
  deadlineDetails: jsonb("deadline_details").$type<DeadlineDetails>(),
  // Opportunity timeline and funding metadata (issue #78). All nullable:
  // perks leave them empty.
  opensAt: timestamp("opens_at"),
  recurrence: text("recurrence"), // e.g. "annual, opens Feb"
  amount: text("amount"), // e.g. "₹31,000/month", "$1,500–6,600"
  provider: text("provider"), // e.g. "Google", "AICTE"
  eligibility: jsonb("eligibility").$type<ResourceEligibility>(),
  status: text("status", { enum: ["active", "expired", "broken"] })
    .notNull()
    .default("active"),
  lastVerifiedAt: timestamp("last_verified_at"),
  // Consecutive weekly link-health checks that found the page gone (404/410).
  // A resource flips to 'broken' at 2; a passing or inconclusive check resets
  // this to 0 (issues #76, #139).
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  clickCount: integer("click_count").notNull().default(0),
  submittedBy: text("submitted_by"),
  // Optional public credit a student asked for when submitting (issue #82),
  // e.g. "Priya, IIT Madras". Shown on /r/[slug] once approved.
  contributorCredit: text("contributor_credit"),
  // The contributor's own answer to "does applying cost money?" (issue #147).
  // For reviewers only: never public, and never copied into applicationFee.
  submitterFeeAnswer: text("submitter_fee_answer", { enum: ["yes", "no", "unknown"] }),
  approved: boolean("approved").notNull().default(true),
  // Set when an admin takes a live listing down (issue #147), together with
  // approved = false. Tells it apart from a submission waiting for review.
  hiddenReason: text("hidden_reason"),
  hiddenAt: timestamp("hidden_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}).enableRLS();

export const bookmarks = pgTable(
  "bookmarks",
  {
    userId: uuid("user_id").notNull(),
    resourceId: integer("resource_id")
      .notNull()
      .references(() => resources.id),
    status: text("status", {
      enum: ["interested", "applied", "got_it", "rejected"],
    })
      .notNull()
      .default("interested"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.resourceId] })],
).enableRLS();

// Per-student profile (issue #34), keyed by the Supabase auth user id.
// Branch and year are optional and only ever boost ranking ("For you"
// sort), never filter anything out.
export const profiles = pgTable("profiles", {
  userId: uuid("user_id").primaryKey(),
  branch: text("branch"),
  year: integer("year"),
  completedOnboarding: boolean("completed_onboarding").notNull().default(false),
  // Admin access (issue #42): "admin" can use /admin in addition to the
  // ADMIN_EMAIL allow-list. Granted with scripts/grant-admin.ts.
  role: text("role", { enum: ["student", "admin"] }).notNull().default("student"),
  // Synced copy of the accountless eligibility profile (issue #84): country,
  // state, degree level, and verification methods. Branch and year live in
  // the columns above.
  eligibility: jsonb("eligibility").$type<{
    country?: string;
    state?: string;
    level?: string;
    field?: string;
    hasEduEmail?: boolean;
    hasGithubPack?: boolean;
    hasStudentId?: boolean;
    hasEnrollmentProof?: boolean;
    emailDomain?: string; // domain only, never the full address (issue #145)
    version?: 2;
  }>(),
  // Secret for the per-user /u/[token]/deadlines.ics feed (issue #84).
  // Calendar apps can't send cookies, so the URL itself is the credential.
  calendarToken: text("calendar_token").unique(),
  // Weekly digest email (issue #38). On by default; one-click unsubscribe
  // in every email turns it off.
  emailDigest: boolean("email_digest").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}).enableRLS();

// Reviews (issue #37): one per student per resource, enforced by the
// unique index. `verifiedStudent` records whether the author signed in with
// an academic email when they wrote it, for the "Verified student" badge.
export const reviews = pgTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    resourceId: integer("resource_id")
      .notNull()
      .references(() => resources.id),
    userId: uuid("user_id").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    verifiedStudent: boolean("verified_student").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reviews_resource_user_unique").on(t.resourceId, t.userId)],
).enableRLS();

// "Helpful" votes on reviews (issue #119): one per student per review,
// removed with the review. Authors can't vote on their own review; the
// Server Action enforces that.
export const reviewVotes = pgTable(
  "review_votes",
  {
    reviewId: integer("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.reviewId, t.userId] })],
).enableRLS();

// Submission attempts per account in the current window (issue #148). One row
// per student, overwritten in place; see src/lib/submission-limit.ts.
export const submissionAttempts = pgTable("submission_attempts", {
  userId: uuid("user_id").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull(),
}).enableRLS();

// Problems students report on a live resource (issues #76, #147). Private to
// admins. One open row per resource and kind; closed rows are the record of
// each decision, so they outlive a deleted resource.
export const resourceReports = pgTable(
  "resource_reports",
  {
    id: serial("id").primaryKey(),
    resourceId: integer("resource_id").references(() => resources.id, { onDelete: "set null" }),
    resourceSlug: text("resource_slug").notNull(),
    resourceName: text("resource_name").notNull(),
    kind: text("kind", {
      enum: ["dead-link", "offer-expired", "wrong-info", "unexpected-charge", "misleading-fee", "suspected-scam"],
    }).notNull(),
    notes: jsonb("notes").$type<string[]>().notNull().default([]),
    reportCount: integer("report_count").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastReportedAt: timestamp("last_reported_at", { withTimezone: true }).notNull().defaultNow(),
    // NULL while open.
    outcome: text("outcome", { enum: ["dismissed", "confirmed", "edited", "hidden"] }),
    decisionNote: text("decision_note"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("resource_reports_open_idx").on(t.resourceId, t.kind).where(sql`outcome is null`)],
).enableRLS();

// Deadline watch (issue #143): the last good deadline text on each official page
// in src/lib/deadline-watch/watchlist.ts, and how the last check went.
export const deadlineWatchSources = pgTable("deadline_watch_sources", {
  slug: text("slug").primaryKey(),
  url: text("url").notNull(),
  baselineText: text("baseline_text"),
  baselineAt: timestamp("baseline_at", { withTimezone: true }),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastOutcome: text("last_outcome", { enum: ["baseline", "unchanged", "changed", "inconclusive"] }),
  lastProblem: text("last_problem"),
  lastProblemText: text("last_problem_text"),
}).enableRLS();

// A changed deadline text waiting for an admin. Not an ingestion candidate:
// approving one of those creates a listing, and this must never do that.
export const deadlineObservations = pgTable(
  "deadline_observations",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    resourceId: integer("resource_id").references(() => resources.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    previousText: text("previous_text").notNull(),
    currentText: text("current_text").notNull(),
    parsedDate: text("parsed_date").notNull(), // YYYY-MM-DD
    statesTime: boolean("states_time").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    status: text("status", { enum: ["pending", "reviewed", "dismissed"] }).notNull().default("pending"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("deadline_observations_pending_idx").on(t.slug, t.currentText).where(sql`status = 'pending'`)],
).enableRLS();

// What a student says happened when they tried to claim an offer (issue #149).
// Private: only the rough summary in src/lib/claim-outcomes.ts is public.
// Deliberately has no note, country, verification method, or email domain.
// Deleted after 180 days.
export const claimOutcomes = pgTable(
  "claim_outcomes",
  {
    id: serial("id").primaryKey(),
    resourceId: integer("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    outcome: text("outcome", {
      enum: ["worked", "verification_rejected", "region_unavailable", "unexpected_payment", "benefit_not_applied", "other"],
    }).notNull(),
    // When the student last answered; changing the answer moves it.
    reportedAt: timestamp("reported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("claim_outcomes_resource_user_unique").on(t.resourceId, t.userId)],
).enableRLS();

export const clickEvents = pgTable("click_events", {
  id: serial("id").primaryKey(),
  resourceId: integer("resource_id")
    .notNull()
    .references(() => resources.id),
  userId: uuid("user_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}).enableRLS();

export const ingestionCandidates = pgTable("ingestion_candidates", {
  id: serial("id").primaryKey(),
  sourceName: text("source_name").notNull(),
  externalId: text("external_id"),
  name: text("name").notNull(),
  tagline: text("tagline"),
  description: text("description").notNull(),
  url: text("url"),
  categorySlug: text("category_slug"),
  tags: text("tags").array().notNull().default([]),
  region: text("region", { enum: ["IN", "Global"] }),
  costType: text("cost_type", {
    enum: ["free", "discount", "stipend", "scholarship", "credits", "trial"],
  }),
  kind: text("kind", { enum: RESOURCE_KIND_VALUES }),
  deadline: timestamp("deadline"),
  opensAt: timestamp("opens_at"),
  amount: text("amount"),
  provider: text("provider"),
  matchType: text("match_type", { enum: ["new", "possible_duplicate"] }).notNull(),
  matchedResourceId: integer("matched_resource_id").references(() => resources.id),
  status: text("status", { enum: ["pending", "approved", "rejected"] })
    .notNull()
    .default("pending"),
  rawPayload: text("raw_payload"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at"),
  // RLS was missing here, which left the table readable and writable
  // through Supabase's Data API with the public key (issue #42).
}).enableRLS();

// Per-source state for the ingestion cron (issues #83, #40): the last
// upstream fingerprint (for change detection) and the last run's outcome
// (for source health on /admin/ingestion).
export const ingestionSources = pgTable("ingestion_sources", {
  name: text("name").primaryKey(),
  lastVersion: text("last_version"),
  lastRunAt: timestamp("last_run_at"),
  lastStatus: text("last_status", { enum: ["ok", "unchanged", "error"] }),
  lastError: text("last_error"),
  lastFetched: integer("last_fetched").notNull().default(0),
  lastQueued: integer("last_queued").notNull().default(0),
  lastSuccessAt: timestamp("last_success_at"),
}).enableRLS();

// The last successful file revision. A failed fetch or parser never replaces it.
export const githubListSnapshots = pgTable("github_list_snapshots", {
  name: text("name").primaryKey(),
  sha: text("sha").notNull(),
  etag: text("etag"),
  sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }).notNull(),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }).notNull(),
  listingCount: integer("listing_count"),
  entries: jsonb("entries").$type<Record<string, CandidateFields>>(),
}).enableRLS();

export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  subject: text("subject").notNull(),
  category: text("category").notNull(),
  message: text("message").notNull(),
  status: text("status", { enum: ["inbox", "resolved", "later", "deleted"] }).notNull().default("inbox"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();
