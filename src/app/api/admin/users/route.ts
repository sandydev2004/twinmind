import { NextResponse, type NextRequest } from "next/server";
import { desc, ilike, or } from "drizzle-orm";
import { profiles } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { mapProfile } from "@/lib/db/mappers";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const q = new URL(request.url).searchParams.get("q")?.trim() || "";
  const safeQ = q.replace(/[%_]/g, "").trim();

  const rows = await auth.ctx.db
    .select()
    .from(profiles)
    .where(
      safeQ
        ? or(
            ilike(profiles.email, `%${safeQ}%`),
            ilike(profiles.fullName, `%${safeQ}%`),
            ilike(profiles.businessName, `%${safeQ}%`)
          )
        : undefined
    )
    .orderBy(desc(profiles.createdAt))
    .limit(200);

  return NextResponse.json({ users: rows.map(mapProfile) });
}
