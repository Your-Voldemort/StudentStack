// Wall-clock times in a named zone, without a date library (issue #142).
// Output is built from numbers, not Intl's own text, so the server and every
// browser print the same thing.

const OFFSET = /^([+-])(0\d|1[0-4]):([0-5]\d)$/;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/**
 * "UTC", a full region name such as "America/New_York", or an offset such as
 * "+05:30". Abbreviations are refused: EST, IST and CST each mean several things.
 */
export function isTimeZone(value: string): boolean {
  if (value === "UTC" || OFFSET.test(value)) return true;
  if (!/^[A-Za-z]+(\/[A-Za-z0-9_+-]+)+$/.test(value)) return false;
  try {
    formatter(value);
    return true;
  } catch {
    return false;
  }
}

/** Minutes ahead of UTC in `timeZone` at that instant. */
export function offsetMinutes(timeZone: string, ms: number): number {
  if (timeZone === "UTC") return 0;
  const fixed = OFFSET.exec(timeZone);
  if (fixed) return (fixed[1] === "-" ? -1 : 1) * (Number(fixed[2]) * 60 + Number(fixed[3]));
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(ms).map((p) => [p.type, Number(p.value)]));
  const local = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return Math.round((local - Math.floor(ms / 1000) * 1000) / MINUTE_MS);
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isClockTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * The instants that read as this date and time in the zone. Usually one; none
 * when the clocks skip it, two when the clocks go back over it.
 */
export function instantsFor(date: string, time: string, timeZone: string): number[] {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  const offsets = new Set([offsetMinutes(timeZone, asUtc - DAY_MS), offsetMinutes(timeZone, asUtc + DAY_MS)]);
  return [...offsets]
    .map((offset) => ({ offset, ms: asUtc - offset * MINUTE_MS }))
    .filter(({ offset, ms }) => offsetMinutes(timeZone, ms) === offset)
    .map(({ ms }) => ms)
    .sort((a, b) => a - b);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 1, 2026" */
export function formatCalendarDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/** "Dec 1, 2026 at 11:59 PM", as read on a clock in that zone. */
export function formatInstant(ms: number, timeZone: string): string {
  const local = new Date(ms + offsetMinutes(timeZone, ms) * MINUTE_MS).toISOString();
  const hour = Number(local.slice(11, 13));
  return `${formatCalendarDate(local.slice(0, 10))} at ${hour % 12 || 12}:${local.slice(14, 16)} ${hour < 12 ? "AM" : "PM"}`;
}

const ZONE_NAMES: Record<string, string> = {
  "Asia/Kolkata": "India",
  "Asia/Calcutta": "India",
  "Europe/London": "UK",
  "America/New_York": "US Eastern",
  "America/Chicago": "US Central",
  "America/Denver": "US Mountain",
  "America/Los_Angeles": "US Pacific",
};

/** "US Eastern time, UTC-5" at that instant, so daylight saving is included. */
export function describeZone(timeZone: string, ms: number): string {
  const offset = offsetMinutes(timeZone, ms);
  const abs = Math.abs(offset);
  const minutes = abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : "";
  const utc = offset === 0 ? "UTC" : `UTC${offset < 0 ? "-" : "+"}${Math.floor(abs / 60)}${minutes}`;
  if (timeZone === "UTC" || OFFSET.test(timeZone)) return utc;
  const name = ZONE_NAMES[timeZone] ?? timeZone.split("/").at(-1)!.replace(/_/g, " ");
  return `${name} time, ${utc}`;
}
