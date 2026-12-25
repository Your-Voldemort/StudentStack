import type { ApplicationFee } from "@/db/schema";
import { CURRENCY_CODES } from "@/lib/iso-codes";
import { isCheckedDate, isOfficialSourceUrl } from "@/lib/source-facts";

// What a provider's own page says about paying to apply (issue #147). NULL
// means nobody has reviewed it, which is not the same as "none". A fee is
// information, never a sign of fraud. See "Application fees" in CONTRIBUTING.md.

/** Read from the providers' own pages, used for mock data and newly seeded rows. */
export const PILOT_FEES: Readonly<Record<string, ApplicationFee>> = {
  "knight-hennessy-scholars": {
    outcome: "none",
    note: "You also apply to a Stanford degree program. That application can have its own fee, which Knight-Hennessy can't waive.",
    sourceUrl: "https://knight-hennessy.stanford.edu/admission/faqs-frequently-asked-questions",
    checkedOn: "2026-12-26",
  },
};

export function pilotFee(slug: string): ApplicationFee | null {
  return Object.hasOwn(PILOT_FEES, slug) ? PILOT_FEES[slug] : null;
}

export type ParsedFee =
  // undefined: the form didn't include these fields, so leave the row as it is.
  | { ok: true; value: ApplicationFee | null | undefined }
  | { ok: false; errors: string[] };

/** Validates the admin form's fee fields. Rejects bad input instead of dropping it. */
export function parseApplicationFee(formData: FormData, now = new Date()): ParsedFee {
  if (!formData.has("feeOutcome")) return { ok: true, value: undefined };
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const outcome = text("feeOutcome");
  if (outcome === "") return { ok: true, value: null };
  if (outcome !== "none" && outcome !== "may_apply" && outcome !== "required") {
    return { ok: false, errors: ["Application fee: choose an option from the list."] };
  }

  const errors: string[] = [];
  const amountText = text("feeAmount");
  const currency = text("feeCurrency").toUpperCase();
  const note = text("feeNote");
  const sourceUrl = text("feeSourceUrl");
  const checkedOn = text("feeCheckedOn");

  if (outcome === "none" && (amountText || currency)) {
    errors.push("Application fee: clear the amount and currency, or choose a status that has a fee.");
  } else if (Boolean(amountText) !== Boolean(currency)) {
    errors.push("Application fee: give both the amount and the currency, or leave both blank.");
  }
  if (amountText && (!/^\d{1,9}(\.\d{1,2})?$/.test(amountText) || Number(amountText) === 0)) {
    errors.push("Application fee: write the amount as a number above 0, such as 500 or 12.50.");
  }
  if (currency && !CURRENCY_CODES.has(currency)) {
    errors.push(`Application fee: “${currency.slice(0, 20)}” is not a currency code we know. Use codes such as INR or USD.`);
  }
  if (note.length > 300) errors.push("Application fee: keep the note under 300 characters.");
  if (!isOfficialSourceUrl(sourceUrl)) errors.push("Application fee: add the official page, starting with https://.");
  if (!isCheckedDate(checkedOn, now)) {
    errors.push("Application fee: add the date you checked the page. It can't be in the future.");
  }
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      outcome,
      ...(amountText ? { amount: Number(amountText), currency } : {}),
      ...(note ? { note } : {}),
      sourceUrl,
      checkedOn,
    },
  };
}

export function feeText(fee: ApplicationFee): string {
  const amount = fee.amount && fee.currency ? `${fee.currency} ${fee.amount.toLocaleString("en-US")}` : null;
  if (fee.outcome === "none") return "The provider says there is no application fee.";
  if (fee.outcome === "may_apply") return `An application fee may apply${amount ? ` (${amount})` : ""}.`;
  return amount ? `The application fee is ${amount}.` : "There is an application fee. The amount is not confirmed.";
}
