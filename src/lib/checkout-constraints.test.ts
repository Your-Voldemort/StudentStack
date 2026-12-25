import { describe, expect, it } from "vitest";
import type { CheckoutConstraints } from "@/db/schema";
import { matchesApiFilters } from "./api-filters";
import { PILOT_CHECKOUT, checkoutRegionDiffers, checkoutSummary, parseCheckoutConstraints } from "./checkout-constraints";
import { worksInIndia } from "./directory-filters";
import { explainEligibility, isEligible } from "./eligibility";
import { COUNTRY_CODES, CURRENCY_CODES } from "./iso-codes";
import { MOCK_RESOURCES } from "./mock-data";

const now = new Date("2026-12-26T12:00:00Z");
const source = { sourceUrl: "https://example.com/pay", checkedOn: "2026-12-25" };
const germany: CheckoutConstraints = { account: { rule: "countries", countries: ["DE"], ...source } };

const account = { checkoutAccountRule: "countries", checkoutCountries: "de, AT de", checkoutAccountSourceUrl: source.sourceUrl, checkoutAccountCheckedOn: source.checkedOn };
const currency = { checkoutCurrencyRule: "currencies", checkoutCurrencies: "eur", checkoutCurrencySourceUrl: "https://example.com/eur", checkoutCurrencyCheckedOn: "2026-12-24" };

function parse(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [name, value] of Object.entries({ checkoutAccountRule: "", checkoutCurrencyRule: "", ...fields })) fd.set(name, value);
  return parseCheckoutConstraints(fd, now);
}

