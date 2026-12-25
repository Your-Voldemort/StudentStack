import type { SourcedFact } from "@/db/schema";

const INPUT = "border-line rounded border px-3 py-2";

/** Note, official source and checked date, shared by the source-backed facts. */
export function SourceFields({ prefix, fact }: { prefix: string; fact?: SourcedFact }) {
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
