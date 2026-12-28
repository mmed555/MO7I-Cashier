"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { normalizeArabicSearchText } from "@/lib/pos-helpers";

export interface PosSearchableOption {
  value: string;
  label: string;
  meta?: string;
}

interface PosSearchableSelectProps {
  value: string;
  defaultValue: string;
  defaultLabel: string;
  options: PosSearchableOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  dataTour?: string;
  className?: string;
}

export function PosSearchableSelect({
  value,
  defaultValue,
  defaultLabel,
  options,
  onChange,
  ariaLabel,
  searchPlaceholder = "ابحث...",
  emptyLabel = "لا توجد نتائج مطابقة",
  dataTour,
  className = "",
}: PosSearchableSelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeArabicSearchText(query);
    if (!normalizedQuery) return options;
    return options.filter((opt) => {
      const normalizedLabel = normalizeArabicSearchText(opt.label);
      const normalizedMeta = opt.meta ? normalizeArabicSearchText(opt.meta) : "";
      return normalizedLabel.includes(normalizedQuery) || normalizedMeta.includes(normalizedQuery);
    });
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );
  const isFiltered = Boolean(selectedOption && value !== defaultValue);
  const displayLabel = selectedOption ? selectedOption.label : defaultLabel;

  const selectableList = useMemo<PosSearchableOption[]>(() => {
    const base: PosSearchableOption = { value: defaultValue, label: defaultLabel };
    if (!query.trim()) {
      return [base, ...filteredOptions];
    }
    return filteredOptions;
  }, [defaultLabel, defaultValue, filteredOptions, query]);

  const clampedActiveIndex =
    selectableList.length === 0 ? 0 : Math.min(activeIndex, selectableList.length - 1);

  const selectOption = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      ref={rootRef}
      data-tour={dataTour}
      className={`relative min-w-[9rem] flex-1 ${className}`}
    >
      <div
        className={`flex items-center min-h-[36px] rounded-[8px] border transition-colors ${
          isFiltered
            ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 border-[#0F4C3A]/50 dark:border-[#22C55E]/50 text-[#0F4C3A] dark:text-emerald-200"
            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        }`}
      >
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setOpen((prev) => !prev);
            setQuery("");
            setActiveIndex(0);
          }}
          className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1 flex items-center justify-between gap-1.5 text-[11px] font-bold text-start cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] rounded-[8px]"
        >
          <span className="truncate">{displayLabel}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {isFiltered && (
          <button
            type="button"
            aria-label={`مسح تصفية ${ariaLabel}`}
            title="إلغاء التصفية"
            onClick={(e) => {
              e.stopPropagation();
              selectOption(defaultValue);
            }}
            className="p-1.5 me-0.5 text-[#0F4C3A]/75 dark:text-emerald-300/80 hover:text-rose-600 dark:hover:text-rose-400 rounded-[6px] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-[210px] rounded-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden">
          <div className="relative border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  setOpen(false);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIndex((prev) =>
                    selectableList.length === 0 ? 0 : (prev + 1) % selectableList.length,
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIndex((prev) =>
                    selectableList.length === 0
                      ? 0
                      : (prev - 1 + selectableList.length) % selectableList.length,
                  );
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const chosen = selectableList[clampedActiveIndex];
                  if (chosen) selectOption(chosen.value);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full min-h-[38px] bg-transparent ps-8 pe-7 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden"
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
                className="absolute end-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto py-1">
            {selectableList.length === 0 ? (
              <li className="px-3 py-4 text-center text-[11px] font-bold text-slate-400">
                {emptyLabel}
              </li>
            ) : (
              selectableList.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === clampedActiveIndex;
                return (
                  <li key={opt.value || "__default__"}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectOption(opt.value)}
                      className={`w-full min-h-[36px] px-3 py-1.5 flex items-center justify-between gap-2 text-start text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-emerald-200"
                          : isHighlighted
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.meta && (
                          <span className="text-[10px] font-medium text-slate-400">{opt.meta}</span>
                        )}
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-[#4ADE80]" />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
