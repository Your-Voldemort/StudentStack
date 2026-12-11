import { describe, expect, it } from "vitest";
import { validateFeedback } from "./feedback";

const valid = { name: "Ada", email: "ada@example.com", phone: "", subject: "Hello", category: "General feedback", message: "A message" };

describe("feedback validation", () => {
  it("accepts valid input and optional phone", () => {
    expect(validateFeedback(valid).data).toEqual(valid);
    expect(validateFeedback({ ...valid, phone: "+1 555-1234" }).data?.phone).toBe("+1 555-1234");
  });
  it("rejects missing, malformed, oversized, unknown and unrecognized input", () => {
    for (const input of [
      { ...valid, name: "" }, { ...valid, email: "bad" }, { ...valid, phone: "abc" },
      { ...valid, message: "x".repeat(5001) }, { ...valid, category: "unknown" }, { ...valid, extra: true },
    ]) expect(validateFeedback(input).data).toBeUndefined();
  });
});
