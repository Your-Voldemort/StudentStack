import { describe, expect, it } from "vitest";
import { trackerFiles } from "./github-trackers";

describe("GitHub list trackers", () => {
  const simplify = trackerFiles.find((file) => file.repo.startsWith("SimplifyJobs/"))!;
  const applyGuy = trackerFiles.find((file) => file.repo.startsWith("ApplyGuy/"))!;

  it("counts distinct Simplify IDs only for active, visible Summer 2027 postings", () => {
    const row = { id: "a", active: true, is_visible: true, terms: ["Summer 2027"] };
    const listings = [
      row,
      { ...row, locations: ["Boston"] },
      { ...row, id: "b", terms: ["Fall 2026", "Summer 2027"] },
      { ...row, id: "c", terms: ["Summer 2026"] },
      { ...row, id: "d", terms: ["Summer 2027/2028"] },
      { ...row, id: "e", active: false },
      { ...row, id: "f", is_visible: false },
    ];
    expect(simplify.count!(JSON.stringify(listings))).toBe(2);
    expect(simplify.count!("[]")).toBe(0);
  });

  it("counts Apply Guy rows across seasons without claiming they are open or unique", () => {
    const jobs = [
      { id: "a", season: "Summer 2027" },
      { id: "a", season: "Not specified" },
      { id: "b", season: "Fall 2026" },
    ];
    expect(applyGuy.count!(JSON.stringify({ jobs }))).toBe(3);
    expect(applyGuy.count!('{"jobs":[]}')).toBe(0);
    expect(applyGuy.countLabel).toBe("listed rows");
  });

  it("rejects broken feeds rather than publishing a false zero", () => {
    expect(() => simplify.count!("not JSON")).toThrow();
    expect(() => simplify.count!("{}")).toThrow();
    expect(() => simplify.count!('[{"active":"true"}]')).toThrow();
    expect(() => applyGuy.count!("[]")).toThrow();
    expect(() => applyGuy.count!('{"jobs":[null]}')).toThrow();
  });

  it("gives every source a distinct tracker key and keeps all five Workopia regions link-only", () => {
    expect(trackerFiles.every((file) => file.name.startsWith("tracker:") && file.intervalMinutes > 0)).toBe(true);
    expect(new Set(trackerFiles.map((file) => file.name)).size).toBe(trackerFiles.length);
    const regional = trackerFiles.filter((file) => file.repo.startsWith("workopia/"));
    expect(regional).toHaveLength(5);
    expect(regional.every((file) => !file.count && file.path === "README.md")).toBe(true);
  });
});
