"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Crown, Loader2, ShieldCheck, Terminal, UserMinus, UserPlus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatRelativeDate } from "@/lib/utils";
import type { Profile, UserRole } from "@/lib/types/database";

interface AdminsPayload {
  admins: Profile[];
  callerId: string;
  callerRole: UserRole;
  superAdminCount: number;
}

export default function AdminAccessManagementPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "super_admin">("admin");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Profile | null>(null);

  async function loadAdmins() {
    const res = await fetch("/api/admin/admins", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load admin accounts.");
    setData(json as AdminsPayload);
  }

  useEffect(() => {
    loadAdmins()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role: newRole }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not grant role.");
      toast({
        title: "Admin privileges granted",
        description: `${json.admin.email} is now ${newRole === "super_admin" ? "a Super Admin" : "an Admin"}.`,
        tone: "success",
      });
      setEmail("");
      await loadAdmins();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grant failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(user: Profile, role: UserRole) {
    setError("");
    setBusyId(user.id);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update role.");
      toast({
        title: role === "user" ? "Admin access revoked" : "Role updated",
        description: `${user.email} → ${role}`,
        tone: "success",
      });
      await loadAdmins();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
      setRevokeTarget(null);
    }
  }

  if (loading) return <Skeleton className="h-72 w-full" />;
  if (!data && error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </Alert>
    );
  }
  if (!data) return null;

  const isSuperAdmin = data.callerRole === "super_admin";
  const adminOnlyCount = data.admins.filter((a) => a.role === "admin").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Admin Access Management
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Manage privileged <code>super_admin</code> and <code>admin</code> roles stored in Neon
          PostgreSQL. Every change is strictly verified server-side and recorded in Audit Logs.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">
                Active Super Admins
              </p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-1.5 tabular-nums">
                {data.superAdminCount}
              </p>
            </div>
            <Crown className="h-5 w-5 text-[var(--warning)]" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">
                Standard Admins
              </p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-1.5 tabular-nums">
                {adminOnlyCount}
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">
              Your Access Level
            </p>
            <div className="mt-2">
              <Badge variant={isSuperAdmin ? "warning" : "secondary"}>
                {isSuperAdmin ? "Super Admin" : "Admin (Read-only)"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grant Role Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[var(--accent)]" /> Promote Registered Account
          </CardTitle>
          <CardDescription>
            {isSuperAdmin
              ? "The user must already have signed up through Neon Managed Better Auth."
              : "Only a Super Admin can grant, modify, or revoke administrator privileges."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGrant} className="grid gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-6 space-y-1.5">
              <Label htmlFor="grant-email">Registered email address</Label>
              <Input
                id="grant-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@company.com"
                disabled={!isSuperAdmin || submitting}
                required
              />
            </div>
            <div className="sm:col-span-3 space-y-1.5">
              <Label htmlFor="grant-role">Role</Label>
              <select
                id="grant-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "admin" | "super_admin")}
                disabled={!isSuperAdmin || submitting}
                className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              >
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" className="w-full" disabled={!isSuperAdmin || submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Granting…
                  </>
                ) : (
                  "Grant Privileges"
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Privileged Accounts Table */}
      <Card>
        <CardHeader>
          <CardTitle>Privileged Accounts</CardTitle>
          <CardDescription>
            Self-demotion and removing the last active Super Admin are blocked server-side.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-[var(--line)] text-[var(--ink-secondary)] bg-[var(--surface-subtle)]/50">
              <tr>
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {data.admins.map((a) => {
                const isSelf = a.id === data.callerId;
                const isLastSuper =
                  a.role === "super_admin" && !a.is_suspended && data.superAdminCount <= 1;
                const disabled = !isSuperAdmin || isSelf || isLastSuper || busyId === a.id;

                return (
                  <tr key={a.id}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[var(--ink)]">
                        {a.full_name || "—"}{" "}
                        {isSelf && <span className="text-[11px] text-[var(--ink-muted)]">(You)</span>}
                      </p>
                      <p className="text-[var(--ink-secondary)]">{a.email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={a.role === "super_admin" ? "warning" : "secondary"}>
                        {a.role === "super_admin" ? "Super Admin" : "Admin"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={a.is_suspended ? "destructive" : "success"}>
                        {a.is_suspended ? "Suspended" : "Active"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">
                      {formatRelativeDate(a.updated_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <select
                          aria-label={`Change role for ${a.email}`}
                          value={a.role}
                          disabled={disabled}
                          onChange={(e) => handleRoleChange(a, e.target.value as UserRole)}
                          className="h-8 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] disabled:opacity-50"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="admin">Admin</option>
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={disabled}
                          onClick={() => setRevokeTarget(a)}
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Revoke
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Secure CLI Bootstrap Note */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Terminal className="h-4 w-4 text-[var(--teal-ink)]" /> First Super Admin Bootstrap &amp; Recovery
          </CardTitle>
          <CardDescription>
            No hardcoded credentials are stored in the repository. Initial promotion or emergency
            recovery is run locally against Neon PostgreSQL:
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--line)] p-3 text-xs text-[var(--ink)] overflow-x-auto">
            <code>npm.cmd run admin:grant -- --email=you@yourdomain.com</code>
          </pre>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke administrator access?"
        description={
          revokeTarget
            ? `${revokeTarget.email} will be downgraded to a standard "user" account and will immediately lose access to /admin.`
            : ""
        }
        confirmLabel="Revoke Access"
        destructive
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        onConfirm={() => {
          if (revokeTarget) return handleRoleChange(revokeTarget, "user");
        }}
      />
    </div>
  );
}
