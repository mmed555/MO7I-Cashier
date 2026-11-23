"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Clock,
  Lock,
  Coins,
  DollarSign,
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

export default function ShiftClosingPage() {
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
  const [retainedFloat, setRetainedFloat] = useState("200");
  const [shortageAction, setShortageAction] = useState("pending_investigation");
  const [notes, setNotes] = useState("");

  // Blind Denominations
  const [denominations, setDenominations] = useState<{ [key: string]: number }>({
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
        fetch("http://127.0.0.1:8001/api/sales/shifts/current")
          .then((r) => r.json())
          .catch(() => ({ status: "error" })),
        fetch("http://127.0.0.1:8001/api/treasury/safes")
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
  const totalActualCash = Object.entries(denominations).reduce(
    (sum, [val, count]) => sum + parseFloat(val) * (count || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift?.id) {
      showToast("error", "لا توجد وردية نشطة حالياً لإغلاقها.");
      return;
    }
    if (!selectedSafeId) {
      showToast("error", "يرجى اختيار درج الكاشير المراد تسويته.");
      return;
    }

    const denomsPayload = Object.entries(denominations).map(([value, count]) => ({
      value: parseFloat(value),
      count: count || 0,
    }));

    setSubmitting(true);
    try {
      const res = await fetch("http://127.0.0.1:8001/api/treasury/shifts/close-reconciliation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  const posDrawers = safes.filter((s) => s.type === "pos_drawer");
  const mainSafes = safes.filter((s) => s.type === "main_safe" || s.type === "bank_account");

  const DENOM_LIST = [
    { label: "200 جنيه", val: "200", color: "from-emerald-500/10 to-teal-500/10 border-emerald-200" },
    { label: "100 جنيه", val: "100", color: "from-blue-500/10 to-cyan-500/10 border-blue-200" },
    { label: "50 جنيه", val: "50", color: "from-purple-500/10 to-indigo-500/10 border-purple-200" },
    { label: "20 جنيه", val: "20", color: "from-amber-500/10 to-orange-500/10 border-amber-200" },
    { label: "10 جنيه", val: "10", color: "from-rose-500/10 to-pink-500/10 border-rose-200" },
    { label: "5 جنيه", val: "5", color: "from-slate-500/10 to-gray-500/10 border-slate-200" },
    { label: "1 جنيه", val: "1", color: "from-emerald-500/10 to-green-500/10 border-emerald-200" },
    { label: "0.50 قرش", val: "0.50", color: "from-teal-500/10 to-cyan-500/10 border-teal-200" },
  ];

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl border flex items-center gap-3 text-xs font-bold transition-all duration-300 animate-in fade-in-0 slide-in-from-top-4 ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/25"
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
              <div className="size-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold border border-emerald-200/60 shadow-2xs">
                <Clock className="size-5" />
              </div>
              <h1 className="text-lg font-black text-slate-900">
                تسوية وإغلاق الوردية بالعدّ الأعمى (Blind Cash Counting & Z-Report)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              مطابقة نقدية درج الكاشير الفعلية مع مبيعات النظام بدون كشف الرصيد الدفتري مسبقاً، واحتساب العجز أو الزيادة آلياً وفق معايير الأمان المالي.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {reconcileResult && (
            <button
              onClick={() => window.print()}
              className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-slate-900/15"
            >
              <Printer className="size-4" />
              <span>طباعة تقرير الإغلاق Z-Report</span>
            </button>
          )}
          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="تحديث البيانات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin text-emerald-600" : ""}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>
        </div>
      </div>

      {/* 2. Active Shift Status Ribbon */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 mb-4">
          <div className="flex items-center gap-3">
            <div className="relative flex size-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full size-3 bg-emerald-500" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 text-sm">
                الوردية الحالية:
              </span>
              {isLoading ? (
                <Skeleton className="h-6 w-24 rounded-lg" />
              ) : (
                <span className="font-mono font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 text-xs">
                  {activeShift ? `#${activeShift.shift_number || activeShift.id}` : "لا توجد وردية نشطة"}
                </span>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs px-3 py-1 rounded-full font-bold shadow-2xs">
            <Sparkles className="size-3.5 text-emerald-600" />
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
                <span>{activeShift?.cashier_name || "كاشير صالة 1"}</span>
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
                  {activeShift?.opened_at ? new Date(activeShift.opened_at).toLocaleTimeString("ar-EG") : "—"}
                </span>
              </div>
            )}
          </div>

          <div className="bg-emerald-50/50 p-3 rounded-xl border border-emerald-200/60">
            <span className="text-emerald-700 block mb-1 font-bold">عهدة الرصيد الافتتاحي:</span>
            {isLoading ? (
              <Skeleton className="h-5 w-20 mt-1" />
            ) : (
              <div className="flex items-center gap-1.5 font-mono font-black text-emerald-700 text-sm">
                <Wallet className="size-4 text-emerald-600" />
                <span>{Number(activeShift?.opening_balance || 0).toLocaleString()} ج.م</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Reconciliation Result Banner if completed */}
      {reconcileResult && (
        <div className="bg-white border-2 border-emerald-500 rounded-2xl p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-200">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-4 gap-3">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <CheckCircle2 className="size-7" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">تقرير مطابقة وإغلاق الوردية النهائي (Z-Report)</h3>
                <p className="text-xs text-slate-500">تم إنهاء الوردية وتوثيق الفروقات وترحيل الفائض للخزينة المركزية بنجاح</p>
              </div>
            </div>
            <span className={`px-4 py-1.5 rounded-full text-xs font-black border ${
              reconcileResult.variance === 0
                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                : reconcileResult.variance > 0
                ? "bg-blue-50 text-blue-800 border-blue-300"
                : "bg-rose-50 text-rose-800 border-rose-300"
            }`}>
              الحالة: {reconcileResult.status === "matched" ? "مطابق دفترياً 100%" : reconcileResult.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold block mb-1.5">الرصيد الفعلي المعدود (Actual)</span>
              <span className="text-2xl font-black text-slate-900 font-mono">
                {Number(reconcileResult.actual_cash).toLocaleString()} ج.م
              </span>
            </div>

            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold block mb-1.5">الرصيد الدفتري المتوقع (Expected)</span>
              <span className="text-2xl font-black text-slate-900 font-mono">
                {Number(reconcileResult.expected_cash).toLocaleString()} ج.م
              </span>
            </div>

            <div className={`p-5 rounded-2xl border shadow-2xs ${
              reconcileResult.variance === 0
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                : reconcileResult.variance > 0
                ? "bg-blue-50/70 border-blue-200 text-blue-800"
                : "bg-rose-50/70 border-rose-200 text-rose-800"
            }`}>
              <span className="text-xs font-bold block mb-1.5">الفارق المالي (عجز / زيادة)</span>
              <span className="text-2xl font-black font-mono">
                {reconcileResult.variance > 0 ? `+${reconcileResult.variance}` : reconcileResult.variance} ج.م
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Flexible Two-Column Work Area */}
      {!reconcileResult && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Primary Column: Cash Denominations Matrix (8 Cols) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold border border-amber-200/60 shadow-2xs">
                    <Coins className="size-5" />
                  </div>
                  <div>
                    <h2 className="font-black text-sm text-slate-900">
                      مصفوفة عدّ النقدية الفعلية بالدرج (Blind Cash Counting)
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
                      "200": 0, "100": 0, "50": 0, "20": 0,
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
                          {denom.val} ج.م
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
                          className="w-full bg-white border border-slate-200 rounded-xl py-2 px-2 text-center font-black text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 shadow-2xs"
                        />
                      </div>

                      {/* Subtotal Calculation */}
                      <div className="pt-1 border-t border-slate-200/60">
                        <span className="text-[11px] text-emerald-700 font-mono font-black block">
                          = {subtotal.toLocaleString()} ج.م
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Total Counted Banner */}
              <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30 flex items-center justify-center font-bold">
                    <DollarSign className="size-6" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-300 font-bold block">
                      إجمالي النقدية الفعلية المعدودة (Total Actual Cash):
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono">
                      {totalActualCash.toLocaleString()} <span className="text-sm font-bold text-slate-300">جنيه مصري</span>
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
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 text-xs font-bold">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900">
                <ArrowDownToLine className="size-4 text-emerald-600" />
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
                      icon={<Wallet className="size-3.5 text-emerald-600 shrink-0" />}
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
                    placeholder="200.00"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 text-xs focus:outline-none focus:border-emerald-500 focus:bg-white shadow-2xs"
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                    ج.م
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
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-emerald-500 focus:bg-white font-medium text-xs shadow-2xs"
                />
              </div>

              {/* Submit Action Button */}
              <button
                type="submit"
                disabled={submitting || totalActualCash <= 0}
                className="w-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white py-3.5 rounded-xl font-black text-xs shadow-md shadow-emerald-600/25 hover:shadow-lg hover:shadow-emerald-600/35 transition-all duration-200 active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none mt-2"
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
