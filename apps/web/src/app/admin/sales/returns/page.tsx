"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Plus,
  Search,
  Eye,
  Printer,
  Ban,
  TrendingDown,
  ReceiptText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";

export default function SalesReturnsListPage() {
  const { currencyCode } = useStoreCurrency();
  const [pdfOpen, setPdfOpen] = useState(false);
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [returns, setReturns] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReturn, setSelectedReturn] = useState<any | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  // Supervisor Override Modal for Voiding Return
  const [voidReturnTarget, setVoidReturnTarget] = useState<any | null>(null);
  const [voidError, setVoidError] = useState("");

  const fetchReturns = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/sales/returns?search=${encodeURIComponent(searchQuery)}`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (data.status === "success") {
        setReturns(data.data?.data ?? data.data ?? []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    fetchReturns();
  }, [fetchReturns]);

  const handleAuthorizedVoid = async (overrideData: any) => {
    if (!voidReturnTarget) return;
    setVoidError("");
    try {
      const res = await fetch(`${API_BASE}/sales/returns/${voidReturnTarget.id}/void`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          override_token: overrideData.override_token,
          reason: overrideData.override?.reason || "إلغاء مرتجع بواسطة الإدارة",
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setVoidReturnTarget(null);
        fetchReturns();
      } else {
        setVoidError(data.message || "تعذر إلغاء المرتجع");
      }
    } catch {
      setVoidError("تعذر الاتصال بالخادم");
    }
  };

  const totalReturnsCount = returns.length;
  const totalReturnsAmount = returns
    .filter((r) => r.status !== "voided")
    .reduce((sum, r) => sum + Number(r.net_refund ?? r.total_amount ?? 0), 0);
  const freeReturnsCount = returns.filter(
    (r) => !r.original_invoice_id && r.return_type !== "linked" && r.status !== "voided"
  ).length;
  const linkedReturnsCount = returns.filter(
    (r) => (Boolean(r.original_invoice_id) || r.return_type === "linked") && r.status !== "voided"
  ).length;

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
            type="button"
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

      {voidError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {voidError}
        </div>
      )}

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
              <span className="text-xl font-black text-rose-600 font-mono">
                {money(totalReturnsAmount)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center shrink-0">
            <ReceiptText className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">عدد فواتير المرتجعات</span>
            {isLoading ? (
              <Skeleton className="h-6 w-20 mt-1" />
            ) : (
              <span className="text-xl font-black text-slate-800">
                {formatArNumber(totalReturnsCount)} فاتورة
              </span>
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
              <span className="text-xl font-black text-blue-700 font-mono">
                {formatArNumber(linkedReturnsCount)}
              </span>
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
              <span className="text-xl font-black text-amber-700 font-mono">
                {formatArNumber(freeReturnsCount)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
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
            عرض {formatArNumber(returns.length)} فاتورة مرتجع
          </span>
        </div>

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
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-5 w-16 rounded-full" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-28" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-24" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-16" /></td>
                    <td className="p-3.5 text-center"><Skeleton className="h-4 w-20 mx-auto" /></td>
                    <td className="p-3.5 text-center"><Skeleton className="h-5 w-14 rounded-full mx-auto" /></td>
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
                  const isLinked = Boolean(ret.original_invoice_id) || ret.return_type === "linked";
                  const returnNo = ret.return_no || ret.return_number || `#${ret.id}`;
                  const origNo =
                    ret.original_invoice?.invoice_no ||
                    ret.original_invoice?.invoice_number ||
                    ret.original_invoice_no ||
                    "—";
                  const customer = ret.client_name || ret.customer_name || "عميل نقدي";
                  const amount = Number(ret.net_refund ?? ret.total_amount ?? 0);

                  return (
                    <tr
                      key={ret.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isVoided ? "opacity-60 bg-slate-50/40 line-through" : ""
                      }`}
                    >
                      <td className="p-3.5 font-mono font-bold text-slate-800">{returnNo}</td>
                      <td className="p-3.5">
                        {isLinked ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                            بفاتورة
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-100">
                            مرتجع حر
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-slate-600">{origNo}</td>
                      <td className="p-3.5 font-medium text-slate-800">{customer}</td>
                      <td className="p-3.5 text-slate-500 font-mono">
                        {formatArDate(ret.created_at, true)}
                      </td>
                      <td className="p-3.5">
                        <span className="text-slate-700 font-medium">
                          {ret.refund_method === "cash"
                            ? "نقدي"
                            : ret.refund_method === "card"
                            ? "بطاقة"
                            : ret.refund_method === "voucher"
                            ? "قسيمة شراء"
                            : "رصيد دائن"}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-bold text-rose-600 font-mono">
                        {money(amount)}
                      </td>
                      <td className="p-3.5 text-center">
                        {isVoided ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            ملغاة
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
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
                                setVoidError("");
                                setVoidReturnTarget(ret);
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
                    تفاصيل فاتورة المرتجع #{selectedReturn.return_no || selectedReturn.return_number}
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {formatArDate(selectedReturn.created_at, true)}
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-border text-xs">
              <div>
                <span className="text-slate-400 block">نوع المرتجع:</span>
                <span className="font-bold text-slate-800">
                  {selectedReturn.original_invoice_id || selectedReturn.return_type === "linked"
                    ? "مرتبط بفاتورة أصل"
                    : "مرتجع حر"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">العميل:</span>
                <span className="font-bold text-slate-800">
                  {selectedReturn.client_name || selectedReturn.customer_name || "نقدي"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">طريقة الرد:</span>
                <span className="font-bold text-slate-800">{selectedReturn.refund_method}</span>
              </div>
              <div>
                <span className="text-slate-400 block">الكاشير:</span>
                <span className="font-bold text-slate-800">{selectedReturn.cashier?.name || "—"}</span>
              </div>
            </div>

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
                        <td className="p-2.5 text-center font-mono">
                          {formatArNumber(item.quantity)} {item.unit_name || item.unit || "قطعة"}
                        </td>
                        <td className="p-2.5 text-center font-mono">
                          {money(Number(item.unit_price ?? item.net_price ?? 0))}
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.condition === "good"
                                ? "bg-[#ECFDF5] text-[#0A3A2C]"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {item.condition === "good" ? "سليم" : "تالف"}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-600">{item.reason || selectedReturn.reason || "—"}</td>
                        <td className="p-2.5 text-center font-bold text-rose-600 font-mono">
                          {money(Number(item.refund_amount ?? item.subtotal ?? 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-between items-center p-3 bg-rose-50/60 border border-rose-100 rounded-xl text-xs">
              <span className="font-bold text-rose-900">إجمالي المبلغ المسترد:</span>
              <span className="font-black text-rose-700 text-base font-mono">
                {money(Number(selectedReturn.net_refund ?? selectedReturn.total_amount ?? 0))}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPdfOpen(true)}
                className="bg-primary hover:bg-primary/90 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                طباعة / PDF
              </button>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="bg-slate-800 hover:bg-slate-900 text-white px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <SupervisorOverrideModal
        isOpen={Boolean(voidReturnTarget)}
        onClose={() => setVoidReturnTarget(null)}
        actionCode="void_sales_return"
        actionName="إلغاء فاتورة مرتجع"
        actionDescription={
          voidReturnTarget
            ? `سيتم إلغاء المرتجع ${voidReturnTarget.return_no || voidReturnTarget.return_number} وعكس أرصدة الأصناف`
            : undefined
        }
        onSuccess={handleAuthorizedVoid}
      />

      {selectedReturn && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="sales_return"
          documentId={selectedReturn.id}
          title={`مرتجع مبيعات ${selectedReturn.return_no || selectedReturn.return_number || selectedReturn.id}`}
          filename={`sales-return-${selectedReturn.return_no || selectedReturn.return_number || selectedReturn.id}.pdf`}
        />
      )}
    </div>
  );
}
