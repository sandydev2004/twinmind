import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { aiAgents } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { aiAgentSchema } from "@/lib/validation/schemas";
import { AGENT_LIST, getAgentBlueprint } from "@/lib/agents/registry";
import { mapAiAgent } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(aiAgents)
    .where(eq(aiAgents.ownerId, auth.ctx.userId))
    .orderBy(asc(aiAgents.createdAt));

  return NextResponse.json({
    agents: rows.map(mapAiAgent),
    blueprints: AGENT_LIST,
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = aiAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid AI agent payload." },
      { status: 400 }
    );
  }

  const blueprint = getAgentBlueprint(parsed.data.agent_type);
  const [created] = await auth.ctx.db
    .insert(aiAgents)
    .values({
      ownerId: auth.ctx.userId,
      agentType: parsed.data.agent_type,
      name: parsed.data.name,
      description: parsed.data.description || blueprint?.description || "",
      twinId: parsed.data.twin_id || null,
      systemPrompt: parsed.data.system_prompt || blueprint?.systemPrompt || "",
      permissions:
        parsed.data.permissions.length > 0
          ? parsed.data.permissions
          : blueprint?.defaultPermissions || ["knowledge:read"],
      requiresApprovalForExternal: parsed.data.requires_approval_for_external,
      isEnabled: parsed.data.is_enabled,
    })
    .returning();

  return NextResponse.json({ agent: mapAiAgent(created) }, { status: 201 });
}
