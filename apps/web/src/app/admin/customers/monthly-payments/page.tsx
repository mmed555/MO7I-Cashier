"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  ArrowRight,
  Search,
  Filter,
  RefreshCw,
  Send,
  Coins,
  AlertTriangle,
  CheckCircle2,
  User,
  Phone,
  Banknote,
  FileText,
  TrendingDown,
  X,
  ExternalLink,
  ShieldAlert,
  Sparkles
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export default function CustomerMonthlyPaymentsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<"due_today" | "overdue" | "all_monthly">("due_today");
  const [paymentsData, setPaymentsData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Quick Collect Modal
  const [collectTarget, setCollectTarget] = useState<any | null>(null);
  const [collectAmount, setCollectAmount] = useState<string>("");
  const [collectMethod, setCollectMethod] = useState<"cash" | "visa" | "wallet" | "cheque">("cash");
  const [isSubmittingCollect, setIsSubmittingCollect] = useState(false);

  // Postpone Modal (تأجيل السداد للمدير)
  const [postponeTarget, setPostponeTarget] = useState<any | null>(null);
  const [postponeDate, setPostponeDate] = useState("");
  const [postponeReason, setPostponeReason] = useState("");
  const [isSubmittingPostpone, setIsSubmittingPostpone] = useState(false);

  // WhatsApp Reminder Modal
  const [whatsAppTarget, setWhatsAppTarget] = useState<any | null>(null);
  const [reminderType, setReminderType] = useState<"due" | "overdue">("due");
  const [sendingWhatsAppApi, setSendingWhatsAppApi] = useState(false);
  const [whatsAppNotice, setWhatsAppNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actionError, setActionError] = useState("");

  const fetchPayments = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/customers/payments/monthly`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success") {
        setPaymentsData(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const dueTodayList = paymentsData?.due_today || [];
  const overdueList = paymentsData?.overdue || [];
  const allMonthlyList = paymentsData?.all_monthly || [];
  const totals = paymentsData?.totals || {};

  const currentList =
    activeTab === "due_today"
      ? dueTodayList
      : activeTab === "overdue"
      ? overdueList
      : allMonthlyList;

  // Handle Collection Submit
  const handleConfirmCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget || !collectAmount) return;

    setIsSubmittingCollect(true);
    setActionError("");
    try {
      const res = await fetch(`${API_BASE}/customers/${collectTarget.id}/collect`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(collectAmount),
          payment_method: collectMethod,
          notes: "سداد دفعة شهرية مجدولة",
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setCollectTarget(null);
        setCollectAmount("");
        fetchPayments();
      } else {
        setActionError(data.message || "تعذر تسجيل التحصيل");
      }
    } catch {
      setActionError("تعذر تسجيل التحصيل");
    } finally {
      setIsSubmittingCollect(false);
    }
  };

  // Handle Postpone Submit
  const handleConfirmPostpone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postponeTarget || !postponeDate || !postponeReason) return;

    setIsSubmittingPostpone(true);
    setActionError("");
    try {
      const res = await fetch(`${API_BASE}/customers/${postponeTarget.id}/postpone`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          postponed_to: postponeDate,
          reason: postponeReason,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setPostponeTarget(null);
        setPostponeDate("");
        setPostponeReason("");
        fetchPayments();
      } else {
        setActionError(data.message || "تعذر تأجيل السداد");
      }
    } catch {
      setActionError("تعذر تأجيل السداد");
    } finally {
      setIsSubmittingPostpone(false);
    }
  };

  // Generate WhatsApp Reminder Template
  const generateReminderText = (cust: any, type: "due" | "overdue") => {
    if (!cust) return "";
    const bal = formatArNumber(Number(cust.current_balance));
    const day = cust.monthly_payment_day || 1;

    if (type === "due") {
      return `*🔔 تذكير بموعد السداد*
مرحباً عميلنا العزيز *${cust.name}*،
نود تذكيرك بأن اليوم هو الموعد المحدد لسداد دفعتكم الشهرية.
المديونية المستحقة حالياً: *${bal} ${currencySymbol}*.
شاكرين لتعاونك الدائم معنا!`;
    } else {
      return `*🚨 تنبيه متأخرات سداد*
مرحباً عميلنا العزيز *${cust.name}*،
نود إشعاركم بأن موعد سداد دفعتكم الشهرية كان مستحقاً يوم *${day}* في الشهر ولم يتم تسجيل السداد بعد.
المبلغ المتأخر المطلوب: *${bal} ${currencySymbol}*.
يرجى التكرم بالسداد في أقرب وقت لتفادي إيقاف الحساب الآجل.`;
    }
  };

  const handleOpenWhatsApp = (cust: any, type: "due" | "overdue") => {
    const phone = cust.phone_1?.replace(/[^0-9]/g, "") || "";
    const msg = encodeURIComponent(generateReminderText(cust, type));
    window.open(`https://wa.me/${phone}?text=${msg}`, "_blank");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customers"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-amber-50 border border-amber-100 rounded-xl flex items-center justify-center text-amber-600">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">متابعة المدفوعات والتحصيلات الشهرية</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              جدول الاستحقاق اليومي، متابعة المتأخرات، تأجيل المواعيد، وتنبيهات الواتساب
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchPayments}
          className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-600 transition-colors cursor-pointer self-start sm:self-auto"
          title="تحديث البيانات"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-amber-600" : ""}`} />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Due Today */}
        <button
          type="button"
          onClick={() => setActiveTab("due_today")}
          className={`p-4 rounded-2xl border text-right transition-all cursor-pointer ${
            activeTab === "due_today"
              ? "bg-amber-500 text-white border-amber-600 shadow-md scale-[1.02]"
              : "bg-white border-border hover:border-amber-300 shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${activeTab === "due_today" ? "text-amber-100" : "text-slate-400"}`}>
              مستحقات اليوم (يوم {paymentsData?.today_day || ""})
            </span>
            <Clock className="w-5 h-5" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black font-mono">
              {formatArNumber(Number(totals.due_today_amount || 0))} {currencySymbol}
            </span>
            <span className={`block text-xs mt-0.5 ${activeTab === "due_today" ? "text-amber-100" : "text-slate-500"}`}>
              {formatArNumber(dueTodayList.length)} عملاء مطلوب سدادهم اليوم
            </span>
          </div>
        </button>

        {/* Overdue */}
        <button
          type="button"
          onClick={() => setActiveTab("overdue")}
          className={`p-4 rounded-2xl border text-right transition-all cursor-pointer ${
            activeTab === "overdue"
              ? "bg-rose-600 text-white border-rose-700 shadow-md scale-[1.02]"
              : "bg-white border-border hover:border-rose-300 shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${activeTab === "overdue" ? "text-rose-100" : "text-slate-400"}`}>
              المتأخرات السابقة
            </span>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black font-mono">
              {formatArNumber(Number(totals.overdue_amount || 0))} {currencySymbol}
            </span>
            <span className={`block text-xs mt-0.5 ${activeTab === "overdue" ? "text-rose-100" : "text-slate-500"}`}>
              {formatArNumber(overdueList.length)} عملاء تخطوا موعد السداد
            </span>
          </div>
        </button>

        {/* All Monthly */}
        <button
          type="button"
          onClick={() => setActiveTab("all_monthly")}
          className={`p-4 rounded-2xl border text-right transition-all cursor-pointer ${
            activeTab === "all_monthly"
              ? "bg-slate-800 text-white border-slate-900 shadow-md scale-[1.02]"
              : "bg-white border-border hover:border-slate-300 shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${activeTab === "all_monthly" ? "text-slate-300" : "text-slate-400"}`}>
              مستحقات الشهر كاملة (توقع السيولة)
            </span>
            <Calendar className="w-5 h-5" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black font-mono">
              {formatArNumber(Number(totals.all_monthly_amount || 0))} {currencySymbol}
            </span>
            <span className={`block text-xs mt-0.5 ${activeTab === "all_monthly" ? "text-slate-300" : "text-slate-500"}`}>
              {formatArNumber(allMonthlyList.length)} إجمالي العملاء الآجل
            </span>
          </div>
        </button>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              {activeTab === "due_today"
                ? "قائمة العملاء المطالبين بالسداد اليوم"
                : activeTab === "overdue"
                ? "قائمة العملاء المتأخرين عن موعد السداد"
                : "كشف المطالبات الشهرية المتوقعة"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
              {formatArNumber(currentList.length)} عميل
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">العميل والكود</th>
                <th className="p-3.5">رقم الهاتف</th>
                <th className="p-3.5 text-center">يوم السداد</th>
                <th className="p-3.5 text-center">المبلغ المستحق</th>
                <th className="p-3.5 text-center">الحالة</th>
                <th className="p-3.5 text-center">إجراءات سريعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <TableSkeleton columns={6} rows={6} />
              ) : currentList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400">
                    <CheckCircle2 className="w-10 h-10 stroke-1 mx-auto mb-2 text-[#22C55E]" />
                    لا توجد مستحقات في هذا التبويب حالياً
                  </td>
                </tr>
              ) : (
                currentList.map((cust: any) => {
                  const bal = Number(cust.current_balance) || 0;
                  const day = cust.monthly_payment_day || 1;
                  const isLate = activeTab === "overdue" || (paymentsData?.today_day > day && bal > 0);

                  return (
                    <tr key={cust.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-800 block">{cust.name}</span>
                        <span className="text-[11px] font-mono text-slate-400">{cust.code}</span>
                      </td>

                      <td className="p-3.5 font-mono text-slate-600">{cust.phone_1}</td>

                      <td className="p-3.5 text-center">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px]">
                          يوم {day}
                        </span>
                      </td>

                      <td className="p-3.5 text-center font-mono font-black text-rose-600 text-sm">
                        {formatArNumber(bal)} {currencySymbol}
                      </td>

                      <td className="p-3.5 text-center">
                        {isLate ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            متأخر 🚨
                          </span>
                        ) : activeTab === "due_today" ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            مستحق اليوم 🕒
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            مجدول
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Quick Collect */}
                          <button
                            type="button"
                            onClick={() => {
                              setActionError("");
                              setCollectTarget(cust);
                              setCollectAmount(String(bal));
                            }}
                            className="bg-primary hover:bg-[#0A3A2C] text-white px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            تحصيل
                          </button>

                          {/* WhatsApp Reminder */}
                          <button
                            type="button"
                            onClick={() => {
                              setWhatsAppTarget(cust);
                              setReminderType(isLate ? "overdue" : "due");
                            }}
                            className="bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] border border-[#BBF7D0] p-1.5 rounded-lg transition-colors cursor-pointer"
                            title="إرسال تذكير واتساب"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {/* Postpone Payment */}
                          <button
                            type="button"
                            onClick={() => {
                              setActionError("");
                              setPostponeTarget(cust);
                              setPostponeDate("");
                              setPostponeReason("");
                            }}
                            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-border px-2 py-1.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                            title="تأجيل السداد"
                          >
                            تأجيل
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Collect Modal */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Banknote className="w-5 h-5 text-primary" />
                <h3 className="font-bold text-slate-800 text-sm">تحصيل دفعة من: {collectTarget.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {actionError}
              </div>
            )}

            <form onSubmit={handleConfirmCollect} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">المبلغ المحصل ({currencySymbol}) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-center text-lg font-black font-mono focus:outline-hidden focus:border-primary"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">طريقة الدفع</label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {["cash", "visa", "wallet"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCollectMethod(m as any)}
                      className={`py-2 rounded-xl border font-bold transition-all ${
                        collectMethod === m
                          ? "bg-[#ECFDF5] border-[#22C55E] text-[#0F4C3A]"
                          : "bg-slate-50 border-border text-slate-600"
                      }`}
                    >
                      {m === "cash" ? "نقدي" : m === "visa" ? "فيزا/مدى" : "محفظة"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCollect}
                  className="flex-1 bg-primary hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1"
                >
                  {isSubmittingCollect ? "جاري الحفظ..." : "تأكيد التحصيل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Postpone Modal */}
      {postponeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-slate-800 text-sm">تأجيل موعد سداد: {postponeTarget.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPostponeTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPostpone} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">تاريخ السداد الجديد المعتمد *</label>
                <input
                  type="date"
                  required
                  value={postponeDate}
                  onChange={(e) => setPostponeDate(e.target.value)}
                  className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 text-xs font-mono focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">سبب التأجيل (طلب مهلة / ظروف) *</label>
                <textarea
                  required
                  rows={2}
                  value={postponeReason}
                  onChange={(e) => setPostponeReason(e.target.value)}
                  placeholder="اكتب سبب الموافقة على التأجيل..."
                  className="w-full bg-slate-50 border border-border rounded-xl p-3 text-xs focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPostponeTarget(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPostpone}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-2.5 rounded-xl font-bold text-xs"
                >
                  {isSubmittingPostpone ? "جاري الحفظ..." : "اعتماد التأجيل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp Reminder Preview Modal */}
      {whatsAppTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                <h3 className="font-bold text-slate-800 text-sm">تذكير الواتساب الذكي</h3>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReminderType("due")}
                className={`flex-1 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  reminderType === "due"
                    ? "bg-amber-50 border-amber-400 text-amber-800"
                    : "bg-slate-50 border-border text-slate-600"
                }`}
              >
                نموذج تذكير بموعد السداد
              </button>
              <button
                type="button"
                onClick={() => setReminderType("overdue")}
                className={`flex-1 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  reminderType === "overdue"
                    ? "bg-rose-50 border-rose-400 text-rose-800"
                    : "bg-slate-50 border-border text-slate-600"
                }`}
              >
                نموذج مطالبة بالمتأخرات
              </button>
            </div>

            <textarea
              readOnly
              rows={6}
              value={generateReminderText(whatsAppTarget, reminderType)}
              className="w-full bg-slate-50 border border-border rounded-xl p-3 text-xs font-mono leading-relaxed"
            />

            {whatsAppNotice && (
              <div
                className={`p-2.5 rounded-xl text-[11px] font-bold ${
                  whatsAppNotice.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {whatsAppNotice.text}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setWhatsAppTarget(null);
                  setWhatsAppNotice(null);
                }}
                className="px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={sendingWhatsAppApi}
                onClick={async () => {
                  setSendingWhatsAppApi(true);
                  setWhatsAppNotice(null);
                  try {
                    const res = await fetch(`${API_BASE}/whatsapp/send`, {
                      method: "POST",
                      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
                      body: JSON.stringify({
                        phone: whatsAppTarget.phone_1 || whatsAppTarget.phone_2 || "",
                        recipient_name: whatsAppTarget.name,
                        message: generateReminderText(whatsAppTarget, reminderType),
                        message_type: "reminder",
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && data.success) {
                      setWhatsAppNotice({ type: "success", text: "تم إرسال التذكير مباشرة عبر الواتساب!" });
                    } else {
                      setWhatsAppNotice({
                        type: "error",
                        text: data.message || "تعذر الإرسال عبر API — يمكنك استخدام زر wa.me بالأسفل.",
                      });
                    }
                  } catch {
                    setWhatsAppNotice({
                      type: "error",
                      text: "تعذر الاتصال بالخادم — يمكنك استخدام زر wa.me.",
                    });
                  } finally {
                    setSendingWhatsAppApi(false);
                  }
                }}
                className="flex-1 bg-primary hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sendingWhatsAppApi ? "جاري الإرسال..." : "إرسال مباشر (API)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleOpenWhatsApp(whatsAppTarget, reminderType);
                }}
                className="px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1"
                title="بديل يدوي عبر رابط wa.me"
              >
                <ExternalLink className="w-4 h-4" />
                wa.me
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
