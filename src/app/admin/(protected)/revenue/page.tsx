"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CreditCard, DollarSign, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

interface RevenueData {
  summary: {
    totalSubscriptions: number;
    activePaid: number;
    canceled: number;
    estimatedMrrUsd: number;
    estimatedArrUsd: number;
    recordedPaymentsUsd: number;
    recordedPaymentsInr: number;
  };
  planBreakdown: Array<{ plan: string; tier: string; count: number; mrrUsd: number; priceUsdMonthly: number }>;
  recentPayments: Array<{ id: string; date: string; plan: string; provider: string; currency: string; amount: number; status: string }>;
}

export default function AdminRevenuePage() {
  const [data, setData] = useState<RevenueData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/revenue")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load revenue analytics.");
        return json as RevenueData;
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

  if (!data) return <Skeleton className="h-80 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Revenue Analytics
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Computed strictly from live subscription records and webhook-verified payment history.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Estimated MRR (USD)", value: `$${data.summary.estimatedMrrUsd.toLocaleString()}`, icon: DollarSign },
          { label: "Estimated ARR (USD)", value: `$${data.summary.estimatedArrUsd.toLocaleString()}`, icon: TrendingUp },
          { label: "Active Paid Subs", value: String(data.summary.activePaid), icon: CreditCard },
          { label: "Verified Payments", value: `$${data.summary.recordedPaymentsUsd} / ₹${data.summary.recordedPaymentsInr}`, icon: DollarSign },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
                  <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-soft)] text-[var(--teal-ink)]">
                  <Icon className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>MRR Contribution by Plan Tier</CardTitle>
          <CardDescription>Based on active database subscriptions and configured plan pricing</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.planBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis dataKey="plan" stroke="var(--ink-muted)" fontSize={11} axisLine={false} tickLine={false} />
              <YAxis stroke="var(--ink-muted)" fontSize={11} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--line)",
                  color: "var(--ink)",
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="mrrUsd" fill="#0d9488" radius={[6, 6, 0, 0]} name="MRR (USD)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recorded Payment History</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentPayments.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No verified webhook payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--line)] text-[var(--ink-muted)] uppercase">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-3">Plan</th>
                    <th className="py-2 px-3">Provider</th>
                    <th className="py-2 px-3">Amount</th>
                    <th className="py-2 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {data.recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">{new Date(p.date).toLocaleDateString()}</td>
                      <td className="py-2.5 px-3 capitalize font-medium text-[var(--ink)]">{p.plan}</td>
                      <td className="py-2.5 px-3 capitalize text-[var(--ink-secondary)]">{p.provider}</td>
                      <td className="py-2.5 px-3 tabular-nums text-[var(--ink)]">{p.currency} {p.amount}</td>
                      <td className="py-2.5 pl-3"><Badge variant={p.status === "paid" ? "success" : "warning"}>{p.status}</Badge></td>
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
