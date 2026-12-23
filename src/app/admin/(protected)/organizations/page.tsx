"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Building2, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeDate } from "@/lib/utils";

interface AdminOrgRow {
  id: string;
  name: string;
  slug: string;
  owner_email: string;
  owner_name: string;
  member_count: number;
  twin_count: number;
  website_count: number;
  created_at: string;
}

export default function AdminOrganizationsPage() {
  const [rows, setRows] = useState<AdminOrgRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/organizations")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load organizations.");
        return json.organizations || [];
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = rows.filter(
    (o) =>
      o.name.toLowerCase().includes(query.toLowerCase()) ||
      o.owner_email.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Organization Management
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Inspect tenant organizations, owners, member counts, Digital Twins, and connected websites.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <Input
            className="pl-9"
            placeholder="Search organizations..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No organizations found"
          description="Organizations created by tenants appear here with live resource counts."
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Organization</th>
                  <th className="py-3 px-3">Owner</th>
                  <th className="py-3 px-3">Members</th>
                  <th className="py-3 px-3">Twins</th>
                  <th className="py-3 px-3">Websites</th>
                  <th className="py-3 px-4">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-[var(--surface-subtle)]/40 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--ink)]">{o.name}</p>
                      <p className="text-[var(--ink-muted)]">{o.slug}</p>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">{o.owner_email || "—"}</td>
                    <td className="py-3 px-3"><Badge variant="secondary">{o.member_count}</Badge></td>
                    <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{o.twin_count}</td>
                    <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{o.website_count}</td>
                    <td className="py-3 px-4 text-[var(--ink-muted)]">{formatRelativeDate(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
