"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Wallet,
  X,
  Zap,
} from "lucide-react";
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

export function PosDigitalServiceModal({
  open,
  service,
  wallets,
  currencySymbol,
  reservedWalletAmounts,
  onClose,
  onConfirm,
}: PosDigitalServiceModalProps) {
  const primaryAmountRef = useRef<HTMLInputElement | null>(null);
  const identifierInputRef = useRef<HTMLInputElement | null>(null);
  const [customerIdentifier, setCustomerIdentifier] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [walletCostInput, setWalletCostInput] = useState("");
  const [customerPaidInput, setCustomerPaidInput] = useState("");
  const [profitInput, setProfitInput] = useState("0");
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string | null>(null);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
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
      const initialWalletId =
        activeMachineWallets.length === 1
          ? activeMachineWallets[0].id
          : activeMachineWallets.length === 0
            ? (service.wallet_id ?? null)
            : null;
      const firstPreset =
        Array.isArray(service.card_presets) && service.card_presets.length > 0
          ? service.card_presets[0]
          : null;

      setCustomerIdentifier("");
      setCustomerName("");
      setSelectedWalletId(initialWalletId ? String(initialWalletId) : "");
      setShowOptionalDetails(false);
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
    if (!selectedWalletId && activeMachineWallets.length === 1) {
      setSelectedWalletId(String(activeMachineWallets[0].id));
    }
  }, [open, service, selectedWalletId, activeMachineWallets]);

  const isInclusiveMode = service?.fee_mode === "inclusive";
  const isRechargeCard =
    Boolean(service) && (service!.service_mode === "recharge_card" || cardPresets.length > 0);
  const isLockedPreset =
    Boolean(service) && isRechargeCard && cardPresets.length > 0 && !service!.allow_variable_fee;

  useEffect(() => {
    if (!open || !service) return;
    const timer = window.setTimeout(() => {
      if (!isLockedPreset && primaryAmountRef.current) {
        primaryAmountRef.current.focus();
        primaryAmountRef.current.select();
      }
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, service, isLockedPreset, onClose]);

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

  const isVariableFee =
    !isLockedPreset &&
    Boolean(service.allow_variable_fee || service.service_mode === "bill_payment" || isInclusiveMode);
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
  const isSingleWallet = activeMachineWallets.length === 1;
  const maxAvailableAcrossWallets = activeMachineWallets.reduce((max, w) => {
    const avail = Math.max(
      0,
      Number(w.current_balance) - (reservedWalletAmounts[w.id] ?? 0),
    );
    return Math.max(max, avail);
  }, 0);

  const matchesPreset = cardPresets.some(
    (p) =>
      Math.abs(Number(p.wallet_cost) - parsedWalletCost) < 0.01 &&
      Math.abs(Number(p.customer_price) - parsedCustomerPaid) < 0.01,
  );

  const handleInstantPresetSelect = (preset: DigitalCardPreset) => {
    const wCost = Number(preset.wallet_cost);
    const cPaid = Number(preset.customer_price);

    setWalletCostInput(String(wCost));
    setCustomerPaidInput(String(cPaid));
    setProfitInput(String(Number((cPaid - wCost).toFixed(2))));
    setSelectedPresetLabel(preset.label);
    if (error) setError(null);

    if (!isLockedPreset) {
      return;
    }

    if (!hasWallet || !targetWallet) {
      setError("يرجى اختيار ماكينة الدفع أولاً.");
      return;
    }
    if (wCost > availableWalletBalance) {
      setError(
        `رصيد (${targetWallet.name}) المتاح ${availableWalletBalance.toFixed(2)} ${currencySymbol} لا يكفي هذا الكارت (${wCost.toFixed(2)}).`,
      );
      return;
    }

    onConfirm({
      service,
      walletId: targetWallet.id,
      customerIdentifier: customerIdentifier.trim(),
      customerName: customerName.trim() || preset.label,
      serviceAmount: Number(wCost.toFixed(2)),
      customerPaid: Number(cPaid.toFixed(2)),
      customerFee: Number((cPaid - wCost).toFixed(2)),
    });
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
    if (!hasWallet || !targetWallet) {
      setError("يرجى اختيار ماكينة الدفع أولاً.");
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
      setError(`المخصوم من الماكينة يجب أن يكون بين ${minAmount} و ${maxAmount} ${currencySymbol}.`);
      return;
    }
    if (!hasSufficientWallet) {
      setError(`الرصيد المتاح (${availableWalletBalance.toFixed(2)} ${currencySymbol}) لا يكفي لهذه العملية.`);
      return;
    }

    onConfirm({
      service,
      walletId: targetWallet.id,
      customerIdentifier: customerIdentifier.trim(),
      customerName: customerName.trim() || selectedPresetLabel || "",
      serviceAmount: Number(parsedWalletCost.toFixed(2)),
      customerPaid: Number(parsedCustomerPaid.toFixed(2)),
      customerFee: Number((parsedCustomerPaid - parsedWalletCost).toFixed(2)),
    });
  };

  const notePlaceholder = isRechargeCard
    ? "اسم العميل أو ملاحظة (اختياري)"
    : "اسم العميل أو وصف العملية (اختياري)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-auto"
      >
        {/* Compact Header — wraps title cleanly instead of truncating awkwardly */}
        <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/80 flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                {service.name}
              </h3>
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{service.provider_name}</span>
                {!isLockedPreset && (
                  <span className="px-1.5 py-0.2 rounded bg-sky-100/80 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                    {isInclusiveMode ? "الربح داخل المبلغ" : "الربح فوق المبلغ"}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {/* Compact Machine Bar: single pill if 1 wallet, dropdown only if 2+ */}
          {activeMachineWallets.length === 0 ? (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>لا توجد ماكينة دفع أو محفظة مفعّلة حالياً.</span>
            </div>
          ) : isSingleWallet && targetWallet ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200 truncate">
                <Wallet className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                {targetWallet.name}
              </span>
              <span
                dir="ltr"
                className={`font-mono font-black tabular-nums shrink-0 ${
                  availableWalletBalance > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {availableWalletBalance.toFixed(2)} {currencySymbol}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                  <Wallet className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>اختر ماكينة الدفع</span>
                  <span className="text-rose-500">*</span>
                </span>
                {!hasWallet && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                    مطلوب
                  </span>
                )}
              </div>
              <div
                role="radiogroup"
                aria-label="ماكينة الدفع المنفذة"
                className="grid grid-cols-2 gap-2"
              >
                {activeMachineWallets.map((w) => {
                  const avail = Math.max(
                    0,
                    Number(w.current_balance) - (reservedWalletAmounts[w.id] ?? 0),
                  );
                  const isSelected = String(w.id) === selectedWalletId;
                  const isInsufficient =
                    avail <= 0 || (!isLockedPreset && parsedWalletCost > 0 && avail < parsedWalletCost);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedWalletId(String(w.id));
                        if (error) setError(null);
                      }}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer active:scale-[0.98] ${
                        isSelected
                          ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-[#0F4C3A] dark:border-[#22C55E] ring-2 ring-[#0F4C3A]/15 dark:ring-[#22C55E]/20"
                          : !hasWallet
                            ? "bg-white dark:bg-slate-800/70 border-amber-300/80 dark:border-amber-700/70 hover:border-[#0F4C3A] hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                            : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? "bg-[#0F4C3A] dark:bg-[#22C55E] border-[#0F4C3A] dark:border-[#22C55E] text-white dark:text-slate-950"
                              : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {w.name}
                        </span>
                      </div>
                      <div className="mt-1.5 text-right">
                        <span
                          dir="ltr"
                          className={`inline-block text-[11px] font-mono font-black tabular-nums ${
                            isInsufficient
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {avail.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                      {w.plan_type === "target" && Number(w.monthly_target_amount ?? 0) > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {w.current_month_target_met ? (
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                              ✓ تم التارجت
                            </span>
                          ) : (
                            <>
                              <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-amber-500 transition-all"
                                  style={{
                                    width: `${Math.min(100, Math.max(4, Number(w.current_month_progress_pct ?? 0)))}%`,
                                  }}
                                />
                              </div>
                              <p className="text-[9.5px] font-bold text-amber-700 dark:text-amber-300 tabular-nums leading-tight">
                                باقي {Number(w.current_month_remaining ?? 0).toLocaleString("en-US")} للتارجت
                              </p>
                            </>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* MODE A: 1-Click Locked Recharge Cards */}
          {cardPresets.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {isLockedPreset ? "اضغط على الكارت للإضافة الفورية:" : "اختر فئة الكارت:"}
                </span>
                {isLockedPreset && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    {hasWallet ? "ضغطة واحدة" : "اختر الماكينة أولاً"}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {cardPresets.map((preset, idx) => {
                  const wCost = Number(preset.wallet_cost);
                  const cPaid = Number(preset.customer_price);
                  const pProfit = Number((cPaid - wCost).toFixed(2));
                  const canAfford = hasWallet
                    ? wCost <= availableWalletBalance
                    : wCost <= maxAvailableAcrossWallets;
                  const isSelected =
                    !isLockedPreset &&
                    Math.abs(wCost - parsedWalletCost) < 0.01 &&
                    Math.abs(cPaid - parsedCustomerPaid) < 0.01;
                  return (
                    <button
                      key={`${preset.label}-${idx}`}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handleInstantPresetSelect(preset)}
                      className={`p-3 rounded-xl border text-right transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSelected
                          ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-sm"
                          : "bg-slate-50/80 dark:bg-slate-800/60 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A] hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 active:scale-[0.98]"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-xs font-black truncate">{preset.label}</span>
                        <span
                          dir="ltr"
                          className={`text-sm font-mono font-black tabular-nums shrink-0 ${
                            isSelected ? "text-emerald-200" : "text-[#0F4C3A] dark:text-[#4ADE80]"
                          }`}
                        >
                          {cPaid}
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between gap-1 text-[10px] mt-1 tabular-nums ${
                          isSelected ? "text-emerald-100/90" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span>{canAfford ? `تكلفة ${wCost}` : "رصيد غير كافٍ"}</span>
                        <span className={`font-bold ${isSelected ? "text-white" : "text-indigo-600 dark:text-indigo-400"}`}>
                          ربح +{pProfit}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE B: Fast Amount Entry (Hidden for locked 1-click recharge cards!) */}
          {!isLockedPreset && (
            <>
              {quickAmounts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickAmounts.map((val) => {
                    const isActiveChip =
                      Number(isInclusiveMode ? customerPaidInput : walletCostInput) === val;
                    return (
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
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                          isActiveChip
                            ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A]/60"
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    خصم الماكينة
                  </label>
                  <input
                    ref={!isInclusiveMode ? primaryAmountRef : undefined}
                    type="number"
                    dir="ltr"
                    inputMode="decimal"
                    required
                    min="0.01"
                    step="0.01"
                    value={walletCostInput}
                    onChange={(e) => handleWalletCostChange(e.target.value)}
                    className="w-full min-h-[42px] text-center tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1.5 text-sm font-mono font-black text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                    يدفع العميل
                  </label>
                  <input
                    ref={isInclusiveMode ? primaryAmountRef : undefined}
                    type="number"
                    dir="ltr"
                    inputMode="decimal"
                    required
                    min="0.01"
                    step="0.01"
                    value={customerPaidInput}
                    onChange={(e) => handleCustomerPaidChange(e.target.value)}
                    className="w-full min-h-[42px] text-center tabular-nums bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-400 dark:border-emerald-700 rounded-xl px-2 py-1.5 text-sm font-mono font-black text-emerald-900 dark:text-emerald-200 focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-indigo-700 dark:text-indigo-400 mb-1">
                    ربح المحل
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    readOnly={!isVariableFee}
                    value={profitInput}
                    onChange={(e) => handleProfitChange(e.target.value)}
                    className={`w-full min-h-[42px] text-center tabular-nums border rounded-xl px-2 py-1.5 text-sm font-mono font-black focus:outline-hidden ${
                      hasNegativeProfit
                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-700 dark:text-rose-300"
                        : "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 focus:border-indigo-500"
                    } ${!isVariableFee ? "opacity-75 cursor-not-allowed" : ""}`}
                  />
                </div>
              </div>

              {hasNegativeProfit && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 -mt-1">
                  المدفوع أقل من المخصوم من الماكينة ({parsedProfit.toFixed(2)} {currencySymbol}).
                </p>
              )}
              {targetWallet && !hasSufficientWallet && parsedWalletCost > 0 && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 -mt-1">
                  الرصيد المتاح ({availableWalletBalance.toFixed(2)} {currencySymbol}) لا يكفي.
                </p>
              )}
            </>
          )}

          {/* Optional Phone / Customer / Note — NEVER required */}
          <div className="pt-0.5">
            {isLockedPreset ? (
              <button
                type="button"
                onClick={() => {
                  setShowOptionalDetails((prev) => {
                    const next = !prev;
                    if (next) {
                      window.setTimeout(() => identifierInputRef.current?.focus(), 20);
                    }
                    return next;
                  });
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-slate-400 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  {customerIdentifier || customerName
                    ? `رقم / ملاحظة: ${[customerIdentifier, customerName].filter(Boolean).join(" • ")}`
                    : "إضافة رقم هاتف أو ملاحظة قبل الاختيار (اختياري)"}
                </span>
                {showOptionalDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={identifierInputRef}
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    placeholder="01012345678"
                    aria-label="رقم الهاتف أو المشترك (اختياري)"
                    value={customerIdentifier}
                    onChange={(e) => setCustomerIdentifier(e.target.value)}
                    className="w-full min-h-[38px] text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((prev) => !prev)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                    showOptionalDetails || customerName
                      ? "bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  + ملاحظة
                </button>
              </div>
            )}

            {showOptionalDetails && (
              <div className="mt-2 space-y-2">
                {isLockedPreset && (
                  <div className="relative">
                    <Smartphone className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={identifierInputRef}
                      type="text"
                      dir="ltr"
                      autoComplete="off"
                      placeholder="01012345678"
                      aria-label="رقم الهاتف أو المشترك (اختياري)"
                      value={customerIdentifier}
                      onChange={(e) => setCustomerIdentifier(e.target.value)}
                      className="w-full min-h-[38px] text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
                    />
                  </div>
                )}
                <input
                  type="text"
                  placeholder={notePlaceholder}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                />
              </div>
            )}
          </div>

          {/* Footer */}
          {isLockedPreset ? (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={!hasWallet || !hasSufficientWallet || hasNegativeProfit}
                className="flex-1 min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-colors tabular-nums"
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>
                  {!hasWallet && activeMachineWallets.length > 1
                    ? "اختر ماكينة الدفع أولاً"
                    : `إضافة للفاتورة • ${parsedCustomerPaid.toFixed(2)} ${currencySymbol}`}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
