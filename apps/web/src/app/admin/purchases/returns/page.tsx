"use client";

import { useState } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Plus,
  Search,
  Building2,
  Boxes,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Eye,
  X,
  Printer,
  Trash2,
  Wallet,
} from "lucide-react";
import type { PurchaseReturn, PurchaseReturnRefundMethod } from "@/lib/domain-types";

const INITIAL_RETURNS: PurchaseReturn[] = [
  {
    id: 1,
    return_number: "PRET-20261123-0001",
    purchase_invoice_id: 1,
    supplier_id: 1,
    warehouse_id: 1,
    return_date: "2026-11-23",
    total_amount: 1440.0,
    refund_method: "credit_balance",
    refund_status: "completed",
    notes: "استرجاع 6 كراتين حليب بها عيوب تغليف من المصنع",
    supplier: {
      id: 1,
      code: "SUP-001",
      name: "شركة المراعي لمنتجات الألبان",
      opening_balance: 15000,
      balance_type: "credit",
      current_balance: 24730,
      status: "active",
    },
    warehouse: {
      id: 1,
      code: "WH-001",
      name: "مخزن الفرع الرئيسي (النرجس)",
      status: "active",
    },
    invoice: {
      id: 1,
      invoice_number: "PINV-20261123-0001",
      supplier_id: 1,
      warehouse_id: 1,
      invoice_date: "2026-11-23",
      subtotal: 18500,
      discount_amount: 500,
      tax_amount: 2520,
      shipping_cost: 650,
      total_amount: 21170,
      paid_amount: 10000,
      remaining_amount: 11170,
      payment_status: "partial",
    },
    items: [
      {
        id: 1,
        purchase_return_id: 1,
        product_id: 1,
        unit_name: "كرتونة (12)",
        unit_factor: 12,
        quantity: 6,
        unit_price: 240.0,
        subtotal: 1440.0,
        batch_number: "ALM-2026-11",
        product: { id: 1, name: "حليب المراعي كامل الدسم 1 لتر", barcode: "6281001234567" },
      },
    ],
  },
];

