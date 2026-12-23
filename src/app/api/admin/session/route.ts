import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    authenticated: true,
    user: {
      id: auth.ctx.userId,
      email: auth.ctx.profile.email,
      full_name: auth.ctx.profile.full_name,
      role: auth.ctx.profile.role,
    },
  });
}
