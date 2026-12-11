import { afterEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
import { sendFeedbackEmail } from "./feedback-email";

const data = { name: "Ada", email: "ada@example.com", phone: "", subject: "Hello", category: "Other", message: "Message" };
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); sendMail.mockReset(); });

describe("feedback email", () => {
  it("logs missing configuration without sending", async () => {
    vi.stubEnv("GMAIL_SENDER", "");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendFeedbackEmail(data);
    expect(sendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("Feedback notification not configured.");
  });
  it("sends the message to the configured recipient and suppresses sensitive errors", async () => {
    vi.stubEnv("GMAIL_SENDER", "sender@example.com");
    vi.stubEnv("GMAIL_APP_PASSWORD", "private");
    vi.stubEnv("FEEDBACK_RECIPIENT", "recipient@example.com");
    await sendFeedbackEmail(data);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "recipient@example.com", text: expect.stringContaining("ada@example.com") }));
    sendMail.mockRejectedValueOnce(new Error("private"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendFeedbackEmail(data);
    expect(log).toHaveBeenCalledWith("Feedback notification failed.");
  });
});
