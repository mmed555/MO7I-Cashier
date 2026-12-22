"use client";

import React from "react";
import { CheckCircle2, Printer } from "lucide-react";
import type { CompletedReceiptSnapshot } from "@/components/pos/PosThermalReceipt";
import { getPaymentMethodLabelAr } from "@/lib/pos-helpers";

interface PosReceiptModalProps {
  open: boolean;
  receipt: CompletedReceiptSnapshot | null;
  currencySymbol: string;
  onPrint: () => void;
  onClose: () => void;
}

export function PosReceiptModal({
  open,
  receipt,
  currencySymbol,
  onPrint,
  onClose,
}: PosReceiptModalProps) {
  if (!open || !receipt) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 text-center"
      >
        <div className="w-12 h-12 bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 text-[#0F4C3A] dark:text-[#22C55E] border border-[#DCFCE7] dark:border-[#22C55E]/30 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-7 h-7" />
        </div>

        <div>
          <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
            تم حفظ الفاتورة بنجاح!
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
            {receipt.invoice_number} • {getPaymentMethodLabelAr(receipt.payment_method)}
          </p>
        </div>

        {/* Receipt Summary Slip */}
        <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-right space-y-2 font-mono">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">إجمالي الفاتورة:</span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {receipt.total_amount.toFixed(2)} {currencySymbol}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">المدفوع:</span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {receipt.paid_amount.toFixed(2)} {currencySymbol}
            </span>
          </div>
          {(receipt.remaining_amount ?? 0) > 0 ? (
            <div className="flex justify-between text-amber-600 dark:text-amber-400 font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
              <span>المتبقي آجل:</span>
              <span>
                {(receipt.remaining_amount ?? 0).toFixed(2)} {currencySymbol}
              </span>
            </div>
          ) : (
            <div className="flex justify-between text-[#0F4C3A] dark:text-[#4ADE80] font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
              <span>الباقي للعميل:</span>
              <span>
                {receipt.change_amount.toFixed(2)} {currencySymbol}
              </span>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onPrint}
            className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة 80mm</span>
          </button>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="flex-1 min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white py-2.5 rounded-[8px] font-bold text-xs transition-colors cursor-pointer"
          >
            فاتورة جديدة
          </button>
        </div>
      </div>
    </div>
  );
}
