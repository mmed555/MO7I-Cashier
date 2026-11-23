"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Receipt,
  Plus,
  Search,
  Filter,
  Calendar,
  Truck,
  Boxes,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  X,
  Printer,
  Download,
  Wallet,
  ArrowRight,
} from "lucide-react";
import type { PurchaseInvoice, PurchasePaymentStatus } from "@/lib/domain-types";

const INITIAL_INVOICES: PurchaseInvoice[] = [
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
    notes: "توريد ألبان وأجبان أسبوعية - فرع النرجس",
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

export default function PurchaseInvoicesListPage() {
  const [invoices] = useState<PurchaseInvoice[]>(INITIAL_INVOICES);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null);

  const filtered = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
      inv.supplier?.name.toLowerCase().includes(search.toLowerCase()) ||
      inv.supplier?.code.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "all" || inv.payment_status === statusFilter;
    const matchesWarehouse = warehouseFilter === "all" || inv.warehouse_id.toString() === warehouseFilter;

    return matchesSearch && matchesStatus && matchesWarehouse;
  });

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
            <Receipt className="w-5 h-5 text-primary" />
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
            <option value="1">مخزن الفرع الرئيسي (النرجس)</option>
            <option value="2">مستودع التبريد والتجميد المركزي</option>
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
              {filtered.length > 0 ? (
                filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{inv.invoice_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">{inv.invoice_date}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <div>{inv.supplier?.name}</div>
                      <span className="text-[10px] text-text-muted">{inv.supplier?.code}</span>
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">{inv.warehouse?.name}</td>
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

      {/* Detail Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-3xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">
                    فاتورة شراء: {selectedInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-text-muted">
                    تاريخ {selectedInvoice.invoice_date} • المورد: {selectedInvoice.supplier?.name}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg transition-all"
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

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-accent/30 p-4 rounded-xl border border-border text-xs">
                <div>
                  <span className="text-text-muted block mb-0.5">المستودع</span>
                  <span className="font-bold text-foreground">{selectedInvoice.warehouse?.name}</span>
                </div>
                <div>
                  <span className="text-text-muted block mb-0.5">طريقة الدفع</span>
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
                        <th className="py-2.5 px-3">التكلفة الفعلية (Landed)</th>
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
                              {item.expiry_date && ` (${item.expiry_date})`}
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

              <div className="bg-accent/20 p-4 rounded-xl border border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
                <div className="space-y-1 w-full sm:w-auto">
                  <div className="text-text-muted">
                    مصاريف الشحن والتفريغ:{" "}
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
    </div>
  );
}
