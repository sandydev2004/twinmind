"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Settings } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import type { PlanDefinition } from "@/lib/billing/plans";

interface AdminSettingsData {
  platform: {
    appName: string;
    appUrlConfigured: boolean;
    databaseEngine: string;
    authEngine: string;
    orm: string;
    storageEngine: string;
    models: { chatModel: string; embeddingModel: string };
    nodeEnv: string;
  };
  integrations: Record<string, boolean>;
  plans: PlanDefinition[];
}

export default function AdminSettingsPage() {
  const [data, setData] = useState<AdminSettingsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load platform settings.");
        return json as AdminSettingsData;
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
          Platform Settings
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Live read-only view of infrastructure engines, active Gemini models, and server-enforced plan quotas.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[var(--accent)]" /> Core Infrastructure
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {[
            ["Database", data.platform.databaseEngine],
            ["Authentication", data.platform.authEngine],
            ["ORM", data.platform.orm],
            ["Object Storage", data.platform.storageEngine],
            ["Chat Model", data.platform.models.chatModel],
            ["Embedding Model", data.platform.models.embeddingModel],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-[var(--surface-subtle)] p-3.5">
              <p className="text-[var(--ink-muted)] uppercase tracking-wider text-[10px] font-semibold">{k}</p>
              <p className="font-semibold text-[var(--ink)] mt-1">{v}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configurable Subscription Plan Limits</CardTitle>
          <CardDescription>Enforced strictly on server APIs — edit in <code>src/lib/billing/plans.ts</code></CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase">
              <tr>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-3">Price (USD)</th>
                <th className="py-3 px-3">Twins</th>
                <th className="py-3 px-3">Messages/mo</th>
                <th className="py-3 px-3">Websites</th>
                <th className="py-3 px-4">Voice / Docs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {data.plans.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-semibold text-[var(--ink)]">{p.name}</td>
                  <td className="py-3 px-3 tabular-nums text-[var(--ink)]">${p.priceUsdMonthly}</td>
                  <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{p.limits.maxTwins}</td>
                  <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{p.limits.maxMessagesPerMonth.toLocaleString()}</td>
                  <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{p.limits.maxWebsites}</td>
                  <td className="py-3 px-4">
                    <div className="flex gap-1.5">
                      <Badge variant={p.limits.voiceEnabled ? "success" : "secondary"}>Voice</Badge>
                      <Badge variant={p.limits.documentProcessing ? "success" : "secondary"}>Docs</Badge>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
