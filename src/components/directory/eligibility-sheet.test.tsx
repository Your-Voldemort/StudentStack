import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EligibilityProfile } from "@/lib/eligibility";
import { EligibilitySheet } from "./eligibility-sheet";

function open(profile: EligibilityProfile | null = null) {
  const onSave = vi.fn();
  render(<EligibilitySheet open onOpenChange={vi.fn()} profile={profile} onSave={onSave} />);
  return onSave;
}
const domain = () => screen.getByLabelText("School email domain (optional)") as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("EligibilitySheet verification answers", () => {
  it("saves the domain and methods", () => {
    const onSave = open();
    fireEvent.change(domain(), { target: { value: "@OX.ac.uk" } });
    fireEvent.click(screen.getByLabelText(/proof of enrollment/));
    save();
    expect(onSave).toHaveBeenCalledWith({ country: "IN", emailDomain: "ox.ac.uk", hasEnrollmentProof: true, version: 2 });
  });

  it("refuses a full email address and says why", () => {
    const onSave = open();
    fireEvent.change(domain(), { target: { value: "me@ox.ac.uk" } });
    save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("only the part after the @");
    expect(document.activeElement).toBe(domain());
    expect(domain().getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(domain(), { target: { value: "ox.ac.uk" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can be skipped", () => {
    const skipped = open();
    save();
    expect(skipped).toHaveBeenCalledWith({ country: "IN", version: 2 });
  });

  it("can be emptied again later", () => {
    const emptied = open({ country: "IN", emailDomain: "ox.ac.uk", hasEnrollmentProof: true, version: 2 });
    expect(domain().value).toBe("ox.ac.uk");
    fireEvent.change(domain(), { target: { value: "" } });
    fireEvent.click(screen.getByLabelText(/proof of enrollment/));
    save();
    expect(emptied).toHaveBeenCalledWith({ country: "IN", version: 2 });
  });
});
