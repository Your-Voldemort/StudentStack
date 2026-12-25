import type { DeadlineDetails } from "@/db/schema";
import type { Resource } from "./resources";
import { describeZone, formatCalendarDate, formatInstant, instantsFor, isTimeZone, offsetMinutes } from "./time-zones";

// What the stored `deadline` timestamp means depends on its precision (issue #142):
//
//   time    — the provider states a time and zone. The timestamp is that instant.
//   date    — the provider states a date only.
//   unknown — nobody has checked (every row from before #142).
//
// For date and unknown, only the UTC calendar date of the timestamp is real.
// Its clock time is a leftover of how it was stored (00:00, 12:00 or 23:59 UTC)
// and must never be shown or used as a cutoff. Such a deadline counts as open
// until its date has ended everywhere on Earth: 12:00 UTC the next day, when it
// ends in UTC-12. deadlineStillOpen() in deadline-sql.ts is the SQL twin.
export type DeadlineInfo = { deadline: number | null; deadlineDetails?: DeadlineDetails | null };
export type DeadlinePrecision = DeadlineDetails["precision"] | "unknown";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function utcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// Details describe one particular deadline. If the date was changed without
// them, they no longer apply and the precision is unknown again.
function currentDetails(r: DeadlineInfo): DeadlineDetails | null {
  const details = r.deadlineDetails;
  if (!details || r.deadline === null) return null;
  if (details.precision === "date") return details.date === utcDate(r.deadline) ? details : null;
  return isTimeZone(details.timeZone) && instantsFor(details.date, details.time, details.timeZone).includes(r.deadline)
    ? details
    : null;
}

export function deadlinePrecision(r: DeadlineInfo): DeadlinePrecision {
  return currentDetails(r)?.precision ?? "unknown";
}

/** The provider's calendar date, YYYY-MM-DD. */
export function deadlineDate(r: DeadlineInfo & { deadline: number }): string {
  return currentDetails(r)?.date ?? utcDate(r.deadline);
}

/** The first moment the deadline has certainly passed. */
export function deadlineClosesAt(r: DeadlineInfo & { deadline: number }): number {
  if (deadlinePrecision(r) === "time") return r.deadline;
  return Date.parse(`${deadlineDate(r)}T00:00:00Z`) + 36 * HOUR_MS;
}

/** Where a deadline sits on the clock for "how long left": noon UTC when only the date is known. */
function countdownTarget(r: DeadlineInfo & { deadline: number }): number {
  if (deadlinePrecision(r) === "time") return r.deadline;
  return Date.parse(`${deadlineDate(r)}T12:00:00Z`);
}

type WithDeadline = DeadlineInfo & { deadline: number };
export function hasDeadline<T extends DeadlineInfo>(r: T): r is T & { deadline: number } {
  return r.deadline !== null;
}

// A deadline this close (in days) gets the visually distinct "closing
// soon" treatment on /deadlines (issue #32 acceptance criteria).
export const CLOSING_SOON_DAYS = 14;

// Urgency tiers for /deadlines card coloring (issue #80, inspired by
// Brabble.ai): ≤3 days critical, ≤7 days urgent, ≤14 days closing soon,
// anything further out upcoming.
export const CRITICAL_DAYS = 3;
export const URGENT_DAYS = 7;

export type UrgencyTier = "critical" | "urgent" | "closing-soon" | "upcoming" | "past";

export function isPastDeadline(r: WithDeadline, nowMs: number = Date.now()): boolean {
  return deadlineClosesAt(r) <= nowMs;
}

export function urgencyTier(r: WithDeadline, nowMs: number = Date.now()): UrgencyTier {
  if (isPastDeadline(r, nowMs)) return "past";
  const daysLeft = (countdownTarget(r) - nowMs) / DAY_MS;
  if (daysLeft <= CRITICAL_DAYS) return "critical";
  if (daysLeft <= URGENT_DAYS) return "urgent";
  if (daysLeft <= CLOSING_SOON_DAYS) return "closing-soon";
  return "upcoming";
}

