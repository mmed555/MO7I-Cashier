"use client";

import React, { useEffect, useRef, useState } from "react";
import { MapPin, Phone, RefreshCw, StickyNote, UserPlus, X } from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type { PosCustomer } from "@/lib/pos-helpers";

interface PosQuickCustomerModalProps {
  open: boolean;
  initialQuery?: string;
  onCreated: (customer: PosCustomer) => void;
  onClose: () => void;
}

export function PosQuickCustomerModal({
  open,
  initialQuery = "",
  onCreated,
  onClose,
}: PosQuickCustomerModalProps) {
  if (!open) return null;
  return (
    <PosQuickCustomerModalBody
      key={initialQuery}
      initialQuery={initialQuery}
      onCreated={onCreated}
      onClose={onClose}
    />
  );
}

function PosQuickCustomerModalBody({
  initialQuery = "",
  onCreated,
  onClose,
}: Omit<PosQuickCustomerModalProps, "open">) {
  const trimmed = initialQuery.trim();
  const looksLikePhone = /^[\d+\-\s()]{5,}$/.test(trimmed);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(looksLikePhone ? "" : trimmed);
  const [phone, setPhone] = useState(looksLikePhone ? trimmed : "");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      setError("يرجى إدخال اسم العميل.");
      return;
    }
    if (!cleanPhone) {
      setError("يرجى إدخال رقم هاتف العميل.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/customers`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: cleanName,
          phone_1: cleanPhone,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data?.id) {
        const firstValidationError =
          json?.errors && typeof json.errors === "object"
            ? Object.values(json.errors).flat().find((v) => typeof v === "string")
            : null;
        setError(
          (typeof firstValidationError === "string" && firstValidationError) ||
            json?.message ||
            "تعذر حفظ العميل الجديد، يرجى المحاولة مرة أخرى.",
        );
        return;
      }

      const raw = json.data;
      const created: PosCustomer = {
        id: Number(raw.id),
        code: raw.code ?? null,
        name: String(raw.name || cleanName),
        phone_1: raw.phone_1 ?? cleanPhone,
        address: raw.address ?? (address.trim() || null),
        current_balance: Number(raw.current_balance ?? 0),
        credit_limit: Number(raw.credit_limit ?? 0),
        loyalty_points: Number(raw.loyalty_points ?? 0),
        discount_percentage: Number(raw.discount_percentage ?? 0),
        credit_status: raw.credit_status ?? "active",
      };
      onCreated(created);
    } catch {
      setError("تعذر الاتصال بالخادم لإضافة العميل.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-5 max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-[#4ADE80] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                إضافة عميل جديد سريع
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سيتم اختيار العميل تلقائياً في الفاتورة الحالية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إضافة العميل"
            className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-[8px] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-[8px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
              اسم العميل <span className="text-rose-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: أحمد محمد"
              className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>
                رقم الهاتف <span className="text-rose-500">*</span>
              </span>
            </label>
            <input
              type="tel"
              required
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 text-left focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>العنوان (اختياري — مفيد لطلبات التوصيل)</span>
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="الشارع، رقم العمارة، الدور..."
              className="w-full min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <StickyNote className="w-3.5 h-3.5 text-slate-400" />
              <span>ملاحظات (اختياري)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي ملاحظات إضافية عن العميل..."
              className="w-full min-h-[40px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-[8px] text-xs font-bold transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-[1.6] min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 text-white rounded-[8px] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>جاري الحفظ...</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>حفظ واختيار العميل</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
