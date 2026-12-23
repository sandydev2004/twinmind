"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  CreditCard,
  FileText,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { href: "/admin/abuse", label: "Abuse Reports", icon: ShieldAlert },
  { href: "/admin/logs", label: "System Logs", icon: FileText },
];

export function AdminShell({
  adminEmail,
  children,
}: {
  adminEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#050a18] text-slate-100 flex">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#070d1e] sticky top-0 h-screen">
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
          <BrandLogo href="/admin" />
          <Badge variant="warning">Admin</Badge>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-amber-500/15 text-amber-200 border border-amber-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-white border border-transparent"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4 space-y-3">
          <p className="truncate text-xs text-slate-400">{adminEmail}</p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-xs text-sky-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to User Dashboard
          </Link>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <div className="md:hidden border-b border-slate-800 bg-[#070d1e] px-4 py-3 flex items-center justify-between gap-2 overflow-x-auto">
          <BrandLogo href="/admin" showText={false} />
          <div className="flex items-center gap-2">
            {ADMIN_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800/80 text-slate-200 whitespace-nowrap"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
        <main className="px-4 py-6 sm:px-6 lg:px-8 max-w-7xl mx-auto">{children}</main>
      </div>
    </div>
  );
}
