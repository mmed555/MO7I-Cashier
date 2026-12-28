"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { PosToastItem } from "@/lib/pos-helpers";

interface PosToastBannerProps {
  toasts: PosToastItem[];
  onDismiss: (id: string) => void;
}

export function PosToastBanner({ toasts, onDismiss }: PosToastBannerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 inset-x-3 sm:inset-x-auto sm:left-4 z-[60] flex flex-col gap-2 sm:w-96 pointer-events-none print:hidden"
    >
      {toasts.map((toast) => {
        const styles =
          toast.variant === "success"
            ? "bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 text-slate-800 dark:text-slate-100"
            : toast.variant === "error"
              ? "bg-white dark:bg-slate-900 border-rose-300 dark:border-rose-700 text-slate-800 dark:text-slate-100"
              : toast.variant === "warning"
                ? "bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-700 text-slate-800 dark:text-slate-100"
                : "bg-white dark:bg-slate-900 border-blue-300 dark:border-blue-700 text-slate-800 dark:text-slate-100";

        const Icon =
          toast.variant === "success"
            ? CheckCircle2
            : toast.variant === "error"
              ? XCircle
              : toast.variant === "warning"
                ? AlertTriangle
                : Info;

        const iconColor =
          toast.variant === "success"
            ? "text-[#16A34A] dark:text-[#22C55E]"
            : toast.variant === "error"
              ? "text-rose-600 dark:text-rose-400"
              : toast.variant === "warning"
                ? "text-amber-600 dark:text-amber-400"
                : "text-blue-600 dark:text-blue-400";

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-[8px] border shadow-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs transition-all duration-150 motion-reduce:transition-none ${styles}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="font-bold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {toast.description}
                </p>
              )}
              {toast.actionLabel && toast.onAction ? (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                  className="inline-flex items-center mt-1.5 px-2.5 py-1 rounded-[8px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {toast.actionLabel}
                </button>
              ) : toast.actionHref && toast.actionLabel ? (
                <Link
                  href={toast.actionHref}
                  className="inline-flex items-center mt-1.5 px-2.5 py-1 rounded-[8px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-[11px] font-bold transition-colors"
                >
                  {toast.actionLabel}
                </Link>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="إغلاق التنبيه"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-[8px] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface PosConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function PosConfirmModal({
  open,
  title,
  description,
  confirmLabel = "تأكيد",
  cancelLabel = "إلغاء",
  danger = true,
  onConfirm,
  onCancel,
}: PosConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pos-confirm-title"
        aria-describedby="pos-confirm-desc"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl p-5 max-w-sm w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0 ${
              danger
                ? "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                : "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0F4C3A] dark:text-[#22C55E]"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="pos-confirm-title" className="font-bold text-sm text-slate-800 dark:text-slate-100">
              {title}
            </h3>
            <p id="pos-confirm-desc" className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`flex-1 min-h-[44px] px-4 py-2 rounded-[8px] text-white font-bold text-xs transition-colors cursor-pointer ${
              danger
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-[#0F4C3A] hover:bg-[#0A3A2C]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
