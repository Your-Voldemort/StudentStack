import { describe, it, expect } from "vitest";
import {
  CLOSING_SOON_DAYS,
  CRITICAL_DAYS,
  URGENT_DAYS,
  deadlineClosesAt,
  deadlineInIndia,
  deadlineNote,
  deadlinePrecision,
  formatDeadline,
  isClosingSoon,
  isPastDeadline,
  partitionDeadlines,
  relativeDeadline,
  urgencyTier,
} from "./deadlines";
import { buildIcsFeed, buildRssFeed, FEED_CACHE_CONTROL } from "./deadline-feeds";
import type { Resource } from "./resources";
import { instantsFor } from "./time-zones";

const NOW = new Date("2026-10-08T12:00:00Z").getTime();
const DAY = 86_400_000;
const HOUR = 3_600_000;

function makeResource(deadline: number | null): Resource {
  return {
    id: 1,
    slug: "sample",
    name: "Sample",
    tagline: null,
    description: "A sample resource.",
    url: "https://example.com",
    hasStaticClaimUrl: true,
    categoryId: 1,
    categorySlug: "development-tools",
    categoryName: "Development Tools",
    categoryIcon: "dev",
    tags: [],
    region: "Global",
    regions: [],
    regionLocked: false,
    costType: "free",
    verificationNeeded: null,
    creditCardRequired: null,
    duration: null,
    status: "active",
    lastVerifiedAt: null,
    deadline,
  };
}

// How each precision looks once stored. A date without a confirmed time may
// carry any clock time, depending on where it came from.
const source = { sourceUrl: "https://example.com/dates", checkedOn: "2026-10-01" };
const unknown = (iso: string) => ({ deadline: Date.parse(iso), deadlineDetails: null });
const dateOnly = (date: string, clock = "00:00:00") => ({
  deadline: Date.parse(`${date}T${clock}Z`),
  deadlineDetails: { precision: "date" as const, date, ...source },
});
const timed = (date: string, time: string, timeZone: string) => ({
  deadline: instantsFor(date, time, timeZone)[0],
  deadlineDetails: { precision: "time" as const, date, time, timeZone, ...source },
});
const at = (iso: string) => Date.parse(iso);

describe("partitionDeadlines", () => {
  it("splits resources into closing-soon, upcoming, and past buckets", () => {
    const resources = [
      makeResource(NOW + 60 * DAY),
      makeResource(null),
      makeResource(NOW + 3 * DAY),
      makeResource(NOW - 5 * DAY),
      makeResource(NOW + 30 * DAY),
      makeResource(NOW - 2 * DAY),
      makeResource(NOW + DAY),
    ];
    const { closingSoon, upcoming, past } = partitionDeadlines(resources, NOW);
    expect(closingSoon.map((r) => r.deadline)).toEqual([NOW + DAY, NOW + 3 * DAY]);
    expect(upcoming.map((r) => r.deadline)).toEqual([NOW + 30 * DAY, NOW + 60 * DAY]);
    expect(past.map((r) => r.deadline)).toEqual([NOW - 5 * DAY, NOW - 2 * DAY]);
  });

  it("ignores resources without a deadline", () => {
    const { closingSoon, upcoming, past } = partitionDeadlines([makeResource(null)], NOW);
    expect(closingSoon).toEqual([]);
    expect(upcoming).toEqual([]);
    expect(past).toEqual([]);
  });
});

