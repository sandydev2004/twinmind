import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { verifyWebsiteSchema } from "@/lib/validation/schemas";
import { verifyWebsiteOwnership } from "@/lib/scanner/verifier";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(`verify:${auth.ctx.userId}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = verifyWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Select a valid verification method." },
      { status: 400 }
    );
  }

  const { data: website, error } = await auth.ctx.supabase
    .from("websites")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  const result = await verifyWebsiteOwnership({
    origin: website.normalized_origin,
    hostname: website.hostname,
    token: website.verification_token,
    method: parsed.data.method,
  });

  if (!result.verified) {
    return NextResponse.json(
      { verified: false, error: result.message },
      { status: 400 }
    );
  }

  const { data: updated, error: updateErr } = await auth.ctx.supabase
    .from("websites")
    .update({
      verified_at: new Date().toISOString(),
      verification_method: result.method,
    })
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json(
      { error: "Domain verified, but failed to persist status." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    verified: true,
    message: result.message,
    website: updated,
  });
}
