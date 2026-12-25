import type { ApplicationFee } from "@/db/schema";
import { SourceFields } from "./source-fields";

const INPUT = "border-line rounded border px-3 py-2";

// Admin inputs for the application fee (issue #147), validated by parseApplicationFee().
export function FeeFields({ fee }: { fee?: ApplicationFee | null }) {
  return (
    <fieldset className="border-line flex flex-col gap-3 rounded border px-3 py-3 text-sm">
      <legend className="px-1">Application fee (from the official source)</legend>
      <p>
        What the provider says about paying to apply. Leave it as “Not reviewed” if you aren&apos;t sure. Choosing that
        also clears these details when you save.
      </p>
      <label className="flex flex-col gap-1">
        Fee status
        <select name="feeOutcome" defaultValue={fee?.outcome ?? ""} className={INPUT}>
          <option value="">Not reviewed</option>
          <option value="none">Source says there is no application fee</option>
          <option value="may_apply">A fee may apply</option>
          <option value="required">There is a fee</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Amount (leave blank if not stated)
        <input name="feeAmount" inputMode="decimal" placeholder="500" defaultValue={fee?.amount ?? ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        Fee currency code
        <input name="feeCurrency" maxLength={3} placeholder="INR" defaultValue={fee?.currency ?? ""} className={INPUT} />
      </label>
      <SourceFields prefix="fee" fact={fee ?? undefined} />
    </fieldset>
  );
}
