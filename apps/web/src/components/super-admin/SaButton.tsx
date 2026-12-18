"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary:
    "bg-[var(--mq-pine,#0F4C3A)] text-white hover:bg-[var(--mq-pine,#0F4C3A)]/90 border border-[var(--mq-pine,#0F4C3A)]",
  secondary:
    "bg-white text-[var(--mq-pine,#0F4C3A)] border border-[var(--mq-pine,#0F4C3A)]/20 hover:bg-[var(--mq-canvas,#F8FAFC)]",
  ghost:
    "bg-transparent text-[var(--mq-text-muted,#4B5563)] border border-transparent hover:bg-[var(--mq-pine,#0F4C3A)]/8 hover:text-[var(--mq-pine,#0F4C3A)]",
  danger:
    "bg-white text-red-700 border border-red-200 hover:bg-red-600 hover:text-white hover:border-red-600",
};

export function SaButton({
  variant = "primary",
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
}) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3.5 py-2 rounded-[var(--mq-radius,8px)] text-xs font-bold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)] ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