export default function PurchaseReturnsPage() {
  const [returns, setReturns] = useState<PurchaseReturn[]>(INITIAL_RETURNS);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [selectedReturn, setSelectedReturn] = useState<PurchaseReturn | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Form State for new Return
  const [formSupplierId, setFormSupplierId] = useState("1");
  const [formWarehouseId, setFormWarehouseId] = useState("1");
  const [formRefundMethod, setFormRefundMethod] = useState<PurchaseReturnRefundMethod>("credit_balance");
  const [formSafeId, setFormSafeId] = useState("1");
  const [formNotes, setFormNotes] = useState("");
  const [formItems, setFormItems] = useState([
    {
      product_id: 1,
      product_name: "حليب المراعي كامل الدسم 1 لتر",
      quantity: 2,
      unit_price: 240.0,
      batch_number: "ALM-2026-11",
    },
  ]);

  const filtered = returns.filter((ret) => {
    const matchesSearch =
      ret.return_number.toLowerCase().includes(search.toLowerCase()) ||
      ret.supplier?.name.toLowerCase().includes(search.toLowerCase());

    const matchesMethod = methodFilter === "all" || ret.refund_method === methodFilter;

    return matchesSearch && matchesMethod;
  });

  const handleCreateReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const totalAmount = formItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

    const newReturn: PurchaseReturn = {
      id: Date.now(),
      return_number: `PRET-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-0002`,
      supplier_id: Number(formSupplierId),
      warehouse_id: Number(formWarehouseId),
      return_date: new Date().toISOString().split("T")[0],
      total_amount: totalAmount,
      refund_method: formRefundMethod,
      refund_status: "completed",
      notes: formNotes,
      supplier: {
        id: Number(formSupplierId),
        code: "SUP-001",
        name: "شركة المراعي لمنتجات الألبان",
        opening_balance: 15000,
        balance_type: "credit",
        current_balance: 23290,
        status: "active",
      },
      warehouse: {
        id: Number(formWarehouseId),
        code: "WH-001",
        name: "مخزن الفرع الرئيسي (النرجس)",
        status: "active",
      },
      items: formItems.map((item, index) => ({
        id: index + 1,
        purchase_return_id: Date.now(),
        product_id: item.product_id,
        unit_name: "قطعة",
        unit_factor: 1,
        quantity: item.quantity,
        unit_price: item.unit_price,
        subtotal: item.quantity * item.unit_price,
        batch_number: item.batch_number,
        product: { id: item.product_id, name: item.product_name, barcode: "6281001234567" },
      })),
    };

    setReturns([newReturn, ...returns]);
    setIsNewModalOpen(false);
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
            <span className="text-xs font-bold text-foreground">مرتجعات المشتريات</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-primary" />
            <span>سجل مرتجعات المشتريات للموردين</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            إرجاع البضاعة المعيبة أو الزائدة للمورد وخصم الكمية من المخازن وتحديث الأرصدة
          </p>
        </div>

        <button
          onClick={() => setIsNewModalOpen(true)}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>تسجيل مرتجع شراء جديد</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم المرتجع أو اسم المورد..."
              className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">كافة طرق الاسترداد</option>
            <option value="credit_balance">إضافة لرصيد الحساب الدائن</option>
            <option value="safe_refund">استرداد نقدي بالخزينة</option>
          </select>
        </div>

        <div className="text-xs text-text-muted font-bold">
          <span>إجمالي المرتجعات: {filtered.length} عملية</span>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم المرتجع</th>
                <th className="py-3.5 px-4">تاريخ المرتجع</th>
                <th className="py-3.5 px-4">المورد والشركة</th>
                <th className="py-3.5 px-4">المستودع المخصوم منه</th>
                <th className="py-3.5 px-4">الفاتورة المرتبطة</th>
                <th className="py-3.5 px-4">قيمة المرتجع</th>
                <th className="py-3.5 px-4">طريقة التسوية المالية</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length > 0 ? (
                filtered.map((ret) => (
                  <tr key={ret.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{ret.return_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">{ret.return_date}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">{ret.supplier?.name}</td>
                    <td className="py-3.5 px-4 text-text-muted">{ret.warehouse?.name}</td>
                    <td className="py-3.5 px-4 text-text-muted">
                      {ret.invoice?.invoice_number ?? "مرتجع مباشر بدون فاتورة"}
                    </td>
                    <td className="py-3.5 px-4 font-black text-foreground">
                      {ret.total_amount.toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4">
                      {ret.refund_method === "credit_balance" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                          <Building2 className="w-3.5 h-3.5" />
                          تخفيض مديونية المورد
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                          <Wallet className="w-3.5 h-3.5" />
                          إيداع نقدي بالخزينة
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setSelectedReturn(ret)}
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
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <RotateCcw className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد مرتجعات شراء مسجلة</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Return Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">تسجيل إذن مرتجع شراء جديد</h3>
                  <p className="text-xs text-text-muted">خصم البضاعة من المستودع وتخفيض مديونية المورد</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReturn} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-foreground block mb-1">المورد</label>
                  <select
                    value={formSupplierId}
                    onChange={(e) => setFormSupplierId(e.target.value)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="1">شركة المراعي لمنتجات الألبان</option>
                    <option value="2">مجموعة الأهرام للمواد الغذائية</option>
                    <option value="3">شركة النور للزيوت والسلع</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">المستودع المراد الخصم منه</label>
                  <select
                    value={formWarehouseId}
                    onChange={(e) => setFormWarehouseId(e.target.value)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="1">مخزن الفرع الرئيسي (النرجس)</option>
                    <option value="2">مستودع التبريد والتجميد المركزي</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">طريقة التسوية المالية</label>
                  <select
                    value={formRefundMethod}
                    onChange={(e) => setFormRefundMethod(e.target.value as any)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="credit_balance">إضافة لرصيد الحساب (تخفيض مديونية المورد)</option>
                    <option value="safe_refund">استرداد نقدي بالخزينة فوراً</option>
                  </select>
                </div>

                {formRefundMethod === "safe_refund" && (
                  <div>
                    <label className="font-bold text-foreground block mb-1">الخزينة المودع بها</label>
                    <select
                      value={formSafeId}
                      onChange={(e) => setFormSafeId(e.target.value)}
                      className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                    >
                      <option value="1">الخزينة الرئيسية</option>
                      <option value="2">حساب بنك مصر التجاري</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Items Section */}
              <div className="border border-border rounded-xl p-4 bg-accent/20 space-y-3">
                <span className="font-bold block text-foreground">الأصناف المرتجعة</span>
                {formItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <input
                        type="text"
                        value={item.product_name}
                        disabled
                        className="w-full bg-white border border-border rounded-lg px-2.5 py-1.5 font-bold text-foreground"
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setFormItems(
                            formItems.map((fi, i) => (i === idx ? { ...fi, quantity: val } : fi))
                          );
                        }}
                        placeholder="الكمية"
                        className="w-full bg-white border border-border rounded-lg px-2.5 py-1.5 font-bold text-foreground"
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        value={item.unit_price}
                        disabled
                        className="w-full bg-white border border-border rounded-lg px-2.5 py-1.5 font-bold text-foreground"
                      />
                    </div>
                    <div className="col-span-1 text-center">
                      <span className="font-black text-primary">
                        {(item.quantity * item.unit_price).toFixed(0)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">سبب الإرجاع وملاحظات</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="بيان سبب الاسترجاع (عيوب تصنيع، تلف، انتهاء صلاحية)..."
                  className="w-full bg-accent/40 border border-border rounded-xl p-3 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="border-t border-border pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2 rounded-xl font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-xl font-bold hover:bg-primary/90"
                >
                  تأكيد وترحيل المرتجع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
