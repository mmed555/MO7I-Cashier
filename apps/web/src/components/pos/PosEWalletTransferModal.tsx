"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { DigitalTransactionDirection, DigitalWallet } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";

function computeWalletFee(
  type: "percentage" | "fixed" | undefined,
  rate: number | string | undefined,
  amount: number,
): number {
  const numericRate = Number.parseFloat(String(rate ?? 0)) || 0;
  if (amount <= 0) return 0;
  if ((type ?? "percentage") === "percentage") {
    return Number(((amount * numericRate) / 100).toFixed(2));
  }
  return Number(numericRate.toFixed(2));
}

interface PickerCustomer {
  id: number;
  name: string;
  code?: string | null;
  phone?: string | null;
  phone_1?: string | null;
  phone_2?: string | null;
  current_balance: number | string;
}

function parseCustomerList(payload: unknown): PickerCustomer[] {
  if (Array.isArray(payload)) return payload as PickerCustomer[];
  if (payload && typeof payload === "object" && "data" in payload) {
    const nested = (payload as { data?: unknown }).data;
    if (Array.isArray(nested)) return nested as PickerCustomer[];
  }
  return [];
}

function getCustomerPhone(customer: PickerCustomer): string {
  return customer.phone_1 || customer.phone_2 || customer.phone || "";
}

function getBalanceBadgeMeta(balance: number, currencySymbol: string): {
  label: string;
  className: string;
} {
  if (balance > 0.005) {
    return {
      label: `مدين ${formatArNumber(balance)} ${currencySymbol}`,
      className:
        "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/80",
    };
  }
  if (balance < -0.005) {
    return {
      label: `دائن ${formatArNumber(Math.abs(balance))} ${currencySymbol}`,
      className:
        "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80",
    };
  }
  return {
    label: "متزن",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };
}

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export interface EWalletTransferSuccessPayload {
  wallet?: DigitalWallet;
  walletName?: string;
  direction: DigitalTransactionDirection;
  amount: number;
  fee: number;
  cashAmount: number;
  customerCreditAmount?: number;
  customerName?: string | null;
  customerNewBalance?: number | null;
  transactionRef?: string;
  customerIdentifier: string;
  notes?: string | null;
  createdAt?: string;
  shouldPrintReceipt?: boolean;
}

interface PosEWalletTransferModalProps {
  open: boolean;
  wallet: DigitalWallet | null;
  initialDirection: DigitalTransactionDirection;
  shiftId?: number | null;
  currencySymbol: string;
  onClose: () => void;
  onSuccess: (payload: EWalletTransferSuccessPayload) => void;
}

