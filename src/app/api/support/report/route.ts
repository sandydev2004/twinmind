import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { abuseReportSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = abuseReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid report." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.ctx.supabase
    .from("abuse_reports")
    .insert({
      reporter_id: auth.ctx.userId,
      website_id: parsed.data.website_id || null,
      target_url: parsed.data.target_url || null,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
      status: "open",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to submit report." }, { status: 500 });
  }

  return NextResponse.json({ report: data }, { status: 201 });
}
