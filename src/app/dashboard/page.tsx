"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Globe,
  HelpCircle,
  MessageSquare,
  Plus,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { formatNumber, formatRelativeDate } from "@/lib/utils";

interface OverviewData {
  stats: {
    totalWebsites: number;
    totalConversations: number;
    aiQuestionsAnswered: number;
    unansweredQuestions: number;
    leadsGenerated: number;
    monthlyUsage: number;
    monthlyLimit: number;
    plan: string;
    planName: string;
  };
  performance: {
    avgLatencyMs: number;
    avgConfidence: number;
    resolutionRate: number;
  };
  chart: Array<{ date: string; conversations: number; unanswered: number }>;
  recentConversations: Array<{
    id: string;
    title: string | null;
    message_count: number;
    has_unanswered: boolean;
    lead_captured: boolean;
    last_message_at: string;
  }>;
  websites: Array<{
    id: string;
    display_name: string;
    hostname: string;
    scan_status: string;
    scan_progress: number;
    pages_scanned: number;
    pages_failed: number;
    verified_at: string | null;
    last_scan_at: string | null;
  }>;
}

export default function DashboardOverviewPage() {
  const searchParams = useSearchParams();
  const isForbidden = searchParams.get("error") === "forbidden";
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/dashboard/overview")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load dashboard.");
        return json as OverviewData;
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{error || "Unable to load overview statistics."}</span>
      </Alert>
    );
  }

  const usagePct =
    data.stats.monthlyLimit > 0
      ? Math.min(100, Math.round((data.stats.monthlyUsage / data.stats.monthlyLimit) * 100))
      : 0;

  const statCards = [
    { label: "Connected Websites", value: data.stats.totalWebsites, icon: Globe, accent: "text-[var(--accent)] bg-[var(--accent-soft)]" },
    { label: "Total Conversations", value: data.stats.totalConversations, icon: MessageSquare, accent: "text-[var(--teal-ink)] bg-[var(--teal-soft)]" },
    { label: "Questions Answered", value: data.stats.aiQuestionsAnswered, icon: CheckCircle2, accent: "text-[var(--success)] bg-[var(--success-soft)]" },
    { label: "Unanswered Queue", value: data.stats.unansweredQuestions, icon: HelpCircle, accent: "text-[var(--warning)] bg-[var(--warning-soft)]" },
    { label: "Leads Captured", value: data.stats.leadsGenerated, icon: Users, accent: "text-[var(--accent)] bg-[var(--accent-soft)]" },
    {
      label: "Monthly Quota Used",
      value: `${formatNumber(data.stats.monthlyUsage)} / ${formatNumber(data.stats.monthlyLimit)}`,
      icon: Zap,
      accent: "text-[var(--teal-ink)] bg-[var(--teal-soft)]",
      isText: true,
    },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      {isForbidden && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Administrator privileges are required to access <code>/admin</code>. You were redirected
            to your workspace dashboard.
          </span>
        </Alert>
      )}
      {/* Welcome Banner + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-[var(--line)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="teal">{data.stats.planName} Plan</Badge>
            <span className="text-xs text-[var(--ink-muted)]">Live Neon PostgreSQL data</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            {greeting} — here&apos;s your workforce overview
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Monitor Digital Twins, conversations, knowledge health, and leads in real time.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/playground">
              <Sparkles className="h-4 w-4 text-[var(--teal-ink)]" /> AI Playground
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/twins">
              <Cpu className="h-4 w-4" /> New Twin
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/dashboard/websites">
              <Plus className="h-4 w-4" /> Connect Website
            </Link>
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="hover:border-[var(--line-strong)] transition-colors">
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[var(--ink)] tabular-nums">
                    {card.isText ? card.value : formatNumber(Number(card.value))}
                  </p>
                </div>
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Chart + Performance Summary */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Conversation Activity</CardTitle>
            <CardDescription>Daily conversations and unanswered queries (last 14 days)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.chart}>
                <defs>
                  <linearGradient id="tmConvFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1456c0" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1456c0" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--ink-muted)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--ink-muted)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--line)",
                    color: "var(--ink)",
                    borderRadius: 10,
                    fontSize: 12,
                    boxShadow: "var(--shadow-pop)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="conversations"
                  stroke="#1456c0"
                  strokeWidth={2}
                  fill="url(#tmConvFill)"
                  name="Conversations"
                />
                <Area
                  type="monotone"
                  dataKey="unanswered"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fill="transparent"
                  name="Unanswered"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--teal-ink)]" />
              Workforce Health
            </CardTitle>
            <CardDescription>{data.stats.planName} Plan usage &amp; response quality</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Monthly message quota</span>
                <span className="text-[var(--ink)] font-semibold tabular-nums">{usagePct}%</span>
              </div>
              <Progress value={usagePct} />
              <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                {formatNumber(data.stats.monthlyUsage)} of {formatNumber(data.stats.monthlyLimit)} messages used
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--line)]">
              <div className="rounded-lg bg-[var(--surface-subtle)] p-3">
                <p className="text-[11px] text-[var(--ink-muted)]">Resolution Rate</p>
                <p className="text-xl font-bold text-[var(--teal-ink)] mt-0.5 tabular-nums">
                  {data.performance.resolutionRate}%
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-subtle)] p-3">
                <p className="text-[11px] text-[var(--ink-muted)]">Avg Confidence</p>
                <p className="text-xl font-bold text-[var(--accent)] mt-0.5 tabular-nums">
                  {data.performance.avgConfidence}%
                </p>
              </div>
              <div className="col-span-2 rounded-lg bg-[var(--surface-subtle)] p-3 flex items-center justify-between">
                <span className="text-xs text-[var(--ink-secondary)]">Avg Response Time</span>
                <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                  {data.performance.avgLatencyMs ? `${data.performance.avgLatencyMs} ms` : "No data yet"}
                </span>
              </div>
            </div>

            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/dashboard/billing">Manage Plan &amp; Billing</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Websites + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Connected Websites</CardTitle>
              <CardDescription>Domain verification and crawl health</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/websites">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.websites.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="No websites connected yet"
                description="Verify your business domain to build a grounded pgvector knowledge base."
                action={
                  <Button size="sm" asChild>
                    <Link href="/dashboard/websites">Connect Website</Link>
                  </Button>
                }
              />
            ) : (
              data.websites.slice(0, 5).map((site) => (
                <Link
                  key={site.id}
                  href={`/dashboard/websites/${site.id}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--canvas)]/60 px-4 py-3 hover:border-[var(--accent)]/40 hover:bg-[var(--surface-subtle)]/60 transition-all"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ink)]">{site.display_name}</p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {site.hostname} · {site.pages_scanned} pages · {formatRelativeDate(site.last_scan_at)}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {!site.verified_at ? (
                      <Badge variant="warning">Unverified</Badge>
                    ) : site.scan_status === "completed" ? (
                      <Badge variant="success">Healthy</Badge>
                    ) : site.scan_status === "failed" ? (
                      <Badge variant="destructive">Failed</Badge>
                    ) : (
                      <Badge>{site.scan_status}</Badge>
                    )}
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest visitor &amp; playground conversations</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/conversations">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.recentConversations.length === 0 ? (
              <EmptyState
                icon={Bot}
                title="No conversations yet"
                description="Start a test session in the AI Playground or embed your chatbot widget."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/dashboard/playground">Open AI Playground</Link>
                  </Button>
                }
              />
            ) : (
              data.recentConversations.map((conv) => (
                <Link
                  key={conv.id}
                  href={`/dashboard/conversations?id=${conv.id}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--canvas)]/60 px-4 py-3 hover:border-[var(--accent)]/40 hover:bg-[var(--surface-subtle)]/60 transition-all"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ink)]">
                      {conv.title || "Visitor conversation"}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {conv.message_count} messages · {formatRelativeDate(conv.last_message_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {conv.lead_captured && <Badge variant="success">Lead</Badge>}
                    {conv.has_unanswered && <Badge variant="warning">Unanswered</Badge>}
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
