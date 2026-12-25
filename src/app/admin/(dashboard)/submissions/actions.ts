"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";
import { parseBatchIds } from "@/lib/submission-domains";
import { submissionHost } from "@/lib/submissions";

/**
 * Rejects the previewed submissions of one domain (issue #148). Only ids the
 * admin saw are touched, and each is checked again here: still pending, sent
 * by a student (not a report), and on this exact domain.
 */
export async function rejectDomainSubmissions(domain: string, formData: FormData) {
  await verifyAdmin();
  const back = `/admin/submissions?domain=${encodeURIComponent(domain)}`;
  const ids = parseBatchIds(formData.getAll("id"));
  if (!ids || formData.get("confirm") !== "yes") redirect(`${back}&error=confirm`);

  const { resources } = schema;
  const stillPending = and(
    eq(resources.approved, false),
    isNotNull(resources.submittedBy),
    isNull(resources.hiddenReason),
  );
  const rows = await db
    .select({ id: resources.id, url: resources.url })
    .from(resources)
    .where(and(inArray(resources.id, ids), stillPending));
  const matching = rows.filter((row) => submissionHost(row.url) === domain).map((row) => row.id);
  const rejected = matching.length
    ? await db
        .delete(resources)
        .where(and(inArray(resources.id, matching), stillPending))
        .returning({ id: resources.id })
    : [];

  revalidatePath("/admin");
  redirect(`${back}&rejected=${rejected.length}`);
}
