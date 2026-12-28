"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, User, UserPlus, X } from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type { PosCustomer } from "@/lib/pos-helpers";

interface PosCustomerPickerProps {
  customerId: number | null;
  customerName: string;
  customersList: PosCustomer[];
  onSelectCustomer: (customerId: number | null, customerName: string, customer?: PosCustomer | null) => void;
  onQuickAddCustomer?: (initialQuery?: string) => void;
  placeholder?: string;
}

function parseCustomerList(payload: unknown): PosCustomer[] {
  if (Array.isArray(payload)) return payload as PosCustomer[];
  if (payload && typeof payload === "object" && "data" in payload) {
    const nested = (payload as { data?: unknown }).data;
    if (Array.isArray(nested)) return nested as PosCustomer[];
  }
  return [];
}

export function PosCustomerPicker({
  customerId,
  customerName,
  customersList,
  onSelectCustomer,
  onQuickAddCustomer,
  placeholder = "ابحث بالاسم أو الهاتف أو الكود",
}: PosCustomerPickerProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [remoteResults, setRemoteResults] = useState<PosCustomer[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (!open || term.length < 1) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `${API_BASE}/customers?light=1&per_page=20&search=${encodeURIComponent(term)}`,
          { headers: getAuthHeaders(), signal: controller.signal },
        );
        const json = await res.json();
        setRemoteResults(parseCustomerList(json?.data));
      } catch (error) {
        if ((error as { name?: string }).name !== "AbortError") {
          setRemoteResults([]);
        }
      } finally {
        setIsSearching(false);
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const localMatches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customersList.slice(0, 20);
    return customersList.filter((customer) => {
      return (
        customer.name.toLowerCase().includes(term) ||
        Boolean(customer.phone_1?.includes(term)) ||
        Boolean(customer.code?.toLowerCase().includes(term))
      );
    });
  }, [customersList, query]);

  const hasActiveQuery = query.trim().length > 0;
  const results = hasActiveQuery ? (remoteResults ?? localMatches) : localMatches;
  const selectedLabel = customerId ? customerName : "عميل نقدي يومي";

  return (
    <div ref={rootRef} className="relative">
      <div className="flex items-center gap-1.5">
        <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setOpen((prev) => !prev);
            setQuery("");
          }}
          className="flex-1 min-w-0 min-h-[42px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] text-xs font-bold text-slate-800 dark:text-slate-100 py-1 px-2.5 text-start truncate focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] cursor-pointer"
        >
          {selectedLabel}
        </button>
        {customerId && (
          <button
            type="button"
            aria-label="إرجاع العميل النقدي"
            title="إرجاع العميل النقدي اليومي"
            onClick={() => onSelectCustomer(null, "عميل نقدي", null)}
            className="min-h-[42px] min-w-[38px] rounded-[8px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 mx-auto" />
          </button>
        )}
        {onQuickAddCustomer && (
          <button
            type="button"
            aria-label="إضافة عميل جديد"
            title="إضافة عميل جديد بسرعة"
            onClick={() => {
              setOpen(false);
              onQuickAddCustomer("");
            }}
            className="min-h-[42px] px-2.5 rounded-[8px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 hover:bg-[#DCFCE7] dark:hover:bg-[#0F4C3A]/60 border border-[#BBF7D0] dark:border-[#22C55E]/40 text-[#0F4C3A] dark:text-emerald-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">عميل جديد</span>
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-[8px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden">
          <div className="relative border-b border-slate-200 dark:border-slate-700">
            <Search className="w-4 h-4 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (!next.trim()) {
                  setRemoteResults(null);
                  setIsSearching(false);
                }
              }}
              placeholder={placeholder}
              className="w-full min-h-[42px] bg-transparent ps-8 pe-3 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden"
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-56 overflow-y-auto py-1">
            <li>
              <button
                type="button"
                role="option"
                aria-selected={!customerId}
                onClick={() => {
                  onSelectCustomer(null, "عميل نقدي", null);
                  setOpen(false);
                }}
                className="w-full min-h-[38px] px-3 text-start text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                عميل نقدي يومي
              </button>
            </li>
            {results.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={customerId === customer.id}
                  onClick={() => {
                    onSelectCustomer(customer.id, customer.name, customer);
                    setOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 py-1.5 text-start text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 cursor-pointer"
                >
                  <span className="block truncate">{customer.name}</span>
                  <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {customer.phone_1 || customer.code || "بدون هاتف"} • {customer.loyalty_points || 0} نقطة
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && (
              <li className="px-3 py-2.5 text-[11px] font-bold text-slate-500">
                {hasActiveQuery && isSearching ? "جاري البحث..." : "لا يوجد عميل مطابق"}
              </li>
            )}
          </ul>
          {onQuickAddCustomer && (
            <div className="border-t border-slate-200 dark:border-slate-800 p-1.5 bg-slate-50/70 dark:bg-slate-800/50">
              <button
                type="button"
                onClick={() => {
                  const seed = query.trim();
                  setOpen(false);
                  onQuickAddCustomer(seed);
                }}
                className="w-full min-h-[36px] px-3 rounded-[6px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  {query.trim() ? `إضافة "${query.trim()}" كعميل جديد` : "إضافة عميل جديد سريع"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
