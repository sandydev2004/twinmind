import { BrandLogo } from "@/components/brand/logo";
import { ShieldCheck, Sparkles, Globe } from "lucide-react";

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
    <div className="min-h-screen bg-[#050a18] bg-grid-pattern grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between border-r border-slate-800/80 bg-[#070e20]/90 p-12 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl"
        />
        <div className="relative z-10">
          <BrandLogo />
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h2 className="text-3xl font-bold text-white leading-tight">
            Every website deserves its own intelligent AI brain.
          </h2>
          <p className="text-slate-300 leading-relaxed">
            Verify your domain, build a grounded pgvector knowledge base, and deploy a bilingual AI assistant in minutes.
          </p>
          <div className="space-y-3 pt-2 text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-sky-400">
                <ShieldCheck className="h-4 w-4" />
              </span>
              Tenant-isolated via Neon PostgreSQL &amp; Better Auth
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-sky-400">
                <Globe className="h-4 w-4" />
              </span>
              SSRF-protected crawler honoring robots.txt
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-sky-400">
                <Sparkles className="h-4 w-4" />
              </span>
              Grounded Gemini RAG with source citations
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          &copy; {new Date().getFullYear()} TwinMind AI
        </p>
      </div>

      <div className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="lg:hidden mb-8">
            <BrandLogo />
          </div>
          <div className="glass-card rounded-2xl p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-white tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-slate-400">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
