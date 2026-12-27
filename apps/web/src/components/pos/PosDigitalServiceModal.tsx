"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Smartphone, Wallet, X, Zap } from "lucide-react";
import type {
  DigitalCardPreset,
  DigitalService,
  DigitalWallet,
} from "@mo7i/shared-types";

export interface DigitalServiceCartAddition {
  service: DigitalService;
  walletId: number;
  customerIdentifier: string;
  customerName: string;
  serviceAmount: number; // exact amount deducted from machine wallet
  customerPaid: number; // exact cash collected from customer
  customerFee: number; // profit = customerPaid - serviceAmount
}

interface PosDigitalServiceModalProps {
  open: boolean;
  service: DigitalService | null;
  wallets: DigitalWallet[];
  currencySymbol: string;
  reservedWalletAmounts: Record<number, number>;
  onClose: () => void;
  onConfirm: (payload: DigitalServiceCartAddition) => void;
}

const DEFAULT_EXAMPLE_HINT = "مثال: 010XXXXXXXX أو رقم الاشتراك";

export function PosDigitalServiceModal({
  open,
  service,
  wallets,
  currencySymbol,
  reservedWalletAmounts,
  onClose,
  onConfirm,
}: PosDigitalServiceModalProps) {
  const identifierInputRef = useRef<HTMLInputElement | null>(null);
  const [customerIdentifier, setCustomerIdentifier] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [walletCostInput, setWalletCostInput] = useState("");
  const [customerPaidInput, setCustomerPaidInput] = useState("");
  const [profitInput, setProfitInput] = useState("0");
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeMachineWallets = useMemo(() => {
    const machines = wallets.filter(
      (w) => w.is_active && (w.wallet_type ?? "machine") === "machine",
    );
    if (machines.length > 0) return machines;
    return wallets.filter((w) => w.is_active);
  }, [wallets]);

  const cardPresets: DigitalCardPreset[] = useMemo(() => {
    if (!service || !Array.isArray(service.card_presets)) return [];
    return service.card_presets.filter(
      (p) => Number(p.customer_price) > 0 && Number(p.wallet_cost) > 0,
    );
  }, [service]);

  const sessionKey = open && service ? `${service.id}` : "closed";
  const [prevSessionKey, setPrevSessionKey] = useState<string>(sessionKey);
  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey);
    if (open && service) {
      const preferredWalletId =
        service.wallet_id && activeMachineWallets.some((w) => w.id === service.wallet_id)
          ? service.wallet_id
          : (service.wallet_id ?? activeMachineWallets[0]?.id ?? null);
      const firstPreset =
        Array.isArray(service.card_presets) && service.card_presets.length > 0
          ? service.card_presets[0]
          : null;

      setCustomerIdentifier("");
      setCustomerName("");
      setSelectedWalletId(preferredWalletId ? String(preferredWalletId) : "");
      setError(null);

      if (firstPreset) {
        const wCost = Number(firstPreset.wallet_cost);
        const cPaid = Number(firstPreset.customer_price);
        setWalletCostInput(String(wCost));
        setCustomerPaidInput(String(cPaid));
        setProfitInput(String(Number((cPaid - wCost).toFixed(2))));
        setSelectedPresetLabel(firstPreset.label);
      } else {
        const minVal = Number(service.min_amount ?? 1);
        const maxVal = Number(service.max_amount ?? 5000);
        const fixed = Array.isArray(service.fixed_amounts) ? service.fixed_amounts : [];
        const baseAmt = fixed.length > 0 ? fixed[0] : Math.min(maxVal, Math.max(minVal, 50));
        const defaultFee = Number(service.customer_fee ?? 0);
        const isInclusive = service.fee_mode === "inclusive";
        const initialCost = isInclusive
          ? Number(Math.max(0, baseAmt - defaultFee).toFixed(2))
          : baseAmt;
        const initialPaid = isInclusive
          ? baseAmt
          : Number((baseAmt + defaultFee).toFixed(2));
        setWalletCostInput(String(initialCost));
        setCustomerPaidInput(String(initialPaid));
        setProfitInput(String(Number((initialPaid - initialCost).toFixed(2))));
        setSelectedPresetLabel(null);
      }
    }
  }

  useEffect(() => {
    if (!open || !service) return;
    if (!selectedWalletId && activeMachineWallets.length > 0) {
      const preferred =
        service.wallet_id && activeMachineWallets.some((w) => w.id === service.wallet_id)
          ? service.wallet_id
          : activeMachineWallets[0].id;
      setSelectedWalletId(String(preferred));
    }
  }, [open, service, selectedWalletId, activeMachineWallets]);

  useEffect(() => {
    if (!open || !service) return;
    const timer = window.setTimeout(() => {
      identifierInputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, service, onClose]);

  const quickAmounts = useMemo(() => {
    if (!service || cardPresets.length > 0) return [];
    const minVal = Number(service.min_amount ?? 1);
    const maxVal = Number(service.max_amount ?? 10000);
    if (Array.isArray(service.fixed_amounts) && service.fixed_amounts.length > 0) {
      return service.fixed_amounts.filter((v) => v >= minVal && v <= maxVal).slice(0, 8);
    }
    const candidates = [10, 20, 50, 100, 200, 500];
    return candidates.filter((v) => v >= minVal && v <= maxVal).slice(0, 5);
  }, [service, cardPresets.length]);

  if (!open || !service) return null;

  const isInclusiveMode = service.fee_mode === "inclusive";
  const isRechargeCard = service.service_mode === "recharge_card" || cardPresets.length > 0;
  const isLockedPreset = isRechargeCard && cardPresets.length > 0 && !service.allow_variable_fee;
  const isVariableFee = !isLockedPreset && Boolean(
    service.allow_variable_fee || service.service_mode === "bill_payment" || isInclusiveMode,
  );
  const minAmount = Number(service.min_amount ?? 1);
  const maxAmount = Number(service.max_amount ?? 10000);

  const parsedWalletCost = Math.max(0, Number.parseFloat(walletCostInput) || 0);
  const parsedCustomerPaid = Math.max(0, Number.parseFloat(customerPaidInput) || 0);
  const parsedProfit = Number((parsedCustomerPaid - parsedWalletCost).toFixed(2));
  const hasNegativeProfit = parsedCustomerPaid > 0 && parsedWalletCost > 0 && parsedProfit < 0;

  const targetWallet =
    activeMachineWallets.find((w) => String(w.id) === selectedWalletId) ??
    (service.wallet && service.wallet.id === Number(selectedWalletId)
      ? service.wallet
      : null);
  const reservedForWallet = targetWallet ? (reservedWalletAmounts[targetWallet.id] ?? 0) : 0;
  const walletBalanceRaw = Number(targetWallet?.current_balance ?? 0);
  const availableWalletBalance = Math.max(
    0,
    Number((walletBalanceRaw - reservedForWallet).toFixed(2)),
  );
  const hasWallet = Boolean(targetWallet && targetWallet.is_active !== false);
  const hasSufficientWallet = hasWallet && parsedWalletCost <= availableWalletBalance;

  const matchesPreset = cardPresets.some(
    (p) =>
      Math.abs(Number(p.wallet_cost) - parsedWalletCost) < 0.01 &&
      Math.abs(Number(p.customer_price) - parsedCustomerPaid) < 0.01,
  );

  const applyCardPreset = (preset: DigitalCardPreset) => {
    const wCost = Number(preset.wallet_cost);
    const cPaid = Number(preset.customer_price);
    setWalletCostInput(String(wCost));
    setCustomerPaidInput(String(cPaid));
    setProfitInput(String(Number((cPaid - wCost).toFixed(2))));
    setSelectedPresetLabel(preset.label);
    if (error) setError(null);
  };

  const handleWalletCostChange = (raw: string) => {
    setWalletCostInput(raw);
    setSelectedPresetLabel(null);
    const wCost = Number.parseFloat(raw) || 0;
    if (isInclusiveMode) {
      const cPaid = Number.parseFloat(customerPaidInput) || 0;
      setProfitInput(String(Number((cPaid - wCost).toFixed(2))));
    } else {
      const prof = Number.parseFloat(profitInput) || 0;
      setCustomerPaidInput(String(Number((wCost + prof).toFixed(2))));
    }
    if (error) setError(null);
  };

  const handleCustomerPaidChange = (raw: string) => {
    setCustomerPaidInput(raw);
    setSelectedPresetLabel(null);
    const cPaid = Number.parseFloat(raw) || 0;
    const wCost = Number.parseFloat(walletCostInput) || 0;
    setProfitInput(String(Number((cPaid - wCost).toFixed(2))));
    if (error) setError(null);
  };

  const handleProfitChange = (raw: string) => {
    setProfitInput(raw);
    setSelectedPresetLabel(null);
    const prof = Number.parseFloat(raw) || 0;
    if (isInclusiveMode) {
      const cPaid = Number.parseFloat(customerPaidInput) || 0;
      setWalletCostInput(String(Number(Math.max(0, cPaid - prof).toFixed(2))));
    } else {
      const wCost = Number.parseFloat(walletCostInput) || 0;
      setCustomerPaidInput(String(Number((wCost + prof).toFixed(2))));
    }
    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = customerIdentifier.trim();
    if (!trimmedId) {
      setError("يرجى إدخال رقم الهاتف أو كود المشترك.");
      identifierInputRef.current?.focus();
      return;
    }
    if (!hasWallet || !targetWallet) {
      setError("يرجى اختيار ماكينة دفع / محفظة مفعلة.");
      return;
    }
    if (parsedWalletCost <= 0 || parsedCustomerPaid <= 0) {
      setError("يرجى إدخال مبالغ صحيحة أكبر من صفر.");
      return;
    }
    if (parsedCustomerPaid < parsedWalletCost) {
      setError("المبلغ المدفوع من العميل لا يمكن أن يكون أقل من المخصوم من الماكينة.");
      return;
    }
    if (!matchesPreset && (parsedWalletCost < minAmount || parsedWalletCost > maxAmount)) {
      setError(`المبلغ المخصوم من الماكينة يجب أن يكون بين ${minAmount} و ${maxAmount} ${currencySymbol}.`);
      return;
    }
    if (!hasSufficientWallet) {
      setError(`رصيد الماكينة المتاح (${availableWalletBalance.toFixed(2)} ${currencySymbol}) لا يكفي لهذه العملية.`);
      return;
    }

    onConfirm({
      service,
      walletId: targetWallet.id,
      customerIdentifier: trimmedId,
      customerName: customerName.trim() || selectedPresetLabel || "",
      serviceAmount: Number(parsedWalletCost.toFixed(2)),
      customerPaid: Number(parsedCustomerPaid.toFixed(2)),
      customerFee: Number((parsedCustomerPaid - parsedWalletCost).toFixed(2)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-auto"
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
                {!service.wallet_id ? " • كل الماكينات" : ""}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {/* Machine Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              ماكينة الدفع المنفذة *
            </label>
            <select
              required
              value={selectedWalletId}
              onChange={(e) => {
                setSelectedWalletId(e.target.value);
                if (error) setError(null);
              }}
              className={`w-full min-h-[40px] border rounded-[8px] px-3 py-1.5 text-xs font-bold ${
                hasSufficientWallet
                  ? "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
              }`}
            >
              <option value="">اختر ماكينة...</option>
              {activeMachineWallets.map((w) => {
                const avail = Math.max(
                  0,
                  Number(w.current_balance) - (reservedWalletAmounts[w.id] ?? 0),
                );
                return (
                  <option key={w.id} value={w.id}>
                    {w.name} — متاح: {avail.toFixed(2)} {currencySymbol}
                  </option>
                );
              })}
            </select>
            {activeMachineWallets.length === 0 ? (
              <p className="mt-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                لا توجد ماكينة دفع أو محفظة مفعّلة حالياً.
              </p>
            ) : targetWallet && !hasSufficientWallet ? (
              <p className="mt-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                الرصيد المتاح ({availableWalletBalance.toFixed(2)} {currencySymbol}) لا يكفي للمبلغ المطلوب.
              </p>
            ) : null}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              رقم الهاتف / كود المشترك / رقم الفاتورة *
            </label>
            <div className="relative">
              <Smartphone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={identifierInputRef}
                type="text"
                dir="ltr"
                autoComplete="off"
                required
                placeholder={DEFAULT_EXAMPLE_HINT}
                value={customerIdentifier}
                onChange={(e) => {
                  setCustomerIdentifier(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[40px] text-right bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] pr-9 pl-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
              />
            </div>
          </div>

          {/* 1-Click Structured Card Presets */}
          {cardPresets.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                اختر الكارت (ضغطة واحدة)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {cardPresets.map((preset, idx) => {
                  const isSelected =
                    Math.abs(Number(preset.wallet_cost) - parsedWalletCost) < 0.01 &&
                    Math.abs(Number(preset.customer_price) - parsedCustomerPaid) < 0.01;
                  const pProfit = Number(
                    (Number(preset.customer_price) - Number(preset.wallet_cost)).toFixed(2),
                  );
                  return (
                    <button
                      key={`${preset.label}-${idx}`}
                      type="button"
                      onClick={() => applyCardPreset(preset)}
                      className={`p-2 rounded-xl border text-right transition cursor-pointer ${
                        isSelected
                          ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                          : "bg-violet-50/60 dark:bg-violet-950/25 text-slate-800 dark:text-slate-100 border-violet-200 dark:border-violet-800/70 hover:border-violet-400"
                      }`}
                    >
                      <div className="text-xs font-black truncate">{preset.label}</div>
                      <div
                        className={`flex items-center justify-between text-[10px] font-mono mt-0.5 ${
                          isSelected ? "text-violet-100" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span>م: {preset.wallet_cost}</span>
                        <span>ر: +{pProfit}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3-Way Calculator: Machine Cost / Customer Paid / Profit */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                المخصوم من الماكينة *
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                readOnly={isLockedPreset}
                value={walletCostInput}
                onChange={(e) => handleWalletCostChange(e.target.value)}
                className={`w-full min-h-[38px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] px-2 py-1.5 text-xs font-mono font-black text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 ${
                  isLockedPreset ? "opacity-80 cursor-not-allowed" : ""
                }`}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                المدفوع من العميل *
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                readOnly={isLockedPreset}
                value={customerPaidInput}
                onChange={(e) => handleCustomerPaidChange(e.target.value)}
                className={`w-full min-h-[38px] bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700 rounded-[8px] px-2 py-1.5 text-xs font-mono font-black text-emerald-800 dark:text-emerald-200 focus:outline-hidden focus:border-emerald-500 ${
                  isLockedPreset ? "opacity-80 cursor-not-allowed" : ""
                }`}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                ربح المحل
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                readOnly={!isVariableFee}
                value={profitInput}
                onChange={(e) => handleProfitChange(e.target.value)}
                className={`w-full min-h-[38px] border rounded-[8px] px-2 py-1.5 text-xs font-mono font-black focus:outline-hidden ${
                  hasNegativeProfit
                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-700 dark:text-rose-300"
                    : "bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 focus:border-indigo-500"
                } ${!isVariableFee ? "opacity-80 cursor-not-allowed" : ""}`}
              />
            </div>
          </div>

          {hasNegativeProfit && (
            <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 -mt-1.5">
              المبلغ المدفوع من العميل أقل من المخصوم من الماكينة ({parsedProfit.toFixed(2)} {currencySymbol}).
            </p>
          )}

          {quickAmounts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickAmounts.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    if (isInclusiveMode) {
                      const rawProfit = Number.parseFloat(profitInput);
                      const keepProfit =
                        Number.isFinite(rawProfit) && rawProfit >= 0
                          ? rawProfit
                          : Number(service.customer_fee ?? 0);
                      const safeProfit = keepProfit <= val ? keepProfit : 0;
                      setCustomerPaidInput(String(val));
                      setProfitInput(String(Number(safeProfit.toFixed(2))));
                      setWalletCostInput(String(Number(Math.max(0, val - safeProfit).toFixed(2))));
                      setSelectedPresetLabel(null);
                      if (error) setError(null);
                    } else {
                      handleWalletCostChange(String(val));
                    }
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                    Number(isInclusiveMode ? customerPaidInput : walletCostInput) === val
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                  }`}
                >
                  {val} {currencySymbol}
                </button>
              ))}
            </div>
          )}

          <p className="text-[10px] text-slate-400">
            {cardPresets.length > 0
              ? isLockedPreset
                ? "أسعار وتكلفة الكروت محددة مسبقاً ومقفلة لمنع الأخطاء."
                : "السعر والمخصوم من الماكينة والربح محسوبون تلقائياً لكل كارت مع إمكانية التعديل."
              : isInclusiveMode
                ? "الربح داخل المبلغ: مثال كرت كهرباء — العميل دفع 100 والماكينة 95.2 ← الربح 4.8."
                : "الربح فوق المبلغ: مثال فاتورة نت — الماكينة 437 + الربح 8 = العميل يدفع 445."}
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              اسم العميل / ملاحظة (اختياري)
            </label>
            <input
              type="text"
              placeholder="مثال: فاتورة كهرباء المنزل"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-[8px] px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
            />
          </div>

          {/* Calculation Preview */}
          <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>يُخصم من الماكينة:</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                -{parsedWalletCost.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>ربح المحل:</span>
              <span
                className={`font-mono font-bold ${
                  parsedProfit >= 0
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {parsedProfit >= 0 ? "+" : ""}
                {parsedProfit.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between font-black text-sm pt-1.5 border-t border-slate-200 dark:border-slate-700 text-[#0F4C3A] dark:text-[#4ADE80]">
              <span>المبلغ المضاف للفاتورة (الدرج):</span>
              <span className="font-mono">
                {parsedCustomerPaid.toFixed(2)} {currencySymbol}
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
              disabled={!hasSufficientWallet || hasNegativeProfit}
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
