"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Truck,
  Plus,
  Search,
  ReceiptText,
  Building2,
  Calendar,
  CheckCircle2,
  TrendingUp,
  AlertCircle,
  RotateCcw,
  Wallet,
  Eye,
  X,
  Printer,
  ChevronLeft,
  Boxes,
  Clock,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import type { PurchaseInvoice, PurchasePaymentStatus } from "@/lib/domain-types";

export default function PurchasesOverviewPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [returnsTotal, setReturnsTotal] = useState<number>(0);
  const [returnsCount, setReturnsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  const fetchOverviewData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [invRes, retRes] = await Promise.all([
        authFetch("/api/purchases/invoices"),
        authFetch("/api/purchases/returns"),
      ]);
      const invJson = await invRes.json();
      if (invRes.ok && invJson.status === "success" && Array.isArray(invJson.data)) {
        setInvoices(invJson.data as PurchaseInvoice[]);
      } else {
        setInvoices([]);
      }

      if (retRes.ok) {
        const retJson = await retRes.json();
        if (retJson.status === "success" && Array.isArray(retJson.data)) {
          setReturnsCount(retJson.data.length);
          const sum = retJson.data.reduce(
            (acc: number, r: { total_amount?: number | string }) => acc + Number(r.total_amount || 0),
            0
          );
          setReturnsTotal(sum);
        }
      }
    } catch (err) {
      console.error("Error loading purchases overview:", err);
      setInvoices([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);

  const handlePreviewInvoice = async (inv: PurchaseInvoice) => {
    setSelectedInvoice(inv);
    if (inv.items && inv.items.length > 0) return;
    setIsLoadingDetails(true);
    try {
      const res = await authFetch(`/api/purchases/invoices/${inv.id}`);
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        setSelectedInvoice(json.data as PurchaseInvoice);
      }
    } catch (err) {
      console.error("Failed to load invoice details:", err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoice_number.toLowerCase().includes(q) ||
      (inv.supplier?.name || "").toLowerCase().includes(q) ||
      (inv.supplier?.code || "").toLowerCase().includes(q);

    const matchesStatus = statusFilter === "all" || inv.payment_status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // KPI Calculations
  const totalPurchases = invoices.reduce((acc, curr) => acc + Number(curr.total_amount || 0), 0);
  const totalPaid = invoices.reduce((acc, curr) => acc + Number(curr.paid_amount || 0), 0);
  const totalUnpaidPayables = invoices.reduce((acc, curr) => acc + Number(curr.remaining_amount || 0), 0);

  const getStatusBadge = (status: PurchasePaymentStatus) => {
    switch (status) {
      case "paid":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#22C55E]/10 text-primary border border-[#22C55E]/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            مسددة بالكامل
          </span>
        );
      case "partial":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
            <Clock className="w-3.5 h-3.5" />
            سداد جزئي
          </span>
        );
      case "credit":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
            <AlertCircle className="w-3.5 h-3.5" />
            آجل بالكامل
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-foreground">إدارة المشتريات والموردين</h1>
              <p className="text-xs text-text-muted mt-0.5">
                دورة المشتريات المتكاملة، حسابات الموردين، وإدخال البضاعة الواردة للمخازن بدقة
              </p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div data-tour="purchases-actions-bar" className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/purchases/invoices/new"
            data-tour="purchases-new-btn"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل فاتورة شراء واردة</span>
          </Link>
          <Link
            href="/admin/suppliers/payments"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-all"
          >
            <Wallet className="w-4 h-4" />
            <span>صرف دفعة لمورد</span>
          </Link>
          <Link
            href="/admin/purchases/returns"
            className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-700 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            <span>مرتجعات الشراء</span>
          </Link>
          <Link
            href="/admin/suppliers"
            className="flex items-center gap-2 bg-white text-foreground border border-border px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-accent transition-all"
          >
            <Building2 className="w-4 h-4 text-primary" />
            <span>دليل الموردين</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي المشتريات</span>
            <div className="text-2xl font-black text-foreground">
              {formatArNumber(totalPurchases, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-primary font-bold flex items-center gap-1 mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{invoices.length} فواتير واردة</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <ReceiptText className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">المدفوعات النقدية والبنكية</span>
            <div className="text-2xl font-black text-primary">
              {formatArNumber(totalPaid, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-text-muted font-medium block mt-1">
              تم سدادها من الخزائن والحسابات
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#22C55E]/10 text-primary flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">مستحقات آجلة للموردين</span>
            <div className="text-2xl font-black text-rose-600">
              {formatArNumber(totalUnpaidPayables, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-rose-600 font-bold flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>مستحقة السداد للموردين</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي مرتجعات الشراء</span>
            <div className="text-2xl font-black text-slate-700">
              {formatArNumber(returnsTotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-text-muted font-medium block mt-1">
              {returnsCount} إشعارات مرتجع مسجلة
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <RotateCcw className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main Table Section */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        {/* Table Header Controls */}
        <div className="p-5 border-b border-border flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-sm text-foreground">سجل أحدث فواتير المشتريات الواردة</h3>
            <span className="text-xs text-text-muted font-bold px-2 py-0.5 rounded-full bg-accent">
              {filteredInvoices.length} فاتورة
            </span>
          </div>

          <div data-tour="purchases-search-filter" className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Search */}
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم الفاتورة أو المورد..."
                className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
              />
            </div>

            {/* Status Tabs */}
            <div className="flex items-center bg-accent/60 p-1 rounded-xl border border-border">
              <button
                onClick={() => setStatusFilter("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusFilter === "all" ? "bg-white text-primary shadow-sm" : "text-text-muted hover:text-foreground"
                }`}
              >
                الكل
              </button>
              <button
                onClick={() => setStatusFilter("paid")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusFilter === "paid" ? "bg-white text-primary shadow-sm" : "text-text-muted hover:text-foreground"
                }`}
              >
                مدفوعة
              </button>
              <button
                onClick={() => setStatusFilter("partial")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusFilter === "partial" ? "bg-white text-amber-600 shadow-sm" : "text-text-muted hover:text-foreground"
                }`}
              >
                جزئي
              </button>
              <button
                onClick={() => setStatusFilter("credit")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusFilter === "credit" ? "bg-white text-rose-600 shadow-sm" : "text-text-muted hover:text-foreground"
                }`}
              >
                آجل
              </button>
            </div>

            <Link
              href="/admin/purchases/invoices"
              className="flex items-center gap-1.5 text-xs text-primary font-bold hover:underline px-2 py-1"
            >
              <span>عرض الدليل الشامل</span>
              <ChevronLeft className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم الفاتورة</th>
                <th className="py-3.5 px-4">التاريخ</th>
                <th className="py-3.5 px-4">المورد والشركة</th>
                <th className="py-3.5 px-4">مستودع الاستلام</th>
                <th className="py-3.5 px-4">إجمالي القيمة</th>
                <th className="py-3.5 px-4">المسدد</th>
                <th className="py-3.5 px-4">المتبقي (آجل)</th>
                <th className="py-3.5 px-4">حالة السداد</th>
                <th className="py-3.5 px-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل فواتير المشتريات...
                  </td>
                </tr>
              ) : filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{inv.invoice_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-primary/70" />
                        {formatArDate(inv.invoice_date)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <div className="flex flex-col">
                        <span>{inv.supplier?.name || "—"}</span>
                        {inv.supplier?.code && (
                          <span className="text-[10px] text-text-muted">{inv.supplier.code}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">
                      <span className="flex items-center gap-1">
                        <Boxes className="w-3.5 h-3.5 text-primary" />
                        {inv.warehouse?.name || "—"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-black text-foreground">
                      {formatArNumber(inv.total_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-primary">
                      {formatArNumber(inv.paid_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-rose-600">
                      {formatArNumber(inv.remaining_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4">{getStatusBadge(inv.payment_status)}</td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handlePreviewInvoice(inv)}
                        className="inline-flex items-center gap-1 bg-accent hover:bg-accent/80 text-foreground px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                        title="عرض تفاصيل الفاتورة"
                      >
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        <span>معاينة</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted">
                    <ReceiptText className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">
                      {invoices.length === 0 ? "لا توجد فواتير مشتريات مسجلة بعد" : "لا توجد فواتير مطابقة للبحث المحدد"}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Invoice Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-3xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">
                    تفاصيل فاتورة شراء: {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-text-muted">
                    بتاريخ {formatArDate(selectedInvoice.invoice_date)} • مورد: {selectedInvoice.supplier?.name || "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg transition-all"
                  title="طباعة الفاتورة"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Summary Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-accent/30 p-4 rounded-xl border border-border text-xs">
                <div>
                  <span className="text-text-muted block mb-0.5">المستودع المستلم</span>
                  <span className="font-bold text-foreground">{selectedInvoice.warehouse?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">طريقة السداد</span>
                  <span className="font-bold text-foreground">
                    {selectedInvoice.payment_method === "cash"
                      ? "نقداً من الخزينة"
                      : selectedInvoice.payment_method === "bank_transfer"
                      ? "تحويل بنكي"
                      : selectedInvoice.payment_method === "check"
                      ? "شيك بنكي"
                      : "آجل"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">الخزينة المخصومة</span>
                  <span className="font-bold text-primary">
                    {(selectedInvoice.safe as { name_ar?: string; name?: string } | undefined)?.name_ar ||
                      selectedInvoice.safe?.name ||
                      "بدون خصم نقدي"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">حالة الفاتورة</span>
                  <div>{getStatusBadge(selectedInvoice.payment_status)}</div>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <h4 className="font-bold text-xs text-foreground mb-3 flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-primary" />
                  <span>الأصناف والبنود الواردة بالمخزن</span>
                </h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-accent/60 text-text-muted font-bold border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">الصنف والباركود</th>
                        <th className="py-2.5 px-3">الوحدة والمعامل</th>
                        <th className="py-2.5 px-3">الكمية</th>
                        <th className="py-2.5 px-3">سعر الشراء</th>
                        <th className="py-2.5 px-3">تكلفة الاستلام</th>
                        <th className="py-2.5 px-3">التشغيلة والصلاحية</th>
                        <th className="py-2.5 px-3">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {isLoadingDetails ? (
                        <tr>
                          <td colSpan={7} className="py-4 text-center text-text-muted">
                            جاري تحميل البنود...
                          </td>
                        </tr>
                      ) : selectedInvoice.items && selectedInvoice.items.length > 0 ? (
                        selectedInvoice.items.map((item) => (
                          <tr key={item.id} className="hover:bg-accent/10">
                            <td className="py-2.5 px-3">
                              <span className="font-bold block text-foreground">
                                {item.product?.name ?? `صنف #${item.product_id}`}
                              </span>
                              <span className="text-[10px] text-text-muted">{item.product?.barcode}</span>
                            </td>
                            <td className="py-2.5 px-3 text-text-muted">
                              {item.unit_name} (×{item.unit_factor})
                            </td>
                            <td className="py-2.5 px-3 font-bold text-foreground">{item.quantity}</td>
                            <td className="py-2.5 px-3 font-bold">{Number(item.unit_price).toFixed(2)} {currencySymbol}</td>
                            <td className="py-2.5 px-3 font-bold text-primary">
                              {Number(item.landed_cost).toFixed(2)} {currencySymbol}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-text-muted">
                              {item.batch_number ? `دفعة: ${item.batch_number}` : "-"}
                              {item.expiry_date && ` (انتهاء: ${formatArDate(item.expiry_date)})`}
                            </td>
                            <td className="py-2.5 px-3 font-black text-foreground">
                              {Number(item.subtotal).toFixed(2)} {currencySymbol}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="py-4 text-center text-text-muted">
                            لا توجد بنود مسجلة
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Financial Calculation Summary */}
              <div className="bg-accent/20 p-4 rounded-xl border border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
                <div className="space-y-1 w-full sm:w-auto">
                  <div className="text-text-muted">
                    مصاريف الشحن والتفريغ:{" "}
                    <span className="font-bold text-foreground">
                      {Number(selectedInvoice.shipping_cost || 0).toFixed(2)} {currencySymbol}
                    </span>
                  </div>
                  {selectedInvoice.notes && (
                    <div className="text-text-muted">
                      ملاحظات: <span className="text-foreground">{selectedInvoice.notes}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 w-full sm:w-60 border-t sm:border-t-0 sm:border-r border-border pt-3 sm:pt-0 sm:pr-4">
                  <div className="flex justify-between">
                    <span className="text-text-muted">الإجمالي قبل الضريبة:</span>
                    <span className="font-bold">{Number(selectedInvoice.subtotal || 0).toFixed(2)} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">الخصم:</span>
                    <span className="font-bold text-primary">
                      -{Number(selectedInvoice.discount_amount || 0).toFixed(2)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">ضريبة القيمة المضافة:</span>
                    <span className="font-bold">+{Number(selectedInvoice.tax_amount || 0).toFixed(2)} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1.5 font-black text-sm">
                    <span>صافي الفاتورة:</span>
                    <span className="text-primary">{Number(selectedInvoice.total_amount || 0).toFixed(2)} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between font-bold text-primary">
                    <span>المبلغ المسدد:</span>
                    <span>{Number(selectedInvoice.paid_amount || 0).toFixed(2)} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between font-bold text-rose-600">
                    <span>المتبقي في حساب المورد:</span>
                    <span>{Number(selectedInvoice.remaining_amount || 0).toFixed(2)} {currencySymbol}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-border bg-accent/20 flex justify-end gap-2">
              <button
                onClick={() => setSelectedInvoice(null)}
                className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold hover:bg-primary/90 transition-all"
              >
                إغلاق النافذة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
