"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Plus, Plug, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { INTEGRATION_CATALOG } from "@/lib/integrations/catalog";
import type { Integration } from "@/lib/types/database";

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [health, setHealth] = useState<Record<string, boolean>>({});
  const [provider, setProvider] = useState("webhook");
  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    const [iRes, hRes] = await Promise.all([fetch("/api/integrations"), fetch("/api/health")]);
    const iJson = await iRes.json();
    const hJson = await hRes.json();
    setIntegrations(iJson.integrations || []);
    setHealth(hJson.integrations || {});
  }

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        name: name.trim(),
        config: endpoint.trim() ? { endpoint: endpoint.trim() } : {},
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not create integration.");
      return;
    }
    setName("");
    setEndpoint("");
    setNotice("Integration registered as inactive until external credentials and OAuth authorization are verified.");
    await loadAll();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/integrations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) setIntegrations((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">Integrations</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Extensible connector directory. Integrations remain inactive until properly authenticated and authorized — no fake external actions are ever simulated.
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

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="text-base">Platform Service Status</CardTitle>
          <CardDescription>Detected strictly from server environment variables</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(health).map(([key, ok]) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-sm"
            >
              <span className="capitalize text-[var(--ink)]">{key.replace(/([A-Z])/g, " $1")}</span>
              <Badge variant={ok ? "success" : "warning"}>{ok ? "Configured" : "Not Set"}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Supported Catalog */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-[var(--ink)]">Supported Connectors</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {INTEGRATION_CATALOG.map((item) => (
            <Card key={item.provider} className="bg-[var(--surface)]">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">{item.name}</CardTitle>
                  <Badge variant="outline" className="text-[10px]">{item.category}</Badge>
                </div>
                <CardDescription className="text-xs">{item.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-[11px] text-[var(--ink-secondary)]">
                <p>
                  Auth: <span className="text-[var(--ink)]">{item.authType}</span>
                </p>
                <p>
                  Requires: <span className="text-[var(--accent-ink)]">{item.requiredEnvHint}</span>
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full mt-2"
                  onClick={() => {
                    setProvider(item.provider);
                    setName(`${item.name} Connection`);
                  }}
                >
                  Prepare Connection
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Register Integration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-3 space-y-1.5">
              <Label>Provider</Label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              >
                {INTEGRATION_CATALOG.map((c) => (
                  <option key={c.provider} value={c.provider}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3 space-y-1.5">
              <Label>Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Lead Notification Hook"
                required
              />
            </div>
            <div className="md:col-span-4 space-y-1.5">
              <Label>Endpoint URL (optional)</Label>
              <Input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://hooks.example.com/..."
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" /> Register
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {integrations.length === 0 ? (
          <Card className="border-dashed border-[var(--line-strong)]">
            <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)] space-y-2">
              <Plug className="h-7 w-7 mx-auto text-[var(--ink-muted)]" />
              <p>No custom integrations registered yet.</p>
            </CardContent>
          </Card>
        ) : (
          integrations.map((intg) => (
            <Card key={intg.id}>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--ink)]">{intg.name}</p>
                    <Badge variant="secondary" className="capitalize">{intg.provider.replace("_", " ")}</Badge>
                    <Badge variant={intg.status === "active" ? "success" : "warning"}>
                      {intg.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1">
                    {String(intg.config?.endpoint || "Pending OAuth / API credential verification")}
                  </p>
                </div>
                <Button size="icon" variant="ghost" onClick={() => handleDelete(intg.id)}>
                  <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
