"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/admin/auth";
import { closeObservation } from "@/lib/deadline-watch/store";

const PAGE = "/admin/deadline-watch";

/** Marks one observation handled (issue #143). Changing the date stays a separate, manual edit. */
export async function reviewObservation(id: number, status: "reviewed" | "dismissed") {
  const { email } = await verifyAdmin();
  if (!Number.isSafeInteger(id) || id <= 0 || !["reviewed", "dismissed"].includes(status)) {
    throw new Error("Invalid review");
  }
  const closed = await closeObservation(id, status, email);
  revalidatePath("/admin");
  revalidatePath(PAGE);
  redirect(closed ? `${PAGE}?done=${status}` : `${PAGE}?error=closed`);
}
