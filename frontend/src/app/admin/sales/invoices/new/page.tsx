"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Receipt,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Search,
  User,
  Building2,
  Truck,
  CreditCard,
  DollarSign,
  Barcode,
  Sparkles,
  Percent,
  Clock,
  Printer,
  Calendar,
  AlertCircle
} from "lucide-react";

interface InvoiceItemRow {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  availableStock: number;
  qty: number;
  price: number;
  costPrice: number;
  discount: number;
  total: number;
}

export default function NewStandardSalesInvoicePage() {
  const router = useRouter();

  // Header & Meta State
  const [invoiceType, setInvoiceType] = useState<"standard" | "wholesale" | "delivery" | "quotation">("standard");
  const [customerType, setCustomerType] = useState<"walkin" | "registered">("walkin");
  const [customerName, setCustomerName] = useState("عميل نقدي يومي");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creditLimit, setCreditLimit] = useState(5000);
  const [currentDebt, setCurrentDebt] = useState(1200);
  const [deliveryDriver, setDeliveryDriver] = useState("مندوب 1 (كابتن أحمد)");
  const [warehouse, setWarehouse] = useState("المخزن الرئيسي");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "credit" | "mixed" | "vodafone_cash" | "instapay">("cash");

  // Items State
  const [items, setItems] = useState<InvoiceItemRow[]>([
    {
      id: "it_1",
      name: "أرز الضحى 1 كجم فاخر",
      sku: "PRD-1042",
      barcode: "622114400123",
      unit: "كيس",
      availableStock: 45,
      qty: 5,
      price: 34.50,
      costPrice: 28.00,
      discount: 0,
      total: 172.50,
    },
    {
      id: "it_2",
      name: "سكر الأسرة 1 كجم",
      sku: "PRD-1043",
      barcode: "622114400999",
      unit: "كيس",
      availableStock: 80,
      qty: 10,
      price: 27.00,
      costPrice: 22.50,
      discount: 10.00,
      total: 260.00,
    },
  ]);

  // Overall Financials
  const [overallDiscount, setOverallDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [paidAmount, setPaidAmount] = useState(432.50);
  const [notes, setNotes] = useState("");

  const subtotal = items.reduce((sum, it) => sum + it.total, 0);
  const totalTax = (subtotal - overallDiscount) * (taxPercent / 100);
  const totalNet = Math.max(0, subtotal - overallDiscount + totalTax + deliveryFee);
  const remaining = Math.max(0, totalNet - paidAmount);
  const change = Math.max(0, paidAmount - totalNet);

  // Add Item Row
  const handleAddItem = () => {
    const newId = `it_${Date.now()}`;
    setItems([
      ...items,
      {
        id: newId,
        name: "حليب جهينة 1 لتر",
        sku: "PRD-1046",
        barcode: "622114400789",
        unit: "علبة",
        availableStock: 30,
        qty: 1,
        price: 42.00,
        costPrice: 35.00,
        discount: 0,
        total: 42.00,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems(items.filter(it => it.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    alert("تم حفظ واعتماد الفاتورة بنجاح وتحديث أرصدة الخزينة والمخزن!");
    router.push("/admin/sales");
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              إنشاء فاتورة مبيعات جديدة (Standard Sales Invoice)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              إصدار فواتير قطاعي وجملة، توصيل منازل، عروض أسعار، والبيع الآجل بالأقساط
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/sales"
            className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-muted font-bold rounded-xl text-xs transition-colors"
          >
            إلغاء
          </Link>
          <button
            onClick={handleSubmit}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>حفظ واعتماد الفاتورة</span>
          </button>
        </div>
      </div>

      {/* 2. INVOICE META & CLIENT SETTINGS */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1">نوع الفاتورة *</label>
            <select
              value={invoiceType}
              onChange={(e) => setInvoiceType(e.target.value as any)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="standard">فاتورة بيع عادية (قطاعي)</option>
              <option value="wholesale">فاتورة بيع جملة ونصف جملة</option>
              <option value="delivery">فاتورة توصيل وشحن منازل</option>
              <option value="quotation">عرض سعر مبدئي (Quotation)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">اسم العميل *</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-bold text-foreground outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">رقم هاتف العميل</label>
            <input
              type="text"
              placeholder="01xxxxxxxxx"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold text-foreground outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">المخزن المسحوب منه *</label>
            <select
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option>المخزن الرئيسي</option>
              <option>مخزن الصالة والعرض</option>
              <option>مخزن التبريد والمجمدات</option>
            </select>
          </div>
        </div>

        {/* Credit details if Customer is registered */}
        {paymentMethod === "credit" && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span><b>بيانات الحساب الآجل للعميل:</b> الرصيد السابق: {currentDebt.toFixed(2)} ج.م • الحد الائتماني المسموح: {creditLimit.toFixed(2)} ج.م</span>
            </div>
            <span className="font-bold text-amber-800">
              المديونية بعد الفاتورة: {(currentDebt + remaining).toFixed(2)} ج.م
            </span>
          </div>
        )}
      </div>

      {/* 3. ITEMS TABLE */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary" />
            <span>جدول أصناف الفاتورة ({items.length})</span>
          </h3>
          <button
            type="button"
            onClick={handleAddItem}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف آخر</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-border rounded-2xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold">
              <tr>
                <th className="py-3 px-3">الصنف</th>
                <th className="py-3 px-3">الوحدة</th>
                <th className="py-3 px-3">المخزون المتاح</th>
                <th className="py-3 px-3">الكمية</th>
                <th className="py-3 px-3">السعر</th>
                <th className="py-3 px-3">الخصم</th>
                <th className="py-3 px-3">الإجمالي</th>
                <th className="py-3 px-3 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((it, idx) => (
                <tr key={it.id} className="hover:bg-gray-50">
                  <td className="py-3 px-3">
                    <input
                      type="text"
                      value={it.name}
                      onChange={(e) => {
                        const updated = [...items];
                        updated[idx].name = e.target.value;
                        setItems(updated);
                      }}
                      className="w-full bg-white border border-border rounded-lg p-2 text-xs font-bold"
                    />
                  </td>
                  <td className="py-3 px-3 text-text-muted">{it.unit}</td>
                  <td className="py-3 px-3 font-mono text-emerald-600 font-bold">{it.availableStock}</td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min="1"
                      value={it.qty}
                      onChange={(e) => {
                        const updated = [...items];
                        const q = parseFloat(e.target.value) || 1;
                        updated[idx].qty = q;
                        updated[idx].total = (q * updated[idx].price) - updated[idx].discount;
                        setItems(updated);
                      }}
                      className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      step="0.01"
                      value={it.price}
                      onChange={(e) => {
                        const updated = [...items];
                        const p = parseFloat(e.target.value) || 0;
                        updated[idx].price = p;
                        updated[idx].total = (updated[idx].qty * p) - updated[idx].discount;
                        setItems(updated);
                      }}
                      className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono font-black text-primary"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      step="0.01"
                      value={it.discount}
                      onChange={(e) => {
                        const updated = [...items];
                        const d = parseFloat(e.target.value) || 0;
                        updated[idx].discount = d;
                        updated[idx].total = (updated[idx].qty * updated[idx].price) - d;
                        setItems(updated);
                      }}
                      className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono text-emerald-600"
                    />
                  </td>
                  <td className="py-3 px-3 font-mono font-black text-foreground">
                    {it.total.toFixed(2)} ج.م
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="p-1.5 text-text-muted hover:text-danger rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. TOTALS & PAYMENT SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <CreditCard className="w-4 h-4 text-primary" /> خيارات الدفع والتحصيل
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">طريقة الدفع *</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "cash", label: "نقدي (Cash)" },
                  { id: "card", label: "فيزا / شبكة" },
                  { id: "credit", label: "آجل (ديون)" },
                  { id: "vodafone_cash", label: "فودافون كاش" },
                  { id: "instapay", label: "إنستا باي" },
                  { id: "mixed", label: "مختلط" },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id as any)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                      paymentMethod === pm.id
                        ? "bg-primary text-white border-primary shadow-xs"
                        : "bg-gray-50 border-border text-foreground hover:bg-gray-100"
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">المبلغ المدفوع محصلاً *</label>
              <input
                type="number"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                className="w-full bg-gray-50 border border-border rounded-xl p-3 text-sm font-mono font-black text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">ملاحظات إضافية على الفاتورة</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold"
              />
            </div>
          </div>
        </div>

        {/* Totals Breakdown */}
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <DollarSign className="w-4 h-4 text-emerald-600" /> الحسابات والمجاميع النهائية
          </h3>

          <div className="flex justify-between text-text-muted">
            <span>المجموع الفرعي للأصناف:</span>
            <span className="font-mono font-bold text-foreground">{subtotal.toFixed(2)} ج.م</span>
          </div>

          <div className="flex justify-between text-text-muted">
            <span>خصم إضافي على الفاتورة:</span>
            <input
              type="number"
              value={overallDiscount}
              onChange={(e) => setOverallDiscount(parseFloat(e.target.value) || 0)}
              className="w-24 bg-gray-50 border border-border rounded-lg p-1 text-left font-mono font-bold text-emerald-600"
            />
          </div>

          <div className="flex justify-between text-text-muted">
            <span>رسوم التوصيل والشحن:</span>
            <input
              type="number"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(parseFloat(e.target.value) || 0)}
              className="w-24 bg-gray-50 border border-border rounded-lg p-1 text-left font-mono font-bold"
            />
          </div>

          <div className="flex justify-between text-base font-black text-foreground pt-3 border-t border-border">
            <span>صافي الفاتورة الإجمالي:</span>
            <span className="text-primary font-mono text-lg">{totalNet.toFixed(2)} ج.م</span>
          </div>

          <div className="flex justify-between text-xs text-text-muted pt-1">
            <span>المبلغ المدفوع:</span>
            <span className="font-mono font-bold text-foreground">{paidAmount.toFixed(2)} ج.م</span>
          </div>

          {remaining > 0 ? (
            <div className="flex justify-between text-xs text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200">
              <span>المتبقي آجل على العميل:</span>
              <span className="font-mono">{remaining.toFixed(2)} ج.م</span>
            </div>
          ) : change > 0 ? (
            <div className="flex justify-between text-xs text-emerald-700 font-bold bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
              <span>الباقي فكة للعميل:</span>
              <span className="font-mono">{change.toFixed(2)} ج.م</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
