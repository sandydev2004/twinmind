"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bot, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

interface AgentMonitoringData {
  summary: { totalAgents: number; enabledCount: number; pausedCount: number; approvalEnforcedCount: number };
  byType: Record<string, number>;
  agents: Array<{
    id: string;
    name: string;
    agent_type: string;
    owner_email: string;
    permissions: string[];
    requires_approval_for_external: boolean;
    is_enabled: boolean;
    created_at: string;
  }>;
}

export default function AdminAgentsPage() {
  const [data, setData] = useState<AgentMonitoringData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/agents")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load agents.");
        return json as AgentMonitoringData;
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."));
  }, []);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </Alert>
    );
  }
  if (!data) return <Skeleton className="h-72 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          AI Agent Monitoring
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Verify least-privilege permissions and human approval gates across all tenant agents.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Agents", value: data.summary.totalAgents },
          { label: "Enabled", value: data.summary.enabledCount },
          { label: "Paused", value: data.summary.pausedCount },
          { label: "Approval Gated", value: data.summary.approvalEnforcedCount },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {data.agents.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="No agents activated yet"
          description="Specialized AI agents enabled by tenants will appear here with permissions."
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase">
                <tr>
                  <th className="py-3 px-4">Agent</th>
                  <th className="py-3 px-3">Owner</th>
                  <th className="py-3 px-3">Permissions</th>
                  <th className="py-3 px-3">Approval</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.agents.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--ink)]">{a.name}</p>
                      <p className="capitalize text-[var(--ink-muted)]">{a.agent_type}</p>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">{a.owner_email || "—"}</td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {a.permissions.map((p) => (
                          <Badge key={p} variant="outline" className="text-[10px]">{p}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={a.requires_approval_for_external ? "success" : "warning"}>
                        <Lock className="h-2.5 w-2.5" /> {a.requires_approval_for_external ? "Required" : "Bypassed"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={a.is_enabled ? "success" : "secondary"}>
                        {a.is_enabled ? "Enabled" : "Paused"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
