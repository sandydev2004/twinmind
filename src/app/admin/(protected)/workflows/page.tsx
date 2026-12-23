"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Workflow } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeDate } from "@/lib/utils";

interface AdminWorkflowData {
  summary: {
    totalWorkflows: number;
    activeWorkflows: number;
    totalExecutions: number;
    completed: number;
    awaiting_approval: number;
    failed: number;
  };
  workflows: Array<{
    id: string;
    name: string;
    trigger_type: string;
    owner_email: string;
    is_active: boolean;
    run_count: number;
    last_run_at: string | null;
  }>;
  executions: Array<{
    id: string;
    workflow_id: string;
    status: string;
    retry_count: number;
    error_message: string | null;
    started_at: string;
  }>;
}

export default function AdminWorkflowsPage() {
  const [data, setData] = useState<AdminWorkflowData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/workflows")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load workflows.");
        return json as AdminWorkflowData;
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
          Workflow Monitoring
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Platform-wide automation runs, approval queues, failures, and retry counts.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Total Workflows", value: data.summary.totalWorkflows },
          { label: "Active", value: data.summary.activeWorkflows },
          { label: "Completed Runs", value: data.summary.completed },
          { label: "Awaiting Approval", value: data.summary.awaiting_approval },
          { label: "Failed Runs", value: data.summary.failed },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {data.workflows.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="No workflows created yet"
          description="Automation workflows and execution histories across tenants appear here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Tenant Workflows</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {data.workflows.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--ink)] truncate">{w.name}</p>
                    <p className="text-[var(--ink-muted)]">{w.owner_email} · {w.trigger_type} · {w.run_count} runs</p>
                  </div>
                  <Badge variant={w.is_active ? "success" : "secondary"}>{w.is_active ? "Active" : "Paused"}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Recent Executions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {data.executions.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)]">No executions yet.</p>
              ) : (
                data.executions.slice(0, 15).map((e) => (
                  <div key={e.id} className="rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <Badge variant={e.status === "completed" ? "success" : e.status === "awaiting_approval" ? "warning" : "destructive"}>
                        {e.status}
                      </Badge>
                      <span className="text-[var(--ink-muted)]">{formatRelativeDate(e.started_at)} · Retries: {e.retry_count}</span>
                    </div>
                    {e.error_message && <p className="text-[var(--danger)]">{e.error_message}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
