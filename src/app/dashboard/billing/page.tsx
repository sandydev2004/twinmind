"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Check, CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { formatNumber } from "@/lib/utils";
import type { PlanDefinition } from "@/lib/billing/plans";
import type { Subscription } from "@/lib/types/database";

interface BillingPayload {
  subscription: Subscription;
  currentPlan: PlanDefinition;
  plans: PlanDefinition[];
  usage: {
    periodYm: string;
    websitesUsed: number;
    chatbotsUsed: number;
    messagesUsed: number;
  };
  providers: {
    stripe: boolean;
    razorpay: boolean;
  };
}

export default function BillingPage() {
  const [data, setData] = useState<BillingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadBilling() {
    const res = await fetch("/api/billing");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load billing.");
    setData(json);
  }

  useEffect(() => {
    loadBilling()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function startCheckout(
    plan: "starter" | "pro" | "business" | "enterprise",
    provider: "stripe" | "razorpay"
  ) {
    setError("");
    setNotice("");
    setBusyPlan(`${plan}:${provider}`);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, provider }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not start checkout.");
        return;
      }
      if (json.checkoutUrl) {
        window.location.assign(json.checkoutUrl);
      } else {
        setNotice("Checkout session created.");
      }
    } catch {
      setError("Network error while initializing checkout.");
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleCancel() {
    if (!window.confirm("Cancel or downgrade your subscription?")) return;
    setError("");
    setNotice("");
    const res = await fetch("/api/billing/cancel", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not cancel subscription.");
      return;
    }
    setNotice(json.message || "Subscription updated.");
    await loadBilling();
  }

  if (loading || !data) {
    return <div className="text-sm text-slate-400">Loading billing details…</div>;
  }

  const msgPct = Math.min(
    100,
    Math.round((data.usage.messagesUsed / Math.max(1, data.currentPlan.limits.maxMessagesPerMonth)) * 100)
  );
  const sitePct = Math.min(
    100,
    Math.round((data.usage.websitesUsed / Math.max(1, data.currentPlan.limits.maxWebsites)) * 100)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Subscription &amp; Billing
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Test-mode payment integration architecture via Stripe &amp; Razorpay. Card details are never stored on our servers.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* Current Usage */}
      <Card className="glass-card">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-sky-400" />
              Current Plan: {data.currentPlan.name}
            </CardTitle>
            <CardDescription>
              Billing period: {data.usage.periodYm} · Status:{" "}
              <span className="capitalize text-slate-200">{data.subscription.status}</span>
            </CardDescription>
          </div>
          {data.currentPlan.id !== "free" && (
            <Button variant="outline" size="sm" onClick={handleCancel}>
              Cancel / Downgrade
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">AI Messages This Month</span>
              <span className="text-white font-semibold">
                {formatNumber(data.usage.messagesUsed)} /{" "}
                {formatNumber(data.currentPlan.limits.maxMessagesPerMonth)}
              </span>
            </div>
            <Progress value={msgPct} />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Connected Websites</span>
              <span className="text-white font-semibold">
                {data.usage.websitesUsed} / {data.currentPlan.limits.maxWebsites}
              </span>
            </div>
            <Progress value={sitePct} />
          </div>
        </CardContent>
      </Card>

      {/* Plans */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = plan.id === data.currentPlan.id;
          return (
            <Card
              key={plan.id}
              className={isCurrent ? "glass-card border-blue-500/60" : "bg-[#0b1326]/85"}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  {isCurrent && <Badge variant="success">Current</Badge>}
                </div>
                <CardDescription>{plan.tagline}</CardDescription>
                <p className="pt-3 text-3xl font-bold text-white">
                  ${plan.priceUsdMonthly}
                  <span className="text-xs font-normal text-slate-400"> / mo</span>
                </p>
                {plan.priceInrMonthly > 0 && (
                  <p className="text-xs text-slate-500">
                    ₹{plan.priceInrMonthly.toLocaleString("en-IN")} / mo (Razorpay)
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-sm text-slate-200">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {!isCurrent && plan.id !== "free" && (
                  <div className="space-y-2 pt-2">
                    <Button
                      className="w-full"
                      disabled={busyPlan !== null}
                      onClick={() =>
                        startCheckout(
                          plan.id as "starter" | "pro" | "business" | "enterprise",
                          "stripe"
                        )
                      }
                    >
                      {busyPlan === `${plan.id}:stripe` && <Loader2 className="h-4 w-4 animate-spin" />}
                      Pay with Stripe {data.providers.stripe ? "(Test)" : "(Setup Needed)"}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={busyPlan !== null}
                      onClick={() =>
                        startCheckout(
                          plan.id as "starter" | "pro" | "business" | "enterprise",
                          "razorpay"
                        )
                      }
                    >
                      {busyPlan === `${plan.id}:razorpay` && <Loader2 className="h-4 w-4 animate-spin" />}
                      Pay with Razorpay {data.providers.razorpay ? "(Test)" : "(Setup Needed)"}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Billing History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Billing History</CardTitle>
        </CardHeader>
        <CardContent>
          {(!data.subscription.billing_history || data.subscription.billing_history.length === 0) ? (
            <p className="text-sm text-slate-400">No invoices recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 px-3">Plan</th>
                    <th className="py-2 px-3">Provider</th>
                    <th className="py-2 px-3">Amount</th>
                    <th className="py-2 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data.subscription.billing_history.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-4 text-slate-200">
                        {new Date(item.date).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 capitalize text-white">{item.plan}</td>
                      <td className="py-2.5 px-3 capitalize text-slate-300">{item.provider}</td>
                      <td className="py-2.5 px-3 text-slate-200">
                        {item.currency} {item.amount}
                      </td>
                      <td className="py-2.5 pl-3">
                        <Badge variant={item.status === "paid" ? "success" : "warning"}>
                          {item.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
