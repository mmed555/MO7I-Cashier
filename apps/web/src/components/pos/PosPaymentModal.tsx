"use client";

import React, { useEffect, useMemo, useRef } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Coins,
  CreditCard,
  Layers,
  RefreshCw,
  UserCheck,
  X,
} from "lucide-react";
import {
  calculateSplitAmounts,
  type PosCustomer,
  type PosPaymentMethod,
} from "@/lib/pos-helpers";
import { PosCustomerPicker } from "@/components/pos/PosCustomerPicker";
import type { CurrencyDenomination } from "@/lib/store-currency";

export interface PaymentSubmitPayload {
  paymentMethod: PosPaymentMethod;
  paidAmount: number;
  cashAmount?: number;
  cardAmount?: number;
}

interface PosPaymentModalProps {
  open: boolean;
  totalAmount: number;
  currencySymbol: string;
  currencyDenoms: CurrencyDenomination[];
  paymentMethod: PosPaymentMethod;
  onChangePaymentMethod: (method: PosPaymentMethod) => void;
  paidAmount: string;
  onChangePaidAmount: (val: string) => void;
  splitCashAmount: string;
  onChangeSplitCashAmount: (val: string) => void;
  splitCardAmount: string;
  onChangeSplitCardAmount: (val: string) => void;
  customerId: number | null;
  customerName: string;
  customersList: PosCustomer[];
  onSelectCustomer: (customerId: number | null, customerName: string, customer?: PosCustomer | null) => void;
  onQuickAddCustomer?: (initialQuery?: string) => void;
  autoPrintEnabled?: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: PaymentSubmitPayload) => void;
}

const PAYMENT_TABS: Array<{ id: PosPaymentMethod; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "cash", label: "نقدي", icon: Banknote },
  { id: "card", label: "شبكة / مدى", icon: CreditCard },
  { id: "split", label: "مزدوج", icon: Layers },
  { id: "credit", label: "آجل", icon: UserCheck },
];

