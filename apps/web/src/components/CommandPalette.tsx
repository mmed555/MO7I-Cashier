"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import {
  Search,
  ShoppingCart,
  PackagePlus,
  Clock,
  UserPlus,
  ReceiptText,
  Package,
  Users,
  CornerDownLeft,
  ArrowUpDown,
  X,
  Loader2,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { canAccessAdminPath, type AccessContext } from "@/lib/access-policy";
import {
  filterAdminSectionsByRole,
  normalizeSearchText,
  type NavIcon,
} from "@/lib/sidebar-nav";

export const OPEN_COMMAND_PALETTE_EVENT = "casher:open-command-palette";

interface PaletteEntry {
  id: string;
  group: "actions" | "navigation" | "products" | "customers";
  title: string;
  subtitle?: string;
  href: string;
  icon: NavIcon;
  badge?: string;
  searchKeywords?: string;
}

interface SearchProductRow {
  id: number | string;
  name?: string;
  barcode?: string | null;
  sku?: string | null;
  price?: number | string | null;
  selling_price?: number | string | null;
}

interface SearchCustomerRow {
  id: number | string;
  name?: string;
  phone?: string | null;
  current_balance?: number | string | null;
}

const GROUP_LABELS: Record<PaletteEntry["group"], string> = {
  actions: "إجراءات سريعة",
  products: "الأصناف والمنتجات",
  customers: "العملاء",
  navigation: "التنقل في النظام",
};

const QUICK_ACTIONS: Array<{
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: NavIcon;
  badge?: string;
  keywords: string;
}> = [
  {
    id: "action-pos",
    title: "فاتورة بيع جديدة (الكاشير)",
    subtitle: "فتح شاشة نقطة البيع السريعة",
    href: "/admin/pos",
    icon: ShoppingCart,
    badge: "F1",
    keywords: "pos كاشير بيع فاتورة جديدة مبيعات",
  },
  {
    id: "action-new-product",
    title: "إضافة صنف جديد",
    subtitle: "تسجيل منتج جديد في الكتالوج والمخزون",
    href: "/admin/products/new",
    icon: PackagePlus,
    keywords: "اضافة صنف منتج جديد باركود مخزون",
  },
  {
    id: "action-shift",
    title: "فتح / إغلاق الوردية",
    subtitle: "إدارة وردية الكاشير وتسوية العهدة",
    href: "/admin/treasury/shift-closing",
    icon: Clock,
    keywords: "وردية فتح اغلاق تسوية خزينة عهدة",
  },
  {
    id: "action-new-customer",
    title: "إضافة عميل جديد",
    subtitle: "فتح ملف عميل جديد وتحديد حد الائتمان",
    href: "/admin/customers/new",
    icon: UserPlus,
    keywords: "اضافة عميل زبون جديد حساب",
  },
  {
    id: "action-new-purchase",
    title: "تسجيل فاتورة شراء جديدة",
    subtitle: "توريد أصناف جديدة من مورد",
    href: "/admin/purchases/invoices/new",
    icon: ReceiptText,
    keywords: "فاتورة شراء مشتريات مورد توريد",
  },
];

function extractList<T>(payload: unknown): T[] {
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.data)) return obj.data as T[];
  if (obj.data && typeof obj.data === "object") {
    const inner = obj.data as Record<string, unknown>;
    if (Array.isArray(inner.data)) return inner.data as T[];
  }
  return [];
}

