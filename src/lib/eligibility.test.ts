import { describe, expect, it } from "vitest";
import { explainEligibility, isEligible, type EligibilityProfile } from "./eligibility";
import { BRANCHES } from "./personalization";
import type { Resource } from "./resources";

type Input = Parameters<typeof isEligible>[0];

const base: Input = { verificationNeeded: null, region: "Global", regions: [], regionLocked: false, eligibility: null };
const india: EligibilityProfile = { country: "IN" };

const reasons = (r: Partial<Input>, p: Partial<EligibilityProfile> = {}) =>
  explainEligibility({ ...base, ...r }, { ...india, ...p });
const rule = (eligibility: Resource["eligibility"], p: Partial<EligibilityProfile> = {}) =>
  reasons({ eligibility }, p).filter((r) => !/country|students in India|Verification/.test(r.label));

describe("explainEligibility", () => {
  it("claims no match when neither side has details", () => {
    expect(reasons({})).toEqual([
      { state: "unknown", label: "Verification method not reviewed yet" },
      { state: "unknown", label: "No country limit listed" },
      { state: "unknown", label: "No level, year, or field requirements listed" },
    ]);
  });

  it.each([
    ["edu_email", "hasEduEmail", "a .edu or college email"],
    ["github_student_pack", "hasGithubPack", "GitHub Student Pack"],
    ["student_id", "hasStudentId", "a student ID"],
  ] as const)("explains %s without claiming the student lacks it", (verificationNeeded, flag, name) => {
    expect(reasons({ verificationNeeded }, { [flag]: true })).toContainEqual({ state: "match", label: `You said you have ${name}` });
    expect(reasons({ verificationNeeded })[0]).toEqual({
      state: "attention",
      label: `Requires ${name}, not confirmed in your profile`,
    });
  });

  it("does not turn 'no verification' into a match", () => {
    expect(reasons({ verificationNeeded: "none" })).toContainEqual({ state: "unknown", label: "No student verification listed" });
  });

  it("compares country against the region and the listed countries", () => {
    const match = { state: "match", label: "Open to students in India" };
    expect(reasons({ region: "IN", regions: ["IN"], regionLocked: true })).toContainEqual(match);
    expect(reasons({ eligibility: { countries: ["in"] } })).toContainEqual(match);
    expect(reasons({ regions: ["US"], regionLocked: true })).toContainEqual({ state: "attention", label: "Not listed as open to students in India" });
    expect(reasons({ eligibility: { countries: ["IN"] } }, { country: "US" })).toContainEqual({
      state: "attention",
      label: "Not listed as open to students in United States",
    });
    expect(reasons({}, { country: "" })).toContainEqual({ state: "unknown", label: "Country not provided" });
  });

  it.each<[string, Resource["eligibility"], Partial<EligibilityProfile>, string, string]>([
    ["state match", { states: ["Kerala"] }, { state: "kerala" }, "match", "Open to students in kerala"],
    ["state mismatch", { states: ["Kerala", "Goa"] }, { state: "Assam" }, "attention", "Limited to Kerala, Goa"],
    ["state missing", { states: ["Kerala"] }, {}, "unknown", "State not provided"],
    ["level match", { levels: ["PG", "PhD"] }, { level: "PG" }, "match", "Open to degree level: Postgraduate"],
    ["level mismatch", { levels: ["PG", "PhD"] }, { level: "UG" }, "attention", "For degree level: Postgraduate, PhD"],
    ["level missing", { levels: ["PG"] }, {}, "unknown", "Degree level not provided"],
    ["year at the minimum", { minYear: 2 }, { year: 2 }, "match", "Open from study year 2"],
    ["year too early", { minYear: 2 }, { year: 1 }, "attention", "Requires year 2 or later"],
    ["year missing", { minYear: 2 }, {}, "unknown", "Study year not provided"],
    ["field alias match", { fields: ["Computer Science"] }, { field: "CSE" }, "match", "Open to your field of study"],
    ["field mismatch", { fields: ["CS", "ECE"] }, { field: "Civil" }, "attention", "Limited to fields: CS, ECE"],
    ["field missing", { fields: ["CS"] }, {}, "unknown", "Field of study not provided"],
    ["field Other", { fields: ["CS"] }, { field: "Other" }, "unknown", "Check your field of study: CS"],
    ["age limit", { maxAge: 30 }, {}, "unknown", "Check the age limit: 30"],
    ["gender", { gender: "female" }, {}, "unknown", "Check the gender requirement: female"],
    ["income cap", { incomeCapInr: 250000 }, {}, "unknown", "Check the family income limit: ₹2,50,000"],
  ])("%s", (_name, eligibility, profile, state, label) => {
    expect(rule(eligibility, profile)).toEqual([{ state, label }]);
  });

  it("puts what needs attention first, then matches, then unknowns", () => {
    const result = reasons(
      { verificationNeeded: "edu_email", region: "IN", regions: ["IN"], eligibility: { minYear: 2, levels: ["UG"] } },
      { hasEduEmail: true, year: 1 },
    );
    expect(result.map((r) => r.state)).toEqual(["attention", "match", "match", "unknown"]);
  });
});

