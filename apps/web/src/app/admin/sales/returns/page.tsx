"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Plus,
  Search,
  Filter,
  Eye,
  Printer,
  Ban,
  Calendar,
  DollarSign,
  TrendingDown,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
  User,
  Package,
  X
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function SalesReturnsListPage() {
  const [returns, setReturns] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReturn, setSelectedReturn] = useState<any | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  // Manager PIN Modal for Voiding Return
  const [voidReturnTarget, setVoidReturnTarget] = useState<any | null>(null);
  const [managerPin, setManagerPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);

  // Fetch returns list from API
  const fetchReturns = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`http://127.0.0.1:8001/api/sales/returns?search=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      if (data.status === "success") {
        setReturns(data.data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReturns();
  }, [searchQuery]);

  // Handle Void Return with PIN
  const handleConfirmVoid = async () => {
    if (managerPin !== "1234" && managerPin !== "0000" && managerPin !== "8888") {
      setPinError("رمز المرور للمدير غير صحيح");
      return;
    }

    if (!voidReturnTarget) return;

    setIsVoiding(true);
    try {
      const res = await fetch(`http://127.0.0.1:8001/api/sales/returns/${voidReturnTarget.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: managerPin, reason: "إلغاء مرتجع بواسطة الإدارة" }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setVoidReturnTarget(null);
        setManagerPin("");
        fetchReturns();
      } else {
        setPinError(data.message || "تعذر إلغاء المرتجع");
      }
    } catch (err) {
      setPinError("تعذر الاتصال بالخادم");
    } finally {
      setIsVoiding(false);
    }
  };

  // KPIs
  const totalReturnsCount = returns.length;
  const totalReturnsAmount = returns
    .filter((r) => r.status !== "voided")
    .reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0);
  const freeReturnsCount = returns.filter((r) => r.return_type === "free" && r.status !== "voided").length;
  const linkedReturnsCount = returns.filter((r) => r.return_type === "linked" && r.status !== "voided").length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-rose-50 border border-rose-100 rounded-xl flex items-center justify-center text-rose-600">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">سجل فواتير المرتجعات</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              متابعة واستعراض بضائع المرتجعات والتسويات المالية وإلغاء المرتجعات الخاطئة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchReturns}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-600 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-rose-600" : ""}`} />
          </button>
          <Link
            href="/admin/sales/returns/new"
            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            إنشاء فاتورة مرتجع جديدة
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي قيمة المرتجعات</span>
            {isLoading ? (
              <Skeleton className="h-6 w-24 mt-1" />
            ) : (
              <span className="text-xl font-black text-rose-600">{totalReturnsAmount.toFixed(2)} ر.س</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">عدد فواتير المرتجعات</span>
            {isLoading ? (
              <Skeleton className="h-6 w-20 mt-1" />
            ) : (
              <span className="text-xl font-black text-slate-800">{totalReturnsCount} فاتورة</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">مرتجعات بفاتورة أصل</span>
            {isLoading ? (
              <Skeleton className="h-6 w-16 mt-1" />
            ) : (
              <span className="text-xl font-black text-blue-700">{linkedReturnsCount}</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">مرتجعات حرة (استثنائية)</span>
            {isLoading ? (
              <Skeleton className="h-6 w-16 mt-1" />
            ) : (
              <span className="text-xl font-black text-amber-700">{freeReturnsCount}</span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        {/* Search Bar */}
        <div className="p-4 border-b border-border flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم المرتجع أو الفاتورة الأصلية..."
              className="w-full bg-white border border-border rounded-xl pr-10 pl-4 py-2 text-xs font-medium focus:outline-hidden focus:border-rose-500"
            />
          </div>
          <span className="text-xs text-slate-500">
            عرض {returns.length} فاتورة مرتجع
          </span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">رقم المرتجع</th>
                <th className="p-3.5">النوع</th>
                <th className="p-3.5">الفاتورة الأصلية</th>
                <th className="p-3.5">العميل</th>
                <th className="p-3.5">التاريخ والوقت</th>
                <th className="p-3.5">طريقة الرد</th>
                <th className="p-3.5 text-center">المبلغ المسترد</th>
                <th className="p-3.5 text-center">الحالة</th>
                <th className="p-3.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-20" />
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-20" />
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-28" />
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-16" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-4 w-20 mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-5 w-14 rounded-full mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Skeleton className="size-8 rounded-lg" />
                        <Skeleton className="size-8 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : returns.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-slate-400">
                    <RotateCcw className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300" />
                    لا توجد فواتير مرتجعات مسجلة
                  </td>
                </tr>
              ) : (
                returns.map((ret) => {
                  const isVoided = ret.status === "voided";
                  return (
                    <tr
                      key={ret.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isVoided ? "opacity-60 bg-slate-50/40 line-through" : ""
                      }`}
                    >
                      <td className="p-3.5 font-mono font-bold text-slate-800">
                        {ret.return_number}
                      </td>
                      <td className="p-3.5">
                        {ret.return_type === "linked" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                            بفاتورة
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-100">
                            مرتجع حر
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-slate-600">
                        {ret.original_invoice ? ret.original_invoice.invoice_number : "—"}
                      </td>
                      <td className="p-3.5 font-medium text-slate-800">
                        {ret.customer_name || "عميل نقدي"}
                      </td>
                      <td className="p-3.5 text-slate-500">
                        {new Date(ret.created_at).toLocaleString("ar-EG")}
                      </td>
                      <td className="p-3.5">
                        <span className="text-slate-700 font-medium">
                          {ret.refund_method === "cash"
                            ? "نقدي"
                            : ret.refund_method === "card"
                            ? "بطاقة"
                            : "رصيد دائن"}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-bold text-rose-600 font-mono">
                        {Number(ret.total_amount).toFixed(2)} ر.س
                      </td>
                      <td className="p-3.5 text-center">
                        {isVoided ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            ملغاة
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            معتمدة
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5 no-underline">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReturn(ret);
                              setIsViewModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="معاينة التفاصيل"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {!isVoided && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidReturnTarget(ret);
                                setManagerPin("");
                                setPinError("");
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="إلغاء المرتجع (مدير)"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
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

      {/* Return Details Modal */}
      {isViewModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full border border-border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-rose-50 text-rose-600 rounded-lg flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    تفاصيل فاتورة المرتجع #{selectedReturn.return_number}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {new Date(selectedReturn.created_at).toLocaleString("ar-EG")}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-border text-xs">
              <div>
                <span className="text-slate-400 block">نوع المرتجع:</span>
                <span className="font-bold text-slate-800">
                  {selectedReturn.return_type === "linked" ? "مرتبط بفاتورة أصل" : "مرتجع حر"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">العميل:</span>
                <span className="font-bold text-slate-800">{selectedReturn.customer_name || "نقدي"}</span>
              </div>
              <div>
                <span className="text-slate-400 block">طريقة الرد:</span>
                <span className="font-bold text-slate-800">{selectedReturn.refund_method}</span>
              </div>
              <div>
                <span className="text-slate-400 block">الكاشير:</span>
                <span className="font-bold text-slate-800">{selectedReturn.cashier?.name || "كاشير"}</span>
              </div>
            </div>

            {/* Items */}
            <div>
              <h4 className="text-xs font-bold text-slate-700 mb-2">الأصناف المرتجعة</h4>
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-border">
                    <tr>
                      <th className="p-2.5">الصنف</th>
                      <th className="p-2.5 text-center">الكمية</th>
                      <th className="p-2.5 text-center">السعر الصافي</th>
                      <th className="p-2.5 text-center">الحالة</th>
                      <th className="p-2.5">السبب</th>
                      <th className="p-2.5 text-center">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(selectedReturn.items || []).map((item: any) => (
                      <tr key={item.id}>
                        <td className="p-2.5 font-bold text-slate-800">{item.product_name}</td>
                        <td className="p-2.5 text-center">{item.quantity} {item.unit}</td>
                        <td className="p-2.5 text-center">{Number(item.net_price).toFixed(2)} ر.س</td>
                        <td className="p-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.condition === "good"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}>
                            {item.condition === "good" ? "سليم" : "تالف"}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-600">{item.reason || "—"}</td>
                        <td className="p-2.5 text-center font-bold text-rose-600">
                          {Number(item.subtotal).toFixed(2)} ر.س
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Summary */}
            <div className="flex justify-between items-center p-3 bg-rose-50/60 border border-rose-100 rounded-xl text-xs">
              <span className="font-bold text-rose-900">إجمالي المبلغ المسترد:</span>
              <span className="font-black text-rose-700 text-base">
                {Number(selectedReturn.total_amount).toFixed(2)} ر.س
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                طباعة
              </button>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="bg-slate-800 hover:bg-slate-900 text-white px-5 py-2 rounded-xl text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manager Void PIN Modal */}
      {voidReturnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-border shadow-2xl space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 border border-rose-100 rounded-2xl flex items-center justify-center mx-auto">
              <Ban className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="font-bold text-slate-800 text-base">إلغاء فاتورة مرتجع</h3>
              <p className="text-xs text-slate-500 mt-1">
                المرتجع رقم <span className="font-mono font-bold text-slate-700">{voidReturnTarget.return_number}</span>
              </p>
              <p className="text-[11px] text-amber-600 mt-1">
                سيتم عكس حركة الخزينة وتعديل أرصدة الأصناف
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">رمز PIN للمدير</label>
              <input
                type="password"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                placeholder="****"
                className="w-full bg-slate-50 border border-border rounded-xl py-2 text-center text-lg tracking-widest font-mono focus:outline-hidden focus:border-rose-500"
              />
              {pinError && <p className="text-xs text-rose-600 font-bold text-center">{pinError}</p>}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidReturnTarget(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmVoid}
                disabled={isVoiding || !managerPin}
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                {isVoiding ? "جاري الإلغاء..." : "تأكيد الإلغاء"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
