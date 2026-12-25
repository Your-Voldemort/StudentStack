// Checks shared by the admin-entered, source-backed facts (issues #144, #146).

export function isOfficialSourceUrl(value: string): boolean {
  if (value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** A real YYYY-MM-DD date that isn't in the future. */
export function isCheckedDate(value: string, now: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  // "Today" for an admin can be up to 14 hours ahead of UTC.
  return date.getTime() <= now.getTime() + 14 * 3_600_000;
}

const checkedDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatCheckedDate(checkedOn: string): string {
  return checkedDate.format(new Date(`${checkedOn}T00:00:00Z`));
}
