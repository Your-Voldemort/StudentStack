import type { CheckoutConstraints, SourcedFact } from "@/db/schema";
import { accountRequirement, currencyRequirement } from "@/lib/checkout-constraints";
import { formatCheckedDate, isOfficialSourceUrl } from "@/lib/source-facts";

function Requirement({ text, fact }: { text: string; fact: SourcedFact }) {
  return (
    <li>
      <p>{text}</p>
      {fact.note ? <p className="mt-1 text-sm">{fact.note}</p> : null}
      <p className="mt-1 text-sm text-(--d-ink-secondary)">
        {isOfficialSourceUrl(fact.sourceUrl) ? (
          <>
            <a href={fact.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              Official source: {new URL(fact.sourceUrl).hostname}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            ,{" "}
          </>
        ) : null}
        checked on <time dateTime={fact.checkedOn}>{formatCheckedDate(fact.checkedOn)}</time>
      </p>
    </li>
  );
}

// Provider-stated checkout requirements for /r/[slug] (issue #146). Renders
// nothing until someone has reviewed them.
export function CheckoutNote({ constraints }: { constraints: CheckoutConstraints | null | undefined }) {
  if (!constraints?.account && !constraints?.currency) return null;
  return (
    <section
      id="checkout"
      aria-labelledby="checkout-heading"
      className="mb-12 max-w-2xl scroll-mt-24 rounded-lg border border-(--d-line-hover) bg-(--d-surface) p-4 [overflow-wrap:anywhere]"
    >
      <h2 id="checkout-heading" className="mb-3 text-xl font-semibold">
        Before you check out
      </h2>
      <ul className="space-y-4">
        {constraints.account ? <Requirement text={accountRequirement(constraints.account)} fact={constraints.account} /> : null}
        {constraints.currency ? (
          <Requirement text={currencyRequirement(constraints.currency)} fact={constraints.currency} />
        ) : null}
      </ul>
      <p className="mt-4 text-sm text-(--d-ink-secondary)">
        This is separate from where the offer is available. If it doesn&apos;t fit your situation, ask the provider before
        you pay.
      </p>
    </section>
  );
}