describe("a deadline without a confirmed time", () => {
  const clocks = ["00:00:00", "12:00:00", "23:59:59"];

  it("means the same day however it was stored, and never shows a time", () => {
    for (const clock of clocks) {
      for (const r of [unknown(`2026-10-20T${clock}Z`), dateOnly("2026-10-20", clock)]) {
        expect(formatDeadline(r)).toBe("Oct 20, 2026");
        expect(deadlineClosesAt(r)).toBe(at("2026-10-21T12:00:00Z"));
      }
    }
    expect(deadlinePrecision(unknown("2026-10-20T23:59:59Z"))).toBe("unknown");
    expect(deadlineNote(unknown("2026-10-20T12:00:00Z"))).toMatch(/not confirmed/);
    expect(deadlineNote(dateOnly("2026-10-20"))).toMatch(/a date but no closing time/);
  });

  it("stays open until the date has ended everywhere", () => {
    const r = unknown("2026-10-20T12:00:00Z");
    // 23:59 on Oct 20 in UTC-12, then midnight there.
    expect(isPastDeadline(r, at("2026-10-21T11:59:59Z"))).toBe(false);
    expect(isPastDeadline(r, at("2026-10-21T12:00:00Z"))).toBe(true);
    expect(urgencyTier(r, at("2026-10-21T11:59:59Z"))).toBe("critical");
    expect(urgencyTier(r, at("2026-10-21T12:00:00Z"))).toBe("past");
  });

  it.each([
    ["2026-10-15T09:00:00Z", "in 5 days"],
    ["2026-10-19T23:59:00Z", "tomorrow"],
    ["2026-10-20T00:00:00Z", "today"],
    ["2026-10-20T23:59:00Z", "today"],
    ["2026-10-21T00:30:00Z", "may have just closed"],
    ["2026-10-21T12:00:00Z", "closed yesterday"],
    ["2026-10-23T00:00:00Z", "closed 3 days ago"],
  ])("at %s reads “%s”", (now, label) => {
    for (const clock of clocks) expect(relativeDeadline(unknown(`2026-10-20T${clock}Z`), at(now))).toBe(label);
  });

  it("doesn't trust details that belong to another date", () => {
    const moved = { ...dateOnly("2026-10-20"), deadline: at("2027-10-19T12:00:00Z") };
    expect([deadlinePrecision(moved), formatDeadline(moved)]).toEqual(["unknown", "Oct 19, 2027"]);
    const movedTime = { ...timed("2026-10-20", "17:00", "UTC"), deadline: at("2027-10-19T12:00:00Z") };
    expect([deadlinePrecision(movedTime), formatDeadline(movedTime)]).toEqual(["unknown", "Oct 19, 2027"]);
  });
});

describe("a deadline with a confirmed time", () => {
  it("keeps the instant when India is already on the next day", () => {
    const r = timed("2026-12-01", "23:59", "America/New_York");
    expect(new Date(r.deadline).toISOString()).toBe("2026-12-02T04:59:00.000Z");
    expect(formatDeadline(r)).toBe("Dec 1, 2026 at 11:59 PM (US Eastern time, UTC-5)");
    expect(deadlineNote(r)).toBe("That is Dec 2, 2026 at 10:29 AM India time.");
    expect(isPastDeadline(r, r.deadline - 1)).toBe(false);
    expect(isPastDeadline(r, r.deadline)).toBe(true);
  });

  it("follows daylight saving on both sides of the change", () => {
    const [before, after] = [timed("2026-10-31", "17:00", "America/New_York"), timed("2026-11-02", "17:00", "America/New_York")];
    expect(new Date(before.deadline).toISOString()).toBe("2026-10-31T21:00:00.000Z");
    expect(new Date(after.deadline).toISOString()).toBe("2026-11-02T22:00:00.000Z");
    expect(formatDeadline(before)).toContain("5:00 PM (US Eastern time, UTC-4)");
    expect(formatDeadline(after)).toContain("5:00 PM (US Eastern time, UTC-5)");
  });

  it("needs no conversion for a time already in India", () => {
    const r = timed("2026-07-23", "23:59", "Asia/Kolkata");
    expect(formatDeadline(r)).toBe("Jul 23, 2026 at 11:59 PM (India time, UTC+5:30)");
    expect([deadlineNote(r), deadlineInIndia(r)]).toEqual([null, null]);
  });

  it("counts down in hours, and never calls a passed deadline 'today' (issue #118)", () => {
    const r = timed("2026-10-20", "18:00", "UTC");
    const label = (ms: number) => relativeDeadline(r, r.deadline + ms);
    expect(label(-5 * DAY)).toBe("in 5 days");
    expect(label(-3 * HOUR)).toBe("in 3 hours");
    expect(label(-1)).toBe("in less than an hour");
    expect(label(0)).toBe("closed just now");
    expect(label(HOUR)).toBe("closed 1 hour ago");
    expect(label(DAY - 1)).toBe("closed 23 hours ago");
    expect(label(DAY)).toBe("closed yesterday");
    expect(label(3 * DAY)).toBe("closed 3 days ago");
  });
});

describe("urgencyTier and isClosingSoon (issue #80)", () => {
  it.each([
    [CRITICAL_DAYS, "critical"],
    [CRITICAL_DAYS + 1, "urgent"],
    [URGENT_DAYS, "urgent"],
    [URGENT_DAYS + 1, "closing-soon"],
    [CLOSING_SOON_DAYS, "closing-soon"],
    [CLOSING_SOON_DAYS + 1, "upcoming"],
    [-2, "past"],
  ])("%i days away is %s, with or without a confirmed time", (days, tier) => {
    const date = new Date(NOW + days * DAY).toISOString().slice(0, 10);
    for (const r of [timed(date, "12:00", "UTC"), dateOnly(date), unknown(`${date}T23:59:59Z`)]) {
      expect(urgencyTier(r, NOW)).toBe(tier);
      expect(isClosingSoon(r, NOW)).toBe(!["upcoming", "past"].includes(tier));
    }
  });
});

