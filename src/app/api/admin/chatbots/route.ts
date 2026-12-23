import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { adminLogs, chatbots, profiles, websites } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { isValidUuid } from "@/lib/utils";

const toggleSchema = z.object({
  id: z.string().uuid(),
  is_active: z.boolean(),
});

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select({
      id: chatbots.id,
      publicBotId: chatbots.publicBotId,
      name: chatbots.name,
      businessName: chatbots.businessName,
      ownerEmail: profiles.email,
      websiteHost: websites.hostname,
      language: chatbots.language,
      isActive: chatbots.isActive,
      leadCaptureEnabled: chatbots.leadCaptureEnabled,
      allowedOrigins: chatbots.allowedOrigins,
      createdAt: chatbots.createdAt,
    })
    .from(chatbots)
    .leftJoin(profiles, eq(chatbots.ownerId, profiles.id))
    .leftJoin(websites, eq(chatbots.websiteId, websites.id))
    .orderBy(desc(chatbots.createdAt))
    .limit(200);

  return NextResponse.json({
    chatbots: rows.map((r) => ({
      id: r.id,
      public_bot_id: r.publicBotId,
      name: r.name,
      business_name: r.businessName,
      owner_email: r.ownerEmail || "",
      website_host: r.websiteHost || "",
      language: r.language,
      is_active: r.isActive,
      lead_capture_enabled: r.leadCaptureEnabled,
      allowed_origins: r.allowedOrigins || [],
      created_at: r.createdAt.toISOString(),
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success || !isValidUuid(parsed.data.id)) {
    return NextResponse.json({ error: "Invalid chatbot update payload." }, { status: 400 });
  }

  const [updated] = await auth.ctx.db
    .update(chatbots)
    .set({ isActive: parsed.data.is_active, updatedAt: new Date() })
    .where(eq(chatbots.id, parsed.data.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
  }

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: parsed.data.is_active ? "chatbot.enabled" : "chatbot.disabled",
    targetType: "chatbot",
    targetId: parsed.data.id,
    severity: parsed.data.is_active ? "info" : "warning",
    details: { name: updated.name, is_active: parsed.data.is_active },
  });

  return NextResponse.json({ chatbot: { id: updated.id, is_active: updated.isActive } });
}
