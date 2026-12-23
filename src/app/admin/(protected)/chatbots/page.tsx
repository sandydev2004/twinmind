"use client";

import { useEffect, useState } from "react";
import { AlertCircle, MessageSquare } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

interface AdminBotRow {
  id: string;
  public_bot_id: string;
  name: string;
  business_name: string;
  owner_email: string;
  website_host: string;
  language: string;
  is_active: boolean;
  lead_capture_enabled: boolean;
  allowed_origins: string[];
  created_at: string;
}

export default function AdminChatbotsPage() {
  const { toast } = useToast();
  const [rows, setRows] = useState<AdminBotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/chatbots")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load chatbots.");
        return json.chatbots || [];
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function toggleActive(bot: AdminBotRow) {
    setError("");
    const res = await fetch("/api/admin/chatbots", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: bot.id, is_active: !bot.is_active }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not update chatbot.");
      return;
    }
    setRows((prev) =>
      prev.map((b) => (b.id === bot.id ? { ...b, is_active: !b.is_active } : b))
    );
    toast({
      title: !bot.is_active ? "Chatbot enabled" : "Chatbot suspended",
      description: `${bot.name} status logged in audit trail.`,
      tone: "success",
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Chatbot Management
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Inspect embeddable chatbots across all tenants and disable abusive widgets server-side.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No chatbots deployed"
          description="Embeddable chatbots created by tenants will appear here for moderation."
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase">
                <tr>
                  <th className="py-3 px-4">Chatbot</th>
                  <th className="py-3 px-3">Owner</th>
                  <th className="py-3 px-3">Domain</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--ink)]">{b.name}</p>
                      <p className="text-[var(--ink-muted)]">{b.public_bot_id} · {b.language.toUpperCase()}</p>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">{b.owner_email || "—"}</td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">{b.website_host || "—"}</td>
                    <td className="py-3 px-3">
                      <Badge variant={b.is_active ? "success" : "destructive"}>
                        {b.is_active ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Button size="sm" variant={b.is_active ? "outline" : "default"} onClick={() => toggleActive(b)}>
                        {b.is_active ? "Disable" : "Enable"}
                      </Button>
                    </td>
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
