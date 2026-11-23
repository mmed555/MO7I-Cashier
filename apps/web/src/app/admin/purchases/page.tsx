"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Truck,
  Plus,
  Search,
  Receipt,
  Building2,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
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
  ShieldAlert,
} from "lucide-react";
import type { PurchaseInvoice, PurchasePaymentStatus } from "@/lib/domain-types";

const MOCK_INVOICES: PurchaseInvoice[] = [
  {
    id: 1,
    invoice_number: "PINV-20261123-0001",
    supplier_id: 1,
    warehouse_id: 1,
    invoice_date: "2026-11-23",
    subtotal: 18500.0,
    discount_amount: 500.0,
    tax_amount: 2520.0,
    shipping_cost: 650.0,
    total_amount: 21170.0,
    paid_amount: 10000.0,
    remaining_amount: 11170.0,
    payment_status: "partial",
    payment_method: "cash",
    notes: "توريد شحنة الألبان والأجبان الأسبوعية - فرع النرجس",
    supplier: {
      id: 1,
      code: "SUP-001",
      name: "شركة المراعي لمنتجات الألبان",
      phone: "+20 100 234 5678",
      opening_balance: 15000,
      balance_type: "credit",
      current_balance: 26170,
      status: "active",
    },
    warehouse: {
      id: 1,
      code: "WH-001",
      name: "مخزن الفرع الرئيسي (النرجس)",
      status: "active",
    },
    safe: {
      id: 1,
      name: "الخزينة الرئيسية",
      current_balance: 45000,
    },
    items: [
      {
        id: 101,
        purchase_invoice_id: 1,
        product_id: 1,
        unit_name: "كرتونة (12 عبوة)",
        unit_factor: 12,
        quantity: 50,
        unit_price: 240.0,
        subtotal: 12000.0,
        landed_cost: 248.44,
        batch_number: "ALM-2026-11",
        expiry_date: "2027-05-15",
        product: { id: 1, name: "حليب المراعي كامل الدسم 1 لتر", barcode: "6281001234567" },
      },
      {
        id: 102,
        purchase_invoice_id: 1,
        product_id: 2,
        unit_name: "كرتونة (24 علبة)",
        unit_factor: 24,
        quantity: 25,
        unit_price: 260.0,
        subtotal: 6500.0,
        landed_cost: 269.14,
        batch_number: "ALM-YOG-09",
        expiry_date: "2026-12-30",
        product: { id: 2, name: "زبادي المراعي طبيعي 105 جم", barcode: "6281009876543" },
      },
    ],
  },
  {
    id: 2,
    invoice_number: "PINV-20261122-0004",
    supplier_id: 2,
    warehouse_id: 2,
    invoice_date: "2026-11-22",
    subtotal: 34000.0,
    discount_amount: 1000.0,
    tax_amount: 4620.0,
    shipping_cost: 1200.0,
    total_amount: 38820.0,
    paid_amount: 38820.0,
    remaining_amount: 0.0,
    payment_status: "paid",
    payment_method: "bank_transfer",
    notes: "شحنة لحوم ومجمدات برازيلي مستوردة",
    supplier: {
      id: 2,
      code: "SUP-002",
      name: "مجموعة الأهرام للمواد الغذائية واللحوم",
      phone: "+20 111 889 4433",
      opening_balance: 0,
      balance_type: "credit",
      current_balance: 0,
      status: "active",
    },
    warehouse: {
      id: 2,
      code: "WH-002",
      name: "مستودع التبريد والتجميد المركزي",
      status: "active",
    },
    safe: {
      id: 2,
      name: "حساب بنك مصر التجاري",
      current_balance: 180000,
    },
  },
  {
    id: 3,
    invoice_number: "PINV-20261120-0002",
    supplier_id: 3,
    warehouse_id: 1,
    invoice_date: "2026-11-20",
    subtotal: 12500.0,
    discount_amount: 0.0,
    tax_amount: 1750.0,
    shipping_cost: 350.0,
    total_amount: 14600.0,
    paid_amount: 0.0,
    remaining_amount: 14600.0,
    payment_status: "credit",
    notes: "فاتورة توريد زيوت وسمن آجل استحقاق 30 يوم",
    supplier: {
      id: 3,
      code: "SUP-003",
      name: "شركة النور للزيوت والسلع الاستهلاكية",
      phone: "+20 122 765 4321",
      opening_balance: 8000,
      balance_type: "credit",
      current_balance: 22600,
      status: "active",
    },
    warehouse: {
      id: 1,
      code: "WH-001",
      name: "مخزن الفرع الرئيسي (النرجس)",
      status: "active",
    },
  },
];

