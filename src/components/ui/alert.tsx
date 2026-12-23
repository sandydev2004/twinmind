import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3 leading-relaxed",
  {
    variants: {
      variant: {
        default: "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]",
        info: "border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent-ink)]",
        success: "border-[var(--success)]/25 bg-[var(--success-soft)] text-[var(--success)]",
        warning: "border-[var(--warning)]/25 bg-[var(--warning-soft)] text-[var(--warning)]",
        destructive: "border-[var(--danger)]/25 bg-[var(--danger-soft)] text-[var(--danger)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
));
Alert.displayName = "Alert";

export { Alert };
