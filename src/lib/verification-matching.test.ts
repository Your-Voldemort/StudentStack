import { describe, expect, it } from "vitest";
import type { VerificationDetails } from "@/db/schema";
import { explainEligibility, isEligible, parseEligibilityProfile, parseEmailDomain, type EligibilityProfile } from "./eligibility";

type Offer = Parameters<typeof isEligible>[0];
const base: Offer = { verificationNeeded: null, region: "Global", regions: [], regionLocked: false, eligibility: null };
const source = { sourceUrl: "https://example.com/students", checkedOn: "2026-12-25" };

const offer = (details: Partial<VerificationDetails> | null, legacy: Offer["verificationNeeded"] = null): Offer => ({
  ...base,
  verificationNeeded: legacy,
  verificationDetails: details && { ...source, outcome: "required", requirements: [], ...details },
});
// A profile saved with the new questions. Country is unset so that only
// verification decides the result.
const me = (p: Partial<EligibilityProfile> = {}): EligibilityProfile => ({ country: "", version: 2, ...p });
const check = (o: Offer, p: EligibilityProfile) => {
  const reason = explainEligibility(o, p).find((r) => !/Country|level, year/.test(r.label))!;
  return { eligible: isEligible(o, p), ...reason };
};

describe("email domains are matched per offer", () => {
  const uk = offer({ requirements: ["academic_email"], emailDomains: [".ac.uk"] });
  const poland = offer({ requirements: ["academic_email"], emailDomains: [".edu.pl", "agh.example"] });
  const usOnly = offer({ requirements: ["academic_email"], emailDomains: [".edu"] });

  it.each([
    ["ox.ac.uk", true, false, false],
    ["cs.ox.ac.uk", true, false, false],
    ["u-tokyo.ac.jp", false, false, false],
    ["uw.edu.pl", false, true, false],
    ["agh.example", false, true, false],
    ["mail.agh.example", false, false, false],
    ["mit.edu", false, false, true],
    ["notac.uk", false, false, false],
    ["ox.ac.uk.evil.com", false, false, false],
  ])("%s", (emailDomain, inUk, inPoland, inUs) => {
    expect([uk, poland, usOnly].map((o) => isEligible(o, me({ emailDomain })))).toEqual([inUk, inPoland, inUs]);
  });

  it("names the accepted domains when they don't match", () => {
    expect(check(uk, me({ emailDomain: "mit.edu" }))).toEqual({
      eligible: false,
      state: "attention",
      label: "Requires a school email (.ac.uk), not confirmed in your profile",
    });
  });

  it("doesn't call it a match when the domain or the offer's list is missing", () => {
    const unlisted = offer({ requirements: ["academic_email"] });
    expect(check(uk, me({ hasEduEmail: true }))).toMatchObject({ eligible: true, state: "unknown" });
    expect(check(unlisted, me({ emailDomain: "mit.edu" }))).toMatchObject({ eligible: true, state: "unknown" });
    expect(check(unlisted, me())).toMatchObject({ eligible: false, state: "attention" });
  });

  it("only asks the student to check when an email offer hasn't been reviewed", () => {
    for (const emailDomain of ["ox.ac.uk", "mit.edu"]) {
      expect(check(offer(null, "edu_email"), me({ emailDomain }))).toEqual({
        eligible: true,
        state: "unknown",
        label: "Check that the provider accepts your school email",
      });
    }
  });
});

