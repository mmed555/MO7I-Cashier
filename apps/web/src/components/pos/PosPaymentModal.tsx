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
  onSelectCustomer: (customerId: number | null, customerName: string) => void;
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
  const splitInvalid =
    paymentMethod === "split" &&
    (splitSummary.totalPaid <= 0 || splitSummary.remaining > 0.009);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || creditMissingCustomer || splitInvalid) return;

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <form
        onSubmit={handleFormSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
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
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-[8px] cursor-pointer"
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
        <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
          {PAYMENT_TABS.map((m) => {
            const Icon = m.icon;
            const isSelected = paymentMethod === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangePaymentMethod(m.id)}
                className={`min-h-[56px] p-2 rounded-[8px] border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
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
            <div className="grid grid-cols-2 gap-2.5">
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
                    className="text-[10px] text-[#0F4C3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    إكمال الباقي
                  </button>
                </label>
                <input
                  ref={splitCashRef}
                  type="number"
                  step="0.01"
                  min="0"
                  value={splitCashAmount}
                  onChange={(e) => {
                    const nextCash = e.target.value;
                    onChangeSplitCashAmount(nextCash);
                    const cashNum = Number.parseFloat(nextCash) || 0;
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
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    إكمال الباقي
                  </button>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={splitCardAmount}
                  onChange={(e) => onChangeSplitCardAmount(e.target.value)}
                  placeholder={totalAmount.toFixed(2)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-center text-base font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
                />
              </div>
            </div>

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
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    العميل ({customerName})
                  </label>
                  <select
                    value={customerId || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        onSelectCustomer(null, "عميل نقدي");
                      } else {
                        const id = Number.parseInt(val, 10);
                        const found = customersList.find((c) => c.id === id);
                        onSelectCustomer(id, found?.name || "عميل مسجل");
                      }
                    }}
                    className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="">— اختر عميلاً مسجلاً —</option>
                    {customersList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {paymentMethod === "credit" ? "الدفعة المقدمة (اختياري)" : "المبلغ المدفوع من العميل"}
                </label>
                {paymentMethod !== "credit" && (
                  <button
                    type="button"
                    onClick={() => onChangePaidAmount(totalAmount.toFixed(2))}
                    className="text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    المبلغ بالضبط ({totalAmount.toFixed(2)})
                  </button>
                )}
              </div>
              <input
                ref={cashInputRef}
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => onChangePaidAmount(e.target.value)}
                placeholder={paymentMethod === "credit" ? "0.00" : totalAmount.toFixed(2)}
                className="w-full min-h-[48px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-4 py-2.5 text-center text-xl font-black font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
              />
            </div>

            {paymentMethod === "cash" && (
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangePaidAmount(totalAmount.toFixed(2))}
                  className="min-h-[38px] py-1.5 px-1 bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 hover:bg-[#DCFCE7] dark:hover:bg-[#0F4C3A]/50 border border-[#22C55E]/40 rounded-[8px] text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-200 transition-colors cursor-pointer"
                >
                  بالضبط
                </button>
                {quickDenoms.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => onChangePaidAmount(String(amt))}
                    className="min-h-[38px] py-1.5 px-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-[8px] text-[11px] font-bold font-mono text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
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
            {paymentMethod === "credit" ? "المتبقي آجل على حساب العميل:" : "المتبقي للعميل (الباقي):"}
          </span>
          <span
            className={`font-black text-sm font-mono ${
              paymentMethod === "credit"
                ? "text-amber-600 dark:text-amber-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {(paymentMethod === "credit" ? remainingAmount : changeAmount).toFixed(2)}{" "}
            {currencySymbol}
          </span>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting || creditMissingCustomer || splitInvalid}
          className="w-full min-h-[48px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 text-white py-3 rounded-[8px] font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>جاري حفظ الفاتورة...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>إتمام البيع وطباعة الإيصال (Enter)</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
