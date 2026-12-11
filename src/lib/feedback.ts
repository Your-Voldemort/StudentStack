export const FEEDBACK_CATEGORIES = [
  "Bug or technical issue",
  "Incorrect or outdated listing",
  "Missing offer or resource",
  "Feature suggestion",
  "General feedback",
  "Other",
] as const;

export const FEEDBACK_LIMITS = { name: 100, email: 254, phone: 40, subject: 150, category: 50, message: 5000 } as const;
type Field = keyof typeof FEEDBACK_LIMITS;
export type FeedbackInput = Record<Field, string>;

export function validateFeedback(input: unknown): { data?: FeedbackInput; errors: Partial<Record<Field, string>> } {
  const errors: Partial<Record<Field, string>> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return { errors: { name: "Invalid submission." } };
  const raw = input as Record<string, unknown>;
  if (Object.keys(raw).some((key) => !Object.hasOwn(FEEDBACK_LIMITS, key))) return { errors: { name: "Invalid submission." } };
  const data = {} as FeedbackInput;
  for (const field of Object.keys(FEEDBACK_LIMITS) as Field[]) {
    const value = raw[field] ?? (field === "phone" ? "" : undefined);
    if (typeof value !== "string" || value.length > FEEDBACK_LIMITS[field]) {
      errors[field] = `Enter a value up to ${FEEDBACK_LIMITS[field]} characters.`;
      continue;
    }
    data[field] = value.trim();
    if (field !== "phone" && !data[field]) errors[field] = "This field is required.";
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = "Enter a valid email address.";
  if (data.phone && !/^[+()\d.\s-]+$/.test(data.phone)) errors.phone = "Enter a valid phone number.";
  if (data.category && !(FEEDBACK_CATEGORIES as readonly string[]).includes(data.category)) errors.category = "Choose a valid category.";
  if (Object.values(data).some((value) => value.includes("\0"))) errors.message = "Invalid characters in submission.";
  return Object.keys(errors).length ? { errors } : { data, errors };
}
