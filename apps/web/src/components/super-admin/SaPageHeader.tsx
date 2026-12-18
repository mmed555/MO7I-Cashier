"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function SaPageHeader({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between mb-5">
      <div className="min-w-0">
        <h2 className="text-xl md:text-2xl font-black text-[var(--mq-text,#1F2937)] flex items-center gap-2.5">
          {Icon ? (
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)]/10 text-[var(--mq-pine,#0F4C3A)] shrink-0">
              <Icon className="w-4.5 h-4.5" />
            </span>
          ) : null}
          <span className="leading-tight">{title}</span>
        </h2>
        {description ? (
          <p className="text-[var(--mq-text-muted,#4B5563)] text-sm mt-1.5 max-w-2xl leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}