// The rules and field aliases exactly as they were before #140, to prove the
// filter is unchanged.
const ALIASES_BEFORE: Record<string, string> = {
  cs: "cs",
  cse: "cs",
  it: "cs",
  "computer science": "cs",
  "computer science / it": "cs",
  ece: "ece",
  eee: "ece",
  ee: "ece",
  electronics: "ece",
  electrical: "ece",
  "electronics / electrical": "ece",
  mechanical: "mech",
  mech: "mech",
  aerospace: "mech",
  "mechanical / aerospace": "mech",
  civil: "civil",
  architecture: "civil",
  "civil / architecture": "civil",
  design: "design",
};

function isEligibleBefore(r: Input, p: EligibilityProfile): boolean {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const field = (v: string) => ALIASES_BEFORE[v.trim().toLowerCase()] ?? v.trim().toLowerCase();
  if (r.verificationNeeded === "edu_email" && !p.hasEduEmail) return false;
  if (r.verificationNeeded === "github_student_pack" && !p.hasGithubPack) return false;
  if (r.verificationNeeded === "student_id" && !p.hasStudentId) return false;
  const c = p.country;
  if (c) {
    if (c === "IN") {
      if (!(r.regions.includes("IN") || !r.regionLocked || r.region === "IN")) return false;
    } else if (r.regionLocked && !r.regions.includes(c)) return false;
  }
  const e = r.eligibility;
  if (!e) return true;
  if (e.countries?.length && c && !e.countries.some((x) => same(x, c))) return false;
  if (e.states?.length && p.state && !e.states.some((x) => same(x, p.state!))) return false;
  if (e.levels?.length && p.level && !e.levels.includes(p.level)) return false;
  if (e.minYear && p.year && p.year < e.minYear) return false;
  if (e.fields?.length && p.field && p.field !== "Other" && !e.fields.some((f) => field(f) === field(p.field!))) return false;
  return true;
}

describe("isEligible after adding explanations", () => {
  it("still hides an offer whose verification flag is missing", () => {
    expect(isEligible({ ...base, verificationNeeded: "edu_email" }, india)).toBe(false);
    expect(isEligible({ ...base, verificationNeeded: "edu_email" }, { ...india, hasEduEmail: true })).toBe(true);
  });

  it("keeps every field alias, and agrees with the explanation", () => {
    const listed = [...Object.keys(ALIASES_BEFORE), "Computer Science", " CS ", "Law"];
    for (const field of [...BRANCHES.map(([value]) => value), "Law"]) {
      for (const name of listed) {
        const r: Input = { ...base, eligibility: { fields: [name] } };
        const p: EligibilityProfile = { ...india, field };
        const eligible = isEligible(r, p);
        expect(eligible, `${name} vs ${field}`).toBe(isEligibleBefore(r, p));
        expect(explainEligibility(r, p).some((reason) => reason.state === "attention"), `${name} vs ${field}`).toBe(!eligible);
      }
    }
    expect(isEligibleBefore({ ...base, eligibility: { fields: ["Computer Science"] } }, { ...india, field: "CSE" })).toBe(true);
  });

  it("gives the same answer as before for every combination", () => {
    const places: Partial<Input>[] = [
      {},
      { region: "IN", regions: ["IN"], regionLocked: true },
      { region: "IN", regions: [], regionLocked: true },
      { region: "IN", regions: ["IN"], regionLocked: false },
      { regions: ["US"], regionLocked: true },
    ];
    const verifications: Input["verificationNeeded"][] = [null, "none", "edu_email", "github_student_pack", "student_id"];
    const rules: Resource["eligibility"][] = [
      null,
      {},
      { countries: ["IN"] },
      { states: ["Kerala"] },
      { levels: ["PG"] },
      { minYear: 2 },
      { fields: ["CS"] },
      { fields: ["Computer Science", "Electronics"] },
      { maxAge: 30, gender: "female", incomeCapInr: 1 },
      { countries: ["US"], levels: ["UG"], minYear: 3, fields: ["ECE"] },
    ];
    const profiles: EligibilityProfile[] = ["IN", "US", ""].flatMap((country) => [
      { country },
      { country, hasEduEmail: true, hasGithubPack: true, hasStudentId: true },
      { country, hasEduEmail: true, state: "kerala", level: "PG", year: 2, field: "CSE" },
      { country, hasStudentId: true, state: "Goa", level: "UG", year: 1, field: "ECE" },
      { country, year: 5, field: "Other" },
    ]);
    let compared = 0;
    for (const place of places)
      for (const verificationNeeded of verifications)
        for (const eligibility of rules)
          for (const p of profiles) {
            const r: Input = { ...base, ...place, verificationNeeded, eligibility };
            const context = JSON.stringify({ r, p });
            expect(isEligible(r, p), context).toBe(isEligibleBefore(r, p));
            compared++;
          }
    expect(compared).toBe(5 * 5 * 10 * 15);
  });
});
