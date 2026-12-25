import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { clientKey, createRateLimiter, rateLimitHeaders } from "@/lib/rate-limit";
import { recordReport } from "@/lib/report-store";
import { MAX_NOTE_LENGTH, REPORT_KINDS, isReportKind } from "@/lib/reports";

// Best effort, per server instance. The real protection against floods is that
// repeats of one report share a row (see recordReport).
const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
const MAX_BODY_LENGTH = 5_000;

/**
 * POST /api/reports
 *
 * Body: { resourceId: number, kind: ReportKind, note?: string }
 *
 * Attaches a report to a live resource for admins to review on /admin/reports.
 * Nothing about it is ever public, and it never changes the listing by itself.
 */
export async function POST(request: Request) {
  const rate = limiter(clientKey(request));
  if (!rate.ok) return Response.json({ error: "Too many reports" }, { status: 429, headers: rateLimitHeaders(rate) });

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_LENGTH) return Response.json({ error: "Report is too large" }, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { resourceId, kind, note } = (body ?? {}) as {
    resourceId?: unknown;
    kind?: unknown;
    note?: unknown;
  };

  const id = Number(resourceId);
  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ error: "Invalid resource id" }, { status: 400 });
  }
  if (!isReportKind(kind)) {
    return Response.json(
      { error: `Invalid report kind (expected one of: ${REPORT_KINDS.join(", ")})` },
      { status: 400 },
    );
  }

  const { resources } = schema;
  const [target] = await db
    .select({ id: resources.id, slug: resources.slug, name: resources.name })
    .from(resources)
    .where(and(eq(resources.id, id), eq(resources.approved, true)))
    .limit(1);
  if (!target) {
    return Response.json({ error: "Resource not found" }, { status: 404 });
  }

  await recordReport(target, kind, typeof note === "string" ? note.trim().slice(0, MAX_NOTE_LENGTH) : "");
  revalidatePath("/admin");
  revalidatePath("/admin/reports");
  return Response.json({ ok: true });
}
