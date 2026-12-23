"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Bot, CheckCircle2, Lock, Plus, Sparkles, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { AiAgent } from "@/lib/types/database";
import type { AgentBlueprint } from "@/lib/agents/registry";

export default function AiAgentsPage() {
  const [agents, setAgents] = useState<AiAgent[]>([]);
  const [blueprints, setBlueprints] = useState<AgentBlueprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyType, setBusyType] = useState<string | null>(null);

  async function loadAgents() {
    const res = await fetch("/api/agents");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load agents.");
    setAgents(json.agents || []);
    setBlueprints(json.blueprints || []);
  }

  useEffect(() => {
    loadAgents()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function enableAgent(bp: AgentBlueprint) {
    setError("");
    setNotice("");
    setBusyType(bp.type);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_type: bp.type,
          name: bp.name,
          description: bp.description,
          system_prompt: bp.systemPrompt,
          permissions: bp.defaultPermissions,
          requires_approval_for_external: bp.requiresApprovalForExternal,
          is_enabled: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not enable agent.");
        return;
      }
      setNotice(`${bp.name} added to your AI workforce.`);
      await loadAgents();
    } catch {
      setError("Network error while activating agent.");
    } finally {
      setBusyType(null);
    }
  }

  async function toggleEnabled(agent: AiAgent) {
    const res = await fetch(`/api/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_enabled: !agent.is_enabled }),
    });
    if (res.ok) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, is_enabled: !a.is_enabled } : a))
      );
    }
  }

  async function deleteAgent(id: string) {
    const res = await fetch(`/api/agents/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAgents((prev) => prev.filter((a) => a.id !== id));
    }
  }

  const activeByType = new Map(agents.map((a) => [a.agent_type, a]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Multi-Agent AI Workforce
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            7 specialized enterprise agents with least-privilege permissions and human approval gates before sensitive actions.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/playground">
            <Sparkles className="h-4 w-4" /> Open Playground
          </Link>
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </Alert>
      )}

      {loading ? (
        <p className="text-sm text-[var(--ink-secondary)]">Loading specialized agents…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {blueprints.map((bp) => {
            const active = activeByType.get(bp.type);
            return (
              <Card key={bp.type} className={active ? "glass-card border-[var(--accent)]/30" : "bg-[var(--surface)]"}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-subtle)] ${bp.accent}`}>
                      <Bot className="h-5 w-5" />
                    </span>
                    <Badge variant={active?.is_enabled ? "success" : "secondary"}>
                      {active ? (active.is_enabled ? "Enabled" : "Paused") : "Available"}
                    </Badge>
                  </div>
                  <CardTitle className="text-base pt-2">{bp.name}</CardTitle>
                  <CardDescription>{bp.tagline}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{bp.description}</p>

                  <ul className="space-y-1 text-xs text-[var(--ink-secondary)]">
                    {bp.capabilities.map((cap) => (
                      <li key={cap} className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shrink-0" />
                        {cap}
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--line)]">
                    {bp.defaultPermissions.map((perm) => (
                      <Badge key={perm} variant="outline" className="text-[10px]">
                        {perm}
                      </Badge>
                    ))}
                    <Badge variant="warning" className="text-[10px] gap-1">
                      <Lock className="h-2.5 w-2.5" /> Approval Gate
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {active ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="flex-1"
                          onClick={() => toggleEnabled(active)}
                        >
                          {active.is_enabled ? "Pause" : "Resume"}
                        </Button>
                        <Button size="sm" asChild>
                          <Link href={`/dashboard/playground?agent=${bp.type}`}>Run</Link>
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteAgent(active.id)}
                          aria-label="Remove agent"
                        >
                          <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          className="flex-1"
                          disabled={busyType === bp.type}
                          onClick={() => enableAgent(bp)}
                        >
                          <Plus className="h-3.5 w-3.5" /> Activate Agent
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/dashboard/playground?agent=${bp.type}`}>Try</Link>
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
