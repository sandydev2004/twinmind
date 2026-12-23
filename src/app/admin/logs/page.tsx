"use client";

import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { AdminLog } from "@/lib/types/database";

export default function AdminLogsPage() {
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/logs")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load logs.");
        return json.logs || [];
      })
      .then(setLogs)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">System &amp; Audit Logs</h1>
        <p className="text-sm text-slate-400 mt-1">Immutable trail of privileged admin actions.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {logs.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">No system logs recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-3">Action</th>
                  <th className="py-3 px-3">Target</th>
                  <th className="py-3 px-3">Severity</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-medium text-white">{log.action}</td>
                    <td className="py-3 px-3 text-slate-300">
                      {log.target_type}:{log.target_id?.slice(0, 8)}
                    </td>
                    <td className="py-3 px-3">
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
                    </td>
                    <td className="py-3 px-4 text-slate-400 max-w-xs truncate">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
