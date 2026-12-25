import type { CheckoutConstraints, SourcedFact } from "@/db/schema";

const INPUT = "border-line rounded border px-3 py-2";

function SourceFields({ prefix, fact }: { prefix: string; fact?: SourcedFact }) {
  return (
    <>
      <label className="flex flex-col gap-1">
        Note
        <textarea name={`${prefix}Note`} rows={2} maxLength={300} defaultValue={fact?.note ?? ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        Official source URL (needed unless “Not reviewed”)
        <input
          name={`${prefix}SourceUrl`}
          type="url"
          maxLength={500}
          placeholder="https://"
          defaultValue={fact?.sourceUrl ?? ""}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1">
        Date you checked it (needed unless “Not reviewed”)
        <input name={`${prefix}CheckedOn`} type="date" defaultValue={fact?.checkedOn ?? ""} className={INPUT} />
      </label>
    </>
  );
}

// Admin inputs for checkout requirements (issue #146), validated by
// parseCheckoutConstraints().
export function CheckoutFields({ constraints }: { constraints?: CheckoutConstraints | null }) {
  const { account, currency } = constraints ?? {};
  return (
    <fieldset className="border-line flex flex-col gap-3 rounded border px-3 py-3 text-sm">
      <legend className="px-1">Checkout requirements (from the official source)</legend>
      <p>
        Only what the provider says about the account or currency needed to pay. This is not where the offer is
        available. Choosing “Not reviewed” clears that part when you save.
      </p>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">Account or store region</legend>
        <label className="flex flex-col gap-1">
          Region rule
          <select name="checkoutAccountRule" defaultValue={account?.rule ?? ""} className={INPUT}>
            <option value="">Not reviewed</option>
            <option value="countries">In specific countries</option>
            <option value="study_country">Same country the student studies in</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Country codes (comma-separated)
          <input
            name="checkoutCountries"
            placeholder="DE, AT"
            defaultValue={account?.rule === "countries" ? account.countries.join(", ") : ""}
            className={INPUT}
          />
        </label>
        <SourceFields prefix="checkoutAccount" fact={account} />
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">Currency</legend>
        <label className="flex flex-col gap-1">
          Currency rule
          <select name="checkoutCurrencyRule" defaultValue={currency ? "currencies" : ""} className={INPUT}>
            <option value="">Not reviewed</option>
            <option value="currencies">Must pay in specific currencies</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Currency codes (comma-separated)
          <input
            name="checkoutCurrencies"
            placeholder="EUR"
            defaultValue={currency?.currencies.join(", ") ?? ""}
            className={INPUT}
          />
        </label>
        <SourceFields prefix="checkoutCurrency" fact={currency} />
      </fieldset>
    </fieldset>
  );
}
