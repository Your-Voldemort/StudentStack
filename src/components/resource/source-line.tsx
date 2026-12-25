import type { SourcedFact } from "@/db/schema";
import { formatCheckedDate, isOfficialSourceUrl } from "@/lib/source-facts";

/** "Official source: host, checked on date" under a reviewed fact. */
export function SourceLine({ fact }: { fact: SourcedFact }) {
  return (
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
  );
}
