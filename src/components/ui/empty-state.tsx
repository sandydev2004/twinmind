import * as React from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)]/60 px-6 py-12 text-center flex flex-col items-center justify-center gap-3">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--ink-muted)]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="space-y-1 max-w-sm">
        <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
