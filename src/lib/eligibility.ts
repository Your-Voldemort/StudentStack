import type { Resource } from "@/lib/resources";
import type { VerificationDetails, VerificationRequirement } from "@/db/schema";
import { checkoutRegionDiffers } from "@/lib/checkout-constraints";
import { worksInIndia } from "@/lib/directory-filters";

// Accountless eligibility profile (issue #84). Lives in localStorage first
// and syncs to `profiles` when the student signs in. Every field is
// optional: an unset field never rules a resource out.
export type EligibilityLevel = "HighSchool" | "UG" | "PG" | "PhD";

export type EligibilityProfile = {
  country: string; // ISO 3166-1 alpha-2
  state?: string;
  level?: EligibilityLevel;
  year?: number;
  field?: string; // a BRANCHES value from src/lib/personalization.ts
  hasEduEmail?: boolean;
  hasGithubPack?: boolean;
  hasStudentId?: boolean;
  // Added in #145. The domain only ("ox.ac.uk"), never the full address.
  emailDomain?: string;
  hasEnrollmentProof?: boolean;
  // Set when the student saves the form that asks the #145 questions. Older
  // profiles lack it and keep matching on verificationNeeded alone.
  version?: 2;
};

export const DEFAULT_ELIGIBILITY: EligibilityProfile = { country: "IN" };

export const ELIGIBILITY_LEVEL_OPTIONS: [EligibilityLevel, string][] = [
  ["HighSchool", "High school"],
  ["UG", "Undergraduate"],
  ["PG", "Postgraduate"],
  ["PhD", "PhD"],
];

