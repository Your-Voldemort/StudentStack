import { db, schema } from "@/db";
import { validateFeedback } from "@/lib/feedback";
import { sendFeedbackEmail } from "@/lib/feedback-email";
import { clientKey, createRateLimiter, rateLimitHeaders } from "@/lib/rate-limit";
import { after } from "next/server";

const limiter = createRateLimiter({ limit: 5, windowMs: 60_000 });

export async function POST(request: Request) {
  const limit = limiter(clientKey(request));
  if (!limit.ok) return Response.json({ error: "Too many submissions. Please try again later." }, { status: 429, headers: rateLimitHeaders(limit) });

  let input: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return Response.json({ error: "Invalid submission." }, { status: 400 });
    const decoder = new TextDecoder();
    let body = "";
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16000) {
        void reader.cancel().catch(() => {});
        return Response.json({ error: "Submission is too large." }, { status: 400 });
      }
      body += decoder.decode(value, { stream: true });
    }
    input = JSON.parse(body + decoder.decode());
  } catch {
    return Response.json({ error: "Invalid submission." }, { status: 400 });
  }
  const { data, errors } = validateFeedback(input);
  if (!data) return Response.json({ error: "Please check your information.", errors }, { status: 400 });
  try {
    await db.insert(schema.feedback).values({ ...data, phone: data.phone || null });
  } catch {
    console.error("Feedback storage failed.");
    return Response.json({ error: "We could not save your feedback. Please try again." }, { status: 503 });
  }
  try {
    after(async () => {
      try {
        await sendFeedbackEmail(data);
      } catch {
        console.error("Feedback notification failed.");
      }
    });
  } catch {
    console.error("Feedback notification failed.");
  }
  return Response.json({ ok: true });
}
