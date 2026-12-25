import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteMyClaimReport, submitClaimReport } from "@/app/claim-outcomes/actions";
import { ClaimOutcomeForm } from "./claim-outcome-form";
import { ClaimSummarySection } from "./claim-summary";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/claim-outcomes/actions", () => ({ submitClaimReport: vi.fn(), deleteMyClaimReport: vi.fn() }));

const load = (body: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, json: async () => body }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(submitClaimReport).mockResolvedValue({ ok: true });
  vi.mocked(deleteMyClaimReport).mockResolvedValue({ ok: true });
});
afterEach(() => vi.unstubAllGlobals());

describe("ClaimSummarySection", () => {
  it("explains why there is nothing to show yet", () => {
    render(<ClaimSummarySection summary={null} />);
    expect(screen.getByText(/at least 10 students have reported in the last 180 days/)).not.toBeNull();
  });

  it("shows good and bad results, the period, and that they are unchecked", () => {
    const group = { atLeast: 10, shares: [{ outcome: "worked" as const, share: "Most" as const }, { outcome: "region_unavailable" as const, share: "A few" as const }], someLeftOut: true };
    const { container } = render(<ClaimSummarySection summary={{ ...group, atLeast: 15 }} />);
    const text = container.textContent!;
    expect(text).toContain("At least 15 students told us what happened in the last 180 days.");
    expect(text).toContain("Most: It worked");
    expect(text).toContain("A few: Not available in their region");
    expect(text).toContain("Other answers were too rare to show.");
    expect(text).toContain("We don't check these reports");
  });
});

describe("ClaimOutcomeForm", () => {
  it("asks signed-out visitors to sign in", async () => {
    load({ signedIn: false, outcome: null });
    render(<ClaimOutcomeForm resourceId={3} />);
    expect((await screen.findByRole("link", { name: "Sign in" })).getAttribute("href")).toBe("/my-list");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("explains the use before sending, then saves with a single question", async () => {
    load({ signedIn: true, outcome: null });
    render(<ClaimOutcomeForm resourceId={3} />);
    const outcome = await screen.findByLabelText("What happened?");
    expect(document.getElementById(outcome.getAttribute("aria-describedby")!)!.textContent).toMatch(/private.*delete it after 180 days/);
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    fireEvent.change(outcome, { target: { value: "worked" } });
    fireEvent.click(screen.getByRole("button", { name: "Save answer" }));
    expect((await screen.findByRole("status")).textContent).toContain("saved");
    expect(submitClaimReport).toHaveBeenCalledWith(3, "worked");
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Update answer" })).not.toBeNull();
  });

  it("loads a saved answer, and can change or remove it", async () => {
    load({ signedIn: true, outcome: "other" });
    render(<ClaimOutcomeForm resourceId={3} />);
    const outcome = (await screen.findByLabelText("What happened?")) as HTMLSelectElement;
    expect(outcome.value).toBe("other");
    fireEvent.change(outcome, { target: { value: "verification_rejected" } });
    fireEvent.click(screen.getByRole("button", { name: "Update answer" }));
    await screen.findByText("Your answer is updated.");
    expect(submitClaimReport).toHaveBeenCalledWith(3, "verification_rejected");
    fireEvent.click(screen.getByRole("button", { name: "Remove my answer" }));
    await screen.findByText("Your answer is removed.");
    expect(deleteMyClaimReport).toHaveBeenCalledWith(3);
    expect(outcome.value).toBe("");
    expect(screen.queryByRole("button", { name: "Remove my answer" })).toBeNull();
  });

  it("keeps the choice and says so when saving fails", async () => {
    load({ signedIn: true, outcome: null });
    vi.mocked(submitClaimReport).mockRejectedValue(new Error("offline"));
    render(<ClaimOutcomeForm resourceId={3} />);
    const outcome = (await screen.findByLabelText("What happened?")) as HTMLSelectElement;
    fireEvent.change(outcome, { target: { value: "worked" } });
    fireEvent.click(screen.getByRole("button", { name: "Save answer" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Try again");
    expect(outcome.value).toBe("worked");
    expect(refresh).not.toHaveBeenCalled();
  });
});
