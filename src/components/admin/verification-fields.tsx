import type { VerificationDetails, VerificationRequirement } from "@/db/schema";
import { REQUIREMENT_LABELS } from "@/lib/verification-details";

const INPUT = "border-line rounded border px-3 py-2";

// Admin inputs for source-backed verification facts (issue #144), validated
// by parseVerificationDetails().
export function VerificationFields({ details }: { details?: VerificationDetails | null }) {
  return (
    <fieldset className="border-line flex flex-col gap-3 rounded border px-3 py-3 text-sm">
      <legend className="px-1">Verification facts (from the official source)</legend>
      <p id="verification-help">
        Enter only what the provider&apos;s own page says, and leave the rest blank. Blank details show as not
        confirmed. Choosing “Not reviewed” clears these facts when you save.
      </p>
      <label className="flex flex-col gap-1">
        Status
        <select
          name="verificationOutcome"
          defaultValue={details?.outcome ?? ""}
          aria-describedby="verification-help"
          className={INPUT}
        >
          <option value="">Not reviewed</option>
          <option value="required">Verification required</option>
          <option value="not_required">Source says no verification is required</option>
        </select>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">What the student needs</legend>
        {(Object.entries(REQUIREMENT_LABELS) as [VerificationRequirement, string][]).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2">
            <input
              type="checkbox"
              name="verificationRequirements"
              value={value}
              defaultChecked={details?.requirements.includes(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1">
        If you ticked more than one
        <select name="verificationMatch" defaultValue={details?.match ?? ""} className={INPUT}>
          <option value="">Choose…</option>
          <option value="all">All of them are needed</option>
          <option value="any">Any one of them is enough</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Verification service
        <input
          name="verificationVerifier"
          maxLength={80}
          placeholder="SheerID"
          defaultValue={details?.verifier ?? ""}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1">
        Accepted email domains (comma-separated)
        <input
          name="verificationEmailDomains"
          placeholder="example.edu, .ac.in"
          defaultValue={details?.emailDomains?.join(", ") ?? ""}
          aria-describedby="verification-domains-help"
          className={INPUT}
        />
        <span id="verification-domains-help">
          Only domains this provider lists. A leading dot means any address ending that way.
        </span>
      </label>
      <label className="flex flex-col gap-1">
        Note
        <textarea
          name="verificationNote"
          rows={2}
          maxLength={300}
          defaultValue={details?.note ?? ""}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1">
        Official source URL (needed unless “Not reviewed”)
        <input
          name="verificationSourceUrl"
          type="url"
          maxLength={500}
          placeholder="https://"
          defaultValue={details?.sourceUrl ?? ""}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1">
        Date you checked it (needed unless “Not reviewed”)
        <input name="verificationCheckedOn" type="date" defaultValue={details?.checkedOn ?? ""} className={INPUT} />
      </label>
    </fieldset>
  );
}
