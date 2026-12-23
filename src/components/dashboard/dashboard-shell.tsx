"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Cpu,
  CreditCard,
  Globe,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plug,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth/client";
import type { AppNotification, UserRole } from "@/lib/types/database";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/playground", label: "AI Playground", icon: Sparkles },
      { href: "/dashboard/twins", label: "Digital Twins", icon: Cpu },
      { href: "/dashboard/agents", label: "AI Agents", icon: Bot },
    ],
  },
  {
    label: "Data & Channels",
    items: [
      { href: "/dashboard/websites", label: "Websites", icon: Globe },
      { href: "/dashboard/knowledge", label: "Knowledge Base", icon: BookOpen },
      { href: "/dashboard/chatbots", label: "Chatbots", icon: MessageSquare },
      { href: "/dashboard/conversations", label: "Conversations", icon: MessageSquare },
      { href: "/dashboard/leads", label: "Leads", icon: Users },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/automations", label: "Workflows", icon: Workflow },
      { href: "/dashboard/integrations", label: "Integrations", icon: Plug },
      { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Organization",
    items: [
      { href: "/dashboard/team", label: "Team", icon: UserPlus },
      { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
      { href: "/dashboard/support", label: "Help & Support", icon: HelpCircle },
    ],
  },
];

export function DashboardShell({
  userEmail,
  userName,
  role,
  children,
}: {
  userEmail: string;
  userName: string;
  role: UserRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setNotifications(json.notifications || []);
          setUnreadCount(Number(json.unreadCount || 0));
        }
      })
      .catch(() => {});
  }, [pathname]);

  async function markAllRead() {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    }
  }

  async function handleLogout() {
    try {
      await authClient.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const initials = (userName || userEmail || "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navContent = (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--line)]">
        <BrandLogo href="/dashboard" />
        <button
          type="button"
          className="lg:hidden rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main Navigation">
        {NAV_GROUPS.map((group) => (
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
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150",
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

        {(role === "admin" || role === "super_admin") && (
          <div className="pt-3 border-t border-[var(--line)]">
            <Link
              href="/admin"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--warning)] bg-[var(--warning-soft)] border border-[var(--warning)]/20 hover:opacity-90 transition-opacity"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>{role === "super_admin" ? "Super Admin Console" : "Admin Console"}</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-[var(--line)] p-4 space-y-3 bg-[var(--surface-subtle)]/40">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-semibold border border-[var(--accent)]/20">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--ink)]">{userName}</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">{userEmail}</p>
          </div>
          <Badge variant={role === "admin" || role === "super_admin" ? "warning" : "secondary"}>
            {role === "super_admin" ? "super admin" : role}
          </Badge>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start"
          onClick={handleLogout}
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)] sticky top-0 h-screen">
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
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              className="lg:hidden rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo href="/dashboard" />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full bg-[var(--teal)]" />
              <span className="font-medium text-[var(--ink-secondary)]">TwinMind AI</span>
              <span>/</span>
              <span>Enterprise Workforce Console</span>
            </div>
          </div>

          <div className="relative flex items-center gap-1.5">
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4 text-[var(--ink-secondary)]" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[var(--teal)] ring-2 ring-[var(--surface)]" />
              )}
            </Button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-pop)] p-3 z-50 space-y-2 animate-fade-up">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-semibold text-[var(--ink)]">Notifications</p>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
                    You&apos;re all caught up.
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-1.5">
                    {notifications.slice(0, 10).map((n) => (
                      <Link
                        key={n.id}
                        href={n.link_url || "/dashboard"}
                        onClick={() => setNotifOpen(false)}
                        className={cn(
                          "block rounded-lg p-2.5 text-xs transition-colors border",
                          n.is_read
                            ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                            : "border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--ink)]"
                        )}
                      >
                        <p className="font-semibold">{n.title}</p>
                        {n.body && (
                          <p className="text-[var(--ink-muted)] mt-0.5 line-clamp-2">{n.body}</p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>
    </div>
  );
}
