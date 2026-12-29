"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  Barcode,
  Coins,
  HelpCircle,
  History,
  LockOpen,
  Pause,
  Printer,
  ShieldAlert,
  Zap,
} from "lucide-react";
import type { PosDrawerSummary } from "@/lib/pos-helpers";
import { formatArNumber } from "@/lib/store-currency";

interface PosTopBarProps {
  drawerStatus: PosDrawerSummary | null;
  currencySymbol: string;
  heldInvoicesCount: number;
  autoPrintEnabled: boolean;
  onToggleAutoPrint: () => void;
  onOpenPreviousInvoices: () => void;
  onOpenChangeRequest: () => void;
  onOpenSafeDrop: () => void;
  onOpenHeldInvoices: () => void;
  onOpenCashDrawer: () => void;
  onOpenShortcuts: () => void;
}

export function PosTopBar({
  drawerStatus,
  currencySymbol,
  heldInvoicesCount,
  autoPrintEnabled,
  onToggleAutoPrint,
  onOpenPreviousInvoices,
  onOpenChangeRequest,
  onOpenSafeDrop,
  onOpenHeldInvoices,
  onOpenCashDrawer,
  onOpenShortcuts,
}: PosTopBarProps) {
  return (
    <>
      <div className="bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-1.5 text-xs print:hidden">
        {drawerStatus?.safe ? (
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border font-bold ${
              drawerStatus.is_limit_exceeded
                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            }`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono text-[11px] sm:text-xs">
              نقدية الدرج: {Number(drawerStatus.current_balance).toFixed(2)} {currencySymbol}
            </span>
          </div>
        ) : (
          <span className="hidden sm:inline text-[11px] font-bold text-slate-500">اختصارات الكاشير عبر لوحة المفاتيح</span>
        )}

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            role="switch"
            aria-checked={autoPrintEnabled}
            onClick={onToggleAutoPrint}
            aria-label={autoPrintEnabled ? "إيقاف الطباعة التلقائية" : "تشغيل الطباعة التلقائية"}
            title={
              autoPrintEnabled
                ? "الطباعة التلقائية مفعّلة — اضغط للإيقاف"
                : "الطباعة التلقائية متوقفة — اضغط للتشغيل"
            }
            className={`min-h-11 sm:min-h-[36px] px-2.5 py-1.5 rounded-[8px] border font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              autoPrintEnabled
                ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/45 border-[#22C55E]/60 text-[#0F4C3A] dark:text-emerald-200"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
            }`}
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span className="text-[11px] whitespace-nowrap">
              {autoPrintEnabled ? "الطابعة: تلقائي" : "الطابعة: متوقفة"}
            </span>
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${
                autoPrintEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenPreviousInvoices}
            aria-label="الفواتير السابقة"
            title="استعراض والتنقل في الفواتير السابقة"
            className="min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">الفواتير السابقة</span>
          </button>

          <Link
            href="/admin/sales/price-checker"
            target="_blank"
            aria-label="شاشة فحص الأسعار"
            className="min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5"
            title="شاشة فحص الأسعار"
          >
            <Barcode className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span className="hidden xl:inline">فاحص الأسعار</span>
          </Link>
          <Link
            href="/admin/digital-services"
            target="_blank"
            aria-label="إدارة المحافظ والخدمات الرقمية"
            className="min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5"
            title="إدارة المحافظ"
          >
            <Zap className="w-4 h-4" />
            <span className="hidden xl:inline">المحافظ</span>
          </Link>
          <button
            type="button"
            onClick={onOpenChangeRequest}
            aria-label="طلب فكة"
            className="relative min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            title="طلب فكة"
          >
            <Coins className="w-4 h-4" />
            <span className="hidden xl:inline">فكة</span>
            {(drawerStatus?.pending_change_requests_count ?? 0) > 0 && drawerStatus && (
              <span className="absolute -top-1.5 -end-1.5 bg-purple-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold">
                {formatArNumber(drawerStatus.pending_change_requests_count ?? 0)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSafeDrop}
            aria-label="إخلاء الدرج"
            className={`min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              drawerStatus?.is_limit_exceeded
                ? "bg-rose-600 text-white"
                : "bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            }`}
            title="إخلاء الدرج"
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span className="hidden xl:inline">إخلاء</span>
          </button>
          <button
            type="button"
            onClick={onOpenHeldInvoices}
            aria-label="الفواتير المعلقة (F9)"
            className="relative min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            title="الفواتير المعلقة (F9)"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden lg:inline">معلقة</span>
            {heldInvoicesCount > 0 && (
              <span className="absolute -top-1.5 -end-1.5 bg-amber-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold">
                {formatArNumber(heldInvoicesCount)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenCashDrawer}
            aria-label="فتح الخزينة (F10)"
            className="min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            title="فتح الخزينة (F10)"
          >
            <LockOpen className="w-4 h-4" />
            <span className="hidden lg:inline">الدرج</span>
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="دليل الاختصارات (F1)"
            className="min-h-11 min-w-11 sm:min-h-[36px] sm:min-w-[36px] px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            title="دليل الاختصارات (F1)"
          >
            <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="hidden lg:inline">F1</span>
          </button>
        </div>
      </div>

      {drawerStatus?.is_limit_exceeded && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100 px-3 py-2 rounded-[8px] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span className="text-xs font-extrabold">
              تجاوز سقف الدرج. فائض {Number(drawerStatus.excess_amount).toFixed(2)} {currencySymbol}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSafeDrop}
            className="min-h-11 sm:min-h-[36px] bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-[8px] font-bold text-xs cursor-pointer"
          >
            إخلاء نقدية الآن
          </button>
        </div>
      )}
    </>
  );
}
