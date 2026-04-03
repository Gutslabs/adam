import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-12 items-center justify-center rounded-xl border px-5 py-3 font-[family-name:var(--font-mono)] text-[13px] uppercase tracking-[0.08em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[color:var(--text-display)] text-[color:var(--black)] hover:bg-[color:#d9d9d9]",
        secondary:
          "border-[color:var(--border-visible)] bg-transparent text-[color:var(--text-primary)] hover:border-[color:var(--text-primary)] hover:text-[color:var(--text-display)]",
        ghost:
          "border-transparent bg-transparent px-0 py-0 text-[color:var(--text-secondary)] hover:text-[color:var(--text-display)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, ...props }, ref) => (
    <button
      className={cn(buttonVariants({ variant }), className)}
      ref={ref}
      {...props}
    />
  ),
);

Button.displayName = "Button";
