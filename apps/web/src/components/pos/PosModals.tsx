"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Coins,
  HelpCircle,
  Image as ImageIcon,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import type { PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import {
  getDefaultUnit,
  getUnitKey,
  getUnitPrice,
  parseSuspendedItems,
  type PosDrawerSummary,
  type PosHeldInvoice,
  type PosInvoiceType,
  type PosProduct,
} from "@/lib/pos-helpers";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import {
  formatArNumber,
  formatCurrency,
  type CurrencyDenomination,
} from "@/lib/store-currency";

/* 1. Held Invoices Modal */
export function PosHeldInvoicesModal({
  open,
  heldInvoices,
  currencyCode,
  onRestore,
  onClose,
}: {
  open: boolean;
  heldInvoices: PosHeldInvoice[];
  currencyCode: string;
  onRestore: (held: PosHeldInvoice) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Pause className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              الفواتير المعلقة في النظام
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الفواتير المعلقة"
            className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {heldInvoices.length === 0 ? (
            <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs">
              لا توجد فواتير معلقة حالياً
            </div>
          ) : (
            heldInvoices.map((h) => (
              <div
                key={h.id}
                className="p-3 bg-slate-50 dark:bg-slate-800/80 hover:bg-amber-50/50 dark:hover:bg-amber-950/30 border border-slate-200 dark:border-slate-700 rounded-[8px] flex items-center justify-between gap-2 text-xs transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {h.customer_name || h.client_name || "عميل نقدي"}{" "}
                    <span className="font-mono text-slate-400">#{h.id}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatArNumber(parseSuspendedItems(h).length)} صنف •{" "}
                    {formatCurrency(Number(h.total_amount || 0), currencyCode)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRestore(h)}
                  className="min-h-[38px] shrink-0 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-3 py-1.5 rounded-[8px] font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>استرجاع</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* 2. Shortcuts Guide Modal */
export function PosShortcutsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const shortcuts = [
    { key: "F1", desc: "دليل الاختصارات" },
    { key: "F2", desc: "دفع نقدي سريع" },
    { key: "F3", desc: "دفع بالشبكة / بطاقة" },
    { key: "F4", desc: "دفع مزدوج / آجل" },
    { key: "F5", desc: "التركيز على حقل الباركود" },
    { key: "F8", desc: "مسح السلة بالكامل" },
    { key: "F9", desc: "تعليق فاتورة حالية" },
    { key: "F10", desc: "فتح درج النقدية" },
    { key: "Esc", desc: "إغلاق أي نافذة منبثقة" },
    { key: "Enter", desc: "إضافة باركود / إتمام دفع" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              اختصارات لوحة المفاتيح السريعة (POS)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق دليل الاختصارات"
            className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {shortcuts.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/80 rounded-[8px] border border-slate-200 dark:border-slate-700"
            >
              <span className="font-bold text-slate-700 dark:text-slate-200">{s.desc}</span>
              <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-[6px] font-mono font-bold text-slate-800 dark:text-slate-100 text-[11px] shadow-2xs shrink-0">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 3. No-Sale Drawer Open Modal (F10) */
export function PosDrawerOpenModal({
  open,
  reason,
  onChangeReason,
  notes,
  onChangeNotes,
  pin,
  onChangePin,
  submitting,
  onRequestOverride,
  onSubmit,
  onClose,
}: {
  open: boolean;
  reason: string;
  onChangeReason: (val: string) => void;
  notes: string;
  onChangeNotes: (val: string) => void;
  pin: string;
  onChangePin: (val: string) => void;
  submitting: boolean;
  onRequestOverride: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                إذن فتح درج النقدية يدوياً بدون بيع (F10)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                حركة خاضعة لسجل المراقبة والتدقيق الأمني
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة فتح الدرج"
            className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 rounded-[8px] p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            يُسجل النظام اسم الكاشير وتاريخ ووقت الفتح بالثانية. يرجى اختيار السبب الصحيح للفتح اليدوي.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              سبب فتح الدرج بدون عملية بيع <span className="text-rose-500">*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => onChangeReason(e.target.value)}
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-base sm:text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A]"
            >
              <option value="change_exchange">تبديل نقدي / فكة (Exchange Change)</option>
              <option value="safe_drop">تسليم نقدية للمشرف / إخلاء أمان (Safe-Drop)</option>
              <option value="audit_inspection">مراجعة وجرد عشوائي للرصيد (Audit Inspection)</option>
              <option value="customer_refund_pending">إرجاع متبقي معلق لزبون سابق</option>
              <option value="other">سبب آخر (Other)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              ملاحظات وتفاصيل إضافية
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder={
                reason === "other" ? "يرجى كتابة سبب الفتح بالتفصيل..." : "ملاحظات اختيارية..."
              }
              required={reason === "other"}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] p-3 text-base sm:text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-hidden focus:border-[#0F4C3A]"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              رمز مرور الكاشير / المشرف (PIN)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => onChangePin(e.target.value)}
              placeholder="••••"
              maxLength={6}
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 font-mono text-center tracking-widest text-base font-black text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A]"
            />
          </div>

          <button
            type="button"
            onClick={onRequestOverride}
            className="w-full min-h-[40px] text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-700 py-2 rounded-[8px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>طلب تفويض المشرف المباشر (PIN Override)</span>
          </button>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white py-2.5 rounded-[8px] font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>فتح الدرج وتوثيق الحركة</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* 4. Safe-Drop Modal */
export function PosSafeDropModal({
  open,
  drawerStatus,
  currencySymbol,
  amount,
  onChangeAmount,
  notes,
  onChangeNotes,
  submitting,
  onSubmit,
  onClose,
}: {
  open: boolean;
  drawerStatus: PosDrawerSummary | null;
  currencySymbol: string;
  amount: string;
  onChangeAmount: (val: string) => void;
  notes: string;
  onChangeNotes: (val: string) => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center text-rose-700 dark:text-rose-300 shrink-0">
              <ArrowDownToLine className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                إخلاء نقدية أمان للدرج (Safe-Drop)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ترحيل فائض السيولة النقدية للخزينة الرئيسية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إخلاء الدرج"
            className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-[8px] border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">رصيد الدرج</span>
            <span className="font-black text-slate-800 dark:text-slate-100 text-xs font-mono">
              {Number(drawerStatus?.current_balance || 0).toFixed(2)} {currencySymbol}
            </span>
          </div>
          <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-[8px] border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">سقف الأمان</span>
            <span className="font-black text-slate-800 dark:text-slate-100 text-xs font-mono">
              {Number(drawerStatus?.max_balance_limit || 5000).toFixed(2)} {currencySymbol}
            </span>
          </div>
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 rounded-[8px] border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
            <span className="text-[10px] font-bold block">الفائض المقترح</span>
            <span className="font-black text-xs font-mono">
              {Number(drawerStatus?.excess_amount || 0).toFixed(2)} {currencySymbol}
            </span>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              المبلغ المراد إخلاؤه ({currencySymbol}) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="1"
                max={drawerStatus?.current_balance || undefined}
                value={amount}
                onChange={(e) => onChangeAmount(e.target.value)}
                placeholder="أدخل المبلغ المراد ترحيله..."
                required
                className={`w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] pe-3 py-2 font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-rose-500 text-base sm:text-sm ${
                  (drawerStatus?.excess_amount ?? 0) > 0 && drawerStatus ? "pl-32 ps-3" : "px-3"
                }`}
              />
              {(drawerStatus?.excess_amount ?? 0) > 0 && drawerStatus && (
                <button
                  type="button"
                  onClick={() => onChangeAmount(String(drawerStatus.excess_amount))}
                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 text-rose-700 dark:text-rose-200 px-2 py-1.5 rounded-[6px] text-[10px] font-black cursor-pointer"
                >
                  إخلاء الفائض كاملاً
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              الخزينة المستلمة
            </label>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-[8px] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-between">
              <span>{drawerStatus?.main_vault?.name_ar || "الخزينة الرئيسية للمتجر"}</span>
              <span className="text-[10px] text-slate-400">إيداع فوري</span>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">ملاحظات</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder="ملاحظات الإخلاء (اختياري)..."
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-base sm:text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-hidden focus:border-rose-500"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-[8px] font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-4 h-4" />
              )}
              <span>ترحيل النقدية الآن</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* 5. Change Request Modal */
export function PosChangeRequestModal({
  open,
  drawerStatus,
  currencySymbol,
  currencyDenoms,
  denominations,
  onChangeDenomination,
  totalChangeRequested,
  submitting,
  onSubmit,
  onClose,
}: {
  open: boolean;
  drawerStatus: PosDrawerSummary | null;
  currencySymbol: string;
  currencyDenoms: CurrencyDenomination[];
  denominations: Record<string, number>;
  onChangeDenomination: (valKey: string, delta: number) => void;
  totalChangeRequested: number;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-300">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                طلب فكة وتغذية نقدية (Change Request)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تواصل سريع مع أمين الخزينة الرئيسية لتجهيز الفكة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق طلب الفكة"
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
          حدد عدد الأوراق النقدية المطلوبة لكل فئة ليتم إرسال إشعار فوري وتغذية الدرج:
        </p>

        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {currencyDenoms.map((denom) => {
              const count = denominations[denom.val] || 0;
              const sub = count * Number.parseFloat(denom.val);
              return (
                <div
                  key={denom.val}
                  className={`p-3 rounded-[8px] border transition-colors text-center ${
                    count > 0
                      ? "bg-purple-50/80 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700 ring-1 ring-purple-300"
                      : "bg-slate-50/60 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span className="font-black text-slate-800 dark:text-slate-100 text-xs block mb-1">
                    {denom.label}
                  </span>
                  <div className="flex items-center justify-center gap-2 my-1">
                    <button
                      type="button"
                      onClick={() => onChangeDenomination(denom.val, -1)}
                      className="w-7 h-7 rounded-[6px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 flex items-center justify-center font-black text-slate-700 dark:text-slate-200 cursor-pointer text-xs"
                    >
                      -
                    </button>
                    <span className="font-mono font-black text-purple-900 dark:text-purple-200 w-7 text-center">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeDenomination(denom.val, 1)}
                      className="w-7 h-7 rounded-[6px] bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center font-black cursor-pointer text-xs"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 font-bold font-mono block">
                    {sub.toFixed(1)} {currencySymbol}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="bg-purple-900 text-white rounded-xl p-4 flex items-center justify-between shadow-sm">
            <div>
              <span className="text-purple-300 text-xs font-bold block">
                إجمالي قيمة الفكة المطلوبة:
              </span>
              <span className="text-xl font-black font-mono">
                {totalChangeRequested.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="text-left">
              <span className="text-[11px] text-purple-200 block">
                إلى: {drawerStatus?.safe?.name_ar || "درج كاشير 1"}
              </span>
              <span className="text-[10px] text-purple-300">من: الخزينة الرئيسية</span>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting || totalChangeRequested <= 0}
              className="flex-1 min-h-[44px] bg-purple-600 hover:bg-purple-700 text-white py-2.5 rounded-[8px] font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Coins className="w-4 h-4" />
              )}
              <span>إرسال طلب الفكة للمشرف</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* 6. Product & Per-Unit Gallery Modal */
export function PosProductPreviewModal({
  product,
  previewUnitKey,
  onChangePreviewUnitKey,
  invoiceType,
  currencySymbol,
  onAddUnit,
  onClose,
}: {
  product: PosProduct | null;
  previewUnitKey: string;
  onChangePreviewUnitKey: (key: string) => void;
  invoiceType: PosInvoiceType;
  currencySymbol: string;
  onAddUnit: (product: PosProduct, unit: PosProductUnit) => void;
  onClose: () => void;
}) {
  if (!product) return null;

  const allUnits = product.units?.length ? product.units : [getDefaultUnit(product)];
  const activeUnit =
    previewUnitKey === "all"
      ? null
      : allUnits.find((u) => getUnitKey(u) === previewUnitKey) ?? allUnits[0];

  const generalImgs = (product.images ?? []).map((img) => ({
    url: img.url,
    thumb: img.thumbnail_url || img.url,
    label: "عام",
  }));

  if (generalImgs.length === 0 && (product.image_url || product.thumbnail_url)) {
    generalImgs.push({
      url: product.image_url || product.thumbnail_url || "",
      thumb: product.thumbnail_url || product.image_url || "",
      label: "عام",
    });
  }

  const unitImgs = allUnits.flatMap((u) => {
    if (u.images && u.images.length > 0) {
      return u.images.map((img) => ({
        unitKey: getUnitKey(u),
        url: img.url,
        thumb: img.thumbnail_url || img.url,
        label: u.name,
      }));
    }
    if (u.image_url || u.thumbnail_url) {
      return [
        {
          unitKey: getUnitKey(u),
          url: u.image_url || u.thumbnail_url || "",
          thumb: u.thumbnail_url || u.image_url || "",
          label: u.name,
        },
      ];
    }
    return [];
  });

  const visible =
    previewUnitKey === "all"
      ? [...generalImgs, ...unitImgs]
      : unitImgs.filter((img) => img.unitKey === previewUnitKey);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl p-5 max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[#0F4C3A] dark:text-[#22C55E]" />
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                {product.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                معرض صور الصنف والوحدات
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق معاينة الصنف"
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onChangePreviewUnitKey("all")}
              className={`min-h-[34px] px-2.5 py-1 rounded-[8px] text-xs font-bold cursor-pointer ${
                previewUnitKey === "all"
                  ? "bg-[#0F4C3A] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
              }`}
            >
              كل الصور ({generalImgs.length + unitImgs.length})
            </button>
            {allUnits.map((u) => {
              const uKey = getUnitKey(u);
              const count = u.images?.length || (u.image_url || u.thumbnail_url ? 1 : 0);
              return (
                <button
                  key={uKey}
                  type="button"
                  onClick={() => onChangePreviewUnitKey(uKey)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-[8px] text-xs font-bold cursor-pointer ${
                    previewUnitKey === uKey
                      ? "bg-[#0F4C3A] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                  }`}
                >
                  {u.name} ({count})
                </button>
              );
            })}
          </div>

          {visible.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {visible.map((img, idx) => {
                const src = resolveMediaPreviewUrl(img.thumb || img.url) || img.url;
                return (
                  <div
                    key={`${img.url}-${idx}`}
                    className="relative aspect-square rounded-[8px] overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={img.label}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 bg-black/65 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-[6px]">
                      {img.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              لا توجد صور مضافة لهذا الاختيار
            </div>
          )}

          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              إضافة سريعة للسلة حسب الوحدة:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {allUnits.map((u) => {
                const uPrice = getUnitPrice(product, u, invoiceType);
                const uKey = getUnitKey(u);
                return (
                  <button
                    key={uKey}
                    type="button"
                    onClick={() => onAddUnit(product, u)}
                    className={`min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[8px] border text-xs font-bold cursor-pointer transition-colors ${
                      activeUnit && getUnitKey(activeUnit) === uKey
                        ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 border-[#22C55E] text-[#0A3A2C] dark:text-emerald-200"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/25"
                    }`}
                  >
                    <span>
                      + {u.name} {u.factor > 1 ? `(${u.factor})` : ""}
                    </span>
                    <span className="font-mono text-[#0F4C3A] dark:text-[#4ADE80]">
                      {uPrice.toFixed(2)} {currencySymbol}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
