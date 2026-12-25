// How `pnpm db:seed` writes resources. Kept apart from seed.ts, which runs on
// import, so the rules that protect admin edits can be tested.
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { pilotFee } from "../src/lib/application-fee";
import { pilotCheckout } from "../src/lib/checkout-constraints";
import { pilotVerification } from "../src/lib/verification-details";
import type { NormalizedResource } from "./normalize-data";

export function toResourceRow(r: NormalizedResource, categoryId: number, now: Date) {
  return {
    slug: r.slug,
    name: r.name,
    tagline: r.tagline,
    description: r.description,
    url: r.url,
    hasStaticClaimUrl: r.hasStaticClaimUrl,
    categoryId,
    tags: r.tags,
    region: r.region,
    regions: r.regions,
    regionLocked: r.regionLocked,
    costType: r.costType,
    verificationNeeded: r.verificationNeeded ?? null,
    verificationDetails: pilotVerification(r.slug),
    checkoutConstraints: pilotCheckout(r.slug),
    applicationFee: pilotFee(r.slug),
    creditCardRequired: r.creditCardRequired ?? null,
    duration: r.duration ?? null,
    kind: r.kind ?? "perk",
    opensAt: r.opensAt ?? null,
    deadline: r.deadline ?? null,
    deadlineDetails: r.deadlineDetails ?? null,
    recurrence: r.recurrence ?? null,
    amount: r.amount ?? null,
    provider: r.provider ?? null,
    eligibility: r.eligibility ?? null,
    status: r.status,
    createdAt: now,
    updatedAt: now,
  };
}

// Applied to rows that already exist. verificationDetails,
// checkoutConstraints and applicationFee are left out on purpose (issues #144,
// #146, #147), and so are approved and hiddenReason: only admins
// change them after a row is created, and a COALESCE would bring back facts
// that an admin had cleared.
const stored = schema.resources;
// A seeded deadline is for the date an admin already confirmed (issue #142).
const sameDeadlineDate = sql`${stored.deadlineDetails}->>'date' = coalesce(excluded."deadline_details"->>'date', to_char(excluded."deadline", 'YYYY-MM-DD'))`;
// The two columns always move together: a new date never keeps old details.
const keepDeadline = sql`excluded."deadline" is null or coalesce(${sameDeadlineDate}, false)`;

export const RESOURCE_CONFLICT_SET = {
  name: sql`excluded."name"`,
  tagline: sql`excluded."tagline"`,
  description: sql`excluded."description"`,
  url: sql`excluded."url"`,
  hasStaticClaimUrl: sql`excluded."has_static_claim_url"`,
  categoryId: sql`excluded."category_id"`,
  tags: sql`excluded."tags"`,
  region: sql`excluded."region"`,
  regions: sql`excluded."regions"`,
  regionLocked: sql`excluded."region_locked"`,
  costType: sql`excluded."cost_type"`,
  // Backfill only: COALESCE keeps the stored value whenever an admin
  // has set one by hand (non-NULL), and takes the derived value only
  // for rows that were never populated.
  verificationNeeded: sql`COALESCE(${schema.resources.verificationNeeded}, excluded."verification_needed")`,
  creditCardRequired: sql`COALESCE(${schema.resources.creditCardRequired}, excluded."credit_card_required")`,
  duration: sql`COALESCE(${schema.resources.duration}, excluded."duration")`,
  // Opportunity fields (issue #79). The curated flagship file is the
  // reviewed source of truth for dates, so a non-NULL seeded value wins
  // and a new cycle's dates land on re-seed; NULL never wipes a date an
  // admin entered. Kind/amount/provider/recurrence/eligibility are
  // backfilled only where still NULL (or 'perk'), like the fields above.
  kind: sql`CASE WHEN ${schema.resources.kind} = 'perk' THEN excluded."kind" ELSE ${schema.resources.kind} END`,
  opensAt: sql`COALESCE(excluded."opens_at", ${schema.resources.opensAt})`,
  deadline: sql`CASE WHEN ${keepDeadline} THEN ${stored.deadline} ELSE excluded."deadline" END`,
  deadlineDetails: sql`CASE WHEN ${keepDeadline} THEN ${stored.deadlineDetails} ELSE excluded."deadline_details" END`,
  recurrence: sql`COALESCE(${schema.resources.recurrence}, excluded."recurrence")`,
  amount: sql`COALESCE(${schema.resources.amount}, excluded."amount")`,
  provider: sql`COALESCE(${schema.resources.provider}, excluded."provider")`,
  eligibility: sql`COALESCE(${schema.resources.eligibility}, excluded."eligibility")`,
  updatedAt: sql`excluded."updated_at"`,
};