export function PosEWalletTransferModal({
  open,
  wallet,
  initialDirection,
  shiftId = null,
  currencySymbol,
  onClose,
  onSuccess,
}: PosEWalletTransferModalProps) {
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const [direction, setDirection] = useState<DigitalTransactionDirection>(initialDirection);
  const [amountInput, setAmountInput] = useState("");
  const [feeInput, setFeeInput] = useState("0");
  const [feeManuallyEdited, setFeeManuallyEdited] = useState(false);
  const [customerIdentifier, setCustomerIdentifier] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Split cash + customer-account settlement (receive mode only)
  const [splitSectionOpen, setSplitSectionOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<PickerCustomer[]>([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSearchError, setCustomerSearchError] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<PickerCustomer | null>(null);
  const [cashOutInput, setCashOutInput] = useState("0");

  const sessionKey = open && wallet ? `${wallet.id}-${initialDirection}` : "closed";
  const [prevSessionKey, setPrevSessionKey] = useState<string>(sessionKey);
  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey);
    if (open && wallet) {
      setDirection(initialDirection);
      setAmountInput("");
      setFeeInput("0");
      setFeeManuallyEdited(false);
      setCustomerIdentifier("");
      setCustomerName("");
      setNotes("");
      setShowOptionalDetails(false);
      setSubmitting(false);
      setError(null);
      setSplitSectionOpen(false);
      setCustomerSearch("");
      setCustomerResults([]);
      setCustomerLoading(false);
      setCustomerSearchError(null);
      setSelectedCustomer(null);
      setCashOutInput("0");
    }
  }

  useEffect(() => {
    if (!open || !wallet) return;
    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, wallet, submitting, onClose]);

  useEffect(() => {
    if (!open || !wallet || direction !== "in" || !splitSectionOpen || selectedCustomer) {
      return;
    }

    const controller = new AbortController();
    const term = customerSearch.trim();
    const timer = window.setTimeout(async () => {
      setCustomerLoading(true);
      setCustomerSearchError(null);
      try {
        const res = await fetch(
          `${API_BASE}/customers?search=${encodeURIComponent(term)}&per_page=15`,
          { headers: getAuthHeaders(), signal: controller.signal },
        );
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setCustomerSearchError(json?.message || "تعذر تحميل قائمة العملاء.");
          setCustomerResults([]);
          return;
        }
        setCustomerResults(parseCustomerList(json?.data));
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setCustomerSearchError("تعذر الاتصال بالخادم للبحث عن العملاء.");
          setCustomerResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCustomerLoading(false);
        }
      }
    }, term ? 220 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, wallet, direction, splitSectionOpen, selectedCustomer, customerSearch]);

  if (!open || !wallet) return null;

  const isReceive = direction === "in";
  const walletBalance = Number(wallet.current_balance ?? 0);
  const feeType = isReceive ? wallet.receive_fee_type : wallet.send_fee_type;
  const feeRate = isReceive ? wallet.receive_fee_rate : wallet.send_fee_rate;
  const per1000 = computeWalletFee(feeType, feeRate, 1000);

  const parsedAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const autoFee = computeWalletFee(feeType, feeRate, parsedAmount);
  const effectiveFee = feeManuallyEdited
    ? Math.max(0, Number.parseFloat(feeInput) || 0)
    : autoFee;
  const netAmount = isReceive
    ? Math.max(0, Number((parsedAmount - effectiveFee).toFixed(2)))
    : Number((parsedAmount + effectiveFee).toFixed(2));

  const isCustomerLinked = isReceive && selectedCustomer !== null;
  const rawCashOut = cashOutInput.trim() === "" ? 0 : Number.parseFloat(cashOutInput);
  const safeCashOut = Number.isFinite(rawCashOut) ? Math.max(0, Number(rawCashOut.toFixed(2))) : 0;
  const cashOutExceedsNet = isCustomerLinked && safeCashOut > netAmount + 0.0001;
  const cashAmount = isCustomerLinked ? safeCashOut : netAmount;
  const customerCreditAmount = isCustomerLinked
    ? Math.max(0, Number((netAmount - cashAmount).toFixed(2)))
    : 0;

  const selectedCustomerBalance = selectedCustomer
    ? Number(selectedCustomer.current_balance ?? 0)
    : 0;
  const projectedCustomerBalance = isCustomerLinked
    ? Number((selectedCustomerBalance - customerCreditAmount).toFixed(2))
    : 0;
  const projectedWalletBalance = isReceive
    ? Number((walletBalance + parsedAmount).toFixed(2))
    : Number((walletBalance - parsedAmount).toFixed(2));

  const feeExceedsAmount = isReceive && parsedAmount > 0 && effectiveFee > parsedAmount;
  const insufficientBalance = !isReceive && parsedAmount > walletBalance;
  const canSubmit =
    !submitting &&
    wallet.is_active !== false &&
    parsedAmount >= 1 &&
    !feeExceedsAmount &&
    !insufficientBalance &&
    !cashOutExceedsNet;

  const handleDirectionChange = (next: DigitalTransactionDirection) => {
    setDirection(next);
    setFeeManuallyEdited(false);
    setError(null);
    const nextFeeType = next === "in" ? wallet.receive_fee_type : wallet.send_fee_type;
    const nextFeeRate = next === "in" ? wallet.receive_fee_rate : wallet.send_fee_rate;
    const nextAutoFee = computeWalletFee(nextFeeType, nextFeeRate, parsedAmount);
    setFeeInput(String(nextAutoFee));
  };

  const handleAmountChange = (raw: string) => {
    setAmountInput(raw);
    if (error) setError(null);
    if (!feeManuallyEdited) {
      const nextAmount = Math.max(0, Number.parseFloat(raw) || 0);
      setFeeInput(String(computeWalletFee(feeType, feeRate, nextAmount)));
    }
  };

  const handleSelectCustomer = (customer: PickerCustomer) => {
    setSelectedCustomer(customer);
    setCashOutInput("0");
    setError(null);
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setCashOutInput("0");
    setError(null);
  };

  const submitTransfer = async (shouldPrint: boolean) => {
    if (parsedAmount < 1) {
      setError("يرجى إدخال مبلغ صحيح (1 على الأقل).");
      return;
    }
    if (feeExceedsAmount) {
      setError("رسوم الاستقبال لا يمكن أن تتجاوز قيمة المبلغ المستلم.");
      return;
    }
    if (cashOutExceedsNet) {
      setError(
        `المبلغ المصروف كاش (${formatArNumber(cashAmount)}) لا يمكن أن يتجاوز صافي العملية (${formatArNumber(netAmount)}).`,
      );
      return;
    }
    if (insufficientBalance) {
      setError(
        `رصيد المحفظة (${formatArNumber(walletBalance)} ${currencySymbol}) لا يكفي هذا التحويل.`,
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const cleanId = customerIdentifier.trim();
      const cleanNotes = notes.trim() || null;
      const bodyPayload: Record<string, unknown> = {
        direction,
        amount: parsedAmount,
        customer_fee: effectiveFee,
        customer_identifier: cleanId,
        customer_name: customerName.trim() || null,
        shift_id: shiftId ?? null,
        notes: cleanNotes,
      };

      if (isCustomerLinked && selectedCustomer) {
        bodyPayload.customer_id = selectedCustomer.id;
        bodyPayload.cash_out_amount = cashAmount;
      }

      const res = await fetch(`${API_BASE}/digital-wallets/${wallet.id}/transfer`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.message || "تعذر تنفيذ حركة المحفظة.");
        return;
      }

      onSuccess({
        wallet: json.wallet,
        walletName: json.wallet?.name ?? wallet.name,
        direction,
        amount: parsedAmount,
        fee: effectiveFee,
        cashAmount,
        customerCreditAmount: isCustomerLinked ? customerCreditAmount : 0,
        customerName:
          json.customer?.name ??
          (isCustomerLinked ? selectedCustomer?.name : null) ??
          (customerName.trim() || null),
        customerNewBalance:
          typeof json.customer?.current_balance === "number"
            ? json.customer.current_balance
            : isCustomerLinked
              ? projectedCustomerBalance
              : null,
        transactionRef: json.data?.transaction_ref,
        customerIdentifier: cleanId || json.data?.customer_identifier || "",
        notes: cleanNotes,
        createdAt: json.data?.created_at ?? new Date().toISOString(),
        shouldPrintReceipt: shouldPrint,
      });
    } catch {
      setError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitTransfer(false);
  };

  const selectedBalanceMeta = selectedCustomer
    ? getBalanceBadgeMeta(selectedCustomerBalance, currencySymbol)
    : null;
  const projectedBalanceMeta = selectedCustomer
    ? getBalanceBadgeMeta(projectedCustomerBalance, currencySymbol)
    : null;

  const submitLabel = (() => {
    if (parsedAmount <= 0) {
      return isReceive ? "تأكيد سحب / استقبال" : "تأكيد إيداع / تحويل";
    }
    if (!isReceive) {
      return `تأكيد تحويل • تحصيل ${formatArNumber(cashAmount)} ${currencySymbol}`;
    }
    if (isCustomerLinked) {
      if (customerCreditAmount > 0 && cashAmount > 0) {
        return `تأكيد • كاش ${formatArNumber(cashAmount)} + لحسابه ${formatArNumber(customerCreditAmount)}`;
      }
      if (customerCreditAmount > 0) {
        return `تأكيد • لحساب العميل ${formatArNumber(customerCreditAmount)} ${currencySymbol}`;
      }
    }
    return `تأكيد سحب • صرف ${formatArNumber(cashAmount)} ${currencySymbol}`;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto print:hidden"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/80 flex items-start justify-between gap-2.5 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 mt-0.5 ${
                isReceive ? "bg-emerald-600" : "bg-rose-600"
              }`}
            >
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                {wallet.name}
              </h3>
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums" dir="ltr">
                  الرصيد: {formatArNumber(walletBalance)} {currencySymbol}
                </span>
                {wallet.account_number && (
                  <span dir="ltr" className="font-mono text-[10px]">
                    {wallet.account_number}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto">
          {/* Two-way direction switch */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleDirectionChange("in")}
              className={`min-h-[38px] rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isReceive
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
              <span>سحب / استقبال</span>
            </button>
            <button
              type="button"
              onClick={() => handleDirectionChange("out")}
              className={`min-h-[38px] rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                !isReceive
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              <span>إيداع / تحويل</span>
            </button>
          </div>

          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-snug">
            <Info className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <span>
              تُسجَّل العملية فوراً في المحفظة والدرج كحركة مستقلة ولا تُضاف إلى سلة الفاتورة.
            </span>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick amount chips */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((val) => {
              const isActive = parsedAmount === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAmountChange(String(val))}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                    isActive
                      ? isReceive
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>

          {/* Amount & editable profit/fee */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                المبلغ ({currencySymbol})
              </label>
              <input
                ref={amountInputRef}
                type="number"
                dir="ltr"
                inputMode="decimal"
                required
                min="1"
                step="0.01"
                placeholder="1000"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                className="w-full min-h-[44px] text-center tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-base font-mono font-black text-slate-900 dark:text-white focus:outline-hidden focus:border-emerald-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                  الرسوم / الربح
                </label>
                {feeManuallyEdited ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFeeManuallyEdited(false);
                      setFeeInput(String(autoFee));
                    }}
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>افتراضي</span>
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {formatArNumber(per1000)}/1000
                  </span>
                )}
              </div>
              <input
                type="number"
                dir="ltr"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={feeManuallyEdited ? feeInput : String(autoFee)}
                onChange={(e) => {
                  setFeeManuallyEdited(true);
                  setFeeInput(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[44px] text-center tabular-nums bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-700 rounded-xl px-2.5 py-2 text-base font-mono font-black text-indigo-800 dark:text-indigo-200 focus:outline-hidden focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Optional customer-account split section (receive mode only) */}
          {isReceive && (
            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden">
              <button
                type="button"
                aria-expanded={splitSectionOpen || isCustomerLinked}
                onClick={() => setSplitSectionOpen((prev) => !prev)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/50 dark:hover:bg-indigo-900/30 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {isCustomerLinked ? (
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Users className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {selectedCustomer
                      ? `مرتبط بحساب: ${selectedCustomer.name}`
                      : "إيداع في حساب عميل (تقسيم مع الكاش)"}
                  </span>
                </span>
                {splitSectionOpen || isCustomerLinked ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>

              {(splitSectionOpen || isCustomerLinked) && (
                <div className="px-3 pb-3 pt-1.5 space-y-2.5 border-t border-indigo-200/60 dark:border-indigo-800/50">
                  {!selectedCustomer ? (
                    <div className="space-y-1.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder="ابحث باسم العميل أو الهاتف أو الكود..."
                          aria-label="البحث عن عميل"
                          value={customerSearch}
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          className="w-full min-h-[38px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800">
                        {customerLoading ? (
                          <div className="py-3 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>جاري البحث...</span>
                          </div>
                        ) : customerSearchError ? (
                          <div className="py-2.5 px-3 text-center text-[11px] font-bold text-rose-600 dark:text-rose-400">
                            {customerSearchError}
                          </div>
                        ) : customerResults.length === 0 ? (
                          <div className="py-2.5 px-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                            لا يوجد عملاء مطابقون
                          </div>
                        ) : (
                          customerResults.map((c) => {
                            const bal = Number(c.current_balance ?? 0);
                            const phone = getCustomerPhone(c);
                            const badge = getBalanceBadgeMeta(bal, currencySymbol);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleSelectCustomer(c)}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-start hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 cursor-pointer transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {c.name}
                                  </div>
                                  {phone && (
                                    <div dir="ltr" className="text-[10px] font-mono text-slate-500 dark:text-slate-400 text-end">
                                      {phone}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 rounded-md border text-[10px] font-bold tabular-nums ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {/* Selected customer card */}
                      <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {selectedCustomer.name}
                            </span>
                            {selectedBalanceMeta && (
                              <span
                                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold tabular-nums ${selectedBalanceMeta.className}`}
                              >
                                {selectedBalanceMeta.label}
                              </span>
                            )}
                          </div>
                          {getCustomerPhone(selectedCustomer) && (
                            <div dir="ltr" className="text-[10px] font-mono text-slate-500 dark:text-slate-400 text-end mt-0.5">
                              {getCustomerPhone(selectedCustomer)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleClearCustomer}
                          aria-label="إزالة العميل المختار"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Cash out from drawer input + quick split chips */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                            <Banknote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>المصروف كاش من الدرج ({currencySymbol})</span>
                          </label>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            الصافي: {formatArNumber(netAmount)}
                          </span>
                        </div>
                        <input
                          type="number"
                          dir="ltr"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          value={cashOutInput}
                          onChange={(e) => {
                            setCashOutInput(e.target.value);
                            if (error) setError(null);
                          }}
                          className={`w-full min-h-[40px] text-center tabular-nums rounded-xl px-2.5 py-1.5 text-sm font-mono font-black border focus:outline-hidden ${
                            cashOutExceedsNet
                              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-700 text-rose-700 dark:text-rose-300"
                              : "bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:border-emerald-500"
                          }`}
                        />
                        <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCashOutInput("0");
                              if (error) setError(null);
                            }}
                            className={`min-h-[30px] rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              cashAmount === 0
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                            }`}
                          >
                            الكل لحسابه
                          </button>
                          <button
                            type="button"
                            disabled={netAmount <= 0}
                            onClick={() => {
                              setCashOutInput(String(Number((netAmount / 2).toFixed(2))));
                              if (error) setError(null);
                            }}
                            className="min-h-[30px] rounded-lg border text-[11px] font-bold cursor-pointer transition-colors bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400 disabled:opacity-50"
                          >
                            نصف المبلغ
                          </button>
                          <button
                            type="button"
                            disabled={netAmount <= 0}
                            onClick={() => {
                              setCashOutInput(String(netAmount));
                              if (error) setError(null);
                            }}
                            className={`min-h-[30px] rounded-lg border text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                              netAmount > 0 && Math.abs(cashAmount - netAmount) < 0.001
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                            }`}
                          >
                            الكل كاش
                          </button>
                        </div>
                        {cashOutExceedsNet && (
                          <p className="mt-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                            المصروف كاش لا يمكن أن يتجاوز الصافي ({formatArNumber(netAmount)} {currencySymbol}).
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Concise live cash, customer credit & wallet impact strip */}
          {feeExceedsAmount || insufficientBalance || cashOutExceedsNet ? (
            <div className="px-3 py-2 rounded-xl border text-xs font-bold bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300">
              {feeExceedsAmount
                ? "الرسوم لا يمكن أن تتجاوز المبلغ."
                : cashOutExceedsNet
                  ? `المبلغ المصروف كاش يتجاوز صافي العملية (${formatArNumber(netAmount)} ${currencySymbol}).`
                  : `الرصيد (${formatArNumber(walletBalance)}) غير كافٍ للتحويل.`}
            </div>
          ) : isCustomerLinked ? (
            <div className="p-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">يدخل المحفظة:</span>
                <span dir="ltr" className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  +{formatArNumber(parsedAmount)} {currencySymbol}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">يُصرف كاش من الدرج:</span>
                <span dir="ltr" className="font-mono font-black text-slate-900 dark:text-white">
                  {formatArNumber(cashAmount)} {currencySymbol}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-indigo-700 dark:text-indigo-300">يُضاف لحساب العميل:</span>
                <span dir="ltr" className="font-mono font-black text-indigo-700 dark:text-indigo-300">
                  {formatArNumber(customerCreditAmount)} {currencySymbol}
                </span>
              </div>
              {parsedAmount > 0 && (
                <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-700 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center justify-between gap-2">
                    <span>رصيد المحفظة بعد العملية:</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-700 dark:text-slate-200">
                      {formatArNumber(projectedWalletBalance)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>رصيد العميل بعد العملية:</span>
                    {projectedBalanceMeta && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${projectedBalanceMeta.className}`}
                      >
                        {projectedBalanceMeta.label}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 tabular-nums ${
                  isReceive
                    ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                    : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                }`}
              >
                <span className="font-bold">
                  {isReceive ? "يُصرف للعميل من الدرج:" : "يُحصّل من العميل للدرج:"}
                </span>
                <span dir="ltr" className="font-mono font-black text-sm shrink-0">
                  {formatArNumber(cashAmount)} {currencySymbol}
                </span>
              </div>

              {parsedAmount > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1 -mt-1 tabular-nums">
                  <span>رصيد المحفظة بعد العملية:</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-700 dark:text-slate-200">
                    {formatArNumber(projectedWalletBalance)} {currencySymbol}
                  </span>
                </div>
              )}
            </>
          )}

          {/* Optional phone / note — NEVER required */}
          <div className="pt-0.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Smartphone className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  autoComplete="off"
                  placeholder="01012345678"
                  aria-label="رقم المحفظة أو الهاتف (اختياري)"
                  value={customerIdentifier}
                  onChange={(e) => setCustomerIdentifier(e.target.value)}
                  className="w-full min-h-[38px] text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowOptionalDetails((prev) => !prev)}
                className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                  showOptionalDetails || customerName || notes
                    ? "bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                }`}
              >
                + ملاحظة
              </button>
            </div>

            {showOptionalDetails && (
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  placeholder="اسم العميل (اختياري)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                />
                <input
                  type="text"
                  placeholder="ملاحظة أو مرجع العملية (اختياري)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submitTransfer(true)}
              title="تأكيد العملية وطباعة إيصال 80mm"
              aria-label="تأكيد وطباعة إيصال"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">تأكيد وطباعة</span>
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`flex-1 min-h-[44px] text-white px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed tabular-nums ${
                isReceive
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : isReceive ? (
                <ArrowDownLeft className="w-4 h-4 shrink-0" />
              ) : (
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
