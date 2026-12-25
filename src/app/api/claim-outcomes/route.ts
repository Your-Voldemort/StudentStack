import { NextResponse, type NextRequest } from "next/server";
import { getOwnClaimReport } from "@/lib/claim-outcome-store";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// GET /api/claim-outcomes?resourceId= — the signed-in student's own report
// (issue #149), and never anyone else's. The public summary is rendered on
// /r/[slug].
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const signedOut = { signedIn: false, outcome: null };
  const resourceId = Number(request.nextUrl.searchParams.get("resourceId"));
  if (!Number.isSafeInteger(resourceId) || resourceId <= 0) {
    return NextResponse.json({ error: "resourceId is required" }, { status: 400, headers });
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return NextResponse.json(signedOut, { headers });

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json(signedOut, { headers });

  try {
    return NextResponse.json({ signedIn: true, outcome: await getOwnClaimReport(user.id, resourceId) }, { headers });
  } catch (error) {
    console.warn("[claim-outcomes] own report failed:", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json({ error: "Couldn't load your report" }, { status: 503, headers });
  }
}
