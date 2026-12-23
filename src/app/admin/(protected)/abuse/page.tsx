"use client";

import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { AbuseReport } from "@/lib/types/database";

export default function AdminAbusePage() {
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/abuse")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load abuse reports.");
        return json.reports || [];
      })
      .then(setReports)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."));
  }, []);

  async function updateStatus(id: string, status: AbuseReport["status"]) {
    const res = await fetch("/api/admin/abuse", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ink)]">Abuse Reports</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">Review and resolve user-submitted moderation reports.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {reports.length === 0 ? (
        <Card className="border-dashed border-[var(--line-strong)]">
          <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
            No abuse reports submitted.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--ink)]">{r.reason}</p>
                    <Badge variant={r.status === "open" ? "warning" : r.status === "resolved" ? "success" : "secondary"}>
                      {r.status}
                    </Badge>
                  </div>
                  {r.target_url && <p className="text-xs text-[var(--accent)]">{r.target_url}</p>}
                  {r.details && <p className="text-xs text-[var(--ink-secondary)]">{r.details}</p>}
                  <p className="text-[11px] text-[var(--ink-muted)]">{formatRelativeDate(r.created_at)}</p>
                </div>
                <select
                  value={r.status}
                  onChange={(e) => updateStatus(r.id, e.target.value as AbuseReport["status"])}
                  className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)]"
                >
                  <option value="open">Open</option>
                  <option value="investigating">Investigating</option>
                  <option value="resolved">Resolved</option>
                  <option value="dismissed">Dismissed</option>
                </select>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
