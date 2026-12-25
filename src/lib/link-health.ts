import type { DeadlineDetails } from "@/db/schema";
import { isPastDeadline } from "@/lib/deadlines";
import { assertPublicUrl, isRedirectStatus, UrlRejectedError, type UrlRejectionReason } from "./ssrf";

// Cap the redirect chain: endless or attacker-controlled redirect loops must
// not turn the weekly cron into an unbounded fetch loop.
const MAX_REDIRECTS = 5;

// What one check proved about a link (issue #139). This is the outcome of a
// check, not a stored resource status:
//   healthy      — the final response was 2xx
//   broken       — the server said the page is gone (404/410)
//   inconclusive — anything else: bot walls, rate limits, server errors,
//                  timeouts, and URLs the SSRF guard refused to fetch
export type InconclusiveReason =
  | "http_status"
  | "network_error"
  | "timeout"
  | "too_many_redirects"
  | UrlRejectionReason;

export type CheckResult =
  | { outcome: "healthy"; httpStatus: number }
  | { outcome: "broken"; httpStatus: number }
  | { outcome: "inconclusive"; reason: InconclusiveReason; httpStatus?: number };

export function classifyHttpStatus(httpStatus: number): CheckResult {
  if (httpStatus >= 200 && httpStatus < 300) return { outcome: "healthy", httpStatus };
  if (httpStatus === 404 || httpStatus === 410) return { outcome: "broken", httpStatus };
  return { outcome: "inconclusive", reason: "http_status", httpStatus };
}

/** The guard refused the URL as unsafe or malformed: an operator should look at it. */
export function isRejectedUrl(result: CheckResult): boolean {
  return (
    result.outcome === "inconclusive" &&
    (result.reason === "blocked_address" || result.reason === "invalid_url")
  );
}

export type LinkHealthStatus = "active" | "broken" | "expired";

export type StatusTransition = {
  status: LinkHealthStatus;
  consecutiveFailures: number;
};

// Consecutive runs that must find a link gone before students see it as broken.
const FAILURES_BEFORE_BROKEN = 2;

// Pure transition for the weekly cron (issues #76, #139). Link checks only
// move a resource between 'active' and 'broken'; 'expired' comes from
// deadlines or an admin, and is never set or undone here.
export function resolveStatusTransition(args: {
  previousStatus: LinkHealthStatus;
  consecutiveFailures: number;
  result: CheckResult;
}): StatusTransition {
  const { previousStatus, result } = args;
  if (result.outcome === "inconclusive") {
    // Proves nothing either way, and breaks any run of definitive failures.
    return { status: previousStatus, consecutiveFailures: 0 };
  }
  if (result.outcome === "healthy") {
    return { status: previousStatus === "expired" ? "expired" : "active", consecutiveFailures: 0 };
  }
  const consecutiveFailures = args.consecutiveFailures + 1;
  return {
    status: previousStatus === "active" && consecutiveFailures >= FAILURES_BEFORE_BROKEN ? "broken" : previousStatus,
    consecutiveFailures,
  };
}

function inconclusiveFromError(error: unknown): CheckResult {
  if (error instanceof UrlRejectedError) return { outcome: "inconclusive", reason: error.reason };
  const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  return { outcome: "inconclusive", reason: timedOut ? "timeout" : "network_error" };
}

export async function checkUrl(url: string, timeoutMs = 8000): Promise<CheckResult> {
  const follow = async (method: "HEAD" | "GET"): Promise<CheckResult> => {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      // SSRF: refuse to fetch anything that doesn't resolve to a public IP.
      await assertPublicUrl(current);
      const res = await fetch(current, {
        method,
        // Redirects are followed manually (capped) so every hop is
        // re-validated against the SSRF guard — fetch's built-in "follow"
        // cannot do that, and would happily chase a redirect to 169.254.169.254.
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const location = isRedirectStatus(res.status) ? res.headers.get("location") : null;
      if (!location) return classifyHttpStatus(res.status);
      try {
        current = new URL(location, current).toString();
      } catch {
        return classifyHttpStatus(res.status);
      }
      if (res.status === 303) method = "GET";
    }
    return { outcome: "inconclusive", reason: "too_many_redirects" };
  };

  try {
    const head = await follow("HEAD");
    if (head.httpStatus !== 405 && head.httpStatus !== 501) return head;
  } catch (error) {
    // A refused URL stays refused; retrying with GET would not change that.
    if (error instanceof UrlRejectedError) return inconclusiveFromError(error);
  }
  // HEAD is unsupported or failed at the network level: ask again with GET.
  try {
    return await follow("GET");
  } catch (error) {
    return inconclusiveFromError(error);
  }
}

// Minimal fixed-size worker pool — no new dependency for what a loop of
// `limit` self-refilling workers does in ~10 lines.
export async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let index = 0;
  async function runNext(): Promise<void> {
    const current = index++;
    if (current >= items.length) return;
    await worker(items[current]);
    return runNext();
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runNext));
}

if (process.argv[1] && process.argv[1].endsWith("link-health.ts")) {
  const gone = classifyHttpStatus(404);
  console.assert(classifyHttpStatus(200).outcome === "healthy", "200 should be healthy");
  console.assert(gone.outcome === "broken", "404 should be broken");
  console.assert(classifyHttpStatus(429).outcome === "inconclusive", "429 should be inconclusive");

  // Issue #139: first 404 → still active, second consecutive → broken,
  // success → active with a reset counter.
  const first = resolveStatusTransition({ previousStatus: "active", consecutiveFailures: 0, result: gone });
  console.assert(first.status === "active" && first.consecutiveFailures === 1, "first failure should stay active");
  const second = resolveStatusTransition({ previousStatus: "active", consecutiveFailures: 1, result: gone });
  console.assert(second.status === "broken" && second.consecutiveFailures === 2, "second consecutive failure should mark broken");
  const healed = resolveStatusTransition({ previousStatus: "broken", consecutiveFailures: 2, result: classifyHttpStatus(200) });
  console.assert(healed.status === "active" && healed.consecutiveFailures === 0, "success should reset to active");

  const seen: number[] = [];
  runWithConcurrency([1, 2, 3, 4, 5], 2, async (n) => {
    seen.push(n);
  }).then(() => {
    console.assert(seen.length === 5, `expected all 5 items processed, got ${seen.length}`);
    console.log("OK: link-health pure logic self-check passed");
  });
}

// Deadline expiry (issue #83), applied by the weekly link-health cron
// before it checks links. A live resource whose deadline has passed (see
// deadlines.ts: a date with no confirmed time runs until it ends everywhere) is
// either finished (no recurrence → 'expired') or will open again
// (recurrence set → clear the stale deadline and keep the "Opens again
// ~<recurrence>" label).
export type DeadlineRollover = { action: "expire" } | { action: "clear_deadline" } | null;

export function deadlineRollover(
  r: {
    deadline: Date | null;
    deadlineDetails?: DeadlineDetails | null;
    recurrence: string | null;
    status: LinkHealthStatus;
  },
  nowMs: number,
): DeadlineRollover {
  if (!r.deadline || r.status === "expired") return null;
  if (!isPastDeadline({ deadline: r.deadline.getTime(), deadlineDetails: r.deadlineDetails }, nowMs)) return null;
  return r.recurrence?.trim() ? { action: "clear_deadline" } : { action: "expire" };
}
