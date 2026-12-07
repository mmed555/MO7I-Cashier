"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Lock,
  Coins,
  ArrowDownToLine,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Filter,
  ArrowRight,
  AlertTriangle,
  X,
  Printer
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { authFetch } from "@/lib/api";
import {
  useStoreCurrency,
  formatCurrency,
  formatArDate,
} from "@/lib/store-currency";

export default function DrawerSecurityPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const [drawerLogs, setDrawerLogs] = useState<any[]>([]);
  const [changeRequests, setChangeRequests] = useState<any[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Safe-Drop Modal
  const [safeDropModalOpen, setSafeDropModalOpen] = useState(false);
  const [selectedDrawerForDrop, setSelectedDrawerForDrop] = useState<any | null>(null);
  const [safeDropAmount, setSafeDropAmount] = useState("");
  const [safeDropNotes, setSafeDropNotes] = useState("");
  const [safeDropSubmitting, setSafeDropSubmitting] = useState(false);

  // Filters
  const [logSearch, setLogSearch] = useState("");
  const [selectedReason, setSelectedReason] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "change_requests" | "drawer_logs" | "limits">("all");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [logsRes, changeRes, safesRes] = await Promise.all([
        authFetch("/api/treasury/drawer/logs").then((r) => r.json()).catch(() => ({ success: false })),
        authFetch("/api/treasury/change-requests").then((r) => r.json()).catch(() => ({ success: false })),
        authFetch("/api/treasury/safes").then((r) => r.json()).catch(() => ({ success: false })),
      ]);

      if (logsRes.success) setDrawerLogs(logsRes.data.data || []);
      if (changeRes.success) setChangeRequests(changeRes.data.data || []);
      if (safesRes.success) setSafes(safesRes.data || []);
    } catch (err) {
      console.error("Drawer security fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 20000);
    return () => clearInterval(interval);
  }, []);

  // Fulfill Change Request
  const handleFulfillChange = async (id: number) => {
    try {
      const res = await authFetch(`/api/treasury/change-requests/${id}/fulfill`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تمت تلبية طلب الفكة وتغذية رصيد الدرج بنجاح");
        fetchData();
      } else {
        showToast("error", data.message || "فشلت عملية التغذية");
      }
    } catch (e) {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    }
  };

  // Reject Change Request
  const handleRejectChange = async (id: number) => {
    try {
      const res = await authFetch(`/api/treasury/change-requests/${id}/reject`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم رفض طلب الفكة بنجاح");
        fetchData();
      } else {
        showToast("error", data.message || "فشل رفض الطلب");
      }
    } catch (e) {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    }
  };

  // Submit Safe-Drop
  const handleSafeDropSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDrawerForDrop) return;
    const amountNum = parseFloat(safeDropAmount);
    if (!amountNum || amountNum <= 0) {
      showToast("error", "يرجى كتابة مبلغ صحيح للإخلاء");
      return;
    }

    setSafeDropSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/drawer/safe-drop", {
        method: "POST",
        body: JSON.stringify({
          from_safe_id: selectedDrawerForDrop.id,
          amount: amountNum,
          notes: safeDropNotes || "إخلاء نقدية أمان من لوحة الرقابة",
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", data.message);
        setSafeDropModalOpen(false);
        setSafeDropAmount("");
        setSafeDropNotes("");
        fetchData();
      } else {
        showToast("error", data.message || "فشل إخلاء النقدية");
      }
    } catch (err) {
      showToast("error", "حدث خطأ أثناء تنفيذ الإخلاء");
    } finally {
      setSafeDropSubmitting(false);
    }
  };

  // POS Drawers and Vaults
  const posDrawers = safes.filter((s) => s.type === "pos_drawer");
  const mainVault = safes.find((s) => s.type === "main_safe");

  // Filtered Logs
  const filteredLogs = drawerLogs.filter((log) => {
    const matchesSearch =
      logSearch === "" ||
      log.cashier?.name?.toLowerCase().includes(logSearch.toLowerCase()) ||
      log.safe?.name_ar?.toLowerCase().includes(logSearch.toLowerCase()) ||
      log.reason_notes?.toLowerCase().includes(logSearch.toLowerCase());

    const matchesReason = selectedReason === "" || log.reason === selectedReason;
    return matchesSearch && matchesReason;
  });

  const pendingChanges = changeRequests.filter((r) => r.status === "pending");
  const exceededDrawers = posDrawers.filter((d) => parseFloat(d.current_balance) > parseFloat(d.max_balance_limit || 5000));

  return (
    <div className="space-y-4">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-xl border flex items-center gap-2 text-xs font-bold transition-all ${
            toast.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#0F4C3A]/20"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/20"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/treasury"
            className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-border flex items-center justify-center text-slate-600 transition-colors"
            title="العودة للخزائن المركزية"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-lg font-black text-slate-900">أمان أدراج الكاشير وطلبات الفكة (Module 11-G)</h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              مراقبة سقوف الأمان النقدية للأدراج (Safe-Drop)، طلبات تغذية الفكة، وسجل فتح الأدراج اليدوي بدون فواتير بيع.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="طباعة التقرير"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Top Urgent Alert if any drawer exceeded limit */}
      {exceededDrawers.length > 0 && (
        <div className="bg-gradient-to-r from-rose-600 to-red-700 text-white p-4 rounded-2xl shadow-lg shadow-rose-600/20 border border-rose-400/40 animate-pulse flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black">
                ⚠️ تنبيه عاجل: {exceededDrawers.length} أدراج كاشير تجاوزت سقف الأمان المسموح به!
              </h3>
              <p className="text-xs text-rose-100 mt-0.5">
                تراكم النقدية بالأدراج يعرض المتجر لمخاطر العجز والسرقة. يرجى توجيه المشرفين لإخلاء الفائض فوراً.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {exceededDrawers.map((dr) => (
              <button
                key={dr.id}
                onClick={() => {
                  setSelectedDrawerForDrop(dr);
                  setSafeDropAmount(String(Math.max(0, dr.current_balance - (dr.max_balance_limit || 5000))));
                  setSafeDropModalOpen(true);
                }}
                className="bg-white hover:bg-rose-50 text-rose-700 px-3.5 py-1.5 rounded-xl font-black text-xs shadow-md transition-all cursor-pointer flex items-center gap-1"
              >
                <ArrowDownToLine className="w-4 h-4" />
                إخلاء {dr.name_ar} ({formatCurrency(dr.current_balance, currencyCode)})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">أدراج الكاشير النشطة</span>
            <div className="w-7 h-7 rounded-lg bg-[#ECFDF5] text-primary flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-20 my-1" />
          ) : (
            <p className="text-xl font-black text-slate-900">{posDrawers.length} أدراج</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">
            {isLoading ? <Skeleton className="h-3 w-32 mt-1" /> : `إجمالي النقدية: ${formatCurrency(posDrawers.reduce((s, d) => s + parseFloat(d.current_balance || 0), 0), currencyCode)}`}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">الأدراج المتجاوزة للسقف</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${exceededDrawers.length > 0 ? "bg-rose-50 text-rose-600 animate-pulse" : "bg-slate-100 text-slate-400"}`}>
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-20 my-1" />
          ) : (
            <p className={`text-xl font-black ${exceededDrawers.length > 0 ? "text-rose-600" : "text-slate-900"}`}>
              {exceededDrawers.length} أدراج
            </p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">سقف الأمان الافتراضي: {formatCurrency(5000, currencyCode)}</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">طلبات الفكة المعلقة</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-20 my-1" />
          ) : (
            <p className="text-xl font-black text-purple-900">{pendingChanges.length} طلبات</p>
          )}
          <span className="text-[10px] text-purple-600 font-medium">
            {isLoading ? <Skeleton className="h-3 w-28 mt-1" /> : `بقيمة: ${formatCurrency(pendingChanges.reduce((s, r) => s + parseFloat(r.total_amount || 0), 0), currencyCode)}`}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">حالات فتح الدرج يدوياً</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-20 my-1" />
          ) : (
            <p className="text-xl font-black text-amber-700">{drawerLogs.length} عملية</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">بدون فواتير بيع (No-Sale)</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto text-xs font-bold">
        <button
          onClick={() => setActiveTab("all")}
          className={`px-4 py-2 rounded-xl transition-all ${
            activeTab === "all" ? "bg-white text-slate-900 shadow-xs border border-border font-black" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          كل العمليات
        </button>
        <button
          onClick={() => setActiveTab("limits")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all ${
            activeTab === "limits" ? "bg-white text-slate-900 shadow-xs border border-border font-black" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-rose-600" />
          <span>مراقبة سقوف الأمان والإخلاء ({posDrawers.length})</span>
        </button>
        <button
          onClick={() => setActiveTab("change_requests")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all ${
            activeTab === "change_requests" ? "bg-white text-slate-900 shadow-xs border border-border font-black" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Coins className="w-4 h-4 text-purple-600" />
          <span>طلبات الفكة والتغذية</span>
          {pendingChanges.length > 0 && (
            <span className="bg-purple-600 text-white text-[10px] px-1.5 py-0.2 rounded-full animate-pulse">
              {pendingChanges.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("drawer_logs")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all ${
            activeTab === "drawer_logs" ? "bg-white text-slate-900 shadow-xs border border-border font-black" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Lock className="w-4 h-4 text-amber-600" />
          <span>سجل الفتح اليدوي (Audit Log) ({drawerLogs.length})</span>
        </button>
      </div>

      {/* SECTION 1: DRAWER LIMITS GRID */}
      {(activeTab === "all" || activeTab === "limits") && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">سقوف أمان أدراج الكاشير (Safe-Drop Thresholds)</h3>
              <p className="text-[11px] text-slate-500">متابعة أرصدة الأدراج اللحظية ومقارنتها بالحد الأقصى المسموح به</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {posDrawers.map((dr) => {
              const current = parseFloat(dr.current_balance || 0);
              const limit = parseFloat(dr.max_balance_limit || 5000);
              const isExceeded = current > limit;
              const excess = Math.max(0, current - limit);

              return (
                <div
                  key={dr.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    isExceeded
                      ? "bg-rose-50/50 border-rose-300 ring-2 ring-rose-400/20"
                      : "bg-slate-50/50 border-border"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-slate-900 text-sm">{dr.name_ar}</span>
                    {isExceeded ? (
                      <span className="bg-rose-600 text-white text-[10px] px-2 py-0.5 rounded-full font-black animate-pulse">
                        تجاوز سقف الأمان
                      </span>
                    ) : (
                      <span className="bg-[#DCFCE7] text-[#0F4C3A] text-[10px] px-2 py-0.5 rounded-full font-bold">
                        ضمن الحدود الآمنة
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs mb-3">
                    <div className="flex justify-between text-slate-600">
                      <span>الرصيد الفعلي الحالي:</span>
                      <span className="font-black font-mono text-slate-900">{formatCurrency(current, currencyCode)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>سقف الأمان المحدد:</span>
                      <span className="font-bold font-mono">{formatCurrency(limit, currencyCode)}</span>
                    </div>
                    {isExceeded && (
                      <div className="flex justify-between text-rose-700 font-bold bg-rose-100/60 p-1.5 rounded-lg">
                        <span>المبلغ الفائض للإخلاء:</span>
                        <span className="font-black font-mono">{formatCurrency(excess, currencyCode)}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDrawerForDrop(dr);
                      setSafeDropAmount(isExceeded ? String(excess) : "");
                      setSafeDropModalOpen(true);
                    }}
                    className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isExceeded
                        ? "bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20"
                        : "bg-white hover:bg-slate-100 text-slate-700 border border-border"
                    }`}
                  >
                    <ArrowDownToLine className="w-4 h-4" />
                    <span>إخلاء نقدية أمان (Safe-Drop)</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: CHANGE REQUESTS */}
      {(activeTab === "all" || activeTab === "change_requests") && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="w-5 h-5 text-purple-600" />
              <div>
                <h3 className="text-sm font-black text-slate-900">طلبات الفكة وتغذية أدراج الكاشير (Float Requests)</h3>
                <p className="text-[11px] text-slate-500">صرف وتغذية نقدية بضغطة زر مع قيد حركة محاسبية فورية وتحديث الأرصدة</p>
              </div>
            </div>
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-3 py-1 rounded-xl border border-purple-200">
              {pendingChanges.length} طلبات معلقة
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50/80 text-slate-500 font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">رقم الإذن / التوقيت</th>
                  <th className="p-3.5">الدرج المستلم</th>
                  <th className="p-3.5">الكاشير الطالب</th>
                  <th className="p-3.5">إجمالي المبلغ</th>
                  <th className="p-3.5">تفصيل الفئات المطلوبة</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {isLoading ? (
                  <TableSkeleton columns={7} rows={4} />
                ) : changeRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-12 text-center text-slate-400">
                      لا توجد طلبات فكة مسجلة حتى الآن
                    </td>
                  </tr>
                ) : (
                  changeRequests.map((req) => {
                    const breakdown = typeof req.denominations_breakdown === "string"
                      ? JSON.parse(req.denominations_breakdown)
                      : (req.denominations_breakdown || {});
                    return (
                      <tr key={req.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-3.5">
                          <span className="font-mono font-bold text-slate-800 block">{req.request_number}</span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {formatArDate(req.created_at, true)}
                          </span>
                        </td>
                        <td className="p-3.5 font-bold text-slate-900">{req.to_safe?.name_ar || `درج #${req.to_safe_id}`}</td>
                        <td className="p-3.5 font-bold">{req.cashier?.name || "كاشير"}</td>
                        <td className="p-3.5 font-black text-purple-700 text-sm">
                          {formatCurrency(req.total_amount, currencyCode)}
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {Object.entries(breakdown).map(([denom, count]: [string, any]) => {
                              if (!count || count <= 0) return null;
                              return (
                                <span key={denom} className="px-2 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded-md text-[10px] font-bold">
                                  {count} × {denom} {symbol}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="p-3.5">
                          {req.status === "pending" && (
                            <span className="px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1 w-fit animate-pulse">
                              <Clock className="w-3 h-3" /> بانتظار التغذية
                            </span>
                          )}
                          {req.status === "fulfilled" && (
                            <span className="px-2.5 py-1 bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0] rounded-lg text-[11px] font-bold flex items-center gap-1 w-fit">
                              <CheckCircle2 className="w-3 h-3" /> تم الصرف والتغذية
                            </span>
                          )}
                          {req.status === "rejected" && (
                            <span className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 w-fit">
                              <X className="w-3 h-3" /> مرفوض
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center">
                          {req.status === "pending" ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleFulfillChange(req.id)}
                                className="px-3 py-1.5 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl font-bold text-[11px] shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                تغذية الدرج
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectChange(req.id)}
                                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-[11px] transition-all cursor-pointer"
                              >
                                رفض
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {req.fulfilled_at ? formatArDate(req.fulfilled_at, true) : "—"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: DRAWER OPEN AUDIT LOGS */}
      {(activeTab === "all" || activeTab === "drawer_logs") && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-600" />
              <div>
                <h3 className="text-sm font-black text-slate-900">سجل فتح الأدراج اليدوي بدون بيع (Audit Logs)</h3>
                <p className="text-[11px] text-slate-500">توثيق رقابي دقيق لحركات فتح الأدراج وتوقيتها وأسبابها لمنع التلاعب</p>
              </div>
            </div>

            {/* Filter */}
            <div className="flex items-center gap-2 text-xs">
              <input
                type="text"
                placeholder="بحث بالكاشير أو الدرج..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                className="bg-slate-50 border border-border rounded-xl px-3 py-1.5 text-slate-800 focus:outline-hidden focus:border-amber-500"
              />
              <select
                value={selectedReason}
                onChange={(e) => setSelectedReason(e.target.value)}
                className="bg-slate-50 border border-border rounded-xl px-3 py-1.5 text-slate-700 focus:outline-hidden focus:border-amber-500"
              >
                <option value="">جميع الأسباب</option>
                <option value="change_exchange">تبديل فكة</option>
                <option value="safe_drop">إخلاء نقدية</option>
                <option value="audit_inspection">جرد وتفتيش</option>
                <option value="customer_refund_pending">إرجاع متبقي</option>
                <option value="other">أسباب أخرى</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50/80 text-slate-500 font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">وقت وتاريخ الفتح</th>
                  <th className="p-3.5">درج الكاشير</th>
                  <th className="p-3.5">الموظف / الكاشير</th>
                  <th className="p-3.5">الوردية</th>
                  <th className="p-3.5">سبب فتح الدرج</th>
                  <th className="p-3.5">التفاصيل والملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {isLoading ? (
                  <TableSkeleton columns={6} rows={5} />
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-400">
                      لا توجد سجلات فتح يدوي مسجلة
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const reasonMap: { [key: string]: { label: string; color: string } } = {
                      change_exchange: { label: "🪙 تبديل نقدي / فكة", color: "bg-purple-50 text-purple-700 border-purple-200" },
                      safe_drop: { label: "🚚 تسليم نقدية للمشرف (Safe-Drop)", color: "bg-blue-50 text-blue-700 border-blue-200" },
                      audit_inspection: { label: "🔍 جرد وتفتيش عشوائي", color: "bg-amber-50 text-amber-700 border-amber-200" },
                      customer_refund_pending: { label: "↩️ إرجاع متبقي لزبون سابق", color: "bg-[#ECFDF5] text-[#0A3A2C] border-[#BBF7D0]" },
                      other: { label: "📝 سبب آخر", color: "bg-slate-100 text-slate-700 border-slate-200" },
                    };
                    const badge = reasonMap[log.reason] || { label: log.reason, color: "bg-slate-100 text-slate-700 border-slate-200" };
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-3.5 font-mono text-slate-500">{formatArDate(log.opened_at, true)}</td>
                        <td className="p-3.5 font-bold text-slate-900">{log.safe?.name_ar || `درج #${log.safe_id}`}</td>
                        <td className="p-3.5 font-bold">{log.cashier?.name || "كاشير"}</td>
                        <td className="p-3.5 font-mono text-slate-500">
                          {log.shift?.shift_number || (log.shift_id ? `#${log.shift_id}` : "غير محدد")}
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${badge.color}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-500 max-w-xs truncate">{log.reason_notes || "—"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Safe-Drop */}
      {safeDropModalOpen && selectedDrawerForDrop && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-md overflow-hidden space-y-4">
            <div className="p-5 flex items-center justify-between border-b bg-rose-50 text-rose-900 border-rose-100">
              <div className="flex items-center gap-2">
                <ArrowDownToLine className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="font-black text-sm">إخلاء نقدية أمان من [{selectedDrawerForDrop.name_ar}]</h3>
                  <p className="text-[11px] text-rose-700">تحويل النقدية الزائدة إلى الخزينة الرئيسية</p>
                </div>
              </div>
              <button onClick={() => setSafeDropModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSafeDropSubmit} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 bg-slate-50 rounded-xl border border-border">
                  <span className="text-[10px] text-slate-400 block font-bold">الرصيد الحالي</span>
                  <span className="font-black text-slate-900 text-sm">
                    {formatCurrency(selectedDrawerForDrop.current_balance, currencyCode)}
                  </span>
                </div>
                <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-200">
                  <span className="text-[10px] text-rose-600 block font-bold">سقف الأمان</span>
                  <span className="font-black text-rose-800 text-sm">
                    {formatCurrency(selectedDrawerForDrop.max_balance_limit || 5000, currencyCode)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">المبلغ المراد إخلاؤه ({symbol}) <span className="text-rose-500">*</span></label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={selectedDrawerForDrop.current_balance}
                  required
                  value={safeDropAmount}
                  onChange={(e) => setSafeDropAmount(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-black text-slate-900 text-sm focus:outline-hidden focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">الخزينة المستلمة</label>
                <div className="p-2.5 bg-slate-50 rounded-xl border border-border text-slate-700 font-bold flex items-center justify-between">
                  <span>{mainVault?.name_ar || "الخزينة الرئيسية"}</span>
                  <span className="text-[10px] text-slate-400">إيداع مباشر</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ملاحظات الإخلاء</label>
                <input
                  type="text"
                  placeholder="ملاحظات اختيارية..."
                  value={safeDropNotes}
                  onChange={(e) => setSafeDropNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl text-slate-800 focus:outline-hidden focus:border-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setSafeDropModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={safeDropSubmitting}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {safeDropSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowDownToLine className="w-4 h-4" />}
                  ترحيل النقدية فوراً
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
