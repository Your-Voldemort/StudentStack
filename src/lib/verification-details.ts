import type { VerificationDetails, VerificationRequirement } from "@/db/schema";
import type { Resource } from "@/lib/resources";
import { VERIFICATION_LABELS } from "@/lib/resource-labels";

// Source-backed verification facts for an offer (issue #144). NULL means
// nobody has reviewed them. That is different from outcome "not_required",
// which means the official source says no verification is needed. See
// "Verification facts" in CONTRIBUTING.md before editing.

export const REQUIREMENT_LABELS: Record<VerificationRequirement, string> = {
  academic_email: "School or university email",
  third_party_check: "Check by a verification service",
  student_id: "Student ID",
  enrollment_document: "Proof of enrollment document",
  github_education: "Verified GitHub Education account",
};
const REQUIREMENTS = Object.keys(REQUIREMENT_LABELS) as VerificationRequirement[];

const MAX_DOMAINS = 20;
// "example.edu" is that domain only; ".edu" is any address ending in it.
const DOMAIN = /^\.?(?=.{2,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** Facts read from the providers' own pages, used for mock data and newly seeded rows. */
export const PILOT_VERIFICATION: Readonly<Record<string, VerificationDetails>> = {
  figma: {
    outcome: "required",
    match: "all",
    requirements: ["academic_email", "third_party_check"],
    verifier: "SheerID",
    note: "For higher education students. The email domain must match your school's, and personal emails are not accepted.",
    sourceUrl:
      "https://help.figma.com/hc/en-us/articles/360041061214-Figma-for-Education-eligibility-application-and-verification",
    checkedOn: "2026-12-25",
  },
  "notion-plus": {
    outcome: "required",
    requirements: ["academic_email"],
    note: "Your school must be listed in the World Higher Education Database. Student IDs and other documents are not accepted.",
    sourceUrl: "https://www.notion.com/help/notion-for-education",
    checkedOn: "2026-12-25",
  },
};

export function pilotVerification(slug: string): VerificationDetails | null {
  return Object.hasOwn(PILOT_VERIFICATION, slug) ? PILOT_VERIFICATION[slug] : null;
}

export type ParsedVerification =
  // undefined: the form didn't include these fields, so leave the row as it is.
  | { ok: true; value: VerificationDetails | null | undefined }
  | { ok: false; errors: string[] };

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isPastOrToday(value: string, now: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  // "Today" for an admin can be up to 14 hours ahead of UTC.
  return date.getTime() <= now.getTime() + 14 * 3_600_000;
}

/** Validates the admin form's verification fields. Rejects bad input instead of dropping it. */
export function parseVerificationDetails(formData: FormData, now = new Date()): ParsedVerification {
  if (!formData.has("verificationOutcome")) return { ok: true, value: undefined };
  const text = (name: string) => String(formData.get(name) ?? "").trim();

  const outcome = text("verificationOutcome");
  if (outcome === "") return { ok: true, value: null };
  if (outcome !== "required" && outcome !== "not_required") {
    return { ok: false, errors: ["Choose a valid verification status."] };
  }

  const errors: string[] = [];
  const picked = formData.getAll("verificationRequirements").map(String);
  if (picked.some((r) => !(REQUIREMENTS as string[]).includes(r))) errors.push("Choose requirements from the list.");
  const requirements = REQUIREMENTS.filter((r) => picked.includes(r));
  const match = text("verificationMatch");
  const verifier = text("verificationVerifier");
  const emailDomains = [
    ...new Set(
      text("verificationEmailDomains")
        .split(/[\s,]+/)
        .map((d) => d.toLowerCase().replace(/^@/, "").replace(/^\*\./, "."))
        .filter(Boolean),
    ),
  ];
  const note = text("verificationNote");
  const sourceUrl = text("verificationSourceUrl");
  const checkedOn = text("verificationCheckedOn");

  if (outcome === "not_required" && (picked.length || verifier || emailDomains.length)) {
    errors.push("Remove the requirements, service and email domains, or change the status to “Verification required”.");
  }
  if (outcome === "required") {
    if (requirements.length > 1 && match !== "all" && match !== "any") {
      errors.push("Say whether all of the requirements are needed or any one is enough.");
    }
    if (verifier && !requirements.includes("third_party_check")) {
      errors.push("Tick “Check by a verification service” to name the service.");
    }
    if (emailDomains.length && !requirements.includes("academic_email")) {
      errors.push("Tick “School or university email” to list email domains.");
    }
  }
  if (verifier.length > 80) errors.push("Keep the verification service name under 80 characters.");
  if (emailDomains.length > MAX_DOMAINS) errors.push(`List at most ${MAX_DOMAINS} email domains.`);
  const badDomain = emailDomains.find((d) => !DOMAIN.test(d));
  if (badDomain) errors.push(`“${badDomain.slice(0, 60)}” is not an email domain. Use example.edu or .edu.`);
  if (note.length > 300) errors.push("Keep the verification note under 300 characters.");
  if (sourceUrl.length > 500 || !isHttpsUrl(sourceUrl)) {
    errors.push("Add the official page these facts come from, starting with https://.");
  }
  if (!isPastOrToday(checkedOn, now)) errors.push("Add the date you checked the source. It can't be in the future.");
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      outcome,
      ...(requirements.length > 1 ? { match: match as "all" | "any" } : {}),
      requirements,
      ...(verifier ? { verifier } : {}),
      ...(emailDomains.length ? { emailDomains } : {}),
      ...(note ? { note } : {}),
      sourceUrl,
      checkedOn,
    },
  };
}

export function requirementLabel(requirement: VerificationRequirement, details: VerificationDetails): string {
  return requirement === "third_party_check" && details.verifier
    ? `Check by ${details.verifier}`
    : REQUIREMENT_LABELS[requirement];
}

/** One line for tables and dialogs. Null when nothing at all is recorded. */
export function verificationSummary(
  resource: Pick<Resource, "verificationNeeded" | "verificationDetails">,
): string | null {
  const details = resource.verificationDetails;
  if (!details) return resource.verificationNeeded ? VERIFICATION_LABELS[resource.verificationNeeded] : null;
  if (details.outcome === "not_required") return "No verification required";
  if (details.requirements.length === 0) return "Required, method not confirmed";
  return details.requirements
    .map((r) => requirementLabel(r, details))
    .map((label, i) => (i === 0 ? label : label[0].toLowerCase() + label.slice(1)))
    .join(details.match === "any" ? " or " : " and ");
}
