import "server-only";
import nodemailer from "nodemailer";
import type { FeedbackInput } from "./feedback";

export async function sendFeedbackEmail(data: FeedbackInput) {
  const { GMAIL_SENDER, GMAIL_APP_PASSWORD, FEEDBACK_RECIPIENT } = process.env;
  if (!GMAIL_SENDER || !GMAIL_APP_PASSWORD || !FEEDBACK_RECIPIENT) {
    console.error("Feedback notification not configured.");
    return;
  }
  try {
    const transport = nodemailer.createTransport({
      service: "Gmail",
      auth: { user: GMAIL_SENDER, pass: GMAIL_APP_PASSWORD },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
    await transport.sendMail({
      from: GMAIL_SENDER,
      to: FEEDBACK_RECIPIENT,
      subject: "New StudentStack feedback",
      text: `Name: ${data.name}\nEmail: ${data.email}\nPhone: ${data.phone || "Not provided"}\nSubject: ${data.subject}\nCategory: ${data.category}\n\n${data.message}`,
    });
  } catch {
    console.error("Feedback notification failed.");
  }
}
