"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Wallet,
  Truck,
  Users,
  LayoutGrid,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Calendar,
  ArrowUpRight,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import { CourierSettlement, DeliveryAgent } from "@mo7i/shared-types";

export default function CourierSettlementsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [settlements, setSettlements] = useState<CourierSettlement[]>([]);
  const [agents, setAgents] = useState<DeliveryAgent[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [selectedAgentFilter, setSelectedAgentFilter] = useState("all");
  const [selectedSafeFilter, setSelectedSafeFilter] = useState("all");
  const [selectedDateFilter, setSelectedDateFilter] = useState("");

  // Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [settleAgentId, setSettleAgentId] = useState<string>("");
  const [settleSafeId, setSettleSafeId] = useState<string>("");
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleDate, setSettleDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [settleNotes, setSettleNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchSettlements = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/delivery/settlements?per_page=100`;
      if (selectedAgentFilter !== "all") url += `&delivery_agent_id=${selectedAgentFilter}`;
      if (selectedSafeFilter !== "all") url += `&safe_id=${selectedSafeFilter}`;
      if (selectedDateFilter) url += `&date=${selectedDateFilter}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setSettlements(data.data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedAgentFilter, selectedSafeFilter, selectedDateFilter]);

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/agents?per_page=100`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAgents(data.data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchSafes = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/treasury/safes`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setSafes(data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    fetchSettlements();
    fetchAgents();
    fetchSafes();
  }, [fetchSettlements, fetchAgents, fetchSafes]);

  const handleSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleAgentId || !settleSafeId || settleAmount <= 0) {
      setErrorMsg("يرجى اختيار المندوب والخزينة وتحديد مبلغ تسوية أكبر من الصفر");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const res = await fetch(`${API_BASE}/delivery/settlements`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          delivery_agent_id: Number(settleAgentId),
          safe_id: Number(settleSafeId),
          amount: Number(settleAmount),
          settlement_date: settleDate,
          notes: settleNotes,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشلت عملية التوريد والتسوية");
      }

      setFeedbackMsg(data.message);
      setIsModalOpen(false);
      setSettleAgentId("");
      setSettleSafeId("");
      setSettleAmount(0);
      setSettleNotes("");
      fetchSettlements();
      fetchAgents();
      fetchSafes();
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ غير متوقع");
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalSettledSum = settlements.reduce((acc, s) => acc + Number(s.amount), 0);

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback Alerts */}
      {feedbackMsg && (
        <div className="flex items-center justify-between p-4 bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] rounded-xl text-sm font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-primary" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-[#0A3A2C] hover:text-[#052E1C]">
            <X className="size-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg("")} className="text-rose-700 hover:text-rose-900">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary text-white rounded-xl shadow-xs">
              <Building2 className="size-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">تسويات عهد النقدية وتوريدات الخزينة</h1>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                إيداع نقدية التحصيل (Cash-On-Delivery) المقبوضة من المناديب في الخزائن مع القيد المحاسبي المزدوج الآلي
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm shadow-[#0F4C3A]/30 transition-all active:scale-95"
        >
          <Plus className="size-4" />
          <span>تسوية نقدية جديدة من مندوب</span>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs font-bold">
        <Link
          href="/admin/delivery"
          className="pb-3 px-3 text-slate-500 hover:text-slate-800 border-b-2 border-transparent transition-colors flex items-center gap-1.5"
        >
          <LayoutGrid className="size-4" />
          <span>لوحة التوجيه (Dispatcher Board)</span>
        </Link>
        <Link
          href="/admin/delivery/agents"
          className="pb-3 px-3 text-slate-500 hover:text-slate-800 border-b-2 border-transparent transition-colors flex items-center gap-1.5"
        >
          <Users className="size-4" />
          <span>سجل ودليل المناديب ({agents.length})</span>
        </Link>
        <Link
          href="/admin/delivery/settlements"
          className="pb-3 px-3 border-b-2 border-indigo-600 text-indigo-700 flex items-center gap-1.5"
        >
          <Building2 className="size-4" />
          <span>سجل توريدات الخزينة والتسويات</span>
        </Link>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
          <span className="text-xs font-bold text-slate-500 block">إجمالي مبالغ التوريدات المعروضة</span>
          <span className="text-2xl font-black text-primary mt-1 block">
            {totalSettledSum.toLocaleString()} <span className="text-xs font-bold">{currencySymbol}</span>
          </span>
          <span className="text-[11px] text-slate-400 mt-1 block font-medium">تم إيداعها وتأكيدها بالخزائن</span>
        </div>

        <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
          <span className="text-xs font-bold text-slate-500 block">عدد عمليات التوريد والتسوية</span>
          <span className="text-2xl font-black text-indigo-700 mt-1 block">{settlements.length}</span>
          <span className="text-[11px] text-slate-400 mt-1 block font-medium">سندات قبض مسجلة</span>
        </div>

        <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
          <span className="text-xs font-bold text-slate-500 block">نقدية بعهدة المناديب بانتظار التوريد</span>
          <span className="text-2xl font-black text-rose-600 mt-1 block">
            {agents.reduce((acc, a) => acc + Number(a.current_cash_balance), 0).toLocaleString()} <span className="text-xs font-bold">{currencySymbol}</span>
          </span>
          <span className="text-[11px] text-rose-600 mt-1 block font-bold">مطلوب تسويتها من الكباتن</span>
        </div>
      </div>

      {/* Filters Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Filter by Courier */}
          <select
            value={selectedAgentFilter}
            onChange={(e) => setSelectedAgentFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/50 font-medium text-slate-700"
          >
            <option value="all">كل المناديب ({agents.length})</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.name} (عهدة: {Number(ag.current_cash_balance).toLocaleString()} {currencySymbol})
              </option>
            ))}
          </select>

          {/* Filter by Safe */}
          <select
            value={selectedSafeFilter}
            onChange={(e) => setSelectedSafeFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/50 font-medium text-slate-700"
          >
            <option value="all">كل الخزائن ({safes.length})</option>
            {safes.map((sf) => (
              <option key={sf.id} value={sf.id}>
                {sf.name_ar || sf.name || sf.code}
              </option>
            ))}
          </select>

          {/* Filter by Date */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-bold">
            <Calendar className="size-4 text-slate-400" />
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={selectedDateFilter}
              onChange={(e) => setSelectedDateFilter(e.target.value)}
              className="py-1 px-2.5 rounded-xl border border-slate-200 bg-slate-50/50 font-medium"
            />
          </div>

          <button
            onClick={() => fetchSettlements()}
            className="p-2 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors"
            title="تحديث البيانات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Settlements History Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
              <tr>
                <th className="p-3">رقم سند التسوية</th>
                <th className="p-3">مندوب التوصيل</th>
                <th className="p-3">الخزينة المستلمة</th>
                <th className="p-3">المبلغ المورد</th>
                <th className="p-3">عهدة المندوب (قبل / بعد)</th>
                <th className="p-3">رصيد الخزينة (قبل / بعد)</th>
                <th className="p-3">تاريخ التوريد</th>
                <th className="p-3">المستلم / الكاشير</th>
                <th className="p-3">الملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {settlements.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    لا توجد سندات تسوية مسجلة مطابقة لمعايير البحث
                  </td>
                </tr>
              ) : (
                settlements.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 font-mono font-bold text-[#0A3A2C]">
                      {st.settlement_number}
                    </td>
                    <td className="p-3 font-bold text-slate-900">
                      {st.agent ? st.agent.name : "—"}
                    </td>
                    <td className="p-3 font-bold text-slate-800">
                      {st.safe ? (st.safe.name_ar || st.safe.name_en) : "—"}
                    </td>
                    <td className="p-3">
                      <span className="font-black text-primary text-sm">
                        {formatArNumber(st.amount)} {currencySymbol}
                      </span>
                    </td>
                    <td className="p-3 text-[11px] text-slate-600 font-mono">
                      {formatArNumber(st.agent_balance_before)} &rarr; <span className="font-bold text-slate-800">{formatArNumber(st.agent_balance_after)} {currencySymbol}</span>
                    </td>
                    <td className="p-3 text-[11px] text-slate-600 font-mono">
                      {formatArNumber(st.safe_balance_before)} &rarr; <span className="font-bold text-[#0A3A2C]">{formatArNumber(st.safe_balance_after)} {currencySymbol}</span>
                    </td>
                    <td className="p-3 font-mono text-slate-600">
                      {formatArDate(st.settlement_date)}
                    </td>
                    <td className="p-3 text-slate-700">
                      {st.receivedBy ? st.receivedBy.name : "المدير المسؤول"}
                    </td>
                    <td className="p-3 text-slate-500 max-w-xs truncate">
                      {st.notes || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Settle Courier Cash to Safe */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-[#ECFDF5]">
              <h3 className="text-sm font-black text-[#052E1C] flex items-center gap-2">
                <Wallet className="size-4 text-primary" />
                <span>توريد نقدية تحصيل دليفري من مندوب إلى الخزينة</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSettleSubmit} className="p-5 space-y-4 text-xs font-medium">
              {/* Select Courier */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">اختر المندوب المورد *</label>
                <select
                  value={settleAgentId}
                  onChange={(e) => {
                    setSettleAgentId(e.target.value);
                    const ag = agents.find((a) => String(a.id) === e.target.value);
                    if (ag) {
                      setSettleAmount(Number(ag.current_cash_balance) || 0);
                    }
                  }}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-primary bg-white"
                >
                  <option value="">-- اختر المندوب --</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} | رصيد العهدة النقدية: {Number(ag.current_cash_balance).toLocaleString()} {currencySymbol}
                    </option>
                  ))}
                </select>
              </div>

              {/* Select Safe */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">الخزينة المستلمة للنقدية *</label>
                <select
                  value={settleSafeId}
                  onChange={(e) => setSettleSafeId(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-primary bg-white"
                >
                  <option value="">-- اختر الخزينة --</option>
                  {safes.map((sf) => (
                    <option key={sf.id} value={sf.id}>
                      {sf.name_ar || sf.name || sf.code} (الرصيد الحالي: {Number(sf.current_balance).toLocaleString()} {currencySymbol})
                    </option>
                  ))}
                </select>
              </div>

              {/* Settle Amount */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">المبلغ المورد نقداً ({currencySymbol}) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(parseFloat(e.target.value) || 0)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-black text-slate-900 text-sm"
                />
              </div>

              {/* Date */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">تاريخ التوريد *</label>
                <input
                  type="date"
                  dir="ltr"
                  lang="en"
                  value={settleDate}
                  onChange={(e) => setSettleDate(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-mono"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">ملاحظات وسند التوريد</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="مثال: توريد نقدية أوردرات وردية الصباح كاملة"
                  className="w-full p-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !settleAgentId || !settleSafeId || settleAmount <= 0}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التوريد..." : "تأكيد إيداع النقدية بالخزينة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
