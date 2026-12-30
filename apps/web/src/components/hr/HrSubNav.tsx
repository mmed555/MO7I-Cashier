"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Users, Clock, Wallet, ReceiptText, ShieldCheck, CalendarClock, CalendarDays } from "lucide-react";
import { usePermissions } from "@/lib/use-permissions";

const NAV_ITEMS = [
  { href: "/admin/employees", label: "الموظفين", icon: Users, exact: true, permission: "hr_manage_employees" },
  { href: "/admin/employees/attendance", label: "الحضور والانصراف", icon: Clock, exact: false, permission: "hr_manage_attendance" },
  { href: "/admin/employees/shifts", label: "قوالب الورديات", icon: CalendarClock, exact: false, permission: "hr_manage_attendance" },
  { href: "/admin/employees/leaves", label: "الإجازات", icon: CalendarDays, exact: false, permission: "hr_manage_attendance" },
  { href: "/admin/employees/advances", label: "السلف المالية", icon: Wallet, exact: false, permission: "hr_manage_advances" },
  { href: "/admin/employees/payroll", label: "مسير الرواتب", icon: ReceiptText, exact: false, permission: "hr_manage_payroll" },
  { href: "/admin/settings/roles", label: "الصلاحيات و RACI", icon: ShieldCheck, exact: false, permission: "settings_manage_roles" },
];

export function HrSubNav() {
  const pathname = usePathname() || "";
  const { can } = usePermissions();

  const visibleItems = NAV_ITEMS.filter((item) => can(item.permission));

  if (visibleItems.length === 0) return null;

  return (
    <nav
      aria-label="أقسام الموارد البشرية والصلاحيات"
      className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const isActive = item.exact
          ? pathname === item.href ||
            (pathname.startsWith("/admin/employees/") &&
              !pathname.startsWith("/admin/employees/attendance") &&
              !pathname.startsWith("/admin/employees/shifts") &&
              !pathname.startsWith("/admin/employees/leaves") &&
              !pathname.startsWith("/admin/employees/advances") &&
              !pathname.startsWith("/admin/employees/payroll"))
          : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              isActive
                ? "bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600"
                : "text-slate-600 hover:bg-emerald-50/70 hover:text-[#0F4C3A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
