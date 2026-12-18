"use client";

import type { ComponentType, ReactNode } from "react";

export function SaPanel({
  children,
  className = "",
  flush = false,
}: {
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <div
      className={`bg-white border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] ${
        flush ? "overflow-hidden" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function SaPanelHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="px-4 py-3 border-b border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="text-sm font-extrabold text-[var(--mq-text,#1F2937)]">{title}</h3>
        {description ? (
          <p className="text-[11px] text-[var(--mq-text-muted,#4B5563)] mt-0.5">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function SaSection({
  title,
  icon: Icon,
  children,
  className = "",
}: {
  title: string;
  icon?: ComponentType<{ className?: string }>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`space-y-3 ${className}`}>
      <h4 className="text-xs font-extrabold text-[var(--mq-pine,#0F4C3A)] flex items-center gap-1.5 border-b border-[var(--mq-pine,#0F4C3A)]/10 pb-2">
        {Icon ? <Icon className="w-3.5 h-3.5" /> : null}
        <span>{title}</span>
      </h4>
      {children}
    </section>
  );
}