export function isClosingSoon(r: WithDeadline, nowMs: number = Date.now()): boolean {
  const tier = urgencyTier(r, nowMs);
  return tier !== "past" && tier !== "upcoming";
}

export type DeadlineBuckets = {
  closingSoon: Resource[];
  upcoming: Resource[];
  past: Resource[];
};

// Splits deadline-bearing resources into the /deadlines page sections,
// each sorted soonest-first. Resources without a deadline are ignored.
export function partitionDeadlines(resources: Resource[], nowMs: number = Date.now()): DeadlineBuckets {
  const buckets: DeadlineBuckets = { closingSoon: [], upcoming: [], past: [] };
  for (const resource of resources.filter(hasDeadline).sort((a, b) => a.deadline - b.deadline)) {
    if (isPastDeadline(resource, nowMs)) buckets.past.push(resource);
    else if (isClosingSoon(resource, nowMs)) buckets.closingSoon.push(resource);
    else buckets.upcoming.push(resource);
  }
  return buckets;
}

/** "Dec 1, 2026", or "Dec 1, 2026 at 11:59 PM (US Eastern time, UTC-5)" when the time is confirmed. */
export function formatDeadline(r: WithDeadline): string {
  const details = currentDetails(r);
  if (details?.precision !== "time") return formatCalendarDate(deadlineDate(r));
  return `${formatInstant(r.deadline, details.timeZone)} (${describeZone(details.timeZone, r.deadline)})`;
}

const INDIA = "Asia/Kolkata";

/** A confirmed time in India time, or null if there is none or it is already India time. */
export function deadlineInIndia(r: WithDeadline): string | null {
  const details = currentDetails(r);
  if (details?.precision !== "time") return null;
  if (offsetMinutes(details.timeZone, r.deadline) === offsetMinutes(INDIA, r.deadline)) return null;
  return `${formatInstant(r.deadline, INDIA)} India time`;
}

/** Says how much is known about the closing time. */
export function deadlineNote(r: WithDeadline): string | null {
  const precision = deadlinePrecision(r);
  if (precision === "date") return "The provider gives a date but no closing time.";
  if (precision === "unknown") return "Closing time not confirmed. Check the provider's page.";
  const india = deadlineInIndia(r);
  return india ? `That is ${india}.` : null;
}

const RELATIVE_FORMAT = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// Open: "in 5 days", "tomorrow", "today", and "in 3 hours" for a confirmed
// time. Passed: "closed ...", never "today" (issue #118). Depends only on the
// two instants, never on the machine's zone, so the server and client agree.
export function relativeDeadline(r: WithDeadline, nowMs: number = Date.now()): string {
  if (deadlinePrecision(r) !== "time") {
    const days = (Date.parse(deadlineDate(r)) - Date.parse(utcDate(nowMs))) / DAY_MS;
    if (isPastDeadline(r, nowMs)) return `closed ${RELATIVE_FORMAT.format(days, "day")}`;
    // The date is over in UTC but not yet in every zone, and we don't know
    // which zone the provider uses.
    return days < 0 ? "may have just closed" : RELATIVE_FORMAT.format(days, "day");
  }
  const left = r.deadline - nowMs;
  if (left > 0) {
    if (left >= DAY_MS) return RELATIVE_FORMAT.format(Math.round(left / DAY_MS), "day");
    return left < HOUR_MS ? "in less than an hour" : RELATIVE_FORMAT.format(Math.floor(left / HOUR_MS), "hour");
  }
  const elapsed = -left;
  if (elapsed < HOUR_MS) return "closed just now";
  if (elapsed < DAY_MS) return `closed ${RELATIVE_FORMAT.format(-Math.floor(elapsed / HOUR_MS), "hour")}`;
  return `closed ${RELATIVE_FORMAT.format(-Math.floor(elapsed / DAY_MS), "day")}`;
}
