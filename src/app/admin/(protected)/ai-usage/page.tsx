"use client";

import { useEffect, useState } from "react";
import { Activity, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";

interface AiUsageData {
  periodYm: string;
  totals: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    assistantResponses: number;
  };
  byEventType: Record<string, number>;
  topUsers: Array<{
    user_id: string;
    email: string;
    name: string;
    messages: number;
    total_tokens: number;
    events_this_month: number;
    estimated_cost_usd: number;
  }>;
}

export default function AdminAiUsagePage() {
  const [data, setData] = useState<AiUsageData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/ai-usage")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load AI usage.");
        return json as AiUsageData;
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
  if (!data) return <Skeleton className="h-80 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          AI Usage Monitoring
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Token consumption, API cost estimates, and monthly quota usage ({data.periodYm}).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Tokens", value: formatNumber(data.totals.totalTokens) },
          { label: "Prompt Tokens", value: formatNumber(data.totals.promptTokens) },
          { label: "Output Tokens", value: formatNumber(data.totals.candidatesTokens) },
          { label: "Est. API Cost", value: `$${data.totals.estimatedCostUsd.toFixed(4)}` },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--accent)]" /> Events by Type ({data.periodYm})
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {Object.keys(data.byEventType).length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No usage events recorded this month.</p>
          ) : (
            Object.entries(data.byEventType).map(([k, v]) => (
              <Badge key={k} variant="secondary" className="text-xs py-1 px-3">
                {k.replace(/_/g, " ")}: {formatNumber(v)}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Top Accounts by Token Consumption</CardTitle>
          <CardDescription>Computed from real stored assistant message token metadata</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {data.topUsers.length === 0 ? (
            <p className="p-6 text-sm text-[var(--ink-muted)]">No AI responses recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase">
                <tr>
                  <th className="py-3 px-4">Account</th>
                  <th className="py-3 px-3">Responses</th>
                  <th className="py-3 px-3">Tokens</th>
                  <th className="py-3 px-4">Est. Cost (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.topUsers.map((u) => (
                  <tr key={u.user_id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--ink)]">{u.name}</p>
                      <p className="text-[var(--ink-muted)]">{u.email}</p>
                    </td>
                    <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{formatNumber(u.messages)}</td>
                    <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{formatNumber(u.total_tokens)}</td>
                    <td className="py-3 px-4 tabular-nums font-medium text-[var(--teal-ink)]">${u.estimated_cost_usd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
