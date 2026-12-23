import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default:
          "border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent-ink)]",
        teal:
          "border-[var(--teal)]/25 bg-[var(--teal-soft)] text-[var(--teal-ink)]",
        secondary:
          "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]",
        success:
          "border-[var(--success)]/25 bg-[var(--success-soft)] text-[var(--success)]",
        warning:
          "border-[var(--warning)]/25 bg-[var(--warning-soft)] text-[var(--warning)]",
        destructive:
          "border-[var(--danger)]/25 bg-[var(--danger-soft)] text-[var(--danger)]",
        outline:
          "border-[var(--line-strong)] bg-transparent text-[var(--ink-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
