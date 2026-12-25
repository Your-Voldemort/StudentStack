import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { VerificationDetails } from "@/db/schema";
import { VerificationFacts } from "./verification-facts";

const details: VerificationDetails = {
  outcome: "required",
  match: "all",
  requirements: ["academic_email", "third_party_check"],
  verifier: "SheerID",
  emailDomains: ["example.edu", ".ac.in"],
  sourceUrl: "https://help.example.com/students",
  checkedOn: "2026-12-25",
};
const show = (over: Partial<VerificationDetails> = {}) => {
  render(<VerificationFacts details={{ ...details, ...over }} />);
  return screen.getByRole("region", { name: "Student verification" });
};

describe("VerificationFacts", () => {
  it("shows combined requirements, the source and the checked date", () => {
    const section = show();
    expect(section.textContent).toContain("You need all of these:");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "School or university email",
      "Check by SheerID",
    ]);
    expect(section.textContent).toContain("@example.edu, any ending in .ac.in");
    expect(section.querySelector("time")?.textContent).toBe("25 Dec 2026");
    const link = screen.getByRole("link", { name: "Official source: help.example.com (opens in a new tab)" });
    expect(link.getAttribute("href")).toBe(details.sourceUrl);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("words alternatives differently", () => {
    const text = show({ match: "any" }).textContent;
    expect(text).toContain("Any one of these is enough:");
    expect(text).not.toContain("You need all of these:");
  });

  it("labels unknown facts", () => {
    const text = show({ match: undefined, requirements: ["academic_email"], verifier: undefined, emailDomains: undefined }).textContent;
    expect(text).toContain("Verification serviceNot confirmed");
    expect(text).toContain("No list confirmed");
  });

  it("separates an unknown method from no verification", () => {
    expect(show({ requirements: [], match: undefined }).textContent).toContain("how it works is not confirmed");
  });

  it("credits the source when no verification is required", () => {
    const text = show({ outcome: "not_required", requirements: [], match: undefined }).textContent;
    expect(text).toContain("The official source says no student verification is required.");
    expect(text).not.toContain("What you need");
  });

  it("renders notes as text and never links to an unsafe address", () => {
    const section = show({ note: "<img src=x>", sourceUrl: "javascript:alert(1)" });
    expect(section.textContent).toContain("<img src=x>");
    expect(section.querySelector("img, a")).toBeNull();
  });

  it("renders nothing for an offer nobody has reviewed", () => {
    expect(render(<VerificationFacts details={null} />).container.innerHTML).toBe("");
  });
});
