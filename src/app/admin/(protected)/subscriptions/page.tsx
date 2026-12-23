"use client";

import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { PlanTier } from "@/lib/types/database";

interface AdminSubRow {
  id: string;
  user_id: string;
  plan: PlanTier;
  status: string;
  provider: string;
  updated_at: string;
  profiles?: { email?: string; full_name?: string } | null;
}

export default function AdminSubscriptionsPage() {
  const [rows, setRows] = useState<AdminSubRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/subscriptions")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load subscriptions.");
        return json.subscriptions || [];
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."));
  }, []);

  async function updatePlan(userId: string, plan: PlanTier) {
    setError("");
    const res = await fetch("/api/admin/subscriptions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, plan }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to update subscription.");
      return;
    }
    setRows((prev) => prev.map((r) => (r.user_id === userId ? { ...r, plan } : r)));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ink)]">Subscription Management</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">Audit and manage tenant plan assignments.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] text-[var(--ink-secondary)]">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-3">Provider</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4">Plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[var(--ink)]">{r.profiles?.full_name || "—"}</p>
                    <p className="text-[var(--ink-secondary)]">{r.profiles?.email || r.user_id}</p>
                  </td>
                  <td className="py-3 px-3 capitalize text-[var(--ink-secondary)]">{r.provider}</td>
                  <td className="py-3 px-3">
                    <Badge variant={r.status === "active" ? "success" : "warning"}>{r.status}</Badge>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={r.plan}
                      onChange={(e) => updatePlan(r.user_id, e.target.value as PlanTier)}
                      className="h-8 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
                    >
                      <option value="free">Free</option>
                      <option value="starter">Starter</option>
                      <option value="pro">Pro</option>
                      <option value="business">Business</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
