"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/admin/auth";
import { closeReport, getOpenReport, hideListing, restoreHiddenListing } from "@/lib/report-store";
import { parseDecision } from "@/lib/reports";

const PAGE = "/admin/reports";

function refresh() {
  for (const path of ["/", "/directory", "/deadlines", "/admin", PAGE]) revalidatePath(path);
}

/** Closes one report with a decision (issue #147). Hiding a listing happens only here. */
export async function decideReport(id: number, formData: FormData) {
  const { email } = await verifyAdmin();
  const decision = parseDecision(formData);
  if (!decision.ok) redirect(`${PAGE}?error=decision`);
  const { outcome, note, seen } = decision;

  const report = await getOpenReport(id, seen);
  if (!report) redirect(`${PAGE}?error=changed`);
  const { resourceId } = report;
  if ((outcome === "hidden" || outcome === "edited") && !resourceId) redirect(`${PAGE}?error=gone`);

  // Hide first: if closing then fails, the report is still open and the
  // listing shows under "Hidden listings", so nothing is lost from view.
  if (outcome === "hidden" && resourceId && !(await hideListing(resourceId, note!))) redirect(`${PAGE}?error=gone`);
  const closed = await closeReport(id, seen, { outcome, note, admin: email });
  refresh();
  if (!closed) redirect(`${PAGE}?error=changed`);
  redirect(outcome === "edited" ? `/admin/resources/${resourceId}` : `${PAGE}?done=${outcome}`);
}

export async function restoreListing(resourceId: number) {
  await verifyAdmin();
  const restored = await restoreHiddenListing(resourceId);
  refresh();
  redirect(`${PAGE}?${restored ? "done=restored" : "error=gone"}`);
}