export function PosPaymentModal({
  open,
  totalAmount,
  currencySymbol,
  currencyDenoms,
  paymentMethod,
  onChangePaymentMethod,
  paidAmount,
  onChangePaidAmount,
  splitCashAmount,
  onChangeSplitCashAmount,
  splitCardAmount,
  onChangeSplitCardAmount,
  customerId,
  customerName,
  customersList,
  onSelectCustomer,
  onQuickAddCustomer,
  autoPrintEnabled = false,
  isSubmitting,
  onClose,
  onSubmit,
}: PosPaymentModalProps) {
  const cashInputRef = useRef<HTMLInputElement | null>(null);
  const splitCashRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (paymentMethod === "split") {
        splitCashRef.current?.focus();
        splitCashRef.current?.select();
      } else {
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, paymentMethod]);

  const quickDenoms = useMemo(() => {
    const parsed = currencyDenoms
      .map((d) => Number.parseFloat(d.val))
      .filter((v) => Number.isFinite(v) && v >= 5)
      .sort((a, b) => a - b);
    const chosen = parsed.slice(-4);
    return chosen.length > 0 ? chosen : [10, 50, 100, 200];
  }, [currencyDenoms]);

  if (!open) return null;

  const numericPaid =
    paymentMethod === "credit"
      ? Math.max(0, Number.parseFloat(paidAmount) || 0)
      : Number.parseFloat(paidAmount) > 0 || paidAmount === "0"
        ? Math.max(0, Number.parseFloat(paidAmount) || 0)
        : totalAmount;

  const splitSummary = calculateSplitAmounts(totalAmount, splitCashAmount, splitCardAmount);
  const selectedCustomer = useMemo(
    () => (customerId ? customersList.find((c) => c.id === customerId) ?? null : null),
    [customerId, customersList],
  );

  const effectivePaid =
    paymentMethod === "split" ? splitSummary.totalPaid : numericPaid;
  const changeAmount =
    paymentMethod === "split"
      ? splitSummary.change
      : Math.max(0, Number((effectivePaid - totalAmount).toFixed(2)));
  const remainingAmount =
    paymentMethod === "split"
      ? splitSummary.remaining
      : Math.max(0, Number((totalAmount - effectivePaid).toFixed(2)));

  const creditMissingCustomer = paymentMethod === "credit" && !customerId;
  const creditLimitExceeded = useMemo(() => {
    if (paymentMethod !== "credit" || !selectedCustomer) return false;
    const limit = Number((selectedCustomer as PosCustomer & { credit_limit?: number }).credit_limit ?? 0);
    if (!Number.isFinite(limit) || limit <= 0) return false;
    const currentBalance = Number(
      (selectedCustomer as PosCustomer & { current_balance?: number }).current_balance ?? 0,
    );
    return currentBalance + remainingAmount > limit + 0.009;
  }, [paymentMethod, selectedCustomer, remainingAmount]);
  const creditBlocked =
    paymentMethod === "credit" &&
    selectedCustomer &&
    String((selectedCustomer as PosCustomer & { credit_status?: string }).credit_status ?? "")
      .toLowerCase() === "blocked";

  const cashOrCardUnderpaid =
    (paymentMethod === "cash" || paymentMethod === "card") &&
    effectivePaid + 0.009 < totalAmount;
  const splitInvalid =
    paymentMethod === "split" &&
    (splitSummary.totalPaid <= 0 || splitSummary.remaining > 0.009);
  const splitCardOverpaid =
    paymentMethod === "split" &&
    Number.parseFloat(splitCardAmount || "0") > totalAmount + 0.009;

  const isSubmitDisabled =
    isSubmitting ||
    creditMissingCustomer ||
    Boolean(creditBlocked) ||
    cashOrCardUnderpaid ||
    splitInvalid ||
    splitCardOverpaid;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitDisabled) return;

    if (paymentMethod === "split") {
      onSubmit({
        paymentMethod: "split",
        paidAmount: splitSummary.totalPaid,
        cashAmount: splitSummary.cashAmount,
        cardAmount: splitSummary.cardAmount,
      });
      return;
    }

    if (paymentMethod === "credit") {
      onSubmit({
        paymentMethod: "credit",
        paidAmount: Math.min(totalAmount, Math.max(0, Number.parseFloat(paidAmount) || 0)),
      });
      return;
    }

    onSubmit({
      paymentMethod,
      paidAmount: effectivePaid,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 print:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="تحصيل قيمة الفاتورة"
    >
      <form
        onSubmit={handleFormSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#0F4C3A] dark:text-[#22C55E]" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              تحصيل قيمة الفاتورة
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التحصيل"
            className="size-11 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Total Required */}
        <div className="bg-[#ECFDF5]/80 dark:bg-[#0F4C3A]/30 p-3.5 rounded-xl border border-[#DCFCE7] dark:border-[#22C55E]/30 text-center space-y-0.5">
          <span className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-200">
            المبلغ المطلوب سداده
          </span>
          <div className="text-3xl font-black text-[#0A3A2C] dark:text-white font-mono">
            {totalAmount.toFixed(2)}{" "}
            <span className="text-sm font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
              {currencySymbol}
            </span>
          </div>
        </div>

        {/* Payment Method Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs font-bold">
          {PAYMENT_TABS.map((m) => {
            const Icon = m.icon;
            const isSelected = paymentMethod === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChangePaymentMethod(m.id)}
                className={`min-h-[52px] p-2 rounded-[8px] border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? "border-[#22C55E] bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-emerald-200 shadow-xs"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px]">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Method-Specific Inputs */}
        {paymentMethod === "split" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>المبلغ النقدي</span>
                  <button
                    type="button"
                    onClick={() => {
                      const card = Math.max(0, Number.parseFloat(splitCardAmount) || 0);
                      const rest = Math.max(0, Number((totalAmount - card).toFixed(2)));
                      onChangeSplitCashAmount(String(rest));
                    }}
                    className="text-[11px] text-[#0F4C3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    إكمال الباقي
                  </button>
                </label>
                <input
                  ref={splitCashRef}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={splitCashAmount}
                  onChange={(e) => {
                    const nextCash = e.target.value;
                    onChangeSplitCashAmount(nextCash);
                    const cashNum = Math.max(0, Number.parseFloat(nextCash) || 0);
                    const autoCard = Math.max(0, Number((totalAmount - cashNum).toFixed(2)));
                    onChangeSplitCardAmount(String(autoCard));
                  }}
                  placeholder="0.00"
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-center text-base font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>مبلغ الشبكة / البطاقة</span>
                  <button
                    type="button"
                    onClick={() => {
                      const cash = Math.max(0, Number.parseFloat(splitCashAmount) || 0);
                      const rest = Math.max(0, Number((totalAmount - cash).toFixed(2)));
                      onChangeSplitCardAmount(String(rest));
                    }}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    إكمال الباقي
                  </button>
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  max={totalAmount}
                  value={splitCardAmount}
                  onChange={(e) => {
                    const nextCard = e.target.value;
                    onChangeSplitCardAmount(nextCard);
                    const cardNum = Math.max(0, Number.parseFloat(nextCard) || 0);
                    if (cardNum <= totalAmount) {
                      const autoCash = Math.max(0, Number((totalAmount - cardNum).toFixed(2)));
                      onChangeSplitCashAmount(String(autoCash));
                    }
                  }}
                  placeholder={totalAmount.toFixed(2)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-center text-base font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
                />
              </div>
            </div>

            {splitCardOverpaid && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                مبلغ الشبكة لا يمكن أن يتجاوز إجمالي الفاتورة ({totalAmount.toFixed(2)} {currencySymbol}).
              </p>
            )}
            {splitSummary.remaining > 0.009 && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                مجموع النقدي والشبكة أقل من الإجمالي بمقدار {splitSummary.remaining.toFixed(2)}{" "}
                {currencySymbol}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {paymentMethod === "credit" && (
              <div className="space-y-2">
                {creditMissingCustomer && (
                  <div className="flex items-start gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-[8px] p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>البيع الآجل يتطلب اختيار عميل مسجل لتقييد المديونية على حسابه.</span>
                  </div>
                )}
                {creditBlocked && (
                  <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-[8px] p-2.5 text-[11px] text-rose-900 dark:text-rose-200">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>حساب هذا العميل موقوف عن البيع الآجل.</span>
                  </div>
                )}
                {!creditBlocked && creditLimitExceeded && (
                  <div className="flex items-start gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-[8px] p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>تنبيه: هذه الفاتورة ستتجاوز الحد الائتماني المسموح لهذا العميل.</span>
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    العميل ({customerName})
                  </label>
                  <PosCustomerPicker
                    customerId={customerId}
                    customerName={customerName}
                    customersList={customersList}
                    onSelectCustomer={onSelectCustomer}
                    onQuickAddCustomer={onQuickAddCustomer}
                    placeholder="ابحث عن عميل البيع الآجل"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {paymentMethod === "credit" ? "الدفعة المقدمة (اختياري)" : "المبلغ المدفوع من العميل"}
                </label>
                {paymentMethod !== "credit" && (
                  <button
                    type="button"
                    onClick={() => onChangePaidAmount(totalAmount.toFixed(2))}
                    className="text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:underline cursor-pointer shrink-0"
                  >
                    المبلغ بالضبط ({totalAmount.toFixed(2)})
                  </button>
                )}
              </div>
              <input
                ref={cashInputRef}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => onChangePaidAmount(e.target.value)}
                placeholder={paymentMethod === "credit" ? "0.00" : totalAmount.toFixed(2)}
                className="w-full min-h-[48px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-4 py-2.5 text-center text-xl font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
              />
              {cashOrCardUnderpaid && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                  المبلغ المدفوع أقل من المطلوب بمقدار {remainingAmount.toFixed(2)} {currencySymbol}.
                  استخدم طريقة «آجل» لتسجيل مديونية.
                </p>
              )}
            </div>

            {paymentMethod === "cash" && (
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangePaidAmount(totalAmount.toFixed(2))}
                  className="min-h-[44px] py-1.5 px-1 bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 hover:bg-[#DCFCE7] dark:hover:bg-[#0F4C3A]/50 border border-[#22C55E]/40 rounded-[8px] text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-200 transition-colors cursor-pointer"
                >
                  بالضبط
                </button>
                {quickDenoms.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => onChangePaidAmount(String(amt))}
                    className="min-h-[44px] py-1.5 px-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-[8px] text-[11px] font-bold font-mono text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {amt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Change / Remaining Summary */}
        <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-[8px] border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-300">
            {paymentMethod === "credit"
              ? "المتبقي آجل على حساب العميل:"
              : cashOrCardUnderpaid
                ? "المبلغ الناقص:"
                : "المتبقي للعميل (الباقي):"}
          </span>
          <span
            className={`font-black text-sm font-mono ${
              paymentMethod === "credit"
                ? "text-amber-600 dark:text-amber-400"
                : cashOrCardUnderpaid
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-[#16A34A] dark:text-[#4ADE80]"
            }`}
          >
            {(paymentMethod === "credit" || cashOrCardUnderpaid
              ? remainingAmount
              : changeAmount
            ).toFixed(2)}{" "}
            {currencySymbol}
          </span>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitDisabled}
          className="w-full min-h-[48px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-[8px] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>جاري حفظ الفاتورة...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {autoPrintEnabled
                  ? "إتمام البيع والطباعة تلقائياً (Enter)"
                  : "إتمام وحفظ الفاتورة (Enter)"}
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