function makeFeedResource(overrides: Partial<Resource> = {}): Resource {
  return {
    id: 7,
    slug: "sample-scholarship",
    name: "Sample Scholarship",
    tagline: "Full tuition for one year",
    description: "A sample scholarship.",
    url: "https://example.com/claim",
    hasStaticClaimUrl: true,
    categoryId: 1,
    categorySlug: "development-tools",
    categoryName: "Development Tools",
    categoryIcon: "dev",
    tags: [],
    region: "Global",
    regions: [],
    regionLocked: false,
    costType: "scholarship",
    verificationNeeded: null,
    creditCardRequired: null,
    duration: null,
    status: "active",
    lastVerifiedAt: null,
    deadline: NOW + 5 * DAY,
    amount: "$5,000",
    provider: "Example Foundation",
    recurrence: "Feb",
    ...overrides,
  };
}

const FEED_ORIGIN = "https://example.org";

// Real iCalendar parsers unfold content lines before interpreting them;
// unfold here too so content assertions aren't tripped by line folding.
function unfoldIcs(body: string): string {
  return body.replace(/\r\n /g, "");
}

describe("buildIcsFeed (issue #80)", () => {
  it("emits a valid VCALENDAR with one VEVENT per deadline", () => {
    const body = buildIcsFeed(
      [makeFeedResource(), makeFeedResource({ id: 8, deadline: NOW + 10 * DAY })],
      { origin: FEED_ORIGIN, nowMs: NOW },
    );
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("VERSION:2.0");
    expect(body).toContain("END:VCALENDAR");
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(body).toContain("UID:deadline-7@studentstack");
  });

  it("includes SUMMARY, all-day DTSTART, URL, and a -P1D VALARM", () => {
    const body = unfoldIcs(
      buildIcsFeed([makeFeedResource({ deadline: NOW + 5 * DAY })], {
        origin: FEED_ORIGIN,
        nowMs: NOW,
      }),
    );
    expect(body).toContain("SUMMARY:[StudentStack] Sample Scholarship deadline");
    // All-day event on the deadline date (2026-10-13).
    expect(body).toContain("DTSTART;VALUE=DATE:20261013");
    expect(body).toContain("URL:https://example.com/claim");
    expect(body).toContain("BEGIN:VALARM");
    expect(body).toContain("TRIGGER:-P1D");
    expect(body).toContain("ACTION:DISPLAY");
  });

  it("packs tagline, amount, and claim link into DESCRIPTION", () => {
    const body = unfoldIcs(buildIcsFeed([makeFeedResource()], { origin: FEED_ORIGIN, nowMs: NOW }));
    // DESCRIPTION may fold across lines (>75 chars), so check the unfolded body.
    expect(body).toContain("Full tuition for one year");
    expect(body).toContain("Value: $5\\,000");
    expect(body).toContain("Provider: Example Foundation");
    expect(body).toContain("https://example.com/claim");
  });

  it("folds content lines longer than 75 octets per RFC 5545", () => {
    const body = buildIcsFeed([makeFeedResource()], { origin: FEED_ORIGIN, nowMs: NOW });
    const longLines = body.split("\r\n").filter((l) => l.length > 75);
    expect(longLines).toHaveLength(0);
  });

  it("falls back to the deadlines page URL when the resource has no claim URL", () => {
    const body = unfoldIcs(
      buildIcsFeed([makeFeedResource({ url: null })], {
        origin: FEED_ORIGIN,
        nowMs: NOW,
      }),
    );
    expect(body).toContain(`URL:${FEED_ORIGIN}/deadlines`);
  });

  it("orders events soonest-first and skips resources without deadlines", () => {
    const body = buildIcsFeed(
      [
        makeFeedResource({ id: 1, deadline: NOW + 20 * DAY }),
        makeFeedResource({ id: 2, deadline: null }),
        makeFeedResource({ id: 3, deadline: NOW + 2 * DAY }),
      ],
      { origin: FEED_ORIGIN, nowMs: NOW },
    );
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(body.indexOf("UID:deadline-3@studentstack")).toBeLessThan(
      body.indexOf("UID:deadline-1@studentstack"),
    );
  });

  it("escapes ICS special characters in text fields", () => {
    const body = buildIcsFeed(
      [makeFeedResource({ name: "Grant; A,B\\C", tagline: "Line1\nLine2" })],
      { origin: FEED_ORIGIN, nowMs: NOW },
    );
    expect(body).toContain("SUMMARY:[StudentStack] Grant\\; A\\,B\\\\C deadline");
    expect(body).toContain("Line1\\nLine2");
  });
});

