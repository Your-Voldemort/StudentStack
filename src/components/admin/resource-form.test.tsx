import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CheckoutConstraints } from "@/db/schema";
import { parseCheckoutConstraints } from "@/lib/checkout-constraints";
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
    // Focus moves in an effect, just after the message appears.
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(verifier.value).toBe("UNiDAYS");
  });

  it("loads and submits stored checkout requirements", async () => {
    const action = vi.fn().mockResolvedValue({ errors: [] });
    const checkoutConstraints: CheckoutConstraints = {
      account: { rule: "countries", countries: ["DE", "AT"], sourceUrl: "https://example.com/a", checkedOn: "2026-12-25" },
      currency: { currencies: ["EUR"], note: "Cards only", sourceUrl: "https://example.com/b", checkedOn: "2026-12-24" },
    };
    render(<ResourceForm categories={MOCK_CATEGORIES} resource={{ ...figma, checkoutConstraints }} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(parseCheckoutConstraints(action.mock.calls[0][1], new Date("2026-12-26"))).toEqual({ ok: true, value: checkoutConstraints });
  });

  it("starts a new resource as not reviewed", () => {
    render(<ResourceForm categories={MOCK_CATEGORIES} action={vi.fn()} />);
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Region rule") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Currency rule") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Student ID") as HTMLInputElement).checked).toBe(false);
  });
});
