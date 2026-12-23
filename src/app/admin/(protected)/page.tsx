"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Globe,
  MessageSquare,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatRelativeDate } from "@/lib/utils";
import type { AdminLog } from "@/lib/types/database";

interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeUsers7d: number;
    totalWebsites: number;
    totalConversations: number;
    openAbuseReports: number;
  };
  subscriptions: {
    free: number;
    starter: number;
    pro: number;
    business: number;
    enterprise: number;
  };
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
        if (!r.ok) throw new Error(json.error || "Failed to load platform overview.");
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

  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const cards = [
    { label: "Total Users", value: data.metrics.totalUsers, icon: Users, href: "/admin/users" },
    { label: "Active (7d)", value: data.metrics.activeUsers7d, icon: Activity, href: "/admin/users" },
    { label: "Websites", value: data.metrics.totalWebsites, icon: Globe, href: "/admin/chatbots" },
    { label: "Conversations", value: data.metrics.totalConversations, icon: MessageSquare, href: "/admin/ai-usage" },
    { label: "Open Reports", value: data.metrics.openAbuseReports, icon: ShieldAlert, href: "/admin/abuse" },
  ];

  const planChart = [
    { plan: "Free", count: data.subscriptions.free },
    { plan: "Starter", count: data.subscriptions.starter ?? 0 },
    { plan: "Pro", count: data.subscriptions.pro },
    { plan: "Business", count: data.subscriptions.business },
    { plan: "Enterprise", count: data.subscriptions.enterprise ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <Badge variant="warning" className="mb-2">Super Admin Overview</Badge>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Platform Overview
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Real-time database statistics across all TwinMind AI tenants ({data.periodYm}).
          </p>
        </div>
        <Link
          href="/admin/security"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline"
        >
          Open Security Center <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href}>
              <Card className="hover:border-[var(--accent)]/40 transition-colors h-full">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--ink-muted)]">
                    <span>{c.label}</span>
                    <Icon className="h-4 w-4 text-[var(--accent)]" />
                  </div>
                  <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">
                    {formatNumber(c.value)}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Subscriptions by Plan Tier</CardTitle>
            <CardDescription>Live distribution across Free, Starter, Pro, Business &amp; Enterprise</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="plan" stroke="var(--ink-muted)" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--ink-muted)" fontSize={11} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--line)",
                    color: "var(--ink)",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="#1456c0" radius={[6, 6, 0, 0]} name="Accounts" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Platform Health</CardTitle>
            <CardDescription>Server environment readiness</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {Object.entries(data.health.integrations).map(([k, ok]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="capitalize text-[var(--ink-secondary)]">
                  {k.replace(/([A-Z])/g, " $1")}
                </span>
                <Badge variant={ok ? "success" : "warning"}>{ok ? "Ready" : "Missing"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Usage ({data.periodYm})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.entries(data.usageThisMonth).map(([key, qty]) => (
              <div
                key={key}
                className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5"
              >
                <span className="capitalize text-[var(--ink-secondary)]">{key.replace(/_/g, " ")}</span>
                <strong className="text-[var(--ink)] tabular-nums">{formatNumber(qty)}</strong>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Admin Audit Events</CardTitle>
            <Link href="/admin/logs" className="text-xs font-medium text-[var(--accent)] hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentLogs.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] py-4">No admin events logged yet.</p>
            ) : (
              data.recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--ink)]">{log.action}</span>
                    <span className="text-[var(--ink-muted)] ml-2">
                      {log.target_type}:{log.target_id?.slice(0, 8)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={
                        log.severity === "error" || log.severity === "critical"
                          ? "destructive"
                          : log.severity === "warning"
                          ? "warning"
                          : "secondary"
                      }
                    >
                      {log.severity}
                    </Badge>
                    <span className="text-[var(--ink-muted)]">{formatRelativeDate(log.created_at)}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
