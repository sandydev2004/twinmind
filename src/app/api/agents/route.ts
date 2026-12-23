import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { aiAgentSchema } from "@/lib/validation/schemas";
import { AGENT_LIST, getAgentBlueprint } from "@/lib/agents/registry";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("ai_agents")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Failed to load AI agents." }, { status: 500 });
  }

  return NextResponse.json({
    agents: data || [],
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
  const { data, error } = await auth.ctx.supabase
    .from("ai_agents")
    .insert({
      owner_id: auth.ctx.userId,
      agent_type: parsed.data.agent_type,
      name: parsed.data.name,
      description: parsed.data.description || blueprint?.description || "",
      twin_id: parsed.data.twin_id || null,
      system_prompt: parsed.data.system_prompt || blueprint?.systemPrompt || "",
      permissions:
        parsed.data.permissions.length > 0
          ? parsed.data.permissions
          : blueprint?.defaultPermissions || ["knowledge:read"],
      requires_approval_for_external: parsed.data.requires_approval_for_external,
      is_enabled: parsed.data.is_enabled,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not save AI agent." }, { status: 500 });
  }

  return NextResponse.json({ agent: data }, { status: 201 });
}
