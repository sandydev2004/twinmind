"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

interface SecurityData {
  posture: Record<string, boolean>;
  counts: {
    superAdmins?: number;
    admins: number;
    suspendedUsers: number;
    openAbuseReports: number;
    recentFailedWorkflows: number;
  };
  admins: Array<{ id: string; email: string; full_name: string; role?: string }>;
  suspended: Array<{ id: string; email: string; full_name: string }>;
  openReports: Array<{ id: string; reason: string; target_url: string | null; created_at: string }>;
}

export default function AdminSecurityPage() {
  const [data, setData] = useState<SecurityData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/security")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load security center.");
        return json as SecurityData;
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
          Security Center
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Server-side authorization posture, secret-presence flags (values redacted), privileged accounts, and active abuse queue.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Super Admins", value: data.counts.superAdmins ?? 0 },
          { label: "Total Privileged", value: data.counts.admins },
          { label: "Suspended Accounts", value: data.counts.suspendedUsers },
          { label: "Open Abuse Reports", value: data.counts.openAbuseReports },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--teal-ink)]" /> Environment Security Posture
            </CardTitle>
            <CardDescription>Boolean readiness only — secret values are never transmitted</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(data.posture).map(([k, ok]) => (
              <div key={k} className="flex items-center justify-between text-xs py-1">
                <span className="capitalize text-[var(--ink-secondary)]">{k.replace(/([A-Z])/g, " $1")}</span>
                <Badge variant={ok ? "success" : "warning"}>{ok ? "Enabled" : "Not Set"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Privileged Admin Accounts</CardTitle>
            <CardDescription>Explicitly authorized in Neon PostgreSQL <code>profiles.role</code></CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.admins.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No admins found.</p>
            ) : (
              data.admins.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--ink)]">{a.full_name || "Admin"}</p>
                    <p className="text-[var(--ink-muted)]">{a.email}</p>
                  </div>
                  <Badge variant="warning">
                    {a.role === "super_admin" ? "Super Admin" : "Admin"}
                  </Badge>
                </div>
              ))
            )}
            <div className="pt-2 flex items-center justify-between gap-2">
              <Link href="/admin/admins" className="text-xs font-medium text-[var(--accent)] hover:underline">
                Manage Admin Access →
              </Link>
              <Link href="/admin/abuse" className="text-xs font-medium text-[var(--ink-secondary)] hover:underline">
                Review Abuse Queue →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
