import type { ApplicationFee } from "@/db/schema";
import { feeText } from "@/lib/application-fee";
import { SourceLine } from "./source-line";

// Reviewed application-fee fact for /r/[slug] (issue #147). Renders nothing
// until someone has reviewed it, so "unknown" never reads as "free to apply".
export function FeeNote({ fee }: { fee: ApplicationFee | null | undefined }) {
  if (!fee) return null;
  return (
    <section
      id="application-fee"
      aria-labelledby="application-fee-heading"
      className="mb-12 max-w-2xl scroll-mt-24 rounded-lg border border-(--d-line-hover) bg-(--d-surface) p-4 [overflow-wrap:anywhere]"
    >
      <h2 id="application-fee-heading" className="mb-3 text-xl font-semibold">
        Application fee
      </h2>
      <p>{feeText(fee)}</p>
      {fee.note ? <p className="mt-1 text-sm">{fee.note}</p> : null}
      <SourceLine fact={fee} />
      <p className="mt-4 text-sm text-(--d-ink-secondary)">
        Fees can change. Check the provider&apos;s page before you pay anything.
      </p>
    </section>
  );
}
