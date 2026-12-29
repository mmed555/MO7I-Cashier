"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarClock,
  ClipboardCheck,
  History,
  Layers,
  LayoutDashboard,
  PackageCheck,
  Trash2,
  Warehouse,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/admin/inventory", label: "لوحة المخزون", icon: LayoutDashboard, exact: true },
  { href: "/admin/inventory/warehouses", label: "المستودعات ومحل العرض", icon: Warehouse },
  { href: "/admin/inventory/matrix", label: "مصفوفة الأرصدة", icon: Layers },
  { href: "/admin/inventory/transfers", label: "التحويلات المخزنية", icon: ArrowLeftRight },
  { href: "/admin/inventory/audits", label: "الجرد الفعلي", icon: ClipboardCheck },
  { href: "/admin/inventory/cycle-counts", label: "الجرد الدوري ABC", icon: CalendarClock },
  { href: "/admin/inventory/batches", label: "الدُفعات والصلاحية", icon: PackageCheck },
  { href: "/admin/inventory/ledger", label: "سجل الحركات", icon: History },
  { href: "/admin/inventory/waste", label: "الهالك والتالف", icon: Trash2 },
] as const;

export function InventorySubNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="أقسام إدارة المخزون"
      className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d] print:hidden"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          "exact" in item && item.exact
            ? pathname === item.href
            : pathname === item.href || pathname?.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              isActive
                ? "bg-[#0F4C3A] text-white shadow-xs dark:bg-emerald-600 dark:text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#133327] dark:hover:text-white"
            }`}
          >
            <Icon className="size-3.5 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
