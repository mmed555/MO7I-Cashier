"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { normalizeArabicSearchText } from "@/lib/pos-helpers";

const ARABIC_DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

function normalizeSearchQuery(value: string): string {
  const digitsNormalized = value.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGIT_MAP[ch] ?? ch);
  return normalizeArabicSearchText(digitsNormalized);
}

export interface SearchableSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  meta?: string;
  metaTone?: "default" | "primary" | "danger";
  searchText?: string;
}

interface SearchableSelectProps {
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  noResultsLabel?: string;
  ariaLabel: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
}

export function SearchableSelect({
  value,
  options,
  onChange,
  placeholder = "-- اختر --",
  searchPlaceholder = "ابحث بالاسم أو الكود أو الهاتف...",
  emptyLabel = "لا توجد خيارات متاحة",
  noResultsLabel = "لا توجد نتائج مطابقة للبحث",
  ariaLabel,
  disabled = false,
  clearable = false,
  className = "",
  buttonClassName = "",
  dropdownClassName = "",
}: SearchableSelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchQuery(query);
    if (!normalizedQuery) return options;
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const haystack = normalizeSearchQuery(
        [opt.label, opt.subtitle, opt.meta, opt.searchText].filter(Boolean).join(" ")
      );
      return tokens.every((token) => haystack.includes(token));
    });
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const clampedActiveIndex =
    filteredOptions.length === 0 ? 0 : Math.min(activeIndex, filteredOptions.length - 1);

  useEffect(() => {
    if (!open) return;
    const activeEl = optionRefs.current[clampedActiveIndex];
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, clampedActiveIndex]);

  const selectOption = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery("");
        const currentIdx = options.findIndex((o) => o.value === value);
        setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      }
      return next;
    });
  };

  const getMetaClassName = (tone: SearchableSelectOption["metaTone"]) => {
    if (tone === "danger") {
      return "text-rose-600 dark:text-rose-400";
    }
    if (tone === "primary") {
      return "text-primary dark:text-emerald-400";
    }
    return "text-text-muted dark:text-slate-400";
  };

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <div
        className={`flex items-center w-full h-10 rounded-xl border transition-colors ${
          open
            ? "bg-white dark:bg-slate-900 border-primary ring-2 ring-primary/15"
            : "bg-slate-50 dark:bg-slate-800 border-border dark:border-slate-700 hover:border-primary/50"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""} ${buttonClassName}`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={handleToggle}
          className="flex-1 min-w-0 h-full px-3 flex items-center justify-between gap-2 text-xs font-medium text-start text-foreground dark:text-slate-100 rounded-xl cursor-pointer disabled:cursor-not-allowed focus:outline-none"
        >
          <span className={`truncate ${selectedOption ? "font-bold" : "text-text-muted dark:text-slate-400"}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-text-muted dark:text-slate-400 transition-transform ${
              open ? "rotate-180 text-primary dark:text-emerald-400" : ""
            }`}
          />
        </button>

        {clearable && selectedOption && !disabled && (
          <button
            type="button"
            aria-label={`مسح اختيار ${ariaLabel}`}
            onClick={(e) => {
              e.stopPropagation();
              selectOption("");
            }}
            className="p-1.5 me-1 text-text-muted hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className={`absolute start-0 end-0 top-full mt-1.5 z-50 min-w-[240px] rounded-xl border border-border dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden ${dropdownClassName}`}
        >
          <div className="relative border-b border-border dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70">
            <Search className="w-4 h-4 text-text-muted dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIndex((prev) =>
                    filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIndex((prev) =>
                    filteredOptions.length === 0
                      ? 0
                      : (prev - 1 + filteredOptions.length) % filteredOptions.length
                  );
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const chosen = filteredOptions[clampedActiveIndex];
                  if (chosen) selectOption(chosen.value);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full h-10 bg-transparent ps-9 pe-8 text-xs font-bold text-foreground dark:text-slate-100 placeholder:text-text-muted dark:placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="مسح نص البحث"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
                className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-foreground dark:text-slate-400 dark:hover:text-slate-100 rounded-md cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto divide-y divide-border/50 dark:divide-slate-800/70">
            {options.length === 0 ? (
              <li className="px-3.5 py-5 text-center text-xs font-medium text-text-muted dark:text-slate-400">
                {emptyLabel}
              </li>
            ) : filteredOptions.length === 0 ? (
              <li className="px-3.5 py-5 text-center text-xs font-medium text-text-muted dark:text-slate-400">
                {noResultsLabel}
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === clampedActiveIndex;
                return (
                  <li key={opt.value}>
                    <button
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectOption(opt.value)}
                      className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between gap-2.5 text-start text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary/10 dark:bg-emerald-900/40 text-primary dark:text-emerald-200"
                          : isHighlighted
                            ? "bg-slate-100 dark:bg-slate-800 text-foreground dark:text-white"
                            : "text-foreground dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{opt.label}</div>
                        {opt.subtitle && (
                          <div className="text-[11px] font-medium text-text-muted dark:text-slate-400 truncate mt-0.5">
                            {opt.subtitle}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.meta && (
                          <span
                            dir="ltr"
                            className={`text-[11px] font-bold tabular-nums whitespace-nowrap ${getMetaClassName(opt.metaTone)}`}
                          >
                            {opt.meta}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-4 h-4 text-primary dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {options.length > 0 && (
            <div className="px-3 py-1.5 border-t border-border dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[10px] font-medium text-text-muted dark:text-slate-400 flex items-center justify-between">
              <span>
                {filteredOptions.length === options.length
                  ? `${options.length} خيار`
                  : `${filteredOptions.length} من ${options.length}`}
              </span>
              <span>↑↓ للتنقل • Enter للاختيار</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
