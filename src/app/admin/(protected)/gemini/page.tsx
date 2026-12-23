"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Cpu } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";

interface GeminiData {
  configured: boolean;
  chatModel: string;
  embeddingModel: string;
  pricingRates: { inputCostPerMUsd: number; outputCostPerMUsd: number };
  metrics: {
    totalResponses: number;
    avgLatencyMs: number;
    maxLatencyMs: number;
    unansweredCount: number;
    unansweredRatePct: number;
    thumbsUp: number;
    thumbsDown: number;
    promptTokens: number;
    candidatesTokens: number;
    estimatedCostUsd: number;
    totalChunks: number;
    embeddedChunks: number;
  };
  modelBreakdown: Array<{ model: string; count: number }>;
}

export default function AdminGeminiPage() {
  const [data, setData] = useState<GeminiData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/gemini")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load Gemini monitoring.");
        return json as GeminiData;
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Gemini API Monitoring
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Live model configuration, latency telemetry, vector indexing coverage, and feedback quality. API keys are never exposed.
          </p>
        </div>
        <Badge variant={data.configured ? "success" : "destructive"}>
          {data.configured ? "API Key Configured" : "Key Missing"}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Avg Latency", value: `${data.metrics.avgLatencyMs} ms`, sub: `Max: ${data.metrics.maxLatencyMs} ms` },
          { label: "Unanswered Rate", value: `${data.metrics.unansweredRatePct}%`, sub: `${data.metrics.unansweredCount} of ${data.metrics.totalResponses}` },
          { label: "Embedded Vectors", value: `${data.metrics.embeddedChunks} / ${data.metrics.totalChunks}`, sub: "pgvector 768-dim" },
          { label: "Feedback Ratings", value: `${data.metrics.thumbsUp} ↑ / ${data.metrics.thumbsDown} ↓`, sub: `Est. $${data.metrics.estimatedCostUsd.toFixed(4)}` },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">{item.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[var(--accent)]" /> Active Model Configuration
            </CardTitle>
            <CardDescription>Server-side defaults resolved from environment</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <span className="text-[var(--ink-secondary)]">Chat / Streaming Model</span>
              <code className="text-xs font-mono font-semibold text-[var(--ink)]">{data.chatModel}</code>
            </div>
            <div className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <span className="text-[var(--ink-secondary)]">Embedding Model</span>
              <code className="text-xs font-mono font-semibold text-[var(--ink)]">{data.embeddingModel}</code>
            </div>
            <div className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <span className="text-[var(--ink-secondary)]">Cost Rate (Input / Output per 1M)</span>
              <span className="tabular-nums font-medium text-[var(--ink)]">
                ${data.pricingRates.inputCostPerMUsd} / ${data.pricingRates.outputCostPerMUsd}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Responses by Model</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.modelBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No model invocations recorded yet.</p>
            ) : (
              data.modelBreakdown.map((m) => (
                <div key={m.model} className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm">
                  <code className="text-xs font-mono text-[var(--ink)]">{m.model}</code>
                  <strong className="tabular-nums text-[var(--ink)]">{formatNumber(m.count)}</strong>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
