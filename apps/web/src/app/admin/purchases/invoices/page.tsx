"use client";

import { useState, useEffect, useCallback } from "react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import Link from "next/link";
import {
  ReceiptText,
  Plus,
  Search,
  Boxes,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  X,
  Printer,
} from "lucide-react";
import type { PurchaseInvoice, PurchasePaymentStatus, Warehouse } from "@/lib/domain-types";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";

export default function PurchaseInvoicesListPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  const fetchWarehouses = useCallback(async () => {
    try {
      const res = await authFetch("/api/inventory/warehouses");
      const json = await res.json();
      if (res.ok && json.status === "success" && Array.isArray(json.data)) {
        setWarehouses(json.data as Warehouse[]);
      }
    } catch (err) {
      console.error("Error fetching warehouses:", err);
    }
  }, []);

  const fetchInvoices = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `/api/purchases/invoices?search=${encodeURIComponent(search)}`;
      if (statusFilter !== "all") url += `&payment_status=${statusFilter}`;
      if (warehouseFilter !== "all") url += `&warehouse_id=${warehouseFilter}`;
      const res = await authFetch(url);
      const data = await res.json();
      if (res.ok && data.status === "success" && Array.isArray(data.data)) {
        setInvoices(data.data as PurchaseInvoice[]);
      } else {
        setInvoices([]);
      }
    } catch (err) {
      console.error("Error fetching purchase invoices:", err);
      setInvoices([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, warehouseFilter]);

  useEffect(() => {
    fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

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

  const filtered = invoices.filter((inv) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoice_number.toLowerCase().includes(q) ||
      (inv.supplier?.name || "").toLowerCase().includes(q) ||
      (inv.supplier?.code || "").toLowerCase().includes(q);

    const matchesStatus = statusFilter === "all" || inv.payment_status === statusFilter;
    const matchesWarehouse = warehouseFilter === "all" || inv.warehouse_id.toString() === warehouseFilter;

    return matchesSearch && matchesStatus && matchesWarehouse;
  });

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
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/purchases" className="text-xs text-text-muted hover:text-primary transition-colors">
              المشتريات والموردين
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">فواتير المشتريات الواردة</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-primary" />
            <span>سجل فواتير المشتريات الواردة</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            استعراض وأرشفة كافة فواتير البضاعة المستلمة وتوزيع تكاليف الشحن على المخازن
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/purchases/invoices/new"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل فاتورة شراء جديدة</span>
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Search */}
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الفاتورة أو المورد أو الكود..."
              className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
            />
          </div>

          {/* Payment Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">كافة حالات السداد</option>
            <option value="paid">مسددة بالكامل</option>
            <option value="partial">سداد جزئي</option>
            <option value="credit">آجل بالكامل</option>
          </select>

          {/* Warehouse Filter */}
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">كافة المستودعات</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-text-muted font-bold">
          <span>إجمالي المطابق: {filtered.length} فاتورة</span>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم الفاتورة</th>
                <th className="py-3.5 px-4">تاريخ الاستلام</th>
                <th className="py-3.5 px-4">المورد والشركة</th>
                <th className="py-3.5 px-4">المستودع المستلم</th>
                <th className="py-3.5 px-4">إجمالي القيمة</th>
                <th className="py-3.5 px-4">المسدد نقداً / بنكياً</th>
                <th className="py-3.5 px-4">المتبقي (آجل)</th>
                <th className="py-3.5 px-4">حالة السداد</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل فواتير الشراء...
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{inv.invoice_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">{formatArDate(inv.invoice_date)}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <div>{inv.supplier?.name || "—"}</div>
                      {inv.supplier?.code && <span className="text-[10px] text-text-muted">{inv.supplier.code}</span>}
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">{inv.warehouse?.name || "—"}</td>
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
                      {invoices.length === 0 ? "لا توجد فواتير شراء مسجلة" : "لا توجد فواتير مطابقة للبحث المحدد"}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-3xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">
                    فاتورة شراء: {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-text-muted">
                    تاريخ {formatArDate(selectedInvoice.invoice_date)} • المورد: {selectedInvoice.supplier?.name || "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  title="طباعة / تحميل PDF"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-lg transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-accent/30 p-4 rounded-xl border border-border text-xs">
                <div>
                  <span className="text-text-muted block mb-0.5">المستودع</span>
                  <span className="font-bold text-foreground">{selectedInvoice.warehouse?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">طريقة الدفع</span>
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
                  <span className="text-text-muted block mb-0.5">الحالة</span>
                  <div>{getStatusBadge(selectedInvoice.payment_status)}</div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-xs text-foreground mb-3 flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-primary" />
                  <span>الأصناف والبنود المسجلة</span>
                </h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-accent/60 text-text-muted font-bold border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">الصنف</th>
                        <th className="py-2.5 px-3">الوحدة</th>
                        <th className="py-2.5 px-3">الكمية</th>
                        <th className="py-2.5 px-3">سعر الشراء</th>
                        <th className="py-2.5 px-3">التكلفة الفعلية</th>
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
                              {item.expiry_date && ` (${formatArDate(item.expiry_date)})`}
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

            <div className="p-4 border-t border-border bg-accent/20 flex justify-end gap-2">
              <button
                onClick={() => setSelectedInvoice(null)}
                className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold hover:bg-primary/90 transition-all"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedInvoice && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="purchase_invoice"
          documentId={selectedInvoice.id}
          title={`فاتورة مشتريات ${selectedInvoice.invoice_number || selectedInvoice.id}`}
          filename={`purchase-${selectedInvoice.invoice_number || selectedInvoice.id}.pdf`}
        />
      )}
    </div>
  );
}
