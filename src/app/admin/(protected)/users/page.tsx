"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { Profile } from "@/lib/types/database";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  async function loadUsers(search = q) {
    const params = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
    const res = await fetch(`/api/admin/users${params}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load users.");
    setUsers(json.users || []);
  }

  useEffect(() => {
    loadUsers("").catch((err) => setError(err instanceof Error ? err.message : "Load error."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleSuspend(user: Profile) {
    setError("");
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_suspended: !user.is_suspended }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to update user.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? json.user : u)));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ink)]">User Management</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">Search accounts and enforce suspensions server-side.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="flex gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <Input
            className="pl-10"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by email or name..."
          />
        </div>
        <Button variant="secondary" onClick={() => loadUsers(q).catch(() => {})}>
          Search
        </Button>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] text-[var(--ink-secondary)]">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-3">Business</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[var(--ink)]">{u.full_name || "—"}</p>
                    <p className="text-[var(--ink-secondary)]">{u.email}</p>
                  </td>
                  <td className="py-3 px-3 text-[var(--ink-secondary)]">{u.business_name || "—"}</td>
                  <td className="py-3 px-3">
                    <Badge
                      variant={
                        u.role === "super_admin" || u.role === "admin" ? "warning" : "secondary"
                      }
                    >
                      {u.role === "super_admin" ? "super admin" : u.role}
                    </Badge>
                  </td>
                  <td className="py-3 px-3">
                    <Badge variant={u.is_suspended ? "destructive" : "success"}>
                      {u.is_suspended ? "Suspended" : "Active"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Button size="sm" variant="outline" onClick={() => toggleSuspend(u)}>
                      {u.is_suspended ? "Restore" : "Suspend"}
                    </Button>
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
