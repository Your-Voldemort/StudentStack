import type { VerificationDetails } from "@/db/schema";
import { requirementLabel } from "@/lib/verification-details";

const checkedDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-semibold">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

// Source-backed verification facts for /r/[slug] (issue #144). Renders nothing
// until an offer has been reviewed; the older one-line label covers the rest.
export function VerificationFacts({ details }: { details: VerificationDetails | null | undefined }) {
  if (!details) return null;
  const { outcome, requirements, match, verifier, emailDomains, note, sourceUrl, checkedOn } = details;

  return (
    <section
      id="verification"
      aria-labelledby="verification-heading"
      className="mb-12 max-w-2xl scroll-mt-24 [overflow-wrap:anywhere]"
    >
      <h2 id="verification-heading" className="mb-1 text-xl font-semibold">
        Student verification
      </h2>
      <p className="mb-4 text-sm text-(--d-ink-secondary)">
        Source checked on <time dateTime={checkedOn}>{checkedDate.format(new Date(`${checkedOn}T00:00:00Z`))}</time>
      </p>
      {outcome === "not_required" ? (
        <p>The official source says no student verification is required.</p>
      ) : (
        <dl className="space-y-4 text-sm leading-relaxed">
          <Fact label="What you need">
            {requirements.length === 0 ? (
              "Verification is required, but how it works is not confirmed."
            ) : requirements.length === 1 ? (
              requirementLabel(requirements[0], details)
            ) : (
              <>
                <p>{match === "any" ? "Any one of these is enough:" : "You need all of these:"}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {requirements.map((r) => (
                    <li key={r}>{requirementLabel(r, details)}</li>
                  ))}
                </ul>
              </>
            )}
          </Fact>
          <Fact label="Verification service">{verifier ?? "Not confirmed"}</Fact>
          {requirements.includes("academic_email") ? (
            <Fact label="Accepted email domains">
              {emailDomains?.length
                ? emailDomains.map((d) => (d.startsWith(".") ? `any ending in ${d}` : `@${d}`)).join(", ")
                : "No list confirmed. Check with the provider whether yours is accepted."}
            </Fact>
          ) : null}
        </dl>
      )}
      {note ? <p className="mt-4 text-sm leading-relaxed">{note}</p> : null}
      {sourceUrl.startsWith("https://") ? (
        <p className="mt-4 text-sm">
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Official source: {new URL(sourceUrl).hostname}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      ) : null}
      <p className="mt-4 text-sm text-(--d-ink-secondary)">
        You verify directly with the provider, who decides whether you qualify. Requirements can change.
      </p>
    </section>
  );
}
