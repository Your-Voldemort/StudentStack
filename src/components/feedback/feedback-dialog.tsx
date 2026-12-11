"use client";

import { useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import styles from "@/components/home/brand.module.css";
import { FEEDBACK_CATEGORIES, FEEDBACK_LIMITS, type FeedbackInput } from "@/lib/feedback";

export function FeedbackDialog({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof FeedbackInput, string>>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    setPending(true);
    setError("");
    setErrors({});
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Please try again.");
        setErrors(result.errors || {});
      } else {
        setSuccess(true);
      }
    } catch {
      setError("Could not send your feedback. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const fields = [
    ["name", "Name", "text"],
    ["email", "Email", "email"],
    ["phone", "Phone number (optional)", "tel"],
    ["subject", "Subject", "text"],
  ] as const;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && pending) return; setOpen(next); if (next) { setSuccess(false); setError(""); setErrors({}); } }}>
      <DialogTrigger asChild>
        <button type="button" className={className}>Got Something? Report It Here!!</button>
      </DialogTrigger>
      <DialogContent className={`${styles.feedbackDialog} max-h-[90dvh] overflow-y-auto sm:max-w-lg`}>
        <DialogTitle>Got something? Report it here!</DialogTitle>
        <DialogDescription>Send us feedback or report an issue. Please don’t include sensitive personal information.</DialogDescription>
        {success ? <p role="status">Thanks! We received your feedback.</p> : (
          <form className={styles.fieldStack} onSubmit={submit} noValidate>
            {error && <p className={styles.formError} role="alert">{error}</p>}
            {fields.map(([name, label, type]) => (
              <div className={styles.field} key={name}>
                <label className={styles.label} htmlFor={`feedback-${name}`}>{label}</label>
                <input className={styles.input} id={`feedback-${name}`} name={name} type={type} required={name !== "phone"} maxLength={FEEDBACK_LIMITS[name]} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `feedback-${name}-error` : undefined} />
                {errors[name] && <p className={styles.fieldError} id={`feedback-${name}-error`}>{errors[name]}</p>}
              </div>
            ))}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="feedback-category">Category</label>
              <select className={styles.input} id="feedback-category" name="category" required defaultValue="" aria-invalid={!!errors.category} aria-describedby={errors.category ? "feedback-category-error" : undefined}>
                <option value="" disabled>Choose one</option>
                {FEEDBACK_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
              {errors.category && <p className={styles.fieldError} id="feedback-category-error">{errors.category}</p>}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="feedback-message">Detailed message</label>
              <textarea className={styles.input} id="feedback-message" name="message" required rows={5} maxLength={FEEDBACK_LIMITS.message} aria-invalid={!!errors.message} aria-describedby={errors.message ? "feedback-message-error" : undefined} />
              {errors.message && <p className={styles.fieldError} id="feedback-message-error">{errors.message}</p>}
            </div>
            <div><button className={styles.cta} type="submit" disabled={pending}>{pending ? "Sending…" : "Send feedback"}</button></div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
