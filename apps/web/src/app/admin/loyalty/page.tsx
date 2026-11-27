"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Award,
  Search,
  Plus,
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  Settings2,
  Users,
  History,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  Receipt,
  UserCheck,
  AlertCircle
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import type { LoyaltyPointRecord, LoyaltyBalanceResponse } from "@mo7i/shared-types";
import { useStoreCurrency } from "@/lib/store-currency";

export default function LoyaltyPage() {
  const { symbol } = useStoreCurrency();
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerBalance, setCustomerBalance] = useState<LoyaltyBalanceResponse | null>(null);
  const [historyRecords, setHistoryRecords] = useState<LoyaltyPointRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Adjustment Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustPoints, setAdjustPoints] = useState("50");
  const [adjustNotes, setAdjustNotes] = useState("");
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Fetch Customers list
  const fetchCustomers = async () => {
    try {
      const res = await fetch(`http://127.0.0.1:8001/api/customers?per_page=50&search=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      if (data.status === "success") {
        const list = data.data.data || [];
        setCustomers(list);
        if (!selectedCustomerId && list.length > 0) {
          selectCustomer(list[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [searchQuery]);

  const selectCustomer = async (id: number) => {
    setSelectedCustomerId(id);
    setIsLoading(true);
    try {
      const [balRes, histRes] = await Promise.all([
        fetch(`http://127.0.0.1:8001/api/loyalty/balance/${id}`),
        fetch(`http://127.0.0.1:8001/api/loyalty/history/${id}?per_page=20`),
      ]);

      const balData = await balRes.json();
      const histData = await histRes.json();

      if (balData.success) {
        setCustomerBalance(balData);
      }
      if (histData.success && histData.data) {
        setHistoryRecords(histData.data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) return;
    setIsSubmittingAdjust(true);

    try {
      const res = await fetch("http://127.0.0.1:8001/api/loyalty/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: selectedCustomerId,
          points_change: parseInt(adjustPoints),
          notes: adjustNotes,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setIsAdjustModalOpen(false);
        setAdjustNotes("");
        selectCustomer(selectedCustomerId);
        fetchCustomers();
      } else {
        alert(data.message || "حدث خطأ أثناء تعديل رصيد النقاط");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Aggregated KPIs
  const totalPointsInSystem = customers.reduce((sum, c) => sum + (c.loyalty_points || 0), 0);
  const totalValueInSystem = round(totalPointsInSystem * 0.1, 2);

  function round(val: number, dec: number) {
    return Number(Math.round(Number(val + "e" + dec)) + "e-" + dec);
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 mb-1">
            <Award className="size-4" />
            <span>نظام مكافآت ونقاط ولاء العملاء (Customer Loyalty)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            برنامج ولاء العملاء (Loyalty Points)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            اكتساب النقاط مع كل عملية شراء، واستبدال الرصيد بخصومات كاشير فورية
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedCustomerId && (
            <button
              onClick={() => setIsAdjustModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Coins className="size-4" />
              <span>تعديل رصيد العميل يدوياً</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">إجمالي نقاط العملاء</span>
            <Coins className="size-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {totalPointsInSystem.toLocaleString()} <span className="text-xs text-slate-400 font-normal">نقطة</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">موزعة على كافة العملاء</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-100 bg-emerald-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-xs font-semibold">القيمة المالية للنقاط</span>
            <Sparkles className="size-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-800 font-mono">
            {totalValueInSystem.toLocaleString()} <span className="text-xs text-emerald-600 font-normal">{symbol}</span>
          </div>
          <div className="text-[11px] text-emerald-600 mt-1">رصيد خصم متاح للاستبدال</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-100 bg-blue-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-blue-700 mb-2">
            <span className="text-xs font-semibold">معدل الاكتساب (Earn Rate)</span>
            <TrendingUp className="size-4 text-blue-600" />
          </div>
          <div className="text-lg font-black text-blue-800">1 نقطة / 10 {symbol}</div>
          <div className="text-[11px] text-blue-600 mt-1">تكتسب تلقائياً عند الدفع</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-purple-100 bg-purple-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-purple-700 mb-2">
            <span className="text-xs font-semibold">معدل الاستبدال (Burn Rate)</span>
            <Award className="size-4 text-purple-600" />
          </div>
          <div className="text-lg font-black text-purple-800">100 نقطة = 10 {symbol}</div>
          <div className="text-[11px] text-purple-600 mt-1">خصم مباشر من فاتورة الكاشير</div>
        </div>
      </div>

      {/* Main Split View: Customer Directory & Customer Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer Directory Column */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col h-[600px]">
          <div className="p-3 border-b border-slate-200 bg-slate-50/70">
            <div className="relative">
              <Search className="size-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="ابحث باسم أو هاتف العميل..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {customers.length === 0 ? (
              <EmptyState
                icon={Award}
                title="لا يوجد عملاء في برنامج الولاء"
                description="أضف عملاء من دليل العملاء أولاً، ثم امنحهم نقاط ولاء عند كل عملية شراء."
                actionLabel="فتح دليل العملاء"
                actionHref="/admin/customers"
                compact
              />
            ) : (
              customers.map((c) => {
                const isSelected = selectedCustomerId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => selectCustomer(c.id)}
                    className={`w-full text-right p-3 transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected ? "bg-emerald-50/80 border-r-4 border-r-emerald-600" : "hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs text-slate-900">{c.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{c.phone_1 || c.code}</div>
                    </div>
                    <div className="text-left">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60">
                        <Coins className="size-3" />
                        {c.loyalty_points || 0}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Customer Detail & Points Ledger */}
        <div className="lg:col-span-8 space-y-4">
          {customerBalance ? (
            <>
              {/* Selected Customer Header Banner */}
              <div className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-5 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-emerald-300 text-xs mb-1">
                    <UserCheck className="size-4" />
                    <span>بطاقة ولاء العميل المختار</span>
                  </div>
                  <h2 className="text-xl font-black">{customerBalance.customer_name}</h2>
                  <p className="text-xs text-emerald-200 mt-0.5">معرف الحساب: #{customerBalance.customer_id}</p>
                </div>

                <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md px-4 py-3 rounded-xl border border-white/15">
                  <div className="text-center">
                    <div className="text-xs text-emerald-200">الرصيد المتاح</div>
                    <div className="text-2xl font-black font-mono text-amber-300">
                      {customerBalance.loyalty_points}{" "}
                      <span className="text-xs font-normal text-white">نقطة</span>
                    </div>
                  </div>
                  <div className="h-8 w-px bg-white/20" />
                  <div className="text-center">
                    <div className="text-xs text-emerald-200">قيمة الخصم النقدي</div>
                    <div className="text-2xl font-black font-mono text-white">
                      {customerBalance.discount_value}{" "}
                      <span className="text-xs font-normal text-emerald-300">{symbol}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Transactions Ledger */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="size-4 text-slate-600" />
                    <span className="text-xs font-bold text-slate-800">سجل حركات نقاط الولاء (Ledger)</span>
                  </div>
                  <span className="text-[11px] text-slate-400">آخر 20 حركة</span>
                </div>

                {isLoading ? (
                  <div className="p-6 space-y-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : historyRecords.length === 0 ? (
                  <div className="text-center py-12 px-4 text-slate-400 text-xs">
                    لا توجد حركات نقاط ولاء مسجلة لهذا العميل حتى الآن
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                          <th className="py-2.5 px-4">نوع العملية</th>
                          <th className="py-2.5 px-4">النقاط</th>
                          <th className="py-2.5 px-4">الرصيد بعد الحركة</th>
                          <th className="py-2.5 px-4">البيان / الفاتورة المرتبطة</th>
                          <th className="py-2.5 px-4">التاريخ والوقت</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {historyRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4">
                              {rec.type === "earn" && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] border border-emerald-200/60">
                                  <ArrowUpRight className="size-3" /> اكتساب نقاط
                                </span>
                              )}
                              {rec.type === "redeem" && (
                                <span className="inline-flex items-center gap-1 text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded-full text-[10px] border border-rose-200/60">
                                  <ArrowDownLeft className="size-3" /> استبدال رصيد
                                </span>
                              )}
                              {rec.type === "adjust" && (
                                <span className="inline-flex items-center gap-1 text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-full text-[10px] border border-blue-200/60">
                                  <Settings2 className="size-3" /> تسوية يدوية
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold">
                              {rec.points_earned > 0 && (
                                <span className="text-emerald-600">+{rec.points_earned}</span>
                              )}
                              {rec.points_redeemed > 0 && (
                                <span className="text-rose-600">-{rec.points_redeemed}</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-800">
                              {rec.balance_after}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              <div>{rec.notes || "عملية نقاط"}</div>
                              {rec.invoice && (
                                <span className="text-[10px] text-slate-400 font-mono">
                                  فاتورة #{rec.invoice.invoice_no} ({rec.invoice.total_net} {symbol})
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-slate-400 text-[11px] font-mono">
                              {rec.created_at ? rec.created_at.substring(0, 16).replace("T", " ") : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white p-12 rounded-xl border border-slate-200 shadow-2xs text-center text-slate-400 text-xs">
              يرجى اختيار عميل من القائمة الجانبية لعرض رصيده وسجل حركات نقاط الولاء
            </div>
          )}
        </div>
      </div>

      {/* Adjust Modal */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
              <h2 className="text-base font-black text-slate-900">
                تسوية رصيد نقاط الولاء يدوياً
              </h2>
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="p-4 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-[11px] text-slate-500">العميل المستهدف:</div>
                <div className="font-bold text-sm text-slate-900">{customerBalance?.customer_name}</div>
                <div className="text-[11px] text-slate-600 mt-1">
                  الرصيد الحالي: <span className="font-mono font-bold text-emerald-700">{customerBalance?.loyalty_points} نقطة</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  مقدار التغيير في النقاط (موجب للإضافة، سالب للخصم) *
                </label>
                <input
                  type="number"
                  required
                  placeholder="مثال: 50 أو -20"
                  value={adjustPoints}
                  onChange={(e) => setAdjustPoints(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">سبب أو بيان التعديل *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="مثال: مكافأة عميل مميز / تعويض عن شكوى..."
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjust}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {isSubmittingAdjust ? "جاري التعديل..." : "تأكيد التسوية"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
