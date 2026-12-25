import type { DeadlineDetails } from "@/db/schema";
import { isCheckedDate, isOfficialSourceUrl } from "@/lib/source-facts";
import { instantsFor, isCalendarDate, isClockTime, isTimeZone } from "@/lib/time-zones";

export type ParsedDeadline =
  | { ok: true; deadline: Date | null; deadlineDetails: DeadlineDetails | null }
  | { ok: false; errors: string[] };

/** Validates the admin form's deadline (issue #142). Rejects bad input instead of dropping it. */
export function parseDeadline(formData: FormData, now = new Date()): ParsedDeadline {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const errors: string[] = [];
  const date = text("deadline");
  const precision = text("deadlinePrecision");
  const time = text("deadlineTime");
  const timeZone = text("deadlineTimeZone");

  if (date && !isCalendarDate(date)) return { ok: false, errors: ["Deadline: enter a real date."] };
  if (!["", "date", "time"].includes(precision)) return { ok: false, errors: ["Deadline: choose an option from the list."] };
  if (!date && (precision || time)) errors.push("Deadline: add the date, or clear the time and choose “Not confirmed”.");
  if (precision !== "time" && time) {
    errors.push("Deadline: clear the time, or choose “Source gives a time and time zone”.");
  }

  let deadline = date ? new Date(`${date}T00:00:00Z`) : null;
  if (precision === "time") {
    if (!isClockTime(time)) errors.push("Deadline: add the closing time from the source.");
    if (!isTimeZone(timeZone)) {
      errors.push("Deadline: add the time zone as a region such as America/New_York, an offset such as +05:30, or UTC. Short names like EST or IST are unclear.");
    }
    if (date && isClockTime(time) && isTimeZone(timeZone)) {
      const instants = instantsFor(date, time, timeZone);
      if (instants.length === 1) deadline = new Date(instants[0]);
      else {
        errors.push(
          `Deadline: the clocks change in ${timeZone} that day, so this time ${instants.length ? "happens twice" : "doesn't exist"}. Check the source, and use an offset such as -05:00.`,
        );
      }
    }
  }
  if (!precision) return errors.length ? { ok: false, errors } : { ok: true, deadline, deadlineDetails: null };

  const sourceUrl = text("deadlineSourceUrl");
  const checkedOn = text("deadlineCheckedOn");
  if (!isOfficialSourceUrl(sourceUrl)) errors.push("Deadline: add the official page, starting with https://.");
  if (!isCheckedDate(checkedOn, now)) errors.push("Deadline: add the date you checked the page. It can't be in the future.");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    deadline,
    deadlineDetails:
      precision === "time"
        ? { precision, date, time, timeZone, sourceUrl, checkedOn }
        : { precision: "date", date, sourceUrl, checkedOn },
  };
}
