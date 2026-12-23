"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, UserPlus, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { Organization, OrganizationMember } from "@/lib/types/database";

export default function TeamPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [orgName, setOrgName] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member" | "viewer">("member");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    const res = await fetch("/api/organizations");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load team settings.");
    const orgs = (json.organizations || []) as Organization[];
    setOrganizations(orgs);
    setMembers(json.members || []);
    if (!selectedOrgId && orgs.length > 0) setSelectedOrgId(orgs[0].id);
  }

  useEffect(() => {
    loadAll().catch((err) => setError(err instanceof Error ? err.message : "Load error."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: orgName.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not create organization.");
      return;
    }
    setOrgName("");
    setNotice(`Organization "${json.organization.name}" created.`);
    await loadAll();
  }

  async function inviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    setError("");
    setNotice("");
    const res = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organization_id: selectedOrgId,
        email: inviteEmail.trim(),
        role: inviteRole,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not invite member.");
      return;
    }
    setInviteEmail("");
    setNotice("Member invitation recorded. Email delivery requires an SMTP/Resend provider.");
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Organizations &amp; Team
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Multi-organization workspaces with Row Level Security and role-based access control (owner, admin, member, viewer).
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-[var(--accent)]" /> Create Organization
            </CardTitle>
            <CardDescription>Isolate Digital Twins, knowledge bases, and leads per client or department.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createOrg} className="flex gap-2">
              <Input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Enterprise"
                required
              />
              <Button type="submit">Create</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-[var(--teal-ink)]" /> Invite Team Member
            </CardTitle>
            <CardDescription>Assign RBAC role for workspace access.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={inviteMember} className="grid gap-2 sm:grid-cols-12 items-end">
              <div className="sm:col-span-4 space-y-1">
                <Label className="text-xs">Organization</Label>
                <select
                  value={selectedOrgId}
                  onChange={(e) => setSelectedOrgId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)]"
                >
                  {organizations.length === 0 ? (
                    <option value="">Create an org first</option>
                  ) : (
                    organizations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="sm:col-span-4 space-y-1">
                <Label className="text-xs">Email</Label>
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  required
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs">Role</Label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as "admin" | "member" | "viewer")}
                  className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)]"
                >
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={!selectedOrgId}>
                  Invite
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-[var(--accent)]" /> Active Members &amp; Invites
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {members.length === 0 ? (
            <p className="text-sm text-[var(--ink-secondary)]">No organization members yet.</p>
          ) : (
            members.map((m) => {
              const org = organizations.find((o) => o.id === m.organization_id);
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[var(--ink)]">{m.invited_email || m.user_id || "Member"}</p>
                    <p className="text-xs text-[var(--ink-secondary)]">{org?.name || "Organization"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="capitalize">{m.role}</Badge>
                    <Badge variant={m.status === "active" ? "success" : "warning"}>{m.status}</Badge>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
