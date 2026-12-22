"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  Barcode,
  Clock,
  Coins,
  HelpCircle,
  Pause,
  ShieldAlert,
  Zap,
} from "lucide-react";
import type { PosDrawerSummary, PosShiftSummary } from "@/lib/pos-helpers";
import { formatArDate, formatArNumber } from "@/lib/store-currency";

interface PosTopBarProps {
  currentShift: PosShiftSummary | null;
  drawerStatus: PosDrawerSummary | null;
  currencySymbol: string;
  heldInvoicesCount: number;
  onOpenChangeRequest: () => void;
  onOpenSafeDrop: () => void;
  onOpenHeldInvoices: () => void;
  onOpenCashDrawer: () => void;
  onOpenShortcuts: () => void;
}

export function PosTopBar({
  currentShift,
  drawerStatus,
  currencySymbol,
  heldInvoicesCount,
  onOpenChangeRequest,
  onOpenSafeDrop,
  onOpenHeldInvoices,
  onOpenCashDrawer,
  onOpenShortcuts,
}: PosTopBarProps) {
  return (
    <>
      <div className="bg-white dark:bg-slate-900 px-3 sm:px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
        {/* Shift & Cashier Info */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-2 bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0F4C3A] dark:text-emerald-200 px-3 py-1.5 rounded-[8px] border border-[#DCFCE7] dark:border-[#22C55E]/30 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                currentShift?.id ? "bg-[#22C55E]" : "bg-amber-500"
              }`}
            />
            <span>
              الوردية:{" "}
              {currentShift?.id
                ? `#${currentShift.tenant_shift_number ?? currentShift.id} - ${currentShift.cashier?.name || currentShift.cashier_name || "الكاشير"}`
                : "لا توجد وردية نشطة"}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-[8px] border border-slate-200 dark:border-slate-700 font-medium">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatArDate(new Date())}</span>
          </div>
        </div>

        {/* Quick Actions & Shortcuts */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Drawer Balance Chip */}
          {drawerStatus?.safe && (
            <div
              className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border font-bold ${
                drawerStatus.is_limit_exceeded
                  ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                  : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono">
                نقدية الدرج: {Number(drawerStatus.current_balance).toFixed(2)} {currencySymbol}
              </span>
              {drawerStatus.is_limit_exceeded && (
                <span className="bg-rose-600 text-white text-[10px] px-1.5 py-0.5 rounded-[6px]">
                  تجاوز الحد
                </span>
              )}
            </div>
          )}

          {/* Price Checker Link */}
          <Link
            href="/admin/sales/price-checker"
            target="_blank"
            className="min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="شاشة فحص الأسعار"
          >
            <Barcode className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span className="hidden md:inline">فاحص الأسعار</span>
          </Link>

          {/* Digital Wallets & Services Management */}
          <Link
            href="/admin/digital-services"
            target="_blank"
            className="min-h-[38px] px-2.5 py-1.5 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="إدارة محافظ الخدمات الرقمية وتغذيتها من الموردين"
          >
            <Zap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span className="hidden md:inline">إدارة المحافظ</span>
          </Link>

          {/* Change Request Button */}
          <button
            type="button"
            onClick={onOpenChangeRequest}
            className="relative min-h-[38px] px-2.5 py-1.5 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="طلب فكة وتغذية نقدية من الخزينة الرئيسية"
          >
            <Coins className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="hidden md:inline">طلب فكة</span>
            {(drawerStatus?.pending_change_requests_count ?? 0) > 0 && drawerStatus && (
              <span className="absolute -top-1.5 -right-1.5 bg-purple-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold">
                {formatArNumber(drawerStatus.pending_change_requests_count ?? 0)}
              </span>
            )}
          </button>

          {/* Safe-Drop Button */}
          <button
            type="button"
            onClick={onOpenSafeDrop}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              drawerStatus?.is_limit_exceeded
                ? "bg-rose-600 hover:bg-rose-700 text-white shadow-sm"
                : "bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            }`}
            title="إخلاء نقدية أمان للدرج (Safe-Drop)"
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span className="hidden md:inline">إخلاء الدرج</span>
          </button>

          {/* Held Invoices Button */}
          <button
            type="button"
            onClick={onOpenHeldInvoices}
            className="relative min-h-[38px] px-2.5 py-1.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="الفواتير المعلقة (F9)"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden md:inline">المعلقة (F9)</span>
            {heldInvoicesCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-amber-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold">
                {formatArNumber(heldInvoicesCount)}
              </span>
            )}
          </button>

          {/* Cash Drawer F10 */}
          <button
            type="button"
            onClick={onOpenCashDrawer}
            className="min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="فتح الخزينة (F10)"
          >
            <Coins className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <span className="hidden md:inline">الدرج (F10)</span>
          </button>

          {/* Shortcuts F1 */}
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="min-h-[38px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="دليل الاختصارات (F1)"
          >
            <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="hidden md:inline">مساعدة (F1)</span>
          </button>
        </div>
      </div>

      {/* Calm Safe-Drop Limit Alert Banner (no distracting full-banner animate-pulse) */}
      {drawerStatus?.is_limit_exceeded && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 border-r-4 border-r-rose-600 text-rose-900 dark:text-rose-100 px-3.5 py-2 rounded-[8px] flex flex-wrap items-center justify-between gap-2 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-rose-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold flex flex-wrap items-center gap-2">
                <span>
                  تنبيه أمان للدرج [{drawerStatus.safe?.name_ar || "درج 1"}]: تم تجاوز سقف الأمان النقدي
                </span>
                <span className="bg-rose-600 text-white px-2 py-0.5 rounded-[6px] text-[10px] font-mono font-bold">
                  فائض: {Number(drawerStatus.excess_amount).toFixed(2)} {currencySymbol}
                </span>
              </div>
              <p className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                الرصيد الحالي ({Number(drawerStatus.current_balance).toFixed(2)} {currencySymbol}) تخطى السقف ({Number(drawerStatus.max_balance_limit).toFixed(2)} {currencySymbol}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSafeDrop}
            className="min-h-[38px] bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 rounded-[8px] font-bold text-xs shadow-xs transition-colors shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <ArrowDownToLine className="w-4 h-4" />
            إخلاء نقدية الآن
          </button>
        </div>
      )}
    </>
  );
}
