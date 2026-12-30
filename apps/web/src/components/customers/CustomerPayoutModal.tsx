"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export interface PayoutCustomer {
  id: number;
  name: string;
  code?: string | null;
  current_balance: number | string;
}

interface SafeOption {
  id: number;
  name_ar: string;
  type: string;
  current_balance: number | string;
  allow_overdraft?: boolean;
  status?: string;
}

interface CustomerPayoutModalProps {
  customer: PayoutCustomer;
  onClose: () => void;
  onSuccess: () => void;
}

const PAYMENT_METHODS = [
  { id: "cash", label: "نقدي" },
  { id: "bank_transfer", label: "تحويل بنكي" },
  { id: "electronic_wallet", label: "محفظة" },
  { id: "cheque", label: "شيك" },
] as const;

export function CustomerPayoutModal({
  customer,
  onClose,
  onSuccess,
}: CustomerPayoutModalProps) {
  const { symbol: currencySymbol } = useStoreCurrency();
  const availableCredit = Math.max(0, -(Number(customer.current_balance) || 0));

  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [loadingSafes, setLoadingSafes] = useState(true);
  const [safeId, setSafeId] = useState<string>("");
  const [amount, setAmount] = useState<string>(
    availableCredit > 0 ? availableCredit.toFixed(2) : ""
  );
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHODS)[number]["id"]>("cash");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let active = true;
    const loadSafes = async () => {
      setLoadingSafes(true);
      try {
        const res = await fetch(`${API_BASE}/treasury/safes`, {
          headers: getAuthHeaders(),
        });
        const data = await res.json().catch(() => null);
        if (!active) return;
        const rows: SafeOption[] = Array.isArray(data?.data) ? data.data : [];
        const activeSafes = rows.filter(
          (s) => !s.status || s.status === "active"
        );
        setSafes(activeSafes);
        if (activeSafes.length > 0) {
          const defaultSafe =
            activeSafes.find((s) => s.type === "main_safe") || activeSafes[0];
          setSafeId(String(defaultSafe.id));
        }
      } catch {
        if (active) {
          setErrorMsg("تعذر تحميل قائمة الخزائن المتاحة");
        }
      } finally {
        if (active) setLoadingSafes(false);
      }
    };

    loadSafes();
    return () => {
      active = false;
    };
  }, []);

  const selectedSafe = safes.find((s) => String(s.id) === String(safeId));
  const selectedSafeBalance = selectedSafe
    ? Number(selectedSafe.current_balance) || 0
    : 0;
  const parsedAmount = parseFloat(amount) || 0;
  const exceedsCredit = parsedAmount > availableCredit + 0.001;
  const exceedsSafe =
    Boolean(selectedSafe) &&
    parsedAmount > 0 &&
    parsedAmount > selectedSafeBalance &&
    !selectedSafe?.allow_overdraft;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0 || exceedsCredit || exceedsSafe) return;

    setIsSubmitting(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`${API_BASE}/customers/${customer.id}/payout`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsedAmount,
          safe_id: safeId ? Number(safeId) : undefined,
          payment_method: paymentMethod,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === "success" || data.success)) {
        const voucherNo = data?.data?.voucher?.voucher_number;
        setSuccessMsg(
          voucherNo
            ? `تم صرف الرصيد الدائن وإصدار سند الصرف (${voucherNo}) بنجاح!`
            : "تم صرف الرصيد الدائن للعميل بنجاح!"
        );
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 1200);
      } else {
        setErrorMsg(data.message || "تعذر إتمام عملية الصرف");
      }
    } catch {
      setErrorMsg("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                صرف رصيد دائن للعميل
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                العميل: {customer.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Available Credit Balance Card */}
        <div className="bg-[#ECFDF5] p-3.5 rounded-2xl border border-[#BBF7D0] flex justify-between items-center text-xs">
          <span className="text-[#0A3A2C] font-bold">
            الرصيد الدائن المتاح للصرف (له):
          </span>
          <span className="font-black text-[#0F4C3A] text-base font-mono">
            {formatArNumber(availableCredit)} {currencySymbol}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg ? (
          <div className="p-4 bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-primary" />
            {successMsg}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Safe selector */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                الخزينة / الدرج المصروف منه *
              </label>
              <select
                value={safeId}
                onChange={(e) => setSafeId(e.target.value)}
                disabled={loadingSafes}
                required
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary cursor-pointer"
              >
                {loadingSafes ? (
                  <option value="">جاري تحميل الخزائن...</option>
                ) : safes.length === 0 ? (
                  <option value="">لا توجد خزائن نشطة</option>
                ) : (
                  safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_ar} (المتاح:{" "}
                      {formatArNumber(Number(s.current_balance) || 0)}{" "}
                      {currencySymbol})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Amount */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                المبلغ المصروف للعميل ({currencySymbol}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={availableCredit > 0 ? availableCredit : undefined}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-white border border-border rounded-xl px-4 py-2.5 text-center text-lg font-black font-mono focus:outline-hidden focus:border-primary"
                autoFocus
              />
              {exceedsCredit && (
                <p className="text-[11px] font-bold text-rose-600">
                  المبلغ يتجاوز الرصيد الدائن المتاح للعميل (
                  {formatArNumber(availableCredit)} {currencySymbol}).
                </p>
              )}
              {!exceedsCredit && exceedsSafe && (
                <p className="text-[11px] font-bold text-rose-600">
                  رصيد الخزينة المختارة لا يكفي لصرف هذا المبلغ (المتاح:{" "}
                  {formatArNumber(selectedSafeBalance)} {currencySymbol}).
                </p>
              )}
            </div>

            {/* Payment Method */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                طريقة الصرف
              </label>
              <div className="grid grid-cols-4 gap-2 text-xs">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`py-2 rounded-xl border font-bold transition-all cursor-pointer ${
                      paymentMethod === m.id
                        ? "bg-rose-50 border-rose-300 text-rose-700"
                        : "bg-slate-50 border-border text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                ملاحظات / سبب الصرف
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: صرف باقي رصيد محفظة العميل..."
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Submit Buttons */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  loadingSafes ||
                  !safeId ||
                  parsedAmount <= 0 ||
                  exceedsCredit ||
                  exceedsSafe
                }
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    جاري الصرف...
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4" />
                    تأكيد الصرف وإصدار السند
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
