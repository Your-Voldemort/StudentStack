import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { ApplicationFee } from "@/db/schema";
import { FeeNote } from "./fee-note";

const fee: ApplicationFee = { outcome: "required", amount: 500, currency: "INR", sourceUrl: "https://apply.example.com/fees", checkedOn: "2026-12-25" };

it("shows a reviewed fee with its source and date", () => {
  render(<FeeNote fee={fee} />);
  const text = screen.getByRole("region", { name: "Application fee" }).textContent!;
  expect(text).toContain("The application fee is INR 500.");
  expect(text).toContain("apply.example.com (opens in a new tab), checked on 25 Dec 2026");
  expect(text).not.toMatch(/scam|fraud|suspicious/i);
});

it("never links to an unsafe address, and shows notes as text", () => {
  const { container } = render(<FeeNote fee={{ ...fee, note: "<img src=x>", sourceUrl: "javascript:alert(1)" }} />);
  expect(container.querySelector("a, img")).toBeNull();
  expect(container.textContent).toContain("<img src=x>");
});

it.each([null, undefined])("renders nothing for %s, so unknown never reads as free", (value) => {
  expect(render(<FeeNote fee={value} />).container.innerHTML).toBe("");
});
