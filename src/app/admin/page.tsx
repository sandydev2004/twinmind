"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Activity, Globe, MessageSquare, ShieldAlert, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { AdminLog } from "@/lib/types/database";

interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeUsers7d: number;
    totalWebsites: number;
    totalConversations: number;
    openAbuseReports: number;
  };
  subscriptions: { free: number; pro: number; business: number };
  usageThisMonth: Record<string, number>;
  periodYm: string;
  health: {
    status: string;
    integrations: Record<string, boolean>;
  };
  recentLogs: AdminLog[];
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/overview")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load admin overview.");
        return json as AdminOverview;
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

  if (!data) return <p className="text-sm text-slate-400">Loading platform metrics…</p>;

  const cards = [
    { label: "Total Users", value: data.metrics.totalUsers, icon: Users },
    { label: "Active Users (7d)", value: data.metrics.activeUsers7d, icon: Activity },
    { label: "Total Websites", value: data.metrics.totalWebsites, icon: Globe },
    { label: "Total Conversations", value: data.metrics.totalConversations, icon: MessageSquare },
    { label: "Open Abuse Reports", value: data.metrics.openAbuseReports, icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Admin Dashboard
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Platform-wide metrics, subscriptions, AI usage, health checks, and audit logs ({data.periodYm}).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="glass-card">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>{c.label}</span>
                  <Icon className="h-4 w-4 text-amber-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{c.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subscriptions Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between rounded-xl bg-slate-900/70 px-3.5 py-2.5">
              <span>Free</span>
              <strong className="text-white">{data.subscriptions.free}</strong>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-900/70 px-3.5 py-2.5">
              <span>Pro</span>
              <strong className="text-sky-400">{data.subscriptions.pro}</strong>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-900/70 px-3.5 py-2.5">
              <span>Business</span>
              <strong className="text-emerald-400">{data.subscriptions.business}</strong>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">AI Usage ({data.periodYm})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {Object.entries(data.usageThisMonth).map(([key, qty]) => (
              <div key={key} className="flex justify-between rounded-xl bg-slate-900/70 px-3.5 py-2.5">
                <span className="capitalize text-slate-300">{key.replace(/_/g, " ")}</span>
                <strong className="text-white">{qty}</strong>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Platform Health</CardTitle>
            <CardDescription>Server environment readiness</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(data.health.integrations).map(([k, ok]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="capitalize text-slate-300">{k.replace(/([A-Z])/g, " $1")}</span>
                <Badge variant={ok ? "success" : "warning"}>{ok ? "Ready" : "Missing"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Admin Audit Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.recentLogs.length === 0 ? (
            <p className="text-sm text-slate-400">No admin events logged yet.</p>
          ) : (
            data.recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/60 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{log.action}</span>
                  <span className="text-slate-400 ml-2">
                    {log.target_type}:{log.target_id?.slice(0, 8)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={log.severity === "error" || log.severity === "critical" ? "destructive" : "secondary"}>
                    {log.severity}
                  </Badge>
                  <span className="text-slate-500">{formatRelativeDate(log.created_at)}</span>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
