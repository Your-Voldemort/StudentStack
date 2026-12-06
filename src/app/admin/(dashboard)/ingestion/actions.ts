"use server";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";
import { getCandidateById, markCandidateReviewed, rejectPendingFromSource } from "@/lib/ingestion/queries";

export async function approveCandidate(id: number, formData: FormData) {
  await verifyAdmin();
  const candidate = await getCandidateById(id);
  if (!candidate || candidate.status !== "pending") return;

  const categoryId = Number(formData.get("categoryId"));
  if (!Number.isInteger(categoryId) || categoryId <= 0) return;

  const costType = (String(formData.get("costType") || candidate.costType || "free")) as (typeof schema.resources.$inferInsert)["costType"];
  const baseSlug = candidate.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  await db.insert(schema.resources).values({
    slug: baseSlug || `resource-${id}`,
    name: candidate.name,
    tagline: candidate.tagline ?? null,
    description: candidate.description,
    url: candidate.url ?? null,
    hasStaticClaimUrl: Boolean(candidate.url),
    categoryId,
    tags: candidate.tags ?? [],
    region: candidate.region ?? "Global",
    costType,
    kind: candidate.kind ?? "perk",
    deadline: candidate.deadline ?? null,
    opensAt: candidate.opensAt ?? null,
    amount: candidate.amount ?? null,
    provider: candidate.provider ?? null,
    status: "active",
  });

  await markCandidateReviewed(id, "approved");
  revalidatePath("/");
  revalidatePath("/directory");
  revalidatePath("/deadlines");
  revalidatePath("/admin");
  revalidatePath("/admin/ingestion");
}

export async function rejectCandidate(id: number) {
  await verifyAdmin();
  await markCandidateReviewed(id, "rejected");
  revalidatePath("/admin/ingestion");
}

// Clears a noisy source's queue in one go (issue #40). Rejected
// candidates are remembered by external id, so they won't come back.
export async function rejectAllFromSource(sourceName: string) {
  await verifyAdmin();
  await rejectPendingFromSource(sourceName);
  revalidatePath("/admin/ingestion");
}
