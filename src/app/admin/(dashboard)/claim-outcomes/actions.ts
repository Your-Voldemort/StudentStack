"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/admin/auth";
import { removeClaimReports } from "@/lib/claim-outcome-store";

const PAGE = "/admin/claim-outcomes";

/** Removes abusive reports (issue #149). Never changes the offer itself. */
export async function removeReports(id: number, scope: "one" | "account") {
  await verifyAdmin();
  if (!Number.isSafeInteger(id) || id <= 0 || !["one", "account"].includes(scope)) throw new Error("Invalid removal");
  const removed = await removeClaimReports(id, scope);
  revalidatePath(PAGE);
  redirect(`${PAGE}?removed=${removed}`);
}
