import Link from "next/link";
import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ShieldCheck, Sparkles, Workflow } from "lucide-react";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--canvas)] grid lg:grid-cols-12">
      {/* Left Editorial Column */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between border-r border-[var(--line)] bg-[var(--surface-subtle)]/70 bg-editorial-grid p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <ThemeToggle />
        </div>

        <div className="space-y-8 max-w-md animate-fade-up">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--teal)]/25 bg-[var(--teal-soft)] px-3 py-1 text-xs font-medium text-[var(--teal-ink)]">
              Enterprise AI Workforce
            </span>
            <h2 className="text-3xl xl:text-[34px] font-bold text-[var(--ink)] leading-[1.15] tracking-tight">
              Your Business. Your AI Workforce. One Calm Platform.
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Deploy grounded Digital Twins, coordinate specialized AI agents, capture consent-first leads, and automate daily operations on Neon PostgreSQL.
            </p>
          </div>

          <div className="space-y-4 pt-2 border-t border-[var(--line)]">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[var(--accent)]">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">Strict Tenant Isolation</p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Powered by Neon Managed Better Auth and organization-scoped queries.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[var(--teal-ink)]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">Grounded Knowledge &amp; Citations</p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  pgvector HNSW retrieval ensures answers stay faithful to your business data.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[var(--accent)]">
                <Workflow className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">Human-Approved Automations</p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Agents pause for approval before any sensitive external action executes.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
          <span>&copy; {new Date().getFullYear()} TwinMind AI</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[var(--ink)] transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[var(--ink)] transition-colors">
              Terms
            </Link>
          </div>
        </div>
      </aside>

      {/* Right Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="lg:hidden flex items-center justify-between mb-8 max-w-md w-full mx-auto">
          <BrandLogo />
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-md animate-fade-up">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8 shadow-[var(--shadow-card)]">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