describe("parseCheckoutConstraints", () => {
  it("keeps region and currency apart, each with its own source and date", () => {
    expect(parse({ ...account, ...currency, checkoutAccountNote: " Cards too " })).toEqual({
      ok: true,
      value: {
        account: { rule: "countries", countries: ["DE", "AT"], note: "Cards too", ...source },
        currency: { currencies: ["EUR"], sourceUrl: "https://example.com/eur", checkedOn: "2026-12-24" },
      },
    });
    expect(parse(currency)).toMatchObject({ ok: true, value: { currency: { currencies: ["EUR"] } } });
    const result = parse(currency);
    expect(result.ok && result.value).not.toHaveProperty("account");
  });

  it("accepts a rule that follows the country of study", () => {
    expect(parse({ ...account, checkoutAccountRule: "study_country", checkoutCountries: "" })).toEqual({
      ok: true,
      value: { account: { rule: "study_country", ...source } },
    });
  });

  it("clears to null, and leaves the row alone when the fields are absent", () => {
    expect(parse({ ...account, checkoutAccountRule: "" })).toEqual({ ok: true, value: null });
    expect(parseCheckoutConstraints(new FormData(), now)).toEqual({ ok: true, value: undefined });
  });

  it.each<[string, Record<string, string>, RegExp]>([
    ["an unknown country", { ...account, checkoutCountries: "DE, UK" }, /“UK” is not a code/],
    ["a country name", { ...account, checkoutCountries: "Germany" }, /“GERMANY” is not a code/],
    ["no country", { ...account, checkoutCountries: " , " }, /at least one code/],
    ["countries beside the study rule", { ...account, checkoutAccountRule: "study_country" }, /clear the country codes/],
    ["too many countries", { ...account, checkoutCountries: [...COUNTRY_CODES].slice(0, 61).join() }, /at most 60/],
    ["an unknown region rule", { ...account, checkoutAccountRule: "anywhere" }, /option from the list/],
    ["an unknown currency", { ...currency, checkoutCurrencies: "EURO" }, /“EURO” is not a code/],
    ["a retired currency", { ...currency, checkoutCurrencies: "DEM" }, /“DEM” is not a code/],
    ["an unknown currency rule", { ...currency, checkoutCurrencyRule: "any" }, /option from the list/],
    ["a missing source", { ...account, checkoutAccountSourceUrl: "" }, /official page/],
    ["an http source", { ...currency, checkoutCurrencySourceUrl: "http://example.com" }, /official page/],
    ["a script source", { ...account, checkoutAccountSourceUrl: "javascript:alert(1)" }, /official page/],
    ["a future date", { ...account, checkoutAccountCheckedOn: "2026-12-28" }, /future/],
    ["an impossible date", { ...currency, checkoutCurrencyCheckedOn: "2026-02-30" }, /date you checked/],
    ["a long note", { ...account, checkoutAccountNote: "x".repeat(301) }, /300 characters/],
  ])("rejects %s", (_name, fields, message) => {
    const result = parse(fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toMatch(message);
  });
});

describe("availability and checkout region are separate facts", () => {
  const base = MOCK_RESOURCES.find((r) => r.slug === "jetbrains")!;
  const profile = { country: "IN", hasEduEmail: true };
  const places = [
    { region: "Global" as const, regions: [], regionLocked: false },
    { region: "IN" as const, regions: ["IN"], regionLocked: true },
    { region: "Global" as const, regions: ["US"], regionLocked: true },
  ];

  it("never changes filters, eligible-only results, or the API's region filter", () => {
    for (const place of places) {
      const plain = { ...base, ...place, checkoutConstraints: null };
      const constrained = { ...plain, checkoutConstraints: germany };
      expect(worksInIndia(constrained)).toBe(worksInIndia(plain));
      for (const country of ["IN", "US", "DE"]) {
        expect(isEligible(constrained, { ...profile, country })).toBe(isEligible(plain, { ...profile, country }));
      }
      for (const region of ["IN", "Global"] as const) {
        expect(matchesApiFilters(constrained, { region }, now.getTime())).toBe(matchesApiFilters(plain, { region }, now.getTime()));
      }
    }
  });

  it("tells a student whose country differs, without calling it a mismatch", () => {
    const offer = { ...base, ...places[0], checkoutConstraints: germany };
    expect(explainEligibility(offer, profile)).toContainEqual({
      state: "unknown",
      label: "Checkout asks for an account or store region in Germany. Your profile says India",
    });
    expect(explainEligibility(offer, { ...profile, country: "DE" }).some((r) => r.label.startsWith("Checkout"))).toBe(false);
  });

  it("says nothing when it can't compare", () => {
    expect(checkoutRegionDiffers(null, "IN")).toBeNull();
    expect(checkoutRegionDiffers(germany, "")).toBeNull();
    expect(checkoutRegionDiffers(PILOT_CHECKOUT["spotify-premium-student"], "IN")).toBeNull();
    expect(checkoutRegionDiffers({ currency: { currencies: ["EUR"], ...source } }, "IN")).toBeNull();
  });
});

describe("wording and data", () => {
  it("summarises only what was reviewed", () => {
    expect(checkoutSummary(null)).toBeNull();
    expect(checkoutSummary({})).toBeNull();
    expect(
      checkoutSummary({ account: { rule: "countries", countries: ["DE", "AT"], ...source }, currency: { currencies: ["EUR"], ...source } }),
    ).toBe("Needs an account or store region in Germany or Austria. Needs to be paid in Euro (EUR).");
  });

  it("lists real codes, all of which have a name", () => {
    expect(COUNTRY_CODES.size).toBe(249);
    const region = new Intl.DisplayNames(["en"], { type: "region" });
    expect([...COUNTRY_CODES].filter((c) => region.of(c) === c)).toEqual([]);
    expect([...CURRENCY_CODES].filter((c) => !/^[A-Z]{3}$/.test(c))).toEqual([]);
    expect(["INR", "USD", "EUR", "GBP", "PLN", "JPY"].every((c) => CURRENCY_CODES.has(c))).toBe(true);
  });

  it("keeps pilot facts valid, and every other sample offer unreviewed", () => {
    const pilot = PILOT_CHECKOUT["spotify-premium-student"].account!;
    expect(
      parse({ checkoutAccountRule: pilot.rule, checkoutAccountNote: pilot.note!, checkoutAccountSourceUrl: pilot.sourceUrl, checkoutAccountCheckedOn: pilot.checkedOn }),
    ).toEqual({ ok: true, value: { account: pilot } });
    expect(MOCK_RESOURCES.filter((r) => r.checkoutConstraints).map((r) => r.slug)).toEqual(Object.keys(PILOT_CHECKOUT));
  });
});
