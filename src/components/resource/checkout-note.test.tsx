import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CheckoutConstraints } from "@/db/schema";
import { CheckoutNote } from "./checkout-note";

const constraints: CheckoutConstraints = {
  account: { rule: "countries", countries: ["DE"], sourceUrl: "https://help.example.com/account", checkedOn: "2026-12-25" },
  currency: { currencies: ["EUR"], note: "Cards only.", sourceUrl: "https://pay.example.com/", checkedOn: "2026-12-24" },
};

describe("CheckoutNote", () => {
  it("shows each requirement with its own source and date", () => {
    render(<CheckoutNote constraints={constraints} />);
    const [account, currency] = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(account).toBe(
      "Needs an account or store region in Germany.Official source: help.example.com (opens in a new tab), checked on 25 Dec 2026",
    );
    expect(currency).toContain("Needs to be paid in Euro (EUR).Cards only.");
    expect(currency).toContain("pay.example.com (opens in a new tab), checked on 24 Dec 2026");
    expect(screen.getAllByRole("link").every((a) => a.getAttribute("rel") === "noopener noreferrer")).toBe(true);
    expect(screen.getByRole("region", { name: "Before you check out" }).textContent).toContain("separate from where the offer is available");
  });

  it("shows only the part that was reviewed, and never links to an unsafe address", () => {
    const { container } = render(
      <CheckoutNote constraints={{ currency: { ...constraints.currency!, sourceUrl: "javascript:alert(1)", note: "<img src=x>" } }} />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(container.textContent).not.toContain("region in");
    expect(container.querySelector("a, img")).toBeNull();
  });

  it.each([null, undefined, {}])("renders nothing for %j", (value) => {
    expect(render(<CheckoutNote constraints={value} />).container.innerHTML).toBe("");
  });
});
