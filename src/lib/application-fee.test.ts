import { describe, expect, it } from "vitest";
import { PILOT_FEES, feeText, parseApplicationFee } from "./application-fee";
import { MOCK_RESOURCES } from "./mock-data";

const now = new Date("2026-12-26T12:00:00Z");
const source = { sourceUrl: "https://example.com/apply", checkedOn: "2026-12-25" };
const parse = (fields: Record<string, string>) => {
  const fd = new FormData();
  const all = { feeOutcome: "required", feeSourceUrl: source.sourceUrl, feeCheckedOn: source.checkedOn, ...fields };
  for (const [name, value] of Object.entries(all)) fd.set(name, value);
  return parseApplicationFee(fd, now);
};

describe("parseApplicationFee", () => {
  it.each([
    [{ feeAmount: "12.50", feeCurrency: "usd", feeNote: " Waivers exist " }, { outcome: "required", amount: 12.5, currency: "USD", note: "Waivers exist", ...source }],
    [{ feeOutcome: "may_apply" }, { outcome: "may_apply", ...source }],
    [{ feeOutcome: "none" }, { outcome: "none", ...source }],
  ])("accepts %j", (fields, value) => expect(parse(fields)).toEqual({ ok: true, value }));

  it("tells not reviewed, no fee, and a form without the fields apart", () => {
    expect(parse({ feeOutcome: "" })).toEqual({ ok: true, value: null });
    expect(parseApplicationFee(new FormData(), now)).toEqual({ ok: true, value: undefined });
  });

  it.each<[string, Record<string, string>, RegExp]>([
    ["an unknown status", { feeOutcome: "scam" }, /option from the list/],
    ["an amount without a currency", { feeAmount: "500" }, /both the amount and the currency/],
    ["a currency without an amount", { feeCurrency: "INR" }, /both the amount and the currency/],
    ["an amount on a free application", { feeOutcome: "none", feeAmount: "5", feeCurrency: "INR" }, /clear the amount/],
    ["a zero amount", { feeAmount: "0", feeCurrency: "INR" }, /above 0/],
    ["a negative amount", { feeAmount: "-5", feeCurrency: "INR" }, /above 0/],
    ["text as an amount", { feeAmount: "₹500", feeCurrency: "INR" }, /above 0/],
    ["an unknown currency", { feeAmount: "5", feeCurrency: "RUP" }, /“RUP” is not a currency/],
    ["a missing source", { feeSourceUrl: "" }, /official page/],
    ["a script source", { feeSourceUrl: "javascript:alert(1)" }, /official page/],
    ["a future date", { feeCheckedOn: "2027-01-01" }, /future/],
    ["a long note", { feeNote: "x".repeat(301) }, /300 characters/],
  ])("rejects %s", (_name, fields, message) => {
    const result = parse(fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toMatch(message);
  });
});

it("words each state without guessing", () => {
  expect(feeText({ outcome: "none", ...source })).toBe("The provider says there is no application fee.");
  expect(feeText({ outcome: "may_apply", ...source })).toBe("An application fee may apply.");
  expect(feeText({ outcome: "may_apply", amount: 1500, currency: "INR", ...source })).toBe("An application fee may apply (INR 1,500).");
  expect(feeText({ outcome: "required", amount: 12.5, currency: "USD", ...source })).toBe("The application fee is USD 12.5.");
  expect(feeText({ outcome: "required", ...source })).toMatch(/amount is not confirmed/);
});

it("has a valid pilot fact, and leaves every other sample offer unreviewed", () => {
  const [[slug, fee]] = Object.entries(PILOT_FEES);
  expect(parse({ feeOutcome: fee.outcome, feeNote: fee.note!, feeSourceUrl: fee.sourceUrl, feeCheckedOn: fee.checkedOn })).toEqual({ ok: true, value: fee });
  expect(MOCK_RESOURCES.filter((r) => r.applicationFee).map((r) => r.slug)).toEqual([slug]);
});
