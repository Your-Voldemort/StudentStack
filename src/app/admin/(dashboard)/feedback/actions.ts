"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";

export async function updateFeedbackStatus(id: number, status: string) {
  await verifyAdmin();
  if (!Number.isSafeInteger(id) || id <= 0 ||
      !["inbox", "resolved", "later", "deleted"].includes(status)) {
    throw new Error("Invalid feedback update");
  }
  await db.update(schema.feedback)
    .set({ status: status as "inbox" | "resolved" | "later" | "deleted" })
    .where(eq(schema.feedback.id, id));
  revalidatePath("/admin/feedback");
}
