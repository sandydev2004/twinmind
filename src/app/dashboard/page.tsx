"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Globe,
  HelpCircle,
  MessageSquare,
  Plus,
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
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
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
    { label: "Total Websites", value: data.stats.totalWebsites, icon: Globe, tone: "text-sky-400" },
    { label: "Total Conversations", value: data.stats.totalConversations, icon: MessageSquare, tone: "text-blue-400" },
    { label: "AI Questions Answered", value: data.stats.aiQuestionsAnswered, icon: CheckCircle2, tone: "text-emerald-400" },
    { label: "Unanswered Questions", value: data.stats.unansweredQuestions, icon: HelpCircle, tone: "text-amber-400" },
    { label: "Leads Generated", value: data.stats.leadsGenerated, icon: Users, tone: "text-indigo-400" },
    {
      label: "Monthly Usage",
      value: `${formatNumber(data.stats.monthlyUsage)} / ${formatNumber(data.stats.monthlyLimit)}`,
      icon: Zap,
      tone: "text-sky-300",
      isText: true,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Overview</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live metrics from your connected websites, chatbots, and visitor conversations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/chatbots">
              <Bot className="h-4 w-4" />
              Chatbots
            </Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/websites">
              <Plus className="h-4 w-4" />
              Connect Website
            </Link>
          </Button>
        </div>
      </div>

      {/* 6 Database-Driven Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="glass-card">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold text-white">
                    {card.isText ? card.value : formatNumber(Number(card.value))}
                  </p>
                </div>
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/80 ${card.tone}`}>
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
            <CardTitle>Conversation Activity (Last 14 Days)</CardTitle>
            <CardDescription>Total visitor conversations and unanswered questions</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.chart}>
                <defs>
                  <linearGradient id="convFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d4d" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b1326",
                    borderColor: "#1e2d4d",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="conversations"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#convFill)"
                  name="Conversations"
                />
                <Area
                  type="monotone"
                  dataKey="unanswered"
                  stroke="#f59e0b"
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
              <Activity className="h-4 w-4 text-sky-400" />
              AI Performance &amp; Usage
            </CardTitle>
            <CardDescription>{data.stats.planName} Plan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Monthly message quota</span>
                <span className="text-white font-semibold">{usagePct}%</span>
              </div>
              <Progress value={usagePct} />
              <p className="text-xs text-slate-500">
                {formatNumber(data.stats.monthlyUsage)} of {formatNumber(data.stats.monthlyLimit)} messages used
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div className="rounded-xl bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Resolution Rate</p>
                <p className="text-xl font-bold text-emerald-400 mt-1">
                  {data.performance.resolutionRate}%
                </p>
              </div>
              <div className="rounded-xl bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Avg Confidence</p>
                <p className="text-xl font-bold text-sky-400 mt-1">
                  {data.performance.avgConfidence}%
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-900/70 p-3 flex items-center justify-between">
                <span className="text-xs text-slate-400">Average Response Latency</span>
                <span className="text-sm font-semibold text-white">
                  {data.performance.avgLatencyMs ? `${data.performance.avgLatencyMs} ms` : "No data yet"}
                </span>
              </div>
            </div>

            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/dashboard/billing">Manage Subscription</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Website Health + Recent Conversations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Website Health Status</CardTitle>
              <CardDescription>Verification and latest crawl status</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/websites">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.websites.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                No websites connected yet. Add your first domain to build an AI knowledge base.
              </div>
            ) : (
              data.websites.slice(0, 5).map((site) => (
                <Link
                  key={site.id}
                  href={`/dashboard/websites/${site.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 hover:border-blue-500/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{site.display_name}</p>
                    <p className="truncate text-xs text-slate-400">
                      {site.hostname} · {site.pages_scanned} scanned · {formatRelativeDate(site.last_scan_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!site.verified_at ? (
                      <Badge variant="warning">Unverified</Badge>
                    ) : site.scan_status === "completed" ? (
                      <Badge variant="success">Healthy</Badge>
                    ) : site.scan_status === "failed" ? (
                      <Badge variant="destructive">Failed</Badge>
                    ) : (
                      <Badge variant="default">{site.scan_status}</Badge>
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
              <CardTitle>Recent Conversations</CardTitle>
              <CardDescription>Latest visitor interactions</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/conversations">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentConversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                No conversations recorded yet. Embed your chatbot widget to start receiving chats.
              </div>
            ) : (
              data.recentConversations.map((conv) => (
                <Link
                  key={conv.id}
                  href={`/dashboard/conversations?id=${conv.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 hover:border-blue-500/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {conv.title || "Visitor conversation"}
                    </p>
                    <p className="text-xs text-slate-400">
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
