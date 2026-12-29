import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOCK_RESOURCES } from "@/lib/mock-data";
import * as eligibilityRules from "@/lib/eligibility";
import type { Resource } from "@/lib/resources";
import { ResourceCard } from "./resource-card";

const resource: Resource = {
  ...MOCK_RESOURCES[0],
  verificationNeeded: "github_student_pack",
  region: "IN",
  regions: ["IN"],
  eligibility: { minYear: 2 },
};

function renderCard(eligibility?: Parameters<typeof ResourceCard>[0]["eligibility"]) {
  return render(<ResourceCard resource={resource} onTagClick={vi.fn()} eligibility={eligibility} />).container;
}

describe("eligibility reasons on a card", () => {
  it.each([undefined, null])("shows no personal reasons without a profile (%s)", (profile) => {
    const container = renderCard(profile);
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).not.toMatch(/Matches|Needs attention|Can't check/);
    expect(screen.getByRole("link", { name: "View offer" })).not.toBeNull();
  });

  it("leads with what needs attention and lists the rest in words", () => {
    const container = renderCard({ country: "IN", year: 3 });
    const summary = container.querySelector("summary")!;
    expect(summary.textContent).toContain("Needs attention: Requires GitHub Student Pack, not confirmed in your profile");
    expect(summary.textContent).toContain(`2 more eligibility details for ${resource.name}`);
    const items = within(container.querySelector("details")!).getAllByRole("listitem", { hidden: true });
    expect(items.map((li) => li.textContent)).toEqual([
      "Matches: Open to students in India",
      "Matches: Open from study year 2",
    ]);
    expect(container.textContent).toContain("Check the provider's official requirements.");
    expect(screen.getByRole("link", { name: "View offer" }).getAttribute("href")).toBe(resource.url);
  });

  it("shows a single reason without an empty expander", () => {
    const only = { state: "match" as const, label: "Open to students in India" };
    const spy = vi.spyOn(eligibilityRules, "explainEligibility").mockReturnValue([only]);
    const container = renderCard({ country: "IN" });
    spy.mockRestore();
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).toContain("Matches: Open to students in India");
    expect(container.textContent).not.toContain("0 more");
    expect(container.textContent).toContain("Check the provider's official requirements.");
  });

  it("says a missing profile detail can't be checked", () => {
    const container = renderCard({ country: "IN", hasGithubPack: true });
    expect(container.textContent).toContain("Can't check: Study year not provided");
    expect(container.textContent).not.toContain("Needs attention");
  });
});