describe("buildRssFeed (issue #80)", () => {
  it("emits valid RSS 2.0 with channel metadata", () => {
    const body = buildRssFeed([makeFeedResource()], { origin: FEED_ORIGIN, nowMs: NOW });
    expect(body).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(body).toContain('<rss version="2.0">');
    expect(body).toContain("<title>StudentStack Deadlines</title>");
    expect(body).toContain(`<link>${FEED_ORIGIN}/deadlines</link>`);
  });

  it("includes only upcoming deadlines, soonest first", () => {
    const body = buildRssFeed(
      [
        makeFeedResource({ id: 1, deadline: NOW + 20 * DAY }),
        makeFeedResource({ id: 2, deadline: NOW - 2 * DAY }),
        makeFeedResource({ id: 3, deadline: NOW + 2 * DAY }),
      ],
      { origin: FEED_ORIGIN, nowMs: NOW },
    );
    expect(body.match(/<item>/g)).toHaveLength(2);
    expect(body).not.toContain("studentstack-deadline-2");
    expect(body.indexOf("studentstack-deadline-3")).toBeLessThan(
      body.indexOf("studentstack-deadline-1"),
    );
  });

  it("carries deadline date, amount, and claim URL in each item", () => {
    const body = buildRssFeed([makeFeedResource()], { origin: FEED_ORIGIN, nowMs: NOW });
    expect(body).toContain("<link>https://example.com/claim</link>");
    expect(body).toContain("Value: $5,000");
    expect(body).toContain("Provider: Example Foundation");
  });

  it("escapes XML entities", () => {
    const body = buildRssFeed(
      [makeFeedResource({ name: "Grant <A> & B", tagline: 'Say "hi" <loud>' })],
      { origin: FEED_ORIGIN, nowMs: NOW },
    );
    expect(body).toContain("Grant &lt;A&gt; &amp; B");
    expect(body).toContain("Say &quot;hi&quot; &lt;loud&gt;");
  });
});

describe("feeds and deadline precision (issue #142)", () => {
  const ics = (over: Partial<Resource>) => unfoldIcs(buildIcsFeed([makeFeedResource(over)], { origin: FEED_ORIGIN, nowMs: NOW }));
  const rss = (over: Partial<Resource>, nowMs = NOW) => buildRssFeed([makeFeedResource(over)], { origin: FEED_ORIGIN, nowMs });

  it("keeps a date without a time as an all-day event, however it was stored", () => {
    for (const clock of ["00:00:00", "12:00:00", "23:59:59"]) {
      for (const r of [unknown(`2026-12-01T${clock}Z`), dateOnly("2026-12-01", clock)]) {
        expect(ics(r)).toContain("DTSTART;VALUE=DATE:20261201\r\n");
        expect(ics(r)).not.toMatch(/DTSTART:\d/);
        const xml = rss(r);
        expect(xml).toContain("deadline 2026-12-01</title>");
        expect(xml).toContain("Deadline: Dec 1, 2026.");
        expect(xml).not.toContain("<pubDate>");
        expect(xml.split("<item>")[1]).not.toMatch(/\d\d:\d\d|GMT/);
      }
    }
    expect(ics(unknown("2026-12-01T12:00:00Z"))).toContain("Closing time not confirmed");
  });

  it("exports a confirmed time as the exact instant", () => {
    const r = timed("2026-12-01", "23:59", "America/New_York");
    expect(ics(r)).toContain("DTSTART:20261202T045900Z");
    expect(ics(r)).toContain("which is Dec 2\\, 2026 at 10:29 AM India time");
    expect(rss(r)).toContain("deadline 2026-12-01</title>");
    expect(rss(r)).toContain("<pubDate>Wed, 02 Dec 2026 04:59:00 GMT</pubDate>");
    expect(rss(r)).toContain("Dec 1, 2026 at 11:59 PM (US Eastern time, UTC-5)");
  });

  it("keeps a date-only item in RSS until the date has ended everywhere", () => {
    const r = unknown("2026-10-20T00:00:00Z");
    expect(rss(r, at("2026-10-21T11:59:00Z"))).toContain("<item>");
    expect(rss(r, at("2026-10-21T12:00:00Z"))).not.toContain("<item>");
  });
});

describe("feed cache headers (issue #80)", () => {
  it("uses a 1-hour public cache with stale-while-revalidate", () => {
    expect(FEED_CACHE_CONTROL).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
  });
});
