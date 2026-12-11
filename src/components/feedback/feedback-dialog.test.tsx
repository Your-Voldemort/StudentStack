import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FeedbackDialog } from "./feedback-dialog";

afterEach(() => vi.unstubAllGlobals());

describe("feedback dialog", () => {
  it("prevents closing while saving and retains the form after an error", async () => {
    let resolve!: (response: { ok: boolean; json: () => Promise<{ error: string }> }) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((done) => { resolve = done; })));
    render(<FeedbackDialog className="" />);
    fireEvent.click(screen.getByRole("button", { name: "Got Something? Report It Here!!" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Ada" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send feedback" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => resolve({ ok: false, json: async () => ({ error: "Please try again." }) }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Please try again.");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Ada");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("preserves every entered value after storage fails, permits retry, and restores focus", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: "We could not save your feedback. Please try again." }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<FeedbackDialog className="" />);
    const trigger = screen.getByRole("button", { name: "Got Something? Report It Here!!" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    const form = within(dialog);
    const fields = [
      ["Name", "Ada"],
      ["Email", "ada@example.com"],
      ["Phone number (optional)", "+1 555-1234"],
      ["Subject", "A suggestion"],
      ["Category", "Feature suggestion"],
      ["Detailed message", "Please add this."],
    ] as const;
    for (const [label, value] of fields) fireEvent.change(form.getByLabelText(label), { target: { value } });
    fireEvent.click(form.getByRole("button", { name: "Send feedback" }));
    expect(await form.findByRole("alert")).toHaveTextContent("We could not save your feedback. Please try again.");
    for (const [label, value] of fields) expect(form.getByLabelText(label)).toHaveValue(value);
    expect(form.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(form.getByRole("button", { name: "Send feedback" }));
    expect(await form.findByRole("status")).toHaveTextContent("Thanks! We received your feedback.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("associates validation errors with their fields", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "Please check your information.", errors: { email: "Enter a valid email address." } }) }));
    render(<FeedbackDialog className="" />);
    fireEvent.click(screen.getByRole("button", { name: "Got Something? Report It Here!!" }));
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please check your information.");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription("Enter a valid email address.");
  });
});
