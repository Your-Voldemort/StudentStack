import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getClaimGuide } from "@/lib/claim-guides";
import { ClaimGuideSection } from "./claim-guide";

const guide = getClaimGuide("figma")!;
const daysAfterCheck = (days: number) => new Date(Date.parse(guide.checkedOn) + days * 86_400_000);

describe("ClaimGuideSection", () => {
  it("shows ordered steps, the checked date, and labelled official sources", () => {
    const { container } = render(<ClaimGuideSection slug="figma" now={daysAfterCheck(0)} />);
    const section = screen.getByRole("region", { name: "How to claim" });

    const steps = within(container.querySelector("ol")!).getAllByRole("listitem");
    expect(steps.map((li) => li.textContent)).toEqual(guide.steps);
    expect(section.querySelector("time")?.getAttribute("datetime")).toBe(guide.checkedOn);
    for (const source of guide.sources) {
      const link = within(section).getByRole("link", { name: `${source.label} (opens in a new tab)` });
      expect(link.getAttribute("href")).toBe(source.url);
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(section.textContent).toContain("Check the provider's current terms");
  });

  it("renders nothing without a guide", () => {
    const { container } = render(<ClaimGuideSection slug="jetbrains" />);
    expect(container.innerHTML).toBe("");
  });

  it("says in words when the guide is more than 180 days old, and not before", () => {
    const { rerender } = render(<ClaimGuideSection slug="figma" now={daysAfterCheck(180)} />);
    expect(screen.queryByText("This guide may be out of date.")).toBeNull();
    rerender(<ClaimGuideSection slug="figma" now={daysAfterCheck(181)} />);
    expect(screen.getByText("This guide may be out of date.")).not.toBeNull();
  });
});
