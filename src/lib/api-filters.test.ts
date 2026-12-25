import { describe, it, expect } from "vitest";
import { matchesApiFilters, parseApiFilters } from "@/lib/api-filters";
import type { Resource } from "@/lib/resources";

const now = Date.UTC(2026, 9, 20);
const day = 86_400_000;

const base: Resource = {
  id: 1,
  slug: "a",
  name: "A",
  tagline: null,
  description: "",
  url: null,
  hasStaticClaimUrl: false,
  categoryId: 1,
  categorySlug: "cloud-and-hosting",
  categoryName: "Cloud",
  categoryIcon: "cloud",
  tags: [],
  region: "Global",
  regions: [],
  regionLocked: false,
  costType: "free",
  verificationNeeded: null,
  creditCardRequired: null,
  duration: null,
  deadline: null,
  status: "active",
  lastVerifiedAt: null,
};

describe("parseApiFilters", () => {
  it("returns no filters for an empty query", () => {
    expect(parseApiFilters(new URLSearchParams())).toEqual({ ok: true, filters: {} });
  });
});

describe("matchesApiFilters", () => {
  it("treats a missing kind as perk", () => {
    expect(matchesApiFilters(base, { kind: ["perk"] }, now)).toBe(true);
    expect(matchesApiFilters(base, { kind: ["scholarship"] }, now)).toBe(false);
    expect(matchesApiFilters({ ...base, kind: "scholarship" }, { kind: ["scholarship"] }, now)).toBe(true);
  });

  it("filters by category slug", () => {
    expect(matchesApiFilters(base, { category: "cloud-and-hosting" }, now)).toBe(true);
    expect(matchesApiFilters(base, { category: "productivity" }, now)).toBe(false);
  });

  it("uses directory region semantics", () => {
    const usOnly = { ...base, regions: ["US"], regionLocked: true };
    expect(matchesApiFilters(usOnly, { region: "IN" }, now)).toBe(false);
    expect(matchesApiFilters(usOnly, { region: "Global" }, now)).toBe(false);
    const indiaOnly = { ...base, region: "IN" as const, regions: ["IN"], regionLocked: true };
    expect(matchesApiFilters(indiaOnly, { region: "IN" }, now)).toBe(true);
    expect(matchesApiFilters(base, { region: "IN" }, now)).toBe(true);
  });

  it("includes the whole of a plain deadline_before date, and a date-only deadline until it has ended everywhere", () => {
    const parsed = parseApiFilters(new URLSearchParams("deadline_before=2026-12-31"));
    if (!parsed.ok) throw new Error(parsed.error);
    const match = (deadline: string, at: string) =>
      matchesApiFilters({ ...base, deadline: Date.parse(deadline) }, parsed.filters, Date.parse(at));
    for (const clock of ["00:00:00", "12:00:00", "23:59:59"]) {
      expect(match(`2026-12-31T${clock}Z`, "2026-12-20T00:00:00Z")).toBe(true);
      expect(match(`2027-01-01T${clock}Z`, "2026-12-20T00:00:00Z")).toBe(false);
      expect(match(`2026-12-20T${clock}Z`, "2026-12-21T11:59:00Z")).toBe(true);
      expect(match(`2026-12-20T${clock}Z`, "2026-12-21T12:00:00Z")).toBe(false);
    }
  });

  it("keeps only active resources still open and closing before the date", () => {
    const before = new Date(now + 30 * day);
    expect(matchesApiFilters({ ...base, deadline: now + 10 * day }, { deadlineBefore: before }, now)).toBe(true);
    expect(matchesApiFilters({ ...base, deadline: now + 40 * day }, { deadlineBefore: before }, now)).toBe(false);
    expect(matchesApiFilters({ ...base, deadline: now - 2 * day }, { deadlineBefore: before }, now)).toBe(false);
    expect(matchesApiFilters(base, { deadlineBefore: before }, now)).toBe(false);
    expect(
      matchesApiFilters({ ...base, deadline: now + day, status: "expired" }, { deadlineBefore: before }, now),
    ).toBe(false);
  });
});
