"use client";

import Link from "next/link";
import { ArrowRight, ShieldAlert, ShoppingCart, LayoutDashboard } from "lucide-react";

interface CashierAccessDeniedProps {
  roleLabel?: string;
  landingHref?: string;
  landingLabel?: string;
  blockedPath?: string;
}

export function CashierAccessDenied({
  roleLabel = "حساب محدود الصلاحيات",
  landingHref = "/admin/pos",
  landingLabel,
  blockedPath,
}: CashierAccessDeniedProps) {
  const isPosTarget = landingHref === "/admin/pos";
  const resolvedLabel =
    landingLabel ||
    (isPosTarget
      ? "الانتقال إلى شاشة الكاشير (POS)"
      : landingHref === "/admin"
        ? "العودة إلى لوحة التحكم"
        : "الانتقال إلى صفحتك المتاحة");

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6" dir="rtl">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-100 dark:border-rose-900 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7 text-rose-600 dark:text-rose-400" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
            الدور الحالي: {roleLabel}
          </span>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            غير مصرح بالوصول لهذه الصفحة
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            دورك الحالي لا يملك صلاحية فتح هذا القسم. إذا كنت تحتاج للوصول إليه، تواصل مع مدير المتجر لتعديل صلاحيات دورك من صفحة الأدوار ومصفوفة الصلاحيات.
          </p>
          {blockedPath && (
            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 dir-ltr" dir="ltr">
              {blockedPath}
            </p>
          )}
        </div>

        <Link
          href={landingHref}
          className="inline-flex items-center justify-center gap-2 w-full bg-[var(--mq-pine,#0F4C3A)] hover:bg-[#0A3A2C] text-white font-bold text-sm py-3 px-4 rounded-xl transition-colors"
        >
          {isPosTarget ? (
            <ShoppingCart className="w-4 h-4 shrink-0" />
          ) : landingHref === "/admin" ? (
            <LayoutDashboard className="w-4 h-4 shrink-0" />
          ) : (
            <ArrowRight className="w-4 h-4 shrink-0" />
          )}
          <span>{resolvedLabel}</span>
        </Link>
      </div>
    </div>
  );
}