"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface FeedbackTabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface FeedbackTabsProps<T extends string> {
  tabs: FeedbackTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}

export function FeedbackTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: FeedbackTabsProps<T>) {
  const buttonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      // RTL: ArrowLeft moves forward visually
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      onChange(tabs[nextIndex].value);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-[8px] border border-slate-200 bg-white p-1 hide-scrollbar sm:inline-flex sm:w-auto dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]",
        className,
      )}
    >
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`feedback-tab-${tab.value}`}
            aria-selected={selected}
            aria-controls={`feedback-panel-${tab.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 flex-1 items-center justify-center gap-1.5 rounded-[6px] px-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[2px] sm:flex-initial sm:gap-2 sm:px-4 sm:text-sm whitespace-nowrap cursor-pointer",
              selected
                ? "bg-[var(--mq-pine)] text-white dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)]"
                : "text-[var(--mq-text-muted)] hover:bg-[var(--mq-canvas)] hover:text-[var(--mq-text)] dark:text-[var(--mq-steel)] dark:hover:bg-[var(--mq-elevated)] dark:hover:text-[var(--mq-canvas)]",
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                dir="ltr"
                className={cn(
                  "inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 font-inter text-xs tabular-nums",
                  selected
                    ? "bg-white/20 text-white dark:bg-[var(--mq-obsidian)]/15 dark:text-[var(--mq-obsidian)]"
                    : "bg-slate-100 text-[var(--mq-text-muted)] dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]",
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