export function CommandPalette({ accessCtx }: { accessCtx: AccessContext }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [products, setProducts] = useState<SearchProductRow[]>([]);
  const [customers, setCustomers] = useState<SearchCustomerRow[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const canSearchProducts = canAccessAdminPath("/admin/products", accessCtx);
  const canSearchCustomers = canAccessAdminPath("/admin/customers", accessCtx);

  useEffect(() => {
    const openPalette = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, openPalette);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, openPalette);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setProducts([]);
      setCustomers([]);
      setActiveIndex(0);
    }
  }, []);

  // Debounced live search across products & customers
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const headers = getAuthHeaders();
      const encoded = encodeURIComponent(trimmed);

      const tasks: Promise<void>[] = [];
      if (canSearchProducts) {
        tasks.push(
          fetch(`${API_BASE}/products?search=${encoded}&per_page=5`, {
            headers,
            signal: controller.signal,
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (!controller.signal.aborted) {
                setProducts(extractList<SearchProductRow>(json).slice(0, 5));
              }
            })
            .catch(() => {
              if (!controller.signal.aborted) setProducts([]);
            }),
        );
      }

      if (canSearchCustomers) {
        tasks.push(
          fetch(`${API_BASE}/customers?search=${encoded}&per_page=5`, {
            headers,
            signal: controller.signal,
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (!controller.signal.aborted) {
                setCustomers(extractList<SearchCustomerRow>(json).slice(0, 5));
              }
            })
            .catch(() => {
              if (!controller.signal.aborted) setCustomers([]);
            }),
        );
      }

      await Promise.all(tasks);
      if (!controller.signal.aborted) setSearching(false);
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, canSearchProducts, canSearchCustomers]);

  const roleSections = useMemo(() => filterAdminSectionsByRole(accessCtx), [accessCtx]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const normalizedQuery = normalizeSearchText(query.trim());
    const matches = (haystack: string) =>
      !normalizedQuery || normalizeSearchText(haystack).includes(normalizedQuery);

    const actionEntries: PaletteEntry[] = QUICK_ACTIONS.filter((a) =>
      canAccessAdminPath(a.href, accessCtx),
    )
      .filter((a) => matches(`${a.title} ${a.subtitle} ${a.keywords}`))
      .map((a) => ({
        id: a.id,
        group: "actions",
        title: a.title,
        subtitle: a.subtitle,
        href: a.href,
        icon: a.icon,
        badge: a.badge,
      }));

    const productEntries: PaletteEntry[] = products
      .filter((p) => p.name)
      .map((p) => {
        const metaParts = [
          p.barcode ? `باركود: ${p.barcode}` : null,
          p.sku ? `SKU: ${p.sku}` : null,
        ].filter(Boolean);
        return {
          id: `product-${p.id}`,
          group: "products",
          title: String(p.name),
          subtitle: metaParts.length > 0 ? metaParts.join(" · ") : "عرض وتعديل الصنف",
          href: `/admin/products/${p.id}/edit`,
          icon: Package,
          badge:
            p.selling_price != null
              ? `${p.selling_price}`
              : p.price != null
                ? `${p.price}`
                : undefined,
        };
      });

    const customerEntries: PaletteEntry[] = customers
      .filter((c) => c.name)
      .map((c) => ({
        id: `customer-${c.id}`,
        group: "customers",
        title: String(c.name),
        subtitle: c.phone ? `${c.phone} · كشف حساب` : "فتح كشف حساب العميل",
        href: `/admin/customers/${c.id}/statement`,
        icon: Users,
      }));

    const navEntries: PaletteEntry[] = [];
    const seenUrls = new Set<string>();
    for (const section of roleSections) {
      for (const item of section.items) {
        if (item.items && item.items.length > 0) {
          for (const sub of item.items) {
            if (seenUrls.has(sub.url)) continue;
            if (!matches(`${sub.title} ${item.title} ${section.groupTitle} ${sub.url}`)) continue;
            seenUrls.add(sub.url);
            navEntries.push({
              id: `nav-${sub.url}`,
              group: "navigation",
              title: sub.title,
              subtitle: `${section.groupTitle} · ${item.title}`,
              href: sub.url,
              icon: sub.icon,
            });
          }
        } else if (item.url && !seenUrls.has(item.url)) {
          if (!matches(`${item.title} ${section.groupTitle} ${item.url}`)) continue;
          seenUrls.add(item.url);
          navEntries.push({
            id: `nav-${item.url}`,
            group: "navigation",
            title: item.title,
            subtitle: section.groupTitle,
            href: item.url,
            icon: item.icon,
            badge: item.badge,
          });
        }
      }
    }

    const limitNav = normalizedQuery ? navEntries.slice(0, 12) : navEntries.slice(0, 8);
    return [...actionEntries, ...productEntries, ...customerEntries, ...limitNav];
  }, [query, products, customers, roleSections, accessCtx]);

  const clampedIndex = entries.length === 0 ? 0 : Math.min(activeIndex, entries.length - 1);

  const navigateTo = useCallback(
    (entry: PaletteEntry) => {
      handleOpenChange(false);
      router.push(entry.href);
    },
    [handleOpenChange, router],
  );

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-index="${clampedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [clampedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (entries.length > 0) setActiveIndex((prev) => (prev + 1) % entries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (entries.length > 0) {
        setActiveIndex((prev) => (prev - 1 + entries.length) % entries.length);
      }
    } else if (e.key === "Enter" && entries[clampedIndex]) {
      e.preventDefault();
      navigateTo(entries[clampedIndex]);
    }
  };

  // Group entries while keeping flat indices for keyboard navigation
  const grouped = useMemo(() => {
    const order: PaletteEntry["group"][] = ["actions", "products", "customers", "navigation"];
    const result: Array<{
      group: PaletteEntry["group"];
      label: string;
      items: Array<{ entry: PaletteEntry; flatIndex: number }>;
    }> = [];
    for (const groupKey of order) {
      const items: Array<{ entry: PaletteEntry; flatIndex: number }> = [];
      entries.forEach((entry, idx) => {
        if (entry.group === groupKey) items.push({ entry, flatIndex: idx });
      });
      if (items.length > 0) {
        result.push({ group: groupKey, label: GROUP_LABELS[groupKey], items });
      }
    }
    return result;
  }, [entries]);

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          dir="rtl"
          aria-describedby={undefined}
          onKeyDown={handleKeyDown}
          className="fixed left-1/2 top-[12%] z-50 w-[min(40rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl outline-none"
        >
          <Dialog.Title className="sr-only">لوحة الأوامر والبحث السريع</Dialog.Title>

          {/* Search Input Header */}
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 px-4 py-3">
            {searching ? (
              <Loader2 className="size-4.5 text-[#0F4C3A] dark:text-emerald-400 animate-spin shrink-0" />
            ) : (
              <Search className="size-4.5 text-slate-400 shrink-0" />
            )}
            <input
              ref={inputRef}
              autoFocus
              type="text"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                setActiveIndex(0);
                if (next.trim().length < 2) {
                  setProducts([]);
                  setCustomers([]);
                  setSearching(false);
                }
              }}
              placeholder="ابحث عن صفحة، إجراء سريع، صنف، أو عميل..."
              aria-label="البحث في لوحة الأوامر"
              className="flex-1 bg-transparent text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none min-w-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setProducts([]);
                  setCustomers([]);
                  setSearching(false);
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
                aria-label="مسح البحث"
                className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              aria-label="إغلاق لوحة الأوامر"
              className="hidden sm:inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              ESC
            </button>
          </div>

          {/* Results List */}
          <div ref={listRef} className="max-h-[min(26rem,60vh)] overflow-y-auto p-2 space-y-3">
            {grouped.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  لا توجد نتائج مطابقة
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  جرّب البحث باسم صفحة أو صنف أو عميل أو إجراء مثل «وردية».
                </p>
              </div>
            ) : (
              grouped.map((section) => (
                <div key={section.group} className="space-y-1">
                  <p className="px-2.5 pt-1 text-[10px] font-black text-slate-500 dark:text-slate-400 tracking-wide">
                    {section.label}
                  </p>
                  {section.items.map(({ entry, flatIndex }) => {
                    const Icon = entry.icon;
                    const isActive = flatIndex === clampedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        data-palette-index={flatIndex}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => navigateTo(entry)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#0F4C3A] text-white"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div
                          className={`flex size-8 items-center justify-center rounded-lg shrink-0 ${
                            isActive
                              ? "bg-white/15 text-white"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">{entry.title}</p>
                          {entry.subtitle && (
                            <p
                              className={`text-[11px] truncate ${
                                isActive
                                  ? "text-white/75"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {entry.subtitle}
                            </p>
                          )}
                        </div>
                        {entry.badge && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {entry.badge}
                          </span>
                        )}
                        {isActive && <CornerDownLeft className="size-3.5 text-white/80 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer Hints */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <ArrowUpDown className="size-3" />
                <span>للتنقل</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <CornerDownLeft className="size-3" />
                <span>للفتح</span>
              </span>
            </div>
            <span className="font-mono text-[10px]">Ctrl + K</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
