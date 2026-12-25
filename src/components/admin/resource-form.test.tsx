import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOCK_CATEGORIES, MOCK_RESOURCES } from "@/lib/mock-data";
import { ResourceForm } from "./resource-form";

const figma = MOCK_RESOURCES.find((r) => r.slug === "figma")!;

describe("ResourceForm verification facts", () => {
  it("loads the stored facts and submits them", async () => {
    const action = vi.fn().mockResolvedValue({ errors: [] });
    render(<ResourceForm categories={MOCK_CATEGORIES} resource={figma} action={action} />);
    expect(screen.getByRole("group", { name: /Verification facts/ })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    const sent: FormData = action.mock.calls[0][1];
    expect(sent.getAll("verificationRequirements")).toEqual(["academic_email", "third_party_check"]);
    expect(sent.get("verificationMatch")).toBe("all");
    expect(sent.get("verificationVerifier")).toBe("SheerID");
    expect(sent.get("verificationSourceUrl")).toBe(figma.verificationDetails!.sourceUrl);
  });

  it("explains a rejected save, moves focus to it, and keeps what was typed", async () => {
    const action = vi.fn().mockResolvedValue({ errors: ["Add the official page."] });
    render(<ResourceForm categories={MOCK_CATEGORIES} resource={figma} action={action} />);
    const verifier = screen.getByLabelText("Verification service") as HTMLInputElement;
    fireEvent.change(verifier, { target: { value: "UNiDAYS" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Add the official page.");
    expect(document.activeElement).toBe(alert);
    expect(verifier.value).toBe("UNiDAYS");
  });

  it("starts a new resource as not reviewed", () => {
    render(<ResourceForm categories={MOCK_CATEGORIES} action={vi.fn()} />);
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Student ID") as HTMLInputElement).checked).toBe(false);
  });
});
