"use server";

import { isApprovedResource } from "@/lib/bookmarks";
import { deleteClaimReport, saveClaimReport } from "@/lib/claim-outcome-store";
import { MAX_REPORTS_PER_DAY, isClaimOutcome } from "@/lib/claim-outcomes";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type ClaimActionResult = { ok: true } | { ok: false; error: string };

const GONE = "That offer no longer exists.";

// Server Actions can be called directly, so each one checks the session and
// its arguments. The user id always comes from the session.
async function currentUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function validId(id: unknown): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0;
}

/** Saves or replaces the student's report on one offer (issue #149). Changes nothing about the offer. */
export async function submitClaimReport(resourceId: number, outcome: string): Promise<ClaimActionResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Sign in to tell us what happened." };
  if (!validId(resourceId)) return { ok: false, error: GONE };
  if (!isClaimOutcome(outcome)) return { ok: false, error: "Choose what happened from the list." };
  try {
    if (!(await isApprovedResource(resourceId))) return { ok: false, error: GONE };
    if (!(await saveClaimReport(userId, resourceId, outcome))) {
      return { ok: false, error: `You can report on ${MAX_REPORTS_PER_DAY} offers a day. Try again tomorrow.` };
    }
  } catch (error) {
    console.warn("[claim-outcomes] save failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, error: "We couldn’t save your answer. Try again." };
  }
  return { ok: true };
}

/** Works even if the offer has since been taken down. */
export async function deleteMyClaimReport(resourceId: number): Promise<ClaimActionResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Sign in again to remove your answer." };
  if (!validId(resourceId)) return { ok: false, error: GONE };
  try {
    await deleteClaimReport(userId, resourceId);
  } catch (error) {
    console.warn("[claim-outcomes] delete failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, error: "We couldn’t remove your answer. Try again." };
  }
  return { ok: true };
}
