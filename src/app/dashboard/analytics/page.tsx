"use client";

import { useEffect, useState } from "react";
import { AlertCircle, BarChart3, Download, Lightbulb, Loader2, Sparkles } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatNumber, formatRelativeDate, toCsv } from "@/lib/utils";
import type { AiInsightRecord } from "@/lib/types/database";

interface AnalyticsData {
  rangeDays: number;
  totalQuestions: number;
  totalConversations30d: number;
  activeUsers: number;
  avgResponseTimeMs: number;
  customerSatisfactionPct: number | null;
  feedbackCounts: { up: number; down: number };
  totalLeads: number;
  leadConversionPct: number;
  tokenUsage: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
  topQuestions: Array<{ question: string; count: number }>;
  unansweredQuestions: Array<{ id: string; content: string; created_at: string; conversation_id: string }>;
  trend30d: Array<{ date: string; conversations: number; unanswered: number; leads: number }>;
  languageBreakdown: Array<{ language: string; count: number }>;
  insights: AiInsightRecord[];
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAnalytics(rangeDays = days) {
    const res = await fetch(`/api/analytics?days=${rangeDays}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load analytics.");
    setData(json);
  }

  useEffect(() => {
    setLoading(true);
    loadAnalytics(days)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  async function handleGenerateInsights() {
    setError("");
    setNotice("");
    setGenerating(true);
    try {
      const res = await fetch("/api/analytics/insights", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not generate insights.");
        return;
      }
      setNotice("Fresh AI business insights generated from your recorded conversations!");
      await loadAnalytics(days);
    } catch {
      setError("Network error while generating insights.");
    } finally {
      setGenerating(false);
    }
  }

  function exportReport() {
    if (!data) return;
    const csv = toCsv(
      ["Date", "Conversations", "Unanswered", "Leads"],
      data.trend30d.map((r) => [r.date, r.conversations, r.unanswered, r.leads])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `twinmind-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const latestInsight = data?.insights?.[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Business Analytics &amp; Insights
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Real metrics derived exclusively from stored conversations, feedback ratings, leads, and Gemini token metadata.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)]"
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <Button variant="outline" size="sm" onClick={exportReport} disabled={!data}>
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button size="sm" onClick={handleGenerateInsights} disabled={generating}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate AI Insights
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </Alert>
      )}

      {loading || !data ? (
        <div className="text-sm text-[var(--ink-secondary)]">Loading analytics…</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="glass-card">
              <CardContent className="p-5">
                <p className="text-xs text-[var(--ink-secondary)] uppercase tracking-wider">Conversations</p>
                <p className="text-3xl font-bold text-[var(--ink)] mt-2">{formatNumber(data.totalConversations30d)}</p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">{formatNumber(data.activeUsers)} active session(s)</p>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardContent className="p-5">
                <p className="text-xs text-[var(--ink-secondary)] uppercase tracking-wider">Lead Conversion</p>
                <p className="text-3xl font-bold text-[var(--teal-ink)] mt-2">{data.leadConversionPct}%</p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">{formatNumber(data.totalLeads)} captured lead(s)</p>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardContent className="p-5">
                <p className="text-xs text-[var(--ink-secondary)] uppercase tracking-wider">Avg Response / CSAT</p>
                <p className="text-2xl font-bold text-[var(--accent)] mt-2">
                  {data.avgResponseTimeMs ? `${data.avgResponseTimeMs} ms` : "—"}
                </p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  CSAT: {data.customerSatisfactionPct !== null ? `${data.customerSatisfactionPct}% (${data.feedbackCounts.up}↑ / ${data.feedbackCounts.down}↓)` : "No ratings yet"}
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardContent className="p-5">
                <p className="text-xs text-[var(--ink-secondary)] uppercase tracking-wider">Tokens &amp; Est. Cost</p>
                <p className="text-2xl font-bold text-[var(--accent)] mt-2">
                  {formatNumber(data.tokenUsage.totalTokens)}
                </p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Est. API cost: ${data.tokenUsage.estimatedCostUsd.toFixed(4)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
                {days}-Day Conversation Trend
              </CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.trend30d}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                  <XAxis dataKey="date" stroke="var(--ink-muted)" fontSize={11} />
                  <YAxis stroke="var(--ink-muted)" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--line)",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="conversations" fill="#1456c0" radius={[6, 6, 0, 0]} name="Conversations" />
                  <Bar dataKey="unanswered" fill="#d97706" radius={[6, 6, 0, 0]} name="Unanswered" />
                  <Bar dataKey="leads" fill="#0d9488" radius={[6, 6, 0, 0]} name="Leads" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {latestInsight && (
            <Card className="glass-card border-[var(--accent)]/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lightbulb className="h-5 w-5 text-[var(--accent)]" />
                  Latest AI Business Insights Report
                </CardTitle>
                <CardDescription>
                  Analyzed {latestInsight.conversation_count} real visitor message(s) ·{" "}
                  {formatRelativeDate(latestInsight.created_at)}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase text-[var(--accent-ink)]">Actionable Suggestions</p>
                  <ul className="space-y-1.5 text-sm text-[var(--ink)] list-disc pl-4">
                    {latestInsight.summary.suggestions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase text-[var(--warning)]">Customer Concerns</p>
                  <ul className="space-y-1.5 text-sm text-[var(--ink)] list-disc pl-4">
                    {latestInsight.summary.customerConcerns.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase text-[var(--success)]">Popular Topics</p>
                  <div className="flex flex-wrap gap-2">
                    {latestInsight.summary.popularTopics.map((t, i) => (
                      <Badge key={i} variant="default">
                        {t.topic} ({t.mentions})
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase text-[var(--accent)]">Interest Trends</p>
                  <ul className="space-y-1.5 text-sm text-[var(--ink)] list-disc pl-4">
                    {latestInsight.summary.interestTrends.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Most Frequently Asked Questions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.topQuestions.length === 0 ? (
                  <p className="text-sm text-[var(--ink-secondary)]">No recorded questions yet.</p>
                ) : (
                  data.topQuestions.map((q) => (
                    <div
                      key={q.question}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm"
                    >
                      <span className="text-[var(--ink)] truncate">{q.question}</span>
                      <Badge variant="default">{q.count}x</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Unanswered Questions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.unansweredQuestions.length === 0 ? (
                  <p className="text-sm text-[var(--ink-secondary)]">No unanswered questions logged.</p>
                ) : (
                  data.unansweredQuestions.slice(0, 10).map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-3.5 py-2.5"
                    >
                      <p className="text-sm text-[var(--warning)]">{q.content}</p>
                      <p className="text-[11px] text-[var(--ink-secondary)] mt-1">{formatRelativeDate(q.created_at)}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
