import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { verifyWebsiteSchema } from "@/lib/validation/schemas";
import { verifyWebsiteOwnership } from "@/lib/scanner/verifier";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidUuid } from "@/lib/utils";
import { mapWebsite } from "@/lib/db/mappers";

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
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = verifyWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a valid verification method." }, { status: 400 });
  }

  const [website] = await auth.ctx.db
    .select()
    .from(websites)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  const result = await verifyWebsiteOwnership({
    origin: website.normalizedOrigin,
    hostname: website.hostname,
    token: website.verificationToken,
    method: parsed.data.method,
  });

  if (!result.verified) {
    return NextResponse.json({ verified: false, error: result.message }, { status: 400 });
  }

  const [updated] = await auth.ctx.db
    .update(websites)
    .set({
      verifiedAt: new Date(),
      verificationMethod: result.method,
      updatedAt: new Date(),
    })
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .returning();

  return NextResponse.json({
    verified: true,
    message: result.message,
    website: mapWebsite(updated),
  });
}
