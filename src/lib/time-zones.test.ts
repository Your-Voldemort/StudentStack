import { describe, expect, it } from "vitest";
import { describeZone, formatInstant, instantsFor, isCalendarDate, isClockTime, isTimeZone, offsetMinutes } from "./time-zones";

const iso = (date: string, time: string, zone: string) => instantsFor(date, time, zone).map((ms) => new Date(ms).toISOString());

describe("time zones", () => {
  it.each(["UTC", "Asia/Kolkata", "America/Argentina/Buenos_Aires", "+05:30", "-12:00", "+14:00"])("accepts %s", (z) =>
    expect(isTimeZone(z)).toBe(true));
  it.each(["", "EST", "IST", "Pacific Time", "America/Nowhere", "+5:30", "+15:00", "GMT+5", "../etc"])("refuses %j", (z) =>
    expect(isTimeZone(z)).toBe(false));

  it("finds the instant for regions and offsets", () => {
    expect(iso("2026-12-01", "23:59", "America/New_York")).toEqual(["2026-12-02T04:59:00.000Z"]);
    expect(iso("2026-12-01", "00:00", "Asia/Kolkata")).toEqual(["2026-11-30T18:30:00.000Z"]);
    expect(iso("2026-12-01", "23:59", "-12:00")).toEqual(["2026-12-02T11:59:00.000Z"]);
    expect(iso("2026-12-01", "09:00", "Pacific/Kiritimati")).toEqual(["2026-11-30T19:00:00.000Z"]);
  });

  it("reports times the clocks skip or repeat", () => {
    expect(iso("2026-03-08", "02:30", "America/New_York")).toEqual([]);
    expect(iso("2026-11-01", "01:30", "America/New_York")).toEqual(["2026-11-01T05:30:00.000Z", "2026-11-01T06:30:00.000Z"]);
    expect(iso("2026-03-08", "03:00", "America/New_York")).toEqual(["2026-03-08T07:00:00.000Z"]);
    expect(iso("2026-11-01", "02:00", "America/New_York")).toEqual(["2026-11-01T07:00:00.000Z"]);
  });

  it("prints the same text everywhere", () => {
    const ms = Date.parse("2026-07-01T00:05:00Z");
    expect(formatInstant(ms, "UTC")).toBe("Jul 1, 2026 at 12:05 AM");
    expect(formatInstant(ms, "Europe/London")).toBe("Jul 1, 2026 at 1:05 AM");
    expect(formatInstant(Date.parse("2026-07-01T12:00:00Z"), "UTC")).toBe("Jul 1, 2026 at 12:00 PM");
    expect(describeZone("Europe/London", ms)).toBe("UK time, UTC+1");
    expect(describeZone("Europe/London", Date.parse("2026-12-01T00:00:00Z"))).toBe("UK time, UTC");
    expect(describeZone("America/St_Johns", ms)).toBe("St Johns time, UTC-2:30");
    expect(describeZone("-12:00", ms)).toBe("UTC-12");
    expect(offsetMinutes("Asia/Kolkata", ms)).toBe(330);
  });

  it("checks dates and clock times", () => {
    expect(["2026-02-28", "2028-02-29"].every(isCalendarDate)).toBe(true);
    expect(["2026-02-29", "2026-13-01", "20261201", ""].some(isCalendarDate)).toBe(false);
    expect(["00:00", "23:59"].every(isClockTime)).toBe(true);
    expect(["24:00", "9:00", "12:60", ""].some(isClockTime)).toBe(false);
  });
});
