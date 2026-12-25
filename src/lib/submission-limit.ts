import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

// Per-account cap on /submit attempts (issue #148), separate from the cap on
// offers waiting for review. A fixed window: all attempts may be used at once,
// and the count starts over one window after the first of them.
export const SUBMISSION_ATTEMPTS = 10;
export const SUBMISSION_WINDOW_MINUTES = 60;

const attempts = schema.submissionAttempts;
const windowLength = sql.raw(`interval '${SUBMISSION_WINDOW_MINUTES} minutes'`);
const windowEnded = sql`${attempts.windowStart} <= now() - ${windowLength}`;

export type SubmissionAttempt = { ok: true } | { ok: false; retryAfterMinutes: number };

/**
 * Counts one attempt and says whether it is allowed. A single upsert on the
 * database's clock, so parallel requests and app instances share one count.
 * Throws when the database fails; the caller must not treat that as allowed.
 */
export async function takeSubmissionAttempt(userId: string): Promise<SubmissionAttempt> {
  const [row] = await db
    .insert(attempts)
    .values({ userId, windowStart: sql`now()`, attempts: 1 })
    .onConflictDoUpdate({
      target: attempts.userId,
      set: {
        attempts: sql`case when ${windowEnded} then 1 else least(${attempts.attempts} + 1, ${sql.raw(String(SUBMISSION_ATTEMPTS + 1))}) end`,
        windowStart: sql`case when ${windowEnded} then now() else ${attempts.windowStart} end`,
      },
    })
    .returning({
      attempts: attempts.attempts,
      secondsLeft: sql<string>`extract(epoch from ${attempts.windowStart} + ${windowLength} - now())`,
    });
  if (!row) throw new Error("submission attempt was not recorded");
  if (row.attempts <= SUBMISSION_ATTEMPTS) return { ok: true };
  return { ok: false, retryAfterMinutes: Math.max(1, Math.ceil(Number(row.secondsLeft) / 60)) };
}
