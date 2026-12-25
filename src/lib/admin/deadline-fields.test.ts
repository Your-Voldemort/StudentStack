import { describe, expect, it } from "vitest";
import { parseDeadline } from "./deadline-fields";

const now = new Date("2026-12-26T12:00:00Z");
const exact = {
  deadline: "2027-01-15", deadlinePrecision: "time", deadlineTime: "17:00", deadlineTimeZone: "America/New_York",
  deadlineSourceUrl: "https://example.com/dates", deadlineCheckedOn: "2026-12-25",
};
const source = { sourceUrl: "https://example.com/dates", checkedOn: "2026-12-25" };
const parse = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [name, value] of Object.entries(fields)) fd.set(name, value);
  return parseDeadline(fd, now);
};

describe("parseDeadline", () => {
  it("keeps an exact time, a date only, and an unconfirmed date apart", () => {
    expect(parse(exact)).toEqual({
      ok: true,
      deadline: new Date("2027-01-15T22:00:00Z"),
      deadlineDetails: { precision: "time", date: "2027-01-15", time: "17:00", timeZone: "America/New_York", ...source },
    });
    expect(parse({ ...exact, deadlinePrecision: "date", deadlineTime: "" })).toEqual({
      ok: true,
      deadline: new Date("2027-01-15T00:00:00Z"),
      deadlineDetails: { precision: "date", date: "2027-01-15", ...source },
    });
    expect(parse({ deadline: "2027-01-15" })).toEqual({ ok: true, deadline: new Date("2027-01-15T00:00:00Z"), deadlineDetails: null });
    expect(parse({})).toEqual({ ok: true, deadline: null, deadlineDetails: null });
  });

  it.each<[string, Record<string, string>, RegExp]>([
    ["an impossible date", { deadline: "2027-02-30" }, /real date/],
    ["an unknown option", { ...exact, deadlinePrecision: "hour" }, /from the list/],
    ["a time without a date", { ...exact, deadline: "" }, /add the date/],
    ["a missing time", { ...exact, deadlineTime: "" }, /closing time/],
    ["a missing zone", { ...exact, deadlineTimeZone: "" }, /time zone as a region/],
    ["an unclear zone", { ...exact, deadlineTimeZone: "EST" }, /EST or IST are unclear/],
    ["a time marked as date only", { ...exact, deadlinePrecision: "date" }, /clear the time/],
    ["a time marked as not confirmed", { ...exact, deadlinePrecision: "" }, /clear the time/],
    ["a skipped time", { ...exact, deadline: "2027-03-14", deadlineTime: "02:30" }, /doesn't exist/],
    ["a repeated time", { ...exact, deadline: "2026-11-01", deadlineTime: "01:30" }, /happens twice/],
    ["a missing source", { ...exact, deadlineSourceUrl: "" }, /official page/],
    ["a missing check date", { ...exact, deadlineCheckedOn: "" }, /date you checked/],
  ])("rejects %s", (_name, fields, message) => {
    const result = parse(fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toMatch(message);
  });
});
