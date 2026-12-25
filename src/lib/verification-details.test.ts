import { describe, expect, it } from "vitest";
import type { VerificationDetails } from "@/db/schema";
import { isEligible } from "./eligibility";
import { MOCK_RESOURCES } from "./mock-data";
import { PILOT_VERIFICATION, parseVerificationDetails, verificationSummary } from "./verification-details";

const now = new Date("2026-12-25T12:00:00Z");

function form(over: Record<string, string | string[]> = {}) {
  const fd = new FormData();
  const fields = {
    verificationOutcome: "required",
    verificationSourceUrl: "https://example.com/students",
    verificationCheckedOn: "2026-12-25",
    ...over,
  };
  for (const [name, value] of Object.entries(fields)) for (const v of [value].flat()) fd.append(name, v);
  return fd;
}
const parse = (over?: Record<string, string | string[]>) => parseVerificationDetails(form(over), now);
const base = { sourceUrl: "https://example.com/students", checkedOn: "2026-12-25" };

describe("parseVerificationDetails", () => {
  it.each(["all", "any"])("keeps combined and alternative requirements apart (%s)", (match) => {
    expect(
      parse({
        verificationRequirements: ["third_party_check", "academic_email"],
        verificationMatch: match,
        verificationVerifier: " SheerID ",
        verificationEmailDomains: "@Example.EDU, *.ac.in, .edu example.edu",
        verificationNote: "Once a year",
      }),
    ).toEqual({
      ok: true,
      value: {
        ...base,
        outcome: "required",
        match,
        requirements: ["academic_email", "third_party_check"],
        verifier: "SheerID",
        emailDomains: ["example.edu", ".ac.in", ".edu"],
        note: "Once a year",
      },
    });
  });

  it("tells not reviewed, method unknown and officially not required apart", () => {
    expect(parse({ verificationOutcome: "" })).toEqual({ ok: true, value: null });
    expect(parse()).toEqual({ ok: true, value: { ...base, outcome: "required", requirements: [] } });
    expect(parse({ verificationOutcome: "not_required" })).toEqual({
      ok: true,
      value: { ...base, outcome: "not_required", requirements: [] },
    });
  });

  it("leaves the stored facts alone when the form has no verification fields", () => {
    expect(parseVerificationDetails(new FormData(), now)).toEqual({ ok: true, value: undefined });
  });

  it("ignores the all/any choice for a single requirement", () => {
    const result = parse({ verificationRequirements: "student_id", verificationMatch: "all" });
    expect(result).toEqual({ ok: true, value: { ...base, outcome: "required", requirements: ["student_id"] } });
  });

  it.each<[string, Record<string, string | string[]>, RegExp]>([
    ["an unknown status", { verificationOutcome: "none" }, /valid verification status/],
    ["an unknown requirement", { verificationRequirements: "passport" }, /from the list/],
    ["no all/any choice", { verificationRequirements: ["student_id", "academic_email"] }, /any one is enough/],
    ["a service without its requirement", { verificationVerifier: "SheerID" }, /name the service/],
    ["domains without an email requirement", { verificationEmailDomains: ".edu" }, /list email domains/],
    ["requirements on a not-required offer", { verificationOutcome: "not_required", verificationRequirements: "student_id" }, /Remove/],
    ["an email address", { verificationRequirements: "academic_email", verificationEmailDomains: "a@b.edu" }, /not an email domain/],
    ["a wildcard", { verificationRequirements: "academic_email", verificationEmailDomains: "*" }, /not an email domain/],
    ["too many domains", { verificationRequirements: "academic_email", verificationEmailDomains: Array.from({ length: 21 }, (_, i) => `a${i}.edu`).join() }, /at most 20/],
    ["a long service name", { verificationRequirements: "third_party_check", verificationVerifier: "x".repeat(81) }, /80 characters/],
    ["a long note", { verificationNote: "x".repeat(301) }, /300 characters/],
    ["a missing source", { verificationSourceUrl: "" }, /official page/],
    ["an http source", { verificationSourceUrl: "http://example.com" }, /official page/],
    ["a script source", { verificationSourceUrl: "javascript:alert(1)" }, /official page/],
    ["a source with credentials", { verificationSourceUrl: "https://google.com@evil.example" }, /official page/],
    ["a missing date", { verificationCheckedOn: "" }, /date you checked/],
    ["an impossible date", { verificationCheckedOn: "2026-02-30" }, /date you checked/],
    ["a future date", { verificationCheckedOn: "2026-12-27" }, /future/],
  ])("rejects %s", (_name, over, message) => {
    const result = parse(over);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toMatch(message);
  });

  it("accepts today's date in time zones ahead of UTC", () => {
    expect(parse({ verificationCheckedOn: "2026-12-26" }).ok).toBe(true);
  });
});

describe("verificationSummary", () => {
  const details = (over: Partial<VerificationDetails>): VerificationDetails => ({
    ...base, outcome: "required", requirements: ["academic_email", "third_party_check"], match: "all", verifier: "SheerID", ...over,
  });
  const summary = (d: VerificationDetails | null, legacy: "none" | "student_id" | null = "none") =>
    verificationSummary({ verificationNeeded: legacy, verificationDetails: d });

  it("says and / or, unknown, and officially none", () => {
    expect(summary(details({}))).toBe("School or university email and check by SheerID");
    expect(summary(details({ match: "any" }))).toBe("School or university email or check by SheerID");
    expect(summary(details({ requirements: [], match: undefined }))).toBe("Required, method not confirmed");
    expect(summary(details({ outcome: "not_required", requirements: [] }))).toBe("No verification required");
  });

  it("doesn't present an old “none” as confirmed", () => {
    expect(summary(null)).toBe("None listed, not confirmed");
    expect(summary(null, "student_id")).toBe("Student ID upload");
    expect(summary(null, null)).toBeNull();
  });
});

describe("compatibility", () => {
  it("doesn't change who matches an offer", () => {
    const figma = MOCK_RESOURCES.find((r) => r.slug === "figma")!;
    // Figma's reviewed facts ask for an academic email, but matching still
    // follows the older field, which says student ID.
    expect(isEligible(figma, { country: "IN", hasStudentId: true })).toBe(true);
    expect(isEligible(figma, { country: "IN", hasEduEmail: true })).toBe(false);
  });

  it("ships only pilot facts that pass the same checks as an admin's", () => {
    for (const [slug, d] of Object.entries(PILOT_VERIFICATION)) {
      const result = parseVerificationDetails(
        form({
          verificationOutcome: d.outcome,
          verificationMatch: d.match ?? "",
          verificationRequirements: d.requirements,
          verificationVerifier: d.verifier ?? "",
          verificationNote: d.note ?? "",
          verificationSourceUrl: d.sourceUrl,
          verificationCheckedOn: d.checkedOn,
        }),
        now,
      );
      expect(result, slug).toEqual({ ok: true, value: d });
      expect(MOCK_RESOURCES.find((r) => r.slug === slug)?.verificationDetails).toEqual(d);
    }
    expect(MOCK_RESOURCES.find((r) => r.slug === "jetbrains")?.verificationDetails).toBeNull();
  });
});
