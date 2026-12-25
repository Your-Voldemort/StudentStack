"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";
import { markCandidateReviewed } from "@/lib/ingestion/queries";
import { parseDeadline } from "@/lib/admin/deadline-fields";
import { parseOpportunityFields } from "@/lib/admin/opportunity-fields";
import { parseApplicationFee } from "@/lib/application-fee";
import { parseCheckoutConstraints } from "@/lib/checkout-constraints";
import { parseVerificationDetails } from "@/lib/verification-details";
import type { ResourceFormState } from "@/components/admin/resource-form-shell";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function parseTags(raw: FormDataEntryValue | null): string[] {
  return String(raw ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

// Reports the problems in every group at once, before anything is written.
function parseSourcedFacts(formData: FormData) {
  const verification = parseVerificationDetails(formData);
  const checkout = parseCheckoutConstraints(formData);
  const fee = parseApplicationFee(formData);
  const deadline = parseDeadline(formData);
  if (verification.ok && checkout.ok && fee.ok && deadline.ok) {
    return {
      verificationDetails: verification.value,
      checkoutConstraints: checkout.value,
      applicationFee: fee.value,
      deadline: deadline.deadline,
      deadlineDetails: deadline.deadlineDetails,
    };
  }
  return { errors: [verification, checkout, fee, deadline].flatMap((r) => (r.ok ? [] : r.errors)) };
}

function refreshPublicPages() {
  revalidatePath("/");
  revalidatePath("/directory");
  revalidatePath("/deadlines");
}

export async function createResource(_state: ResourceFormState, formData: FormData): Promise<ResourceFormState> {
  await verifyAdmin();

  const facts = parseSourcedFacts(formData);
  if (facts.errors) return { errors: facts.errors };

  const categoryId = Number(formData.get("categoryId"));

  await db.insert(schema.resources).values({
    slug: String(formData.get("name")).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: String(formData.get("name")),
    tagline: String(formData.get("tagline") ?? "") || null,
    description: String(formData.get("description")),
    url: String(formData.get("url")),
    hasStaticClaimUrl: true,
    categoryId,
    tags: parseTags(formData.get("tags")),
    region: (formData.get("region") as "IN" | "Global") ?? "Global",
    costType: formData.get("costType") as (typeof schema.resources.$inferInsert)["costType"],
    verificationNeeded: (String(formData.get("verificationNeeded") ?? "") || null) as
      | "none"
      | "edu_email"
      | "github_student_pack"
      | "student_id"
      | null,
    ...facts,
    creditCardRequired:
      formData.get("creditCardRequired") === "true"
        ? true
        : formData.get("creditCardRequired") === "false"
          ? false
          : null,
    duration: (String(formData.get("duration") ?? "") || null) as
      | "one_time"
      | "one_year"
      | "while_student"
      | "lifetime"
      | null,
    ...parseOpportunityFields(formData),
    status: "active",
  });

  const candidateId = formData.get("candidateId");
  if (candidateId) {
    await markCandidateReviewed(Number(candidateId), "approved");
    revalidatePath("/admin/ingestion");
  }

  refreshPublicPages();
  revalidatePath("/admin");
  redirect(candidateId ? "/admin/ingestion" : "/admin");
}

export async function updateResource(
  id: number,
  _state: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  await verifyAdmin();

  const facts = parseSourcedFacts(formData);
  if (facts.errors) return { errors: facts.errors };

  const categoryId = Number(formData.get("categoryId"));
  const urlRaw = String(formData.get("url") ?? "");
  const shouldApprove = formData.get("approve") === "true";

  await db
    .update(schema.resources)
    .set({
      name: String(formData.get("name")),
      tagline: String(formData.get("tagline") ?? "") || null,
      description: String(formData.get("description")),
      url: urlRaw || null,
      hasStaticClaimUrl: Boolean(urlRaw),
      categoryId,
      tags: parseTags(formData.get("tags")),
      region: (formData.get("region") as "IN" | "Global") ?? "Global",
      costType: formData.get("costType") as (typeof schema.resources.$inferInsert)["costType"],
      verificationNeeded: (String(formData.get("verificationNeeded") ?? "") || null) as
        | "none"
        | "edu_email"
        | "github_student_pack"
        | "student_id"
        | null,
      ...facts,
      creditCardRequired:
        formData.get("creditCardRequired") === "true"
          ? true
          : formData.get("creditCardRequired") === "false"
            ? false
            : null,
      duration: (String(formData.get("duration") ?? "") || null) as
        | "one_time"
        | "one_year"
        | "while_student"
        | "lifetime"
        | null,
      ...parseOpportunityFields(formData),
      contributorCredit: String(formData.get("contributorCredit") ?? "").trim().slice(0, 40) || null,
      status: formData.get("status") as (typeof schema.resources.$inferInsert)["status"],
      ...(shouldApprove ? { approved: true } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.resources.id, id));

  refreshPublicPages();
  revalidatePath("/admin");
  redirect("/admin");
}

export async function updateStatus(id: number, formData: FormData) {
  await verifyAdmin();

  await db
    .update(schema.resources)
    .set({
      status: formData.get("status") as (typeof schema.resources.$inferInsert)["status"],
      updatedAt: new Date(),
    })
    .where(eq(schema.resources.id, id));

  refreshPublicPages();
  revalidatePath("/admin");
}

export async function updateResourceStatus(
  id: number,
  status: "active" | "expired" | "broken",
) {
  await verifyAdmin();

  await db
    .update(schema.resources)
    .set({
      status,
      updatedAt: new Date(),
    })
    .where(eq(schema.resources.id, id));

  refreshPublicPages();
  revalidatePath("/admin");
}

export async function deleteResource(id: number) {
  await verifyAdmin();
  await db.delete(schema.resources).where(eq(schema.resources.id, id));
  refreshPublicPages();
  revalidatePath("/admin");
}

// Both only touch submissions still waiting for review, so a stale form can
// never unpublish or delete a live offer, or a listing hidden from
// /admin/reports.
const waitingForReview = (id: number) =>
  and(eq(schema.resources.id, id), eq(schema.resources.approved, false), isNull(schema.resources.hiddenReason));
// Reports from before #147 are stored as unapproved resources. Approving one
// would publish the reporter's private note.
const notAnOldReport = sql`not ('report' = any(${schema.resources.tags}) and ${schema.resources.submittedBy} is null)`
export async function approveSubmission(id: number) {
  await verifyAdmin();
  await db
    .update(schema.resources)
    .set({ approved: true, updatedAt: new Date() })
    .where(and(waitingForReview(id), notAnOldReport));
  refreshPublicPages();
  revalidatePath("/admin");
}

export async function rejectSubmission(id: number) {
  await verifyAdmin();
  await db
    .delete(schema.resources)
    .where(waitingForReview(id));
  revalidatePath("/admin");
}

export async function signOutAdmin() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
