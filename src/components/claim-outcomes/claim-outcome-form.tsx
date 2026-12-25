"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { deleteMyClaimReport, submitClaimReport } from "@/app/claim-outcomes/actions";
import {
  CLAIM_OUTCOMES,
  CLAIM_OUTCOME_LABELS,
  CLAIM_WINDOW_DAYS,
  MIN_STUDENTS,
  isClaimOutcome,
  type ClaimOutcome,
} from "@/lib/claim-outcomes";

type Mine = { signedIn: boolean; outcome: ClaimOutcome | null };

const FAILED = { ok: false as const, error: "Something went wrong. Try again." };

// "Did you try to claim this?" on /r/[slug] (issue #149). The student's own
// answer is loaded here, so the page itself stays the same for everyone.
export function ClaimOutcomeForm({ resourceId }: { resourceId: number }) {
  const router = useRouter();
  const [mine, setMine] = useState<Mine | null>(null);
  const [outcome, setOutcome] = useState("");
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/claim-outcomes?resourceId=${resourceId}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Mine | null) => {
        if (cancelled || !data) return;
        setMine(data);
        setOutcome(data.outcome ?? "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resourceId]);

  if (!mine) return null;
  if (!mine.signedIn) {
    return (
      <p className="text-sm">
        Tried to claim it?{" "}
        <Link href="/my-list" className="underline underline-offset-4">
          Sign in
        </Link>{" "}
        to tell other students what happened.
      </p>
    );
  }

  const saved = mine.outcome !== null;
  return (
    <form
      className="flex max-w-xl flex-col gap-3 rounded-lg border border-border/60 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        if (!isClaimOutcome(outcome)) return;
        startTransition(async () => {
          const result = await submitClaimReport(resourceId, outcome).catch(() => FAILED);
          if (!result.ok) return setMessage({ text: result.error, failed: true });
          setMine({ signedIn: true, outcome });
          setMessage({ text: saved ? "Your answer is updated." : "Thanks. Your answer is saved.", failed: false });
          router.refresh();
        });
      }}
    >
      <p className="font-medium">{saved ? "Your answer" : "Did you try to claim this?"}</p>
      <p id="claim-outcome-privacy" className="text-sm">
        Only answer if you tried. Your answer stays private: other students only see rough totals, and only once{" "}
        {MIN_STUDENTS} or more have answered. We delete it after {CLAIM_WINDOW_DAYS} days.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        What happened?
        <select
          required
          value={outcome}
          onChange={(event) => setOutcome(event.target.value)}
          aria-describedby="claim-outcome-privacy"
          className="rounded border border-border bg-background px-3 py-2"
        >
          <option value="" disabled>
            Choose one
          </option>
          {CLAIM_OUTCOMES.map((value) => (
            <option key={value} value={value}>
              {CLAIM_OUTCOME_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      {message ? (
        <p role={message.failed ? "alert" : "status"} className="text-sm font-medium">
          {message.text}
        </p>
      ) : null}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          {saved ? "Update answer" : "Save answer"}
        </button>
        {saved ? (
          <button
            type="button"
            disabled={pending}
            className="text-sm underline"
            onClick={() => {
              setMessage(null);
              startTransition(async () => {
                const result = await deleteMyClaimReport(resourceId).catch(() => FAILED);
                if (!result.ok) return setMessage({ text: result.error, failed: true });
                setMine({ signedIn: true, outcome: null });
                setOutcome("");
                setMessage({ text: "Your answer is removed.", failed: false });
                router.refresh();
              });
            }}
          >
            Remove my answer
          </button>
        ) : null}
      </div>
    </form>
  );
}