describe("verification methods", () => {
  const requirements: VerificationDetails["requirements"] = ["academic_email", "student_id"];

  it("needs every combined method", () => {
    const both = offer({ match: "all", requirements: ["student_id", "enrollment_document"] });
    expect(check(both, me({ hasStudentId: true }))).toEqual({
      eligible: false,
      state: "attention",
      label: "Requires proof of enrollment, not confirmed in your profile",
    });
    expect(check(both, me({ hasStudentId: true, hasEnrollmentProof: true }))).toMatchObject({ eligible: true, state: "match" });
  });

  it("accepts an alternative only where the offer lists it", () => {
    const either = offer({ match: "any", requirements }, "edu_email");
    const emailOnly = offer({ requirements: ["academic_email"] }, "edu_email");
    expect(check(either, me({ hasStudentId: true }))).toEqual({
      eligible: true,
      state: "match",
      label: "You said you have a student ID, one of the accepted options",
    });
    expect(isEligible(emailOnly, me({ hasStudentId: true }))).toBe(false);
    expect(isEligible(either, me({ hasGithubPack: true }))).toBe(false);
    expect(isEligible(offer({ requirements: ["github_education"] }), me({ hasGithubPack: true }))).toBe(true);
  });

  it("never claims a student passes a verification service", () => {
    const figma = offer({ match: "all", requirements: ["academic_email", "third_party_check"], verifier: "SheerID" });
    expect(check(figma, me({ emailDomain: "ox.ac.uk" }))).toEqual({
      eligible: true,
      state: "unknown",
      label: "Check that you can use a school email the provider accepts and a check by SheerID",
    });
    expect(check(offer({ match: "any", requirements: ["student_id", "third_party_check"] }), me())).toEqual({
      eligible: true,
      state: "unknown",
      label: "Check whether you can use a check by a verification service",
    });
  });

  it("uses a source that says nothing is needed, and falls back when the method is unknown", () => {
    expect(check(offer({ outcome: "not_required" }, "student_id"), me())).toMatchObject({ eligible: true, state: "match" });
    expect(isEligible(offer({}, "student_id"), me())).toBe(false);
    expect(check(offer({}), me())).toMatchObject({ eligible: true, state: "unknown" });
    expect(check(offer(null, "none"), me())).toMatchObject({ eligible: true, state: "unknown" });
  });
});

describe("profiles saved before the new questions", () => {
  it("get the same result and wording whether or not an offer has been reviewed", () => {
    const flags = [{}, { hasEduEmail: true }, { hasGithubPack: true }, { hasStudentId: true }, { hasEduEmail: true, hasStudentId: true }];
    const reviewed: Partial<VerificationDetails>[] = [
      { outcome: "not_required" },
      { requirements: ["academic_email"], emailDomains: [".ac.uk"] },
      { match: "any", requirements: ["academic_email", "student_id", "github_education"] },
      { match: "all", requirements: ["academic_email", "third_party_check"] },
    ];
    for (const legacy of [null, "none", "edu_email", "github_student_pack", "student_id"] as const)
      for (const details of reviewed)
        for (const p of flags) {
          const old = parseEligibilityProfile({ country: "IN", ...p })!;
          expect(old).toEqual({ country: "IN", ...p });
          expect(isEligible(offer(details, legacy), old)).toBe(isEligible(offer(null, legacy), old));
          expect(explainEligibility(offer(details, legacy), old)).toEqual(explainEligibility(offer(null, legacy), old));
        }
  });
});

describe("parsing", () => {
  it.each([["ox.ac.uk", "ox.ac.uk"], [" @OX.ac.uk ", "ox.ac.uk"], ["xn--fiq228c.xn--p1ai", "xn--fiq228c.xn--p1ai"]])(
    "accepts %s", (raw, expected) => expect(parseEmailDomain(raw)).toBe(expected),
  );

  it.each([
    "me@ox.ac.uk", "@me@ox.ac.uk", ".ac.uk", "localhost", "ox..uk", "-ox.uk", "ox.ac.uk/", "https://ox.ac.uk", "ox .uk",
    "<b>.uk", "1.2.3.4", `${"a".repeat(64)}.uk`, `${"a.".repeat(130)}uk`, "", 5, null, ["ox.ac.uk"],
  ])("rejects %j", (raw) => {
    expect(parseEmailDomain(raw)).toBeNull();
    expect(parseEligibilityProfile({ country: "GB", emailDomain: raw })).toEqual({ country: "GB" });
  });

  it("drops methods and versions it doesn't know", () => {
    expect(
      parseEligibilityProfile({ country: "GB", hasEnrollmentProof: "yes", hasPassport: true, version: 3, email: "me@ox.ac.uk" }),
    ).toEqual({ country: "GB" });
    const full = { country: "GB", hasEnrollmentProof: true, emailDomain: "ox.ac.uk", version: 2 };
    expect(parseEligibilityProfile(full)).toEqual(full);
  });
});
