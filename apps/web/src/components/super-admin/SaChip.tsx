"use client";

import type { ReactNode } from "react";

const tones = {
  pine: "bg-[var(--mq-pine,#0F4C3A)]/10 text-[var(--mq-pine,#0F4C3A)] border-[var(--mq-pine,#0F4C3A)]/20",
  emerald:
    "bg-[var(--mq-emerald,#22C55E)]/15 text-[var(--mq-pine,#0F4C3A)] border-[var(--mq-emerald,#22C55E)]/30",
  gold: "bg-[var(--mq-gold,#F6C667)]/25 text-[var(--mq-text,#1F2937)] border-[var(--mq-gold,#F6C667)]/50",
  muted: "bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text-muted,#4B5563)] border-[var(--mq-pine,#0F4C3A)]/15",
  danger: "bg-red-50 text-red-700 border-red-200",
  solidPine: "bg-[var(--mq-pine,#0F4C3A)] text-white border-[var(--mq-pine,#0F4C3A)]",
  solidDanger: "bg-red-600 text-white border-red-600",
} as const;

export function SaChip({
  children,
  tone = "muted",
  className = "",
}: {
  children: ReactNode;
  tone?: keyof typeof tones;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--mq-radius,8px)] border text-[10px] font-bold whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
