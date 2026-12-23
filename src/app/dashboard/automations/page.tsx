"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Workflow as WorkflowIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { Workflow, WorkflowExecution, WorkflowStep } from "@/lib/types/database";

const DEFAULT_STEPS: WorkflowStep[] = [
  { id: "s1", type: "trigger", label: "Customer asks about pricing", config: {} },
  {
    id: "s2",
    type: "condition",
    label: "Check keyword 'pricing'",
    config: { field: "message", operator: "contains", value: "pricing" },
  },
  {
    id: "s3",
    type: "ai_process",
    label: "Draft grounded answer & detect intent",
    config: { prompt: "Summarize the customer's question and recommend next steps without inventing prices." },
  },
  {
    id: "s4",
    type: "approval",
    label: "Owner approval before external reply",
    config: { message: "Review AI draft before sending externally." },
  },
  {
    id: "s5",
    type: "notification",
    label: "Notify business owner",
    config: { title: "Pricing Enquiry Detected" },
  },
];

export default function AutomationsPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [name, setName] = useState("Pricing Enquiry Automation");
  const [description, setDescription] = useState(
    "Identifies pricing intent, drafts an answer, requests owner approval, and sends an in-app notification."
  );
  const [triggerType, setTriggerType] = useState<Workflow["trigger_type"]>("keyword_match");
  const [testMessage, setTestMessage] = useState("Hi, what is the pricing for the Pro plan?");
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);

  async function loadAll() {
    const res = await fetch("/api/workflows");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load workflows.");
    setWorkflows(json.workflows || []);
    setExecutions(json.executions || []);
  }

  useEffect(() => {
    loadAll()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          trigger_type: triggerType,
          steps: DEFAULT_STEPS,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create workflow.");
        return;
      }
      setNotice("Workflow saved and ready to execute.");
      await loadAll();
    } catch {
      setError("Network error while creating workflow.");
    } finally {
      setSaving(false);
    }
  }

  async function runWorkflow(workflowId: string, opts?: { approved?: boolean; retryExecutionId?: string; payload?: Record<string, unknown> }) {
    setError("");
    setNotice("");
    setRunningId(workflowId);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: opts?.payload || { message: testMessage },
          approved: opts?.approved,
          retryExecutionId: opts?.retryExecutionId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Workflow execution failed.");
        return;
      }
      setNotice(`Execution finished with status: ${json.status}`);
      await loadAll();
    } catch {
      setError("Network error while executing workflow.");
    } finally {
      setRunningId(null);
    }
  }

  async function deleteWorkflow(id: string) {
    const res = await fetch(`/api/workflows/${id}`, { method: "DELETE" });
    if (res.ok) setWorkflows((prev) => prev.filter((w) => w.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          AI Workflow Automations
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Build trigger → condition → AI processing → approval gate → notification workflows with full execution logs and retries.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* Visual Builder Blueprint */}
      <Card className="glass-card border-[var(--accent)]/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-[var(--accent)]" /> Create Automation Workflow
          </CardTitle>
          <CardDescription>
            Standard safe template with human-in-the-loop approval before external actions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-3">
            {DEFAULT_STEPS.map((s, idx) => (
              <div key={s.id} className="flex items-center gap-2">
                <div className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs">
                  <span className="uppercase text-[10px] text-[var(--accent)] block">{s.type}</span>
                  <span className="text-[var(--ink)] font-medium">{s.label}</span>
                </div>
                {idx < DEFAULT_STEPS.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-4 space-y-1.5">
              <Label>Workflow Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="md:col-span-3 space-y-1.5">
              <Label>Trigger Type</Label>
              <select
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value as Workflow["trigger_type"])}
                className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              >
                <option value="keyword_match">Keyword Match</option>
                <option value="lead_detected">Lead Detected</option>
                <option value="unanswered_question">Unanswered Question</option>
                <option value="document_uploaded">Document Uploaded</option>
                <option value="manual">Manual Trigger</option>
                <option value="webhook">Webhook Event</option>
              </select>
            </div>
            <div className="md:col-span-3 space-y-1.5">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Workflow"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active Workflows */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Your Workflows</h2>
          <div className="flex items-center gap-2">
            <Input
              className="h-9 w-72 text-xs"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              placeholder="Sample trigger message..."
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-[var(--ink-secondary)]">Loading workflows…</p>
        ) : workflows.length === 0 ? (
          <Card className="border-dashed border-[var(--line-strong)]">
            <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)] space-y-2">
              <WorkflowIcon className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
              <p>No automation workflows created yet.</p>
            </CardContent>
          </Card>
        ) : (
          workflows.map((wf) => (
            <Card key={wf.id} className="glass-card">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-[var(--ink)]">{wf.name}</p>
                    <Badge variant={wf.is_active ? "success" : "secondary"}>
                      {wf.is_active ? "Active" : "Paused"}
                    </Badge>
                    <Badge variant="outline">{wf.trigger_type}</Badge>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">{wf.description}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {wf.run_count} run(s) · Last run {formatRelativeDate(wf.last_run_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    disabled={runningId === wf.id}
                    onClick={() => runWorkflow(wf.id)}
                  >
                    {runningId === wf.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Run Test
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => deleteWorkflow(wf.id)}>
                    <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Execution History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Execution History</CardTitle>
          <CardDescription>Review step-by-step logs, approve paused runs, or retry failures.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {executions.length === 0 ? (
            <p className="text-sm text-[var(--ink-secondary)]">No workflow runs recorded yet.</p>
          ) : (
            executions.map((ex) => (
              <div
                key={ex.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        ex.status === "completed"
                          ? "success"
                          : ex.status === "awaiting_approval"
                          ? "warning"
                          : "destructive"
                      }
                    >
                      {ex.status}
                    </Badge>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {formatRelativeDate(ex.started_at)} · Retries: {ex.retry_count}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {ex.status === "awaiting_approval" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          runWorkflow(ex.workflow_id, {
                            approved: true,
                            payload: ex.trigger_payload,
                          })
                        }
                      >
                        Approve &amp; Run
                      </Button>
                    )}
                    {ex.status === "failed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          runWorkflow(ex.workflow_id, {
                            retryExecutionId: ex.id,
                            payload: ex.trigger_payload,
                          })
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Retry
                      </Button>
                    )}
                  </div>
                </div>
                {ex.error_message && (
                  <p className="text-xs text-[var(--danger)]">{ex.error_message}</p>
                )}
                <div className="space-y-1">
                  {(ex.step_logs || []).map((log, i) => (
                    <p key={i} className="text-[11px] text-[var(--ink-secondary)]">
                      <span className="uppercase text-[var(--accent)] mr-1.5">[{log.status}]</span>
                      <strong>{log.label}:</strong> {log.detail}
                    </p>
                  ))}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
