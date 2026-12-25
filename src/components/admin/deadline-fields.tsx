import type { Resource } from "@/lib/resources";
import { deadlineDate, deadlinePrecision, hasDeadline } from "@/lib/deadlines";

const INPUT = "border-line rounded border px-3 py-2";
const COMMON_ZONES = [
  "UTC", "Asia/Kolkata", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "Europe/London", "Europe/Paris", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "-12:00",
];

// Admin inputs for the deadline (issue #142), validated by parseDeadline().
export function DeadlineFields({ value }: { value: Pick<Resource, "deadline" | "deadlineDetails"> }) {
  const precision = hasDeadline(value) ? deadlinePrecision(value) : "unknown";
  const details = precision === "unknown" ? null : value.deadlineDetails;
  return (
    <fieldset className="border-line flex flex-col gap-3 rounded border px-3 py-3 text-sm">
      <legend className="px-1">Deadline</legend>
      <label className="flex flex-col gap-1">
        Deadline date, as the provider writes it
        <input name="deadline" type="date" defaultValue={hasDeadline(value) ? deadlineDate(value) : ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        What the official source says
        <select name="deadlinePrecision" defaultValue={details?.precision ?? ""} className={INPUT}>
          <option value="">Not confirmed</option>
          <option value="date">Source gives a date only</option>
          <option value="time">Source gives a time and time zone</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Closing time (only if the source gives one)
        <input name="deadlineTime" type="time" defaultValue={details?.precision === "time" ? details.time : ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        Time zone of that time
        <input
          name="deadlineTimeZone"
          list="deadline-time-zones"
          placeholder="America/New_York"
          autoComplete="off"
          defaultValue={details?.precision === "time" ? details.timeZone : ""}
          aria-describedby="deadline-time-zone-help"
          className={INPUT}
        />
        <span id="deadline-time-zone-help">
          A region (America/New_York), an offset (+05:30) or UTC. “Anywhere on Earth” is -12:00.
        </span>
      </label>
      <datalist id="deadline-time-zones">
        {COMMON_ZONES.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      <label className="flex flex-col gap-1">
        Deadline source URL (needed unless “Not confirmed”)
        <input
          name="deadlineSourceUrl"
          type="url"
          maxLength={500}
          placeholder="https://"
          defaultValue={details?.sourceUrl ?? ""}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1">
        Date you checked the deadline (needed unless “Not confirmed”)
        <input name="deadlineCheckedOn" type="date" defaultValue={details?.checkedOn ?? ""} className={INPUT} />
      </label>
    </fieldset>
  );
}
