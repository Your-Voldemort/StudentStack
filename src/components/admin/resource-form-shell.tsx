"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";

export type ResourceFormState = { errors: string[] };
export type ResourceFormAction = (state: ResourceFormState, formData: FormData) => Promise<ResourceFormState>;

// Wraps the resource form so rejected input is explained next to the fields.
// Submitting through onSubmit skips React's automatic form reset, which would
// throw away everything the admin typed.
export function ResourceFormShell({
  action,
  submitLabel,
  children,
}: {
  action: ResourceFormAction;
  submitLabel: string;
  children: React.ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, { errors: [] });
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.errors.length) alertRef.current?.focus();
  }, [state]);

  return (
    <form
      action={dispatch}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const formData = new FormData(event.currentTarget);
        startTransition(() => dispatch(formData));
      }}
      className="flex max-w-lg flex-col gap-4"
    >
      {children}
      {state.errors.length > 0 && (
        <div ref={alertRef} role="alert" tabIndex={-1} className="rounded border border-red-600 px-3 py-3 text-sm">
          <p className="font-medium">Not saved. Fix the verification facts and try again:</p>
          <ul className="mt-1 list-disc pl-5">
            {state.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      <button type="submit" aria-disabled={pending} className="bg-orange rounded-md px-4 py-2 font-medium">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