export default function PurchasesOverviewPage() {
  const [invoices] = useState<PurchaseInvoice[]>(MOCK_INVOICES);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null);

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.supplier?.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.supplier?.code.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "all" || inv.payment_status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // KPI Calculations
  const totalPurchases = invoices.reduce((acc, curr) => acc + curr.total_amount, 0);
  const totalPaid = invoices.reduce((acc, curr) => acc + curr.paid_amount, 0);
  const totalUnpaidPayables = invoices.reduce((acc, curr) => acc + curr.remaining_amount, 0);

  const getStatusBadge = (status: PurchasePaymentStatus) => {
    switch (status) {
      case "paid":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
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
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/purchases/invoices/new"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل فاتورة شراء واردة</span>
          </Link>
          <Link
            href="/admin/suppliers/payments"
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-all"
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
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي مشتريات الشهر</span>
            <div className="text-2xl font-black text-foreground">
              {totalPurchases.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{invoices.length} فواتير واردة</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Receipt className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">المدفوعات النقدية والبنكية</span>
            <div className="text-2xl font-black text-emerald-600">
              {totalPaid.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-text-muted font-medium block mt-1">
              تم سدادها من الخزائن والحسابات
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">مديونيات آجلة للموردين (عليا)</span>
            <div className="text-2xl font-black text-rose-600">
              {totalUnpaidPayables.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-rose-600 font-bold flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>مستحقة السداد للشركات</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">المرتجعات والخصومات</span>
            <div className="text-2xl font-black text-slate-700">
              0.00 <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-text-muted font-medium block mt-1">
              معدل استرجاع صحي ومنتظم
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
            <Receipt className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-sm text-foreground">سجل أحدث فواتير المشتريات الواردة</h3>
            <span className="text-xs text-text-muted font-bold px-2 py-0.5 rounded-full bg-accent">
              {filteredInvoices.length} فاتورة
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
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
                  statusFilter === "paid" ? "bg-white text-emerald-600 shadow-sm" : "text-text-muted hover:text-foreground"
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
              {filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{inv.invoice_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-primary/70" />
                        {inv.invoice_date}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <div className="flex flex-col">
                        <span>{inv.supplier?.name}</span>
                        <span className="text-[10px] text-text-muted">{inv.supplier?.code}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">
                      <span className="flex items-center gap-1">
                        <Boxes className="w-3.5 h-3.5 text-primary" />
                        {inv.warehouse?.name}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-black text-foreground">
                      {inv.total_amount.toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600">
                      {inv.paid_amount.toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4 font-bold text-rose-600">
                      {inv.remaining_amount.toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4">{getStatusBadge(inv.payment_status)}</td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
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
                    <Receipt className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد فواتير مطابقة للبحث المحدد</p>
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
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">
                    تفاصيل فاتورة شراء: {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-text-muted">
                    بتاريخ {selectedInvoice.invoice_date} • مورد: {selectedInvoice.supplier?.name}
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
                  <span className="font-bold text-foreground">{selectedInvoice.warehouse?.name}</span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">طريقة السداد</span>
                  <span className="font-bold text-foreground">
                    {selectedInvoice.payment_method === "cash"
                      ? "نقداً من الخزينة"
                      : selectedInvoice.payment_method === "bank_transfer"
                      ? "تحويل بنكي"
                      : "آجل"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">الخزينة المخصومة</span>
                  <span className="font-bold text-emerald-600">
                    {selectedInvoice.safe?.name ?? "بدون خصم نقدي"}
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
                        <th className="py-2.5 px-3">تكلفة الاستلام (Landed)</th>
                        <th className="py-2.5 px-3">التشغيلة والصلاحية</th>
                        <th className="py-2.5 px-3">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedInvoice.items && selectedInvoice.items.length > 0 ? (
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
                            <td className="py-2.5 px-3 font-bold">{item.unit_price.toFixed(2)} ج.م</td>
                            <td className="py-2.5 px-3 font-bold text-primary">
                              {item.landed_cost.toFixed(2)} ج.م
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-text-muted">
                              {item.batch_number ? `دفعة: ${item.batch_number}` : "-"}
                              {item.expiry_date && ` (انتهاء: ${item.expiry_date})`}
                            </td>
                            <td className="py-2.5 px-3 font-black text-foreground">
                              {item.subtotal.toFixed(2)} ج.م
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
                    مصاريف الشحن والتفريغ (Landed):{" "}
                    <span className="font-bold text-foreground">
                      {selectedInvoice.shipping_cost.toFixed(2)} ج.م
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
                    <span className="font-bold">{selectedInvoice.subtotal.toFixed(2)} ج.م</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">الخصم:</span>
                    <span className="font-bold text-emerald-600">
                      -{selectedInvoice.discount_amount.toFixed(2)} ج.م
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">ضريبة القيمة المضافة:</span>
                    <span className="font-bold">+{selectedInvoice.tax_amount.toFixed(2)} ج.م</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1.5 font-black text-sm">
                    <span>صافي الفاتورة:</span>
                    <span className="text-primary">{selectedInvoice.total_amount.toFixed(2)} ج.م</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-600">
                    <span>المبلغ المسدد:</span>
                    <span>{selectedInvoice.paid_amount.toFixed(2)} ج.م</span>
                  </div>
                  <div className="flex justify-between font-bold text-rose-600">
                    <span>المتبقي في حساب المورد:</span>
                    <span>{selectedInvoice.remaining_amount.toFixed(2)} ج.م</span>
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
