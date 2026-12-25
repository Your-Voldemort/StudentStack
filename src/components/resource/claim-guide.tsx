import { TriangleAlert } from "lucide-react";
import { getClaimGuide, isGuideStale } from "@/lib/claim-guides";

const checkedDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// "How to claim" section for /r/[slug] (issue #141). Renders nothing for the
// many resources without a hand-checked guide.
export function ClaimGuideSection({ slug, now = new Date() }: { slug: string; now?: Date }) {
  const guide = getClaimGuide(slug);
  if (!guide) return null;

  return (
    <section aria-labelledby="claim-guide-heading" className="mb-12 max-w-2xl">
      <h2 id="claim-guide-heading" className="mb-1 text-xl font-semibold">
        How to claim
      </h2>
      <p className="mb-4 text-sm text-(--d-ink-secondary)">
        Instructions checked on{" "}
        <time dateTime={guide.checkedOn}>{checkedDate.format(new Date(`${guide.checkedOn}T00:00:00Z`))}</time>
      </p>
      {isGuideStale(guide, now) ? (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-100 px-4 py-3 text-sm text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/80 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>This guide may be out of date.</strong> We have not checked it in over six months, so follow the
            provider&apos;s own instructions if they differ.
          </span>
        </p>
      ) : null}
      <ol className="list-decimal space-y-2 pl-5 text-base leading-relaxed [overflow-wrap:anywhere]">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide.notes?.length ? (
        <>
          <h3 className="mb-2 mt-6 text-base font-semibold">Good to know</h3>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
            {guide.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      ) : null}
      <h3 className="mb-2 mt-6 text-base font-semibold">Official sources</h3>
      <ul className="space-y-2 text-sm">
        {guide.sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              {source.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-(--d-ink-secondary)">
        Terms and steps can change. Check the provider&apos;s current terms before you apply.
      </p>
    </section>
  );
}
