"use client";

import Link from "next/link";
import { ShieldAlert, ShoppingCart } from "lucide-react";

export function CashierAccessDenied() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6" dir="rtl">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7 text-rose-600" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-black text-slate-900">غير مصرح بالوصول</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            هذه الصفحة مخصصة لمدير المتجر فقط. حساب الكاشير يقتصر على عمليات نقطة البيع والمبيعات اليومية.
          </p>
        </div>
        <Link
          href="/admin/pos"
          className="inline-flex items-center justify-center gap-2 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3 rounded-xl transition-colors"
        >
          <ShoppingCart className="w-4 h-4" />
          الانتقال إلى شاشة الكاشير (POS)
        </Link>
      </div>
    </div>
  );
}