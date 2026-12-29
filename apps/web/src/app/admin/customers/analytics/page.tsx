"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  TrendingUp,
  ArrowRight,
  Users,
  AlertTriangle,
  Clock,
  Send,
  Sparkles,
  ShoppingBag,
  RefreshCw,
  Gift,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";

export default function CustomerAnalyticsPage() {
  const [dormantDays, setDormantDays] = useState(30);
  const [dormantData, setDormantData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Credit Risk / 80% limit customers
  const [creditRiskCustomers, setCreditRiskCustomers] = useState<any[]>([]);

  const fetchDormant = async (days: number) => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/customers/analytics/dormant?days=${days}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success") {
        setDormantData(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCreditRisks = async () => {
    try {
      const res = await fetch(`${API_BASE}/customers?per_page=100`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success") {
        const list = (data.data.data || []).filter((c: any) => {
          const bal = Number(c.current_balance) || 0;
          const limit = Number(c.credit_limit) || 0;
          return limit > 0 && bal >= limit * 0.8;
        });
        setCreditRiskCustomers(list);
      }
    } catch (err) {}
  };

  useEffect(() => {
    fetchDormant(dormantDays);
    fetchCreditRisks();
  }, [dormantDays]);

  const [sendingOfferId, setSendingOfferId] = useState<number | null>(null);
  const [offerNotice, setOfferNotice] = useState<{ type: "success" | "error"; text: string; fallbackUrl?: string } | null>(null);

  const handleSendOffer = async (customer: any) => {
    const rawPhone = customer.phone_1 || customer.phone_2 || "";
    const cleanDigits = String(rawPhone).replace(/[^0-9]/g, "");
    const message = `*🎁 اشتقنا لك يا ${customer.name}!* \nيسعدنا زيارتك مجدداً، استخدم كود الخصم *WELCOME10* للحصول على خصم 10% على إجمالي مشترياتك القادمة!\nلإلغاء الرسائل الترويجية أرسل: إيقاف`;
    const fallbackUrl = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;

    setSendingOfferId(customer.id);
    setOfferNotice(null);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/send`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: rawPhone,
          recipient_name: customer.name,
          message,
          message_type: "marketing",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setOfferNotice({ type: "success", text: `تم إرسال الكوبون مباشرة إلى ${customer.name} عبر الواتساب` });
      } else {
        setOfferNotice({
          type: "error",
          text: data.message || "تعذر الإرسال عبر API — يمكنك فتح WhatsApp يدوياً.",
          fallbackUrl,
        });
      }
    } catch {
      setOfferNotice({
        type: "error",
        text: "تعذر الاتصال بخادم الواتساب — يمكنك فتح WhatsApp يدوياً.",
        fallbackUrl,
      });
    } finally {
      setSendingOfferId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {offerNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
            offerNotice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}
        >
          <span>{offerNotice.text}</span>
          <div className="flex items-center gap-2">
            {offerNotice.fallbackUrl && (
              <button
                type="button"
                onClick={() => window.open(offerNotice.fallbackUrl, "_blank")}
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px]"
              >
                فتح wa.me
              </button>
            )}
            <button type="button" onClick={() => setOfferNotice(null)} className="text-[11px] underline">
              إغلاق
            </button>
          </div>
        </div>
      )}
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customers"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-purple-50 border border-purple-100 rounded-xl flex items-center justify-center text-purple-600">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">تحليلات العملاء وسلوك الشراء (Customer Analytics)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              رصد العملاء الخاملين، تنبيهات سقوف الائتمان، وإعادة تنشيط المبيعات
            </p>
          </div>
        </div>
      </div>

      {/* Credit Risk Warnings (80% and Over Limit) */}
      <div className="bg-white p-5 rounded-2xl border border-border shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <h3 className="font-bold text-sm text-slate-800">
              تنبيهات مخاطر الائتمان (العملاء الذين وصلوا إلى 80% أو تجاوزوا الحد)
            </h3>
          </div>
          <span className="text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full">
            {creditRiskCustomers.length} عميل في دائرة الخطر
          </span>
        </div>

        {creditRiskCustomers.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">لا يوجد عملاء مقتربين من سقف الائتمان حالياً</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {creditRiskCustomers.map((c) => {
              const bal = Number(c.current_balance);
              const limit = Number(c.credit_limit);
              const pct = Math.min(100, Math.round((bal / limit) * 100));
              const isOver = bal > limit;

              return (
                <div key={c.id} className="p-3.5 bg-slate-50 rounded-xl border border-border space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-800">{c.name}</span>
                    <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                      isOver ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                    }`}>
                      {isOver ? "تجاوز السقف 🚫" : `${pct}% من الحد ⚠️`}
                    </span>
                  </div>

                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>المديونية: {bal.toFixed(2)} ر.س</span>
                    <span>السقف: {limit.toFixed(2)} ر.س</span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${isOver ? "bg-rose-600" : "bg-amber-500"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dormant Customers Section */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        {/* Header & Days Selector */}
        <div className="p-4 border-b border-border bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-slate-500" />
            <div>
              <h3 className="font-bold text-sm text-slate-800">تقرير العملاء الخاملين (Dormant Customers)</h3>
              <p className="text-[11px] text-slate-400">العملاء الذين لم يقوموا بأي عمليات شراء خلال الفترة المحددة</p>
            </div>
          </div>

          <div className="flex items-center bg-white p-1 rounded-xl border border-border">
            {[30, 60, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDormantDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  dormantDays === d
                    ? "bg-purple-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                خامل منذ {d} يوم
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">العميل</th>
                <th className="p-3.5">رقم الهاتف</th>
                <th className="p-3.5 text-center">الرصيد الحالي</th>
                <th className="p-3.5 text-center">عدد الفواتير السابقة</th>
                <th className="p-3.5 text-center">حملة إعادة التنشيط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-purple-500" />
                    جاري فحص سجلات الشراء...
                  </td>
                </tr>
              ) : dormantData.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-slate-400">
                    <CheckCircle2 className="w-10 h-10 stroke-1 mx-auto mb-2 text-[#16A34A]" />
                    رائع! لا يوجد عملاء خاملين منذ {dormantDays} يوماً
                  </td>
                </tr>
              ) : (
                dormantData.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 font-bold text-slate-800">{c.name}</td>
                    <td className="p-3.5 font-mono text-slate-600">{c.phone_1}</td>
                    <td className="p-3.5 text-center font-mono font-bold">
                      {Number(c.current_balance).toFixed(2)} ر.س
                    </td>
                    <td className="p-3.5 text-center font-bold text-slate-600">
                      {c.sales_invoices_count || 0} فاتورة
                    </td>
                    <td className="p-3.5 text-center">
                      <button
                        type="button"
                        disabled={sendingOfferId === c.id}
                        onClick={() => handleSendOffer(c)}
                        className="bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 px-3 py-1.5 rounded-xl font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        {sendingOfferId === c.id ? "جاري الإرسال..." : "إرسال كوبون ترحيبي عبر WhatsApp"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
