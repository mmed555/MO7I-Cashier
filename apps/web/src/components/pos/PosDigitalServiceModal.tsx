"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Smartphone, Wallet, X, Zap } from "lucide-react";
import type { DigitalService } from "@mo7i/shared-types";

export interface DigitalServiceCartAddition {
  service: DigitalService;
  customerIdentifier: string;
  customerName: string;
  serviceAmount: number;
  customerFee: number;
}

interface PosDigitalServiceModalProps {
  open: boolean;
  service: DigitalService | null;
  currencySymbol: string;
  reservedWalletAmount: number;
  onClose: () => void;
  onConfirm: (payload: DigitalServiceCartAddition) => void;
}

export function PosDigitalServiceModal({
  open,
  service,
  currencySymbol,
  reservedWalletAmount,
  onClose,
  onConfirm,
}: PosDigitalServiceModalProps) {
  const identifierInputRef = useRef<HTMLInputElement | null>(null);
  const [customerIdentifier, setCustomerIdentifier] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [feeInput, setFeeInput] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const sessionKey = open && service ? `${service.id}` : "closed";
  const [prevSessionKey, setPrevSessionKey] = useState<string>(sessionKey);
  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey);
    if (open && service) {
      const minVal = Number(service.min_amount ?? 1);
      const maxVal = Number(service.max_amount ?? 5000);
      const fixed = Array.isArray(service.fixed_amounts) ? service.fixed_amounts : [];
      const initialAmount =
        fixed.length > 0 ? fixed[0] : Math.min(maxVal, Math.max(minVal, 50));

      setCustomerIdentifier("");
      setCustomerName("");
      setAmountInput(String(initialAmount));
      setFeeInput(String(Number(service.customer_fee ?? 0)));
      setError(null);
    }
  }

  useEffect(() => {
    if (!open || !service) return;
    const timer = window.setTimeout(() => {
      identifierInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, service]);

  const quickAmounts = useMemo(() => {
    if (!service) return [];
    const minVal = Number(service.min_amount ?? 1);
    const maxVal = Number(service.max_amount ?? 10000);
    if (Array.isArray(service.fixed_amounts) && service.fixed_amounts.length > 0) {
      return service.fixed_amounts.filter((v) => v >= minVal && v <= maxVal).slice(0, 8);
    }
    const candidates = [10, 20, 50, 100, 200, 500];
    return candidates.filter((v) => v >= minVal && v <= maxVal).slice(0, 5);
  }, [service]);

  if (!open || !service) return null;

  const isVariableFee = Boolean(
    service.allow_variable_fee || service.service_mode === "bill_payment",
  );
  const isRechargeCard = service.service_mode === "recharge_card";
  const minAmount = Number(service.min_amount ?? 1);
  const maxAmount = Number(service.max_amount ?? 10000);
  const parsedFee = isVariableFee
    ? Math.max(0, Number.parseFloat(feeInput) || 0)
    : Number(service.customer_fee ?? 0);
  const customerFee = Number(parsedFee.toFixed(2));
  const parsedAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const lineTotal = Number((parsedAmount + customerFee).toFixed(2));

  const walletBalanceRaw = Number(service.wallet?.current_balance ?? 0);
  const availableWalletBalance = Math.max(0, Number((walletBalanceRaw - reservedWalletAmount).toFixed(2)));
  const hasWallet = Boolean(service.wallet_id && service.wallet?.is_active !== false);
  const hasSufficientWallet = hasWallet && parsedAmount <= availableWalletBalance;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = customerIdentifier.trim();
    if (!trimmedId) {
      setError("يرجى إدخال رقم الهاتف أو كود المشترك.");
      identifierInputRef.current?.focus();
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < minAmount || parsedAmount > maxAmount) {
      setError(`قيمة الشحن يجب أن تكون بين ${minAmount} و ${maxAmount} ${currencySymbol}.`);
      return;
    }
    if (!hasWallet) {
      setError("هذه الخدمة غير مرتبطة بمحفظة صرف مفعلة.");
      return;
    }
    if (!hasSufficientWallet) {
      setError(`رصيد المحفظة المتاح (${availableWalletBalance.toFixed(2)} ${currencySymbol}) لا يكفي لهذه العملية.`);
      return;
    }

    onConfirm({
      service,
      customerIdentifier: trimmedId,
      customerName: customerName.trim(),
      serviceAmount: Number(parsedAmount.toFixed(2)),
      customerFee,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-sky-50/80 dark:bg-sky-950/40 border-b border-sky-100 dark:border-sky-900/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white truncate">
                {service.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {service.provider_name}
                {service.code ? ` • ${service.code}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Wallet Availability Strip */}
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              hasSufficientWallet
                ? "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            <span className="flex items-center gap-1.5 font-bold">
              <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>{service.wallet?.name || "محفظة الصرف"}</span>
            </span>
            <span className="font-mono font-black">
              متاح: {availableWalletBalance.toFixed(2)} {currencySymbol}
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              رقم الهاتف / كود المشترك / رقم الفاتورة *
            </label>
            <div className="relative">
              <Smartphone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={identifierInputRef}
                type="text"
                required
                placeholder="مثال: 05XXXXXXXX أو رقم الاشتراك"
                value={customerIdentifier}
                onChange={(e) => {
                  setCustomerIdentifier(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] pr-9 pl-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              قيمة الشحن / السداد ({currencySymbol}) *
            </label>
            <input
              type="number"
              required
              min={minAmount}
              max={maxAmount}
              step="0.01"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] px-3 py-2 text-sm font-mono font-black text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
            />
            {quickAmounts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {quickAmounts.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setAmountInput(String(val));
                      if (error) setError(null);
                    }}
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                      Number(amountInput) === val
                        ? "bg-sky-600 text-white border-sky-600"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                    }`}
                  >
                    {val} {currencySymbol}
                  </button>
                ))}
              </div>
            )}
            <p className="text-[10px] text-slate-400 mt-1">
              {isRechargeCard
                ? "اختر فئة الكارت الثابتة أو أدخل قيمة ضمن الحد المسموح"
                : `الحد المسموح: ${minAmount} - ${maxAmount} ${currencySymbol}`}
            </p>
          </div>

          {isVariableFee && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ربح / رسوم هذه الفاتورة ({currencySymbol}) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={feeInput}
                onChange={(e) => {
                  setFeeInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="مثال: 5"
                className="w-full min-h-[40px] bg-amber-50/60 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-[8px] px-3 py-1.5 text-sm font-mono font-black text-slate-900 dark:text-white focus:outline-hidden focus:border-amber-500"
              />
              <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                الربح متغير حسب كل فاتورة ويُضاف على إجمالي العميل.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              اسم العميل / ملاحظة (اختياري)
            </label>
            <input
              type="text"
              placeholder="مثال: فاتورة كهرباء المنزل"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[38px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
            />
          </div>

          {/* Calculation Preview */}
          <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>قيمة الخدمة (تُخصم من المحفظة):</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {parsedAmount.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>رسوم الخدمة على العميل:</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {customerFee.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between font-black text-sm pt-1.5 border-t border-slate-200 dark:border-slate-700 text-[#0F4C3A] dark:text-[#4ADE80]">
              <span>المبلغ المضاف للفاتورة:</span>
              <span className="font-mono">
                {lineTotal.toFixed(2)} {currencySymbol}
              </span>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={!hasSufficientWallet}
              className="flex-1 min-h-[42px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 text-white px-4 py-2 rounded-[8px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Zap className="w-4 h-4" />
              <span>إضافة للفاتورة</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
