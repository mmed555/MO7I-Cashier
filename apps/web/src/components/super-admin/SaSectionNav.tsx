"use client";

import type { ComponentType } from "react";

export type SaSectionNavItem = {
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
};

export function SaSectionNav({
  items,
  activeId,
  onChange,
}: {
  items: SaSectionNavItem[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <nav
      className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0 md:w-44 shrink-0"
      aria-label="أقسام الصفحة"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-[var(--mq-radius,8px)] text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)] ${
              active
                ? "bg-[var(--mq-pine,#0F4C3A)] text-white"
                : "text-[var(--mq-text-muted,#4B5563)] hover:bg-[var(--mq-pine,#0F4C3A)]/8 hover:text-[var(--mq-pine,#0F4C3A)]"
            }`}
          >
            {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" /> : null}
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