// Resource `eligibility.fields` are free text entered by admins ("CS",
// "Computer Science", "ECE"), while profiles use BRANCHES values ("CSE").
// Compare on a shared canonical code.
const FIELD_ALIASES: Record<string, string> = {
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

function canonicalField(value: string): string {
  const v = value.trim().toLowerCase();
  return FIELD_ALIASES[v] ?? v;
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function meetsRegion(r: Pick<Resource, "region" | "regions" | "regionLocked">, country: string): boolean {
  if (country === "IN") return worksInIndia(r);
  if (r.region === "IN" || r.regions.includes("IN")) return r.regions.includes(country) || !r.regionLocked;
  return !r.regionLocked || r.regions.includes(country);
}

// What one comparison between a resource and a profile showed (issue #140):
//   match     — a stated requirement matches what the student entered
//   attention — a stated requirement doesn't match, or isn't confirmed
//   unknown   — the resource or the profile lacks the detail to compare
export type EligibilityReason = {
  state: "match" | "attention" | "unknown";
  label: string;
};

type EligibilityCheck = EligibilityReason & {
  /** The "Only what I'm eligible for" toggle hides the resource. */
  excludes?: boolean;
};

type EligibilityResource = Pick<
  Resource,
  "verificationNeeded" | "verificationDetails" | "checkoutConstraints" | "region" | "regions" | "regionLocked" | "eligibility"
>;

const VERIFICATION_CHECKS = {
  edu_email: { flag: "hasEduEmail", label: "a .edu or college email" },
  github_student_pack: { flag: "hasGithubPack", label: "GitHub Student Pack" },
  student_id: { flag: "hasStudentId", label: "a student ID" },
} as const;

/** "example.edu" accepts that domain only; ".ac.uk" accepts any domain ending in it. */
function acceptsDomain(accepted: string[], domain: string): boolean {
  return accepted.some((a) => (a.startsWith(".") ? domain.endsWith(a) : domain === a));
}

type RequirementResult = { result: "met" | "unmet" | "unknown"; name: string };

function checkRequirement(
  requirement: VerificationRequirement,
  details: VerificationDetails,
  p: EligibilityProfile,
): RequirementResult {
  const owned = (has: boolean | undefined, name: string): RequirementResult => ({ result: has ? "met" : "unmet", name });
  switch (requirement) {
    case "github_education":
      return owned(p.hasGithubPack, "GitHub Student Pack");
    case "student_id":
      return owned(p.hasStudentId, "a student ID");
    case "enrollment_document":
      return owned(p.hasEnrollmentProof, "proof of enrollment");
    case "academic_email": {
      const domains = details.emailDomains;
      const name = domains?.length ? `a school email (${domains.join(", ")})` : "a school email the provider accepts";
      if (!p.emailDomain && !p.hasEduEmail) return { result: "unmet", name };
      // Having a school email doesn't show that this provider accepts it.
      if (!domains?.length || !p.emailDomain) return { result: "unknown", name };
      return { result: acceptsDomain(domains, p.emailDomain) ? "met" : "unmet", name };
    }
    default:
      // Only the service itself can say whether a student passes.
      return { result: "unknown", name: `a check by ${details.verifier ?? "a verification service"}` };
  }
}

// Matches the source-backed facts from #144. Other offers' rules, the
// student's country, and familiar-looking domains are never used as a guess.
function checkVerificationDetails(details: VerificationDetails, p: EligibilityProfile): EligibilityCheck {
  if (details.outcome === "not_required") {
    return { state: "match", label: "The provider says no student verification is required" };
  }
  const results = details.requirements.map((r) => checkRequirement(r, details, p));
  const names = (result: RequirementResult["result"]) => results.filter((r) => r.result === result).map((r) => r.name);
  const [met, unmet, unknown] = [names("met"), names("unmet"), names("unknown")];

  if (details.match === "any") {
    if (met.length) return { state: "match", label: `You said you have ${met.join(" and ")}, one of the accepted options` };
    if (unknown.length) return { state: "unknown", label: `Check whether you can use ${unknown.join(" or ")}` };
    return { state: "attention", label: `Requires ${unmet.join(" or ")}, not confirmed in your profile`, excludes: true };
  }
  if (unmet.length) {
    return { state: "attention", label: `Requires ${unmet.join(" and ")}, not confirmed in your profile`, excludes: true };
  }
  if (unknown.length) return { state: "unknown", label: `Check that you can use ${unknown.join(" and ")}` };
  return { state: "match", label: `You said you have ${met.join(" and ")}` };
}

function checkVerification(r: EligibilityResource, p: EligibilityProfile): EligibilityCheck {
  const details = r.verificationDetails;
  if (p.version === 2 && details && (details.outcome === "not_required" || details.requirements.length)) {
    return checkVerificationDetails(details, p);
  }
  if (p.version === 2 && p.emailDomain && r.verificationNeeded === "edu_email") {
    // Nobody has reviewed which domains this offer accepts.
    return { state: "unknown", label: "Check that the provider accepts your school email" };
  }
  if (r.verificationNeeded === "none") return { state: "unknown", label: "No student verification listed" };
  const check = r.verificationNeeded ? VERIFICATION_CHECKS[r.verificationNeeded] : undefined;
  if (!check) return { state: "unknown", label: "Verification method not reviewed yet" };
  if (p[check.flag]) return { state: "match", label: `You said you have ${check.label}` };
  // The profile only stores ticked boxes, so a missing flag can mean "no" or
  // "didn't answer". The filter treats both as no; the wording must not.
  return { state: "attention", label: `Requires ${check.label}, not confirmed in your profile`, excludes: true };
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

function checkCountry(r: EligibilityResource, country: string): EligibilityCheck {
  if (!country) return { state: "unknown", label: "Country not provided" };
  const name = countryNames.of(country) ?? country;
  const listed = r.eligibility?.countries?.length ? r.eligibility.countries : null;
  const isListed = listed?.some((c) => sameText(c, country)) ?? false;
  if (!meetsRegion(r, country) || (listed && !isListed)) {
    return { state: "attention", label: `Not listed as open to students in ${name}`, excludes: true };
  }
  if (isListed || r.regions.includes(country) || (country === "IN" && r.region === "IN")) {
    return { state: "match", label: `Open to students in ${name}` };
  }
  return { state: "unknown", label: "No country limit listed" };
}

const levelNames = new Map(ELIGIBILITY_LEVEL_OPTIONS);

// The structured rules from #78. A rule only excludes a resource when both
// the resource and the profile have a value for it.
function checkRules(e: Resource["eligibility"], p: EligibilityProfile): EligibilityCheck[] {
  const checks: EligibilityCheck[] = [];
  if (e?.states?.length) {
    const { state } = p;
    if (!state) checks.push({ state: "unknown", label: "State not provided" });
    else if (e.states.some((s) => sameText(s, state))) checks.push({ state: "match", label: `Open to students in ${state}` });
    else checks.push({ state: "attention", label: `Limited to ${e.states.join(", ")}`, excludes: true });
  }
  if (e?.levels?.length) {
    const names = e.levels.map((l) => levelNames.get(l) ?? l).join(", ");
    if (!p.level) checks.push({ state: "unknown", label: "Degree level not provided" });
    else if (e.levels.includes(p.level)) checks.push({ state: "match", label: `Open to degree level: ${levelNames.get(p.level)}` });
    else checks.push({ state: "attention", label: `For degree level: ${names}`, excludes: true });
  }
  if (e?.minYear) {
    if (!p.year) checks.push({ state: "unknown", label: "Study year not provided" });
    else if (p.year >= e.minYear) checks.push({ state: "match", label: `Open from study year ${e.minYear}` });
    else checks.push({ state: "attention", label: `Requires year ${e.minYear} or later`, excludes: true });
  }
  if (e?.fields?.length) {
    const names = e.fields.join(", ");
    const mine = p.field ? canonicalField(p.field) : null;
    if (!mine) checks.push({ state: "unknown", label: "Field of study not provided" });
    else if (p.field === "Other") checks.push({ state: "unknown", label: `Check your field of study: ${names}` });
    else if (e.fields.some((f) => canonicalField(f) === mine)) checks.push({ state: "match", label: "Open to your field of study" });
    else checks.push({ state: "attention", label: `Limited to fields: ${names}`, excludes: true });
  }
  // Rules the profile has no question for: show them, never compare them.
  if (e?.maxAge) checks.push({ state: "unknown", label: `Check the age limit: ${e.maxAge}` });
  if (e?.gender) checks.push({ state: "unknown", label: `Check the gender requirement: ${e.gender}` });
  if (e?.incomeCapInr) {
    checks.push({ state: "unknown", label: `Check the family income limit: ₹${e.incomeCapInr.toLocaleString("en-IN")}` });
  }
  if (checks.length === 0) checks.push({ state: "unknown", label: "No level, year, or field requirements listed" });
  return checks;
}

function runChecks(r: EligibilityResource, p: EligibilityProfile): EligibilityCheck[] {
  // Informs only (issue #146). Checkout region is not availability, so it must
  // never set `excludes`.
  const checkout = checkoutRegionDiffers(r.checkoutConstraints, p.country);
  return [
    checkVerification(r, p),
    checkCountry(r, p.country),
    ...(checkout ? [{ state: "unknown" as const, label: checkout }] : []),
    ...checkRules(r.eligibility, p),
  ];
}

// "Only what I'm eligible for". Passing means nothing listed rules the
// student out, not that they qualify.
export function isEligible(r: EligibilityResource, p: EligibilityProfile): boolean {
  return !runChecks(r, p).some((check) => check.excludes);
}

const REASON_ORDER = { attention: 0, match: 1, unknown: 2 } as const;

/** Why isEligible() decided what it did, most useful reason first. */
export function explainEligibility(r: EligibilityResource, p: EligibilityProfile): EligibilityReason[] {
  return runChecks(r, p)
    .map(({ state, label }) => ({ state, label }))
    .sort((a, b) => REASON_ORDER[a.state] - REASON_ORDER[b.state]);
}

/** The domain of a school email, or null. Refuses a full address so it can't be stored. */
export function parseEmailDomain(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const domain = raw.trim().toLowerCase().replace(/^@/, "");
  return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(domain) ? domain : null;
}

// Tolerates anything found in localStorage or sent by a client.
export function parseEligibilityProfile(raw: unknown): EligibilityProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const country = typeof o.country === "string" && /^[A-Za-z]{2}$/.test(o.country) ? o.country.toUpperCase() : "IN";
  const profile: EligibilityProfile = { country };
  if (typeof o.state === "string" && o.state.trim()) profile.state = o.state.trim().slice(0, 60);
  if (ELIGIBILITY_LEVEL_OPTIONS.some(([l]) => l === o.level)) profile.level = o.level as EligibilityLevel;
  if (typeof o.year === "number" && Number.isInteger(o.year) && o.year >= 1 && o.year <= 5) profile.year = o.year;
  if (typeof o.field === "string" && o.field.trim()) profile.field = o.field.trim().slice(0, 40);
  if (o.hasEduEmail === true) profile.hasEduEmail = true;
  if (o.hasGithubPack === true) profile.hasGithubPack = true;
  if (o.hasStudentId === true) profile.hasStudentId = true;
  if (o.hasEnrollmentProof === true) profile.hasEnrollmentProof = true;
  const emailDomain = parseEmailDomain(o.emailDomain);
  if (emailDomain) profile.emailDomain = emailDomain;
  if (o.version === 2) profile.version = 2;
  return profile;
}
