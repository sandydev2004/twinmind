"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Bot,
  Building2,
  Cpu,
  CreditCard,
  DollarSign,
  FileText,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { authClient } from "@/lib/auth/client";
import type { UserRole } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const ADMIN_GROUPS = [
  {
    label: "Executive",
    items: [
      { href: "/admin", label: "Platform Overview", icon: LayoutDashboard, exact: true },
      { href: "/admin/revenue", label: "Revenue Analytics", icon: DollarSign },
    ],
  },
  {
    label: "Tenants",
    items: [
      { href: "/admin/users", label: "User Management", icon: Users },
      { href: "/admin/organizations", label: "Organizations", icon: Building2 },
      { href: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
    ],
  },
  {
    label: "AI & Operations",
    items: [
      { href: "/admin/ai-usage", label: "AI Usage Monitoring", icon: Activity },
      { href: "/admin/gemini", label: "Gemini API Monitoring", icon: Cpu },
      { href: "/admin/chatbots", label: "Chatbot Management", icon: MessageSquare },
      { href: "/admin/agents", label: "AI Agent Monitoring", icon: Bot },
      { href: "/admin/workflows", label: "Workflow Monitoring", icon: Workflow },
      { href: "/admin/storage", label: "Storage Management", icon: HardDrive },
    ],
  },
  {
    label: "Governance",
    items: [
      { href: "/admin/admins", label: "Admin Access", icon: UserCog },
      { href: "/admin/security", label: "Security Center", icon: ShieldCheck },
      { href: "/admin/abuse", label: "Abuse Reports", icon: ShieldAlert },
      { href: "/admin/logs", label: "Audit Logs", icon: FileText },
      { href: "/admin/settings", label: "Platform Settings", icon: Settings },
    ],
  },
];

export function AdminShell({
  adminEmail,
  adminRole = "admin",
  children,
}: {
  adminEmail: string;
  adminRole?: UserRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const roleLabel = adminRole === "super_admin" ? "Super Admin" : "Administrator";

  async function handleLogout() {
    try {
      await authClient.signOut();
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  const navContent = (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--line)]">
        <BrandLogo href="/admin" />
        <button
          type="button"
          className="lg:hidden rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close admin sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-2.5 border-b border-[var(--line)] bg-[var(--warning-soft)]/70 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--warning)]">
          <ShieldCheck className="h-3.5 w-3.5" /> {roleLabel} Console
        </span>
        <Badge variant="warning" className="text-[10px]">
          {adminRole === "super_admin" ? "SUPER" : "ADMIN"}
        </Badge>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Super Admin Navigation">
        {ADMIN_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {group.label}
            </p>
            {group.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--line)] p-4 space-y-2.5 bg-[var(--surface-subtle)]/40">
        <p className="truncate text-xs font-medium text-[var(--ink)]">{adminEmail}</p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="flex-1 justify-start" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-3.5 w-3.5" /> User View
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4 text-[var(--ink-secondary)]" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-68 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)] sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--surface)] border-r border-[var(--line)] h-full shadow-[var(--shadow-pop)]">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--line)] bg-[var(--surface)]/85 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full bg-[var(--warning)]" />
              <span className="font-semibold text-[var(--ink)]">{roleLabel} Console</span>
              <span>/</span>
              <span>Server-Authorized Control Plane</span>
            </div>
            <div className="lg:hidden">
              <Badge variant="warning">{roleLabel}</Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>
    </div>
  );
}
