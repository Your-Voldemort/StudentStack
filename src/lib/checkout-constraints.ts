import type { CheckoutConstraints } from "@/db/schema";
import { COUNTRY_CODES, CURRENCY_CODES } from "@/lib/iso-codes";
import { isCheckedDate, isOfficialSourceUrl } from "@/lib/source-facts";

// What a provider's own page says about the account region or currency needed
// at checkout (issue #146). Separate from regions / regionLocked /
// eligibility.countries, which say where an offer is available: neither side
// is ever worked out from the other. See "Checkout requirements" in
// CONTRIBUTING.md before editing.

/** Read from the providers' own pages, used for mock data and newly seeded rows. */
export const PILOT_CHECKOUT: Readonly<Record<string, CheckoutConstraints>> = {
  "spotify-premium-student": {
    account: {
      rule: "study_country",
      note: "Your payment method must be issued in that country too.",
      sourceUrl: "https://support.spotify.com/us/article/premium-student/",
      checkedOn: "2026-12-26",
    },
  },
};

export function pilotCheckout(slug: string): CheckoutConstraints | null {
  return Object.hasOwn(PILOT_CHECKOUT, slug) ? PILOT_CHECKOUT[slug] : null;
}

export type ParsedCheckout =
  // undefined: the form didn't include these fields, so leave the row as it is.
  | { ok: true; value: CheckoutConstraints | null | undefined }
  | { ok: false; errors: string[] };

const MAX_CODES = 60;

/** Validates the admin form's checkout fields. Rejects bad input instead of dropping it. */
export function parseCheckoutConstraints(formData: FormData, now = new Date()): ParsedCheckout {
  if (!formData.has("checkoutAccountRule") && !formData.has("checkoutCurrencyRule")) return { ok: true, value: undefined };
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const errors: string[] = [];

  const codes = (name: string, known: ReadonlySet<string>, what: string, example: string): string[] => {
    const list = [...new Set(text(name).toUpperCase().split(/[\s,]+/).filter(Boolean))];
    const bad = list.find((code) => !known.has(code));
    if (list.length === 0) errors.push(`${what}: add at least one code, such as ${example}.`);
    else if (bad) errors.push(`${what}: “${bad.slice(0, 20)}” is not a code we know. Use codes such as ${example}.`);
    else if (list.length > MAX_CODES) errors.push(`${what}: list at most ${MAX_CODES} codes.`);
    return list;
  };
  const source = (prefix: string, what: string) => {
    const note = text(`${prefix}Note`);
    const sourceUrl = text(`${prefix}SourceUrl`);
    const checkedOn = text(`${prefix}CheckedOn`);
    if (note.length > 300) errors.push(`${what}: keep the note under 300 characters.`);
    if (!isOfficialSourceUrl(sourceUrl)) errors.push(`${what}: add the official page, starting with https://.`);
    if (!isCheckedDate(checkedOn, now)) errors.push(`${what}: add the date you checked the page. It can't be in the future.`);
    return { ...(note ? { note } : {}), sourceUrl, checkedOn };
  };

  const value: CheckoutConstraints = {};
  const accountRule = text("checkoutAccountRule");
  if (accountRule === "study_country") {
    if (text("checkoutCountries")) errors.push("Account region: clear the country codes, or choose “In specific countries”.");
    value.account = { rule: "study_country", ...source("checkoutAccount", "Account region") };
  } else if (accountRule === "countries") {
    const countries = codes("checkoutCountries", COUNTRY_CODES, "Account region", "DE or GB");
    value.account = { rule: "countries", countries, ...source("checkoutAccount", "Account region") };
  } else if (accountRule) {
    errors.push("Account region: choose an option from the list.");
  }

  const currencyRule = text("checkoutCurrencyRule");
  if (currencyRule === "currencies") {
    const currencies = codes("checkoutCurrencies", CURRENCY_CODES, "Currency", "EUR or INR");
    value.currency = { currencies, ...source("checkoutCurrency", "Currency") };
  } else if (currencyRule) {
    errors.push("Currency: choose an option from the list.");
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, value: value.account || value.currency ? value : null };
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const either = new Intl.ListFormat("en", { type: "disjunction" });

export function accountRequirement(account: NonNullable<CheckoutConstraints["account"]>): string {
  return account.rule === "study_country"
    ? "Your account country or region must match the country where you study."
    : `Needs an account or store region in ${either.format(account.countries.map((c) => regionNames.of(c) ?? c))}.`;
}

export function currencyRequirement(currency: NonNullable<CheckoutConstraints["currency"]>): string {
  return `Needs to be paid in ${either.format(currency.currencies.map((c) => `${currencyNames.of(c) ?? c} (${c})`))}.`;
}

/** Short text for lists. Null when nothing has been reviewed. */
export function checkoutSummary(constraints: CheckoutConstraints | null | undefined): string | null {
  const parts = [
    constraints?.account ? accountRequirement(constraints.account) : null,
    constraints?.currency ? currencyRequirement(constraints.currency) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

/**
 * Tells a student that their country isn't one the account region allows.
 * Information only: it never means the offer will or won't work for them.
 */
export function checkoutRegionDiffers(constraints: CheckoutConstraints | null | undefined, country: string): string | null {
  const account = constraints?.account;
  if (!country || account?.rule !== "countries" || account.countries.includes(country)) return null;
  const listed = either.format(account.countries.map((c) => regionNames.of(c) ?? c));
  return `Checkout asks for an account or store region in ${listed}. Your profile says ${regionNames.of(country) ?? country}`;
}
