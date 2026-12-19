"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Clock,
  Lock,
  Coins,
  Printer,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Building2,
  User,
  ArrowDownToLine,
  Wallet,
  Sparkles,
  HelpCircle,
  FileSpreadsheet,
  Check
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { authFetch } from "@/lib/api";
import { canSubmitShiftClose, resolveZReportStatusLabel } from "@/lib/round8-helpers";
import {
  useStoreCurrency,
  formatCurrency,
  formatArNumber,
  formatArDate,
  getCurrencyDenominations,
} from "@/lib/store-currency";

export default function ShiftClosingPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const DENOM_LIST = getCurrencyDenominations(currencyCode);

  const [activeShift, setActiveShift] = useState<any | null>(null);
  const [shiftSummary, setShiftSummary] = useState<any | null>(null);
  const [safes, setSafes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reconcileResult, setReconcileResult] = useState<any | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form State
  const [selectedSafeId, setSelectedSafeId] = useState<string>("");
  const [destSafeId, setDestSafeId] = useState<string>("");
  const [retainedFloat, setRetainedFloat] = useState("0");
  const [shortageAction, setShortageAction] = useState("pending_investigation");
  const [notes, setNotes] = useState("");
  // R8-3: a 0.00 count is valid (empty drawer vs. a negative book balance) but must be an explicit choice.
  const [zeroCountConfirmed, setZeroCountConfirmed] = useState(false);

  // Blind Denominations
  const [denominations, setDenominations] = useState<{ [key: string]: number }>({
    "500": 0,
    "200": 0,
    "100": 0,
    "50": 0,
    "20": 0,
    "10": 0,
    "5": 0,
    "1": 0,
    "0.50": 0,
  });

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [shiftRes, safesRes] = await Promise.all([
        authFetch("/api/sales/shifts/current")
          .then((r) => r.json())
          .catch(() => ({ status: "error" })),
        authFetch("/api/treasury/safes")
          .then((r) => r.json())
          .catch(() => ({ success: false })),
      ]);

      if (shiftRes.status === "success" && shiftRes.data) {
        const shiftObj = shiftRes.data.shift || shiftRes.data;
        setActiveShift(shiftObj);
        if (shiftRes.data.summary) {
          setShiftSummary(shiftRes.data.summary);
        }
      }
      if (safesRes.success && Array.isArray(safesRes.data)) {
        setSafes(safesRes.data);
        const drawer = safesRes.data.find((s: any) => s.type === "pos_drawer");
        const main = safesRes.data.find((s: any) => s.type === "main_safe");
        if (drawer && !selectedSafeId) setSelectedSafeId(String(drawer.id));
        if (main && !destSafeId) setDestSafeId(String(main.id));
      }
    } catch (err) {
      console.error("Shift closing fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Actual cash counted
  const totalActualCash = DENOM_LIST.reduce(
    (sum, d) => sum + parseFloat(d.val) * (denominations[d.val] || 0),
    0
  );

  // Leaving the "empty drawer" state as soon as something is counted keeps the confirmation honest.
  useEffect(() => {
    if (totalActualCash > 0) setZeroCountConfirmed(false);
  }, [totalActualCash]);

  const canSubmit = canSubmitShiftClose({ submitting, totalActualCash, zeroCountConfirmed });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      if (totalActualCash === 0) {
        showToast("error", "العدّ الحالي 0.00. أكّد أن الدرج فارغ فعلاً قبل إغلاق الوردية.");
      }
      return;
    }
    if (!activeShift?.id) {
      showToast("error", "لا توجد وردية نشطة حالياً لإغلاقها.");
      return;
    }
    if (!selectedSafeId) {
      showToast("error", "يرجى اختيار درج الكاشير المراد تسويته.");
      return;
    }

    const denomsPayload = DENOM_LIST.map((d) => ({
      value: parseFloat(d.val),
      count: denominations[d.val] || 0,
    }));

    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/shifts/close-reconciliation", {
        method: "POST",
        body: JSON.stringify({
          shift_id: activeShift.id,
          safe_id: selectedSafeId,
          denominations: denomsPayload,
          destination_safe_id: destSafeId || null,
          retain_float_amount: parseFloat(retainedFloat) || 0,
          shortage_action: shortageAction,
          notes: notes || "إغلاق وتسوية الوردية بالعد الأعمى",
        }),
      });

      const data = await res.json();
      if (data.success) {
        setReconcileResult(data.data);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("casher:shift-changed"));
        }
        showToast("success", data.message || "تمت تسوية وإغلاق الوردية بنجاح");
      } else {
        showToast("error", data.message || "فشلت عملية تسوية الوردية");
      }
    } catch (err) {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintZReport = () => {
    if (!reconcileResult || typeof document === "undefined") return;

    const shiftLabel = activeShift
      ? `#${activeShift.tenant_shift_number || activeShift.shift_number || activeShift.id}`
      : "—";
    const cashierName = String(activeShift?.cashier_name || "الكاشير");
    const branchName = String(activeShift?.branch_name || "الفرع الرئيسي");
    const statusLabel = resolveZReportStatusLabel(reconcileResult.status);

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>تقرير إغلاق الوردية ${escapeHtml(shiftLabel)}</title>
  <style>
    body { font-family: Tahoma, Arial, sans-serif; margin: 24px; color: #0f172a; direction: rtl; }
    .card { max-width: 520px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; }
    h1 { font-size: 18px; margin: 0 0 6px; }
    p.sub { font-size: 12px; color: #475569; margin: 0 0 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; text-align: right; }
    td.num { text-align: left; font-family: monospace; font-weight: bold; }
    .total { font-weight: bold; background: #f8fafc; }
    @media print { body { margin: 0; } .card { border: none; } }
  </style>
</head>
<body>
  <div class="card">
    <h1>تقرير إغلاق وتسوية الوردية (Z-Report)</h1>
    <p class="sub">${escapeHtml(branchName)} — ${escapeHtml(formatArDate(new Date().toISOString(), true))}</p>
    <table>
      <tr><th>رقم الوردية</th><td class="num">${escapeHtml(shiftLabel)}</td></tr>
      <tr><th>الكاشير</th><td>${escapeHtml(cashierName)}</td></tr>
      <tr><th>الحالة</th><td>${escapeHtml(statusLabel)}</td></tr>
      <tr><th>الرصيد الفعلي المعدود</th><td class="num">${escapeHtml(formatCurrency(reconcileResult.actual_cash, currencyCode))}</td></tr>
      <tr><th>الرصيد الدفتري المتوقع</th><td class="num">${escapeHtml(formatCurrency(reconcileResult.expected_cash, currencyCode))}</td></tr>
      <tr class="total"><th>الفارق المالي</th><td class="num">${escapeHtml(formatCurrency(reconcileResult.variance, currencyCode))}</td></tr>
    </table>
  </div>
</body>
</html>`;

    // R8-2: a 0x0 / visibility:hidden iframe is never laid out, so browsers print a blank page (or nothing).
    // Keep it at real A4 size, just parked off-screen, and print only after the document has loaded.
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("title", "z-report-print-frame");
    iframe.style.position = "fixed";
    iframe.style.top = "0";
    iframe.style.left = "-10000px";
    iframe.style.width = "794px";
    iframe.style.height = "1123px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 200);
    };

    let printed = false;
    const runPrint = () => {
      if (printed) return;
      printed = true;
      const frameWindow = iframe.contentWindow;
      if (!frameWindow) {
        cleanup();
        showToast("error", "تعذّر تجهيز نافذة الطباعة. حاول مرة أخرى.");
        return;
      }
      frameWindow.addEventListener("afterprint", cleanup, { once: true });
      try {
        frameWindow.focus();
        frameWindow.print();
      } catch (err) {
        console.error("Z-report print failed:", err);
        showToast("error", "تعذّرت الطباعة. تأكد من السماح بنافذة الطباعة في المتصفح.");
        cleanup();
        return;
      }
      // afterprint is not fired by every browser, so never leave the frame behind.
      setTimeout(cleanup, 60_000);
    };

    iframe.onload = () => {
      requestAnimationFrame(() => setTimeout(runPrint, 150));
    };
    // Safety net for engines that do not dispatch load for srcdoc frames.
    setTimeout(() => {
      if (iframe.contentDocument?.readyState === "complete") runPrint();
    }, 1000);

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  };

  const posDrawers = safes.filter((s) => s.type === "pos_drawer");
  const mainSafes = safes.filter((s) => s.type === "main_safe" || s.type === "bank_account");

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl border flex items-center gap-3 text-xs font-bold transition-all duration-300 animate-in fade-in-0 slide-in-from-top-4 ${
            toast.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#0F4C3A]/25"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/25"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 1. Header Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href="/admin/treasury"
            className="size-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 transition-colors shadow-2xs"
            title="العودة للخزائن المركزية"
          >
            <ArrowRight className="size-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <div className="size-9 rounded-xl bg-[#ECFDF5] text-[#0A3A2C] flex items-center justify-center font-bold border border-[#BBF7D0]/60 shadow-2xs">
                <Clock className="size-5" />
              </div>
              <h1 className="text-lg font-black text-slate-900">
                تسوية وإغلاق الوردية بالعدّ الأعمى
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              مطابقة نقدية درج الكاشير الفعلية مع مبيعات النظام بدون كشف الرصيد الدفتري مسبقاً، واحتساب العجز أو الزيادة آلياً وفق معايير الأمان المالي.
            </p>
          </div>
        </div>

        <div data-tour="shift-print-btn" className="flex items-center gap-2.5">
          {reconcileResult && (
            <button
              type="button"
              onClick={handlePrintZReport}
              className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-slate-900/15"
            >
              <Printer className="size-4" />
              <span>طباعة تقرير الإغلاق</span>
            </button>
          )}
          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="تحديث البيانات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin text-primary" : ""}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>
        </div>
      </div>

      {/* 2. Active Shift Status Ribbon */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 mb-4">
          <div className="flex items-center gap-3">
            <div className="relative flex size-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4ADE80] opacity-75" />
              <span className="relative inline-flex rounded-full size-3 bg-[#22C55E]" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 text-sm">
                الوردية الحالية:
              </span>
              {isLoading ? (
                <Skeleton className="h-6 w-24 rounded-lg" />
              ) : (
                <span className="font-mono font-black text-[#0A3A2C] bg-[#ECFDF5] px-2.5 py-0.5 rounded-lg border border-[#BBF7D0] text-xs">
                  {activeShift ? `#${activeShift.tenant_shift_number || activeShift.shift_number || activeShift.id}` : "لا توجد وردية نشطة"}
                </span>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 bg-[#ECFDF5] text-[#0F4C3A] border border-[#BBF7D0]/80 text-xs px-3 py-1 rounded-full font-bold shadow-2xs">
            <Sparkles className="size-3.5 text-primary" />
            جاهزة للتسوية والجرد المالي
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
            <span className="text-slate-400 block mb-1 font-bold">الكاشير المسجل:</span>
            {isLoading ? (
              <Skeleton className="h-5 w-28 mt-1" />
            ) : (
              <div className="flex items-center gap-2 font-bold text-slate-800 text-sm">
                <User className="size-4 text-slate-400" />
                <span>{activeShift?.cashier_name || "الكاشير"}</span>
              </div>
            )}
          </div>

          <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
            <span className="text-slate-400 block mb-1 font-bold">الفرع التشغيلي:</span>
            {isLoading ? (
              <Skeleton className="h-5 w-28 mt-1" />
            ) : (
              <div className="flex items-center gap-2 font-bold text-slate-800 text-sm">
                <Building2 className="size-4 text-slate-400" />
                <span>{activeShift?.branch_name || "الفرع الرئيسي"}</span>
              </div>
            )}
          </div>

          <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
            <span className="text-slate-400 block mb-1 font-bold">توقيت بدء الوردية:</span>
            {isLoading ? (
              <Skeleton className="h-5 w-24 mt-1" />
            ) : (
              <div className="flex items-center gap-2 font-mono font-bold text-slate-800 text-sm">
                <Clock className="size-4 text-slate-400" />
                <span>
                  {activeShift?.opened_at ? formatArDate(activeShift.opened_at, true) : "—"}
                </span>
              </div>
            )}
          </div>

          <div className="bg-[#ECFDF5]/50 p-3 rounded-xl border border-[#BBF7D0]/60">
            <span className="text-[#0A3A2C] block mb-1 font-bold">عهدة الرصيد الافتتاحي:</span>
            {isLoading ? (
              <Skeleton className="h-5 w-20 mt-1" />
            ) : (
              <div className="flex items-center gap-1.5 font-mono font-black text-[#0A3A2C] text-sm">
                <Wallet className="size-4 text-primary" />
                <span>{formatCurrency(activeShift?.opening_balance || 0, currencyCode)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Reconciliation Result Banner if completed */}
      {reconcileResult && (
        <div className="bg-white border-2 border-[#22C55E] rounded-2xl p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-200">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-4 gap-3">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-2xl bg-[#DCFCE7] text-[#0F4C3A] flex items-center justify-center font-bold">
                <CheckCircle2 className="size-7" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">تقرير مطابقة وإغلاق الوردية النهائي</h3>
                <p className="text-xs text-slate-500">تم إنهاء الوردية وتوثيق الفروقات وترحيل الفائض للخزينة المركزية بنجاح</p>
              </div>
            </div>
            <span className={`px-4 py-1.5 rounded-full text-xs font-black border ${
              reconcileResult.variance === 0
                ? "bg-[#ECFDF5] text-[#0F4C3A] border-[#86EFAC]"
                : reconcileResult.variance > 0
                ? "bg-blue-50 text-blue-800 border-blue-300"
                : "bg-rose-50 text-rose-800 border-rose-300"
            }`}>
              الحالة: {reconcileResult.status === "matched" ? "مطابق دفترياً 100%" : reconcileResult.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold block mb-1.5">الرصيد الفعلي المعدود</span>
              <span className="text-2xl font-black text-slate-900 font-mono">
                {formatCurrency(reconcileResult.actual_cash, currencyCode)}
              </span>
            </div>

            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold block mb-1.5">الرصيد الدفتري المتوقع</span>
              <span className="text-2xl font-black text-slate-900 font-mono">
                {formatCurrency(reconcileResult.expected_cash, currencyCode)}
              </span>
            </div>

            <div className={`p-5 rounded-2xl border shadow-2xs ${
              reconcileResult.variance === 0
                ? "bg-[#ECFDF5]/70 border-[#BBF7D0] text-[#0F4C3A]"
                : reconcileResult.variance > 0
                ? "bg-blue-50/70 border-blue-200 text-blue-800"
                : "bg-rose-50/70 border-rose-200 text-rose-800"
            }`}>
              <span className="text-xs font-bold block mb-1.5">الفارق المالي (عجز / زيادة)</span>
              <span className="text-2xl font-black font-mono">
                {reconcileResult.variance > 0 ? `+${formatCurrency(reconcileResult.variance, currencyCode)}` : formatCurrency(reconcileResult.variance, currencyCode)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Flexible Two-Column Work Area */}
      {!reconcileResult && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Primary Column: Cash Denominations Matrix (8 Cols) */}
          <div className="min-w-0 lg:col-span-8 space-y-4">
            <div data-tour="shift-denominations-card" className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold border border-amber-200/60 shadow-2xs">
                    <Coins className="size-5" />
                  </div>
                  <div>
                    <h2 className="font-black text-sm text-slate-900">
                      مصفوفة عدّ النقدية الفعلية بالدرج (العد الأعمى)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      الرصيد الدفتري محجوب بالكامل لمنع التلاعب. أدخل عدد الأوراق النقدية لكل فئة بداخل الدرج.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDenominations({
                      "500": 0, "200": 0, "100": 0, "50": 0, "20": 0,
                      "10": 0, "5": 0, "1": 0, "0.50": 0,
                    });
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition-colors"
                >
                  تصفير العداد
                </button>
              </div>

              {/* Denominations Grid (4 columns on desktop, 2 on mobile) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {DENOM_LIST.map((denom) => {
                  const count = denominations[denom.val] || 0;
                  const subtotal = count * parseFloat(denom.val);
                  return (
                    <div
                      key={denom.val}
                      className="p-3.5 bg-slate-50/70 hover:bg-white border border-slate-200 rounded-2xl text-center space-y-2 transition-all duration-200 hover:shadow-sm hover:border-slate-300 group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">
                          {denom.label}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          {denom.val} {symbol}
                        </span>
                      </div>

                      {/* Numeric Input with Quick Step */}
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          value={count || ""}
                          onChange={(e) => {
                            const v = parseInt(e.target.value) || 0;
                            setDenominations((prev) => ({ ...prev, [denom.val]: Math.max(0, v) }));
                          }}
                          placeholder="0 ورقة"
                          className="w-full bg-white border border-slate-200 rounded-xl py-2 px-2 text-center font-black text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 shadow-2xs"
                        />
                      </div>

                      {/* Subtotal Calculation */}
                      <div className="pt-1 border-t border-slate-200/60">
                        <span className="text-[11px] text-[#0A3A2C] font-mono font-black block">
                          = {formatCurrency(subtotal, currencyCode)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Total Counted Banner */}
              <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-xl bg-[#22C55E]/20 text-[#22C55E] border border-[#4ADE80]/30 flex items-center justify-center font-bold">
                    <Coins className="size-6" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-300 font-bold block">
                      إجمالي النقدية الفعلية المعدودة:
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#22C55E] font-mono">
                      {formatArNumber(totalActualCash, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-sm font-bold text-slate-300">{symbol}</span>
                    </span>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-400 max-w-xs">
                  <span className="inline-block bg-white/10 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-200 mb-1">
                    عدّ أعمى مشفر
                  </span>
                  <p className="text-[10px] leading-relaxed">
                    سيقوم النظام بمقارنة هذا المبلغ مع رصيد الدرج الدفتري فور الضغط على زر الإغلاق والتسوية.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right / Secondary Column: Transfer Settings & Closing Action (4 Cols) */}
          <div className="min-w-0 lg:col-span-4 space-y-4">
            <div data-tour="shift-settlement-card" className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs font-bold">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900">
                <ArrowDownToLine className="size-4 text-primary" />
                <h3 className="font-black text-sm">إعدادات ترحيل النقدية والـ Float</h3>
              </div>

              {/* Safe Selection using modern Select Component */}
              <div className="space-y-1.5">
                <label className="block text-slate-700">
                  درج الكاشير المراد تسويته <span className="text-rose-500">*</span>
                </label>
                {isLoading ? (
                  <Skeleton className="h-10 w-full rounded-xl" />
                ) : (
                  <Select value={selectedSafeId} onValueChange={setSelectedSafeId}>
                    <SelectTrigger
                      icon={<Wallet className="size-3.5 text-primary shrink-0" />}
                      className="w-full bg-slate-50 border-slate-200 text-xs font-bold"
                    >
                      <SelectValue placeholder="اختر الدرج المراد تسويته" />
                    </SelectTrigger>
                    <SelectContent>
                      {posDrawers.length > 0 ? (
                        posDrawers.map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>
                            {d.name_ar}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="1">درج كاشير 1 (صالة البيع)</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Destination Safe using modern Select Component */}
              <div className="space-y-1.5">
                <label className="block text-slate-700">
                  الخزينة المحول إليها الفائض (الخزينة المركزية)
                </label>
                {isLoading ? (
                  <Skeleton className="h-10 w-full rounded-xl" />
                ) : (
                  <Select value={destSafeId} onValueChange={setDestSafeId}>
                    <SelectTrigger
                      icon={<Building2 className="size-3.5 text-blue-600 shrink-0" />}
                      className="w-full bg-slate-50 border-slate-200 text-xs font-bold"
                    >
                      <SelectValue placeholder="اختر الخزينة المحول إليها" />
                    </SelectTrigger>
                    <SelectContent>
                      {mainSafes.length > 0 ? (
                        mainSafes.map((m) => (
                          <SelectItem key={m.id} value={String(m.id)}>
                            {m.name_ar}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="1">الخزينة الرئيسية (الإدارة)</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Retained Float */}
              <div className="space-y-1.5">
                <label className="block text-slate-700">
                  مبلغ الفكة المحتفظ به للوردية القادمة (Float)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={retainedFloat}
                    onChange={(e) => setRetainedFloat(e.target.value)}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 text-xs focus:outline-none focus:border-primary focus:bg-white shadow-2xs"
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                    {symbol}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 leading-tight block">
                  المبلغ المتبقي بالدرج بعد ترحيل صافي الإيراد الفائض للخزينة الرئيسية.
                </span>
              </div>

              {/* Shortage Action using modern Select Component */}
              <div className="space-y-1.5">
                <label className="block text-slate-700">إجراء معالجة العجز في حال وجوده</label>
                <Select value={shortageAction} onValueChange={setShortageAction}>
                  <SelectTrigger
                    icon={<ShieldCheck className="size-3.5 text-amber-600 shrink-0" />}
                    className="w-full bg-slate-50 border-slate-200 text-xs font-bold"
                  >
                    <SelectValue placeholder="اختر الإجراء المالي" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending_investigation">قيد المراجعة والتحقيق مع المشرف</SelectItem>
                    <SelectItem value="deduct_from_salary">خصم مباشر من راتب الكاشير</SelectItem>
                    <SelectItem value="company_expense">تحميل على مصروفات الشركة كعجز مسموح</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="block text-slate-700">ملاحظات التسوية والإغلاق</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أي ملاحظات أو فروقات تخص الوردية..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-primary focus:bg-white font-medium text-xs shadow-2xs"
                />
              </div>

              {totalActualCash === 0 && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zeroCountConfirmed}
                    onChange={(e) => setZeroCountConfirmed(e.target.checked)}
                    className="mt-0.5 size-4 accent-amber-600"
                  />
                  <span className="leading-relaxed">
                    الدرج فارغ فعلاً (العدّ 0.00). أؤكد أنني لم أجد أي نقدية وأريد تسوية الوردية على هذا الأساس.
                  </span>
                </label>
              )}

              {/* Submit Action Button */}
              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full bg-gradient-to-r from-[#0F4C3A] via-[#166534] to-[#22C55E] hover:from-[#0A3A2C] hover:to-[#16A34A] text-white py-3.5 rounded-xl font-black text-xs shadow-md shadow-[#0F4C3A]/25 hover:shadow-lg hover:shadow-[#0F4C3A]/35 transition-all duration-200 active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none mt-2"
              >
                {submitting ? (
                  <RefreshCw className="size-4 animate-spin" />
                ) : (
                  <Lock className="size-4" />
                )}
                <span>تأكيد العدّ الأعمى وإنهاء وتسوية الوردية</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
