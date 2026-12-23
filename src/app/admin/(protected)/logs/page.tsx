"use client";

import { useEffect, useState } from "react";
import { AlertCircle, FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeDate } from "@/lib/utils";
import type { AdminLog, AuditLog } from "@/lib/types/database";

export default function AdminLogsPage() {
  const [adminLogs, setAdminLogs] = useState<AdminLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/logs")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load audit logs.");
        return json;
      })
      .then((json) => {
        setAdminLogs(json.logs || []);
        setAuditLogs(json.auditLogs || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Audit Logs
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Immutable log of Super Admin actions and organization security events.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : adminLogs.length === 0 && auditLogs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No audit events recorded yet"
          description="Admin moderation actions, role changes, and member invites will appear here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Super Admin Logs ({adminLogs.length})</CardTitle>
              <CardDescription>Privilege changes, chatbot moderation &amp; billing overrides</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {adminLogs.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No admin logs yet.</p>
              ) : (
                adminLogs.map((log) => (
                  <div key={log.id} className="rounded-lg bg-[var(--surface-subtle)] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink)]">{log.action}</span>
                      <Badge variant={log.severity === "error" || log.severity === "critical" ? "destructive" : log.severity === "warning" ? "warning" : "secondary"}>
                        {log.severity}
                      </Badge>
                    </div>
                    <p className="text-[var(--ink-muted)]">
                      {log.target_type}:{log.target_id?.slice(0, 10)} · {formatRelativeDate(log.created_at)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Organization Audit Logs ({auditLogs.length})</CardTitle>
              <CardDescription>Team invites and workspace governance events</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No organization audit events yet.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="rounded-lg bg-[var(--surface-subtle)] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink)]">{log.action}</span>
                      <span className="text-[var(--ink-muted)]">{formatRelativeDate(log.created_at)}</span>
                    </div>
                    <p className="text-[var(--ink-muted)]">
                      {log.resource_type}:{log.resource_id?.slice(0, 10)}
                    </p>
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
