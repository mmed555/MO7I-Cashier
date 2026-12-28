"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  useStoreCurrency,
  formatCurrency,
  formatArNumber,
} from "@/lib/store-currency";
import {
  ReceiptText,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  CreditCard,
  Coins,
  AlertCircle,
  Search,
  RefreshCw,
} from "lucide-react";

interface InvoiceItemRow {
  id: string;
  product_id: number | null;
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
  const { currencyCode, vatRate, vatMode, calcTax } = useStoreCurrency();
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [productQuery, setProductQuery] = useState("");

  // Header & Meta State
  const [invoiceType, setInvoiceType] = useState<"standard" | "wholesale" | "delivery" | "quotation">("standard");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState("عميل نقدي يومي");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creditLimit, setCreditLimit] = useState(0);
  const [currentDebt, setCurrentDebt] = useState(0);
  const [warehouseId, setWarehouseId] = useState<string>("");
  const [warehouseName, setWarehouseName] = useState("المخزن الرئيسي");
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "card" | "credit" | "mixed" | "vodafone_cash" | "instapay"
  >("cash");

  const [items, setItems] = useState<InvoiceItemRow[]>([]);

  const [overallDiscount, setOverallDiscount] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [paidTouched, setPaidTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadLookups = useCallback(async () => {
    setLoadingLookups(true);
    try {
      const [prodRes, custRes, whRes] = await Promise.all([
        fetch(`${API_BASE}/products?per_page=100`, { headers: getAuthHeaders() })
          .then((r) => r.json())
          .catch(() => null),
        fetch(`${API_BASE}/customers?per_page=100`, { headers: getAuthHeaders() })
          .then((r) => r.json())
          .catch(() => null),
        fetch(`${API_BASE}/warehouses`, { headers: getAuthHeaders() })
          .then((r) => r.json())
          .catch(() => null),
      ]);

      const rawProds = prodRes?.data?.data ?? prodRes?.data ?? [];
      if (Array.isArray(rawProds)) setCatalogProducts(rawProds);

      const rawCusts = custRes?.data?.data ?? custRes?.data ?? [];
      if (Array.isArray(rawCusts)) setCustomers(rawCusts);

      const rawWhs = whRes?.data?.data ?? whRes?.data ?? [];
      if (Array.isArray(rawWhs) && rawWhs.length > 0) {
        setWarehouses(rawWhs);
        setWarehouseId(String(rawWhs[0].id));
        setWarehouseName(rawWhs[0].name_ar || rawWhs[0].name || "المخزن الرئيسي");
      }
    } finally {
      setLoadingLookups(false);
    }
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const subtotal = items.reduce((sum, it) => sum + it.total, 0);
  const taxableBase = Math.max(0, subtotal - overallDiscount);
  const taxBreakdown = calcTax(taxableBase);
  const totalTax = taxBreakdown.tax;
  const totalNet = Math.max(0, (vatMode === "exclusive" ? taxBreakdown.gross : taxableBase) + deliveryFee);

  useEffect(() => {
    if (!paidTouched) {
      setPaidAmount(paymentMethod === "credit" ? 0 : Math.round(totalNet * 100) / 100);
    }
  }, [totalNet, paymentMethod, paidTouched]);

  const remaining = Math.max(0, totalNet - paidAmount);
  const change = Math.max(0, paidAmount - totalNet);

  const handleAddProduct = (p: any) => {
    const price =
      invoiceType === "wholesale" && Number(p.wholesale_price) > 0
        ? Number(p.wholesale_price)
        : Number(p.sale_price ?? p.selling_price ?? p.price ?? 0);
    const existingIdx = items.findIndex((it) => it.product_id === p.id);
    if (existingIdx >= 0) {
      const updated = [...items];
      updated[existingIdx].qty += 1;
      updated[existingIdx].total = Math.max(
        0,
        updated[existingIdx].qty * updated[existingIdx].price - updated[existingIdx].discount
      );
      setItems(updated);
    } else {
      setItems((prev) => [
        ...prev,
        {
          id: `it_${Date.now()}_${p.id}`,
          product_id: p.id,
          name: p.name,
          sku: p.sku || "",
          barcode: p.barcode || "",
          unit: p.unit || "قطعة",
          availableStock: Number(p.stock_quantity ?? p.stock ?? 0),
          qty: 1,
          price,
          costPrice: Number(p.purchase_price ?? p.cost_price ?? 0),
          discount: 0,
          total: price,
        },
      ]);
    }
    setProductQuery("");
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSelectCustomer = (val: string) => {
    if (!val) {
      setCustomerId(null);
      setCustomerName("عميل نقدي يومي");
      setCustomerPhone("");
      setCreditLimit(0);
      setCurrentDebt(0);
      return;
    }
    const id = Number(val);
    const found = customers.find((c) => Number(c.id) === id);
    if (found) {
      setCustomerId(id);
      setCustomerName(found.name);
      setCustomerPhone(found.phone_1 || "");
      setCreditLimit(Number(found.credit_limit ?? 0));
      setCurrentDebt(Number(found.current_balance ?? 0));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    if (items.length === 0) {
      setErrorMessage("يرجى إضافة صنف واحد على الأقل للفاتورة");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/sales/invoices`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          invoice_type: invoiceType,
          source: "ADMIN",
          customer_id: customerId,
          customer_name: customerName,
          client_phone: customerPhone || null,
          warehouse_id: warehouseId ? Number(warehouseId) : null,
          warehouse_name: warehouseName,
          payment_method: paymentMethod,
          discount_amount: overallDiscount,
          delivery_fee: deliveryFee,
          paid_amount: paidAmount,
          notes,
          items: items.map((it) => ({
            product_id: it.product_id,
            product_name: it.name,
            sku: it.sku,
            barcode: it.barcode,
            unit_name: it.unit,
            quantity: it.qty,
            unit_price: it.price,
            cost_price: it.costPrice,
            discount_amount: it.discount,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        router.push("/admin/sales");
      } else {
        setErrorMessage(data.message || "تعذر حفظ واعتماد الفاتورة");
      }
    } catch {
      setErrorMessage("تعذر الاتصال بالخادم لحفظ الفاتورة");
    } finally {
      setSubmitting(false);
    }
  };

  const matchingCatalog = productQuery.trim()
    ? catalogProducts.filter(
        (p) =>
          String(p.name || "").toLowerCase().includes(productQuery.toLowerCase()) ||
          String(p.barcode || "").includes(productQuery) ||
          String(p.sku || "").toLowerCase().includes(productQuery.toLowerCase())
      )
    : [];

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
              إنشاء فاتورة مبيعات جديدة
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              إصدار فواتير قطاعي وجملة، توصيل منازل، والبيع الآجل من المخزون الفعلي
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
            type="button"
            onClick={handleSubmit}
            disabled={submitting || items.length === 0}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 disabled:opacity-50 transition-all cursor-pointer"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{submitting ? "جاري الحفظ..." : "حفظ واعتماد الفاتورة"}</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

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
              <option value="quotation">عرض سعر مبدئي</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">العميل المسجل</label>
            <select
              value={customerId ?? ""}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="">عميل نقدي يومي</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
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
            <label className="block text-xs font-bold text-foreground mb-1">المخزن المسحوب منه *</label>
            <select
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                const w = warehouses.find((wh) => String(wh.id) === e.target.value);
                if (w) setWarehouseName(w.name_ar || w.name || "المخزن الرئيسي");
              }}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              {warehouses.length === 0 ? (
                <option value="">المخزن الرئيسي</option>
              ) : (
                warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name_ar || w.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1">رقم هاتف العميل</label>
            <input
              type="text"
              placeholder="اختياري"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold text-foreground outline-none focus:border-primary"
            />
          </div>
        </div>

        {paymentMethod === "credit" && customerId && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>
                <b>بيانات الحساب الآجل:</b> الرصيد السابق: {money(currentDebt)} • الحد الائتماني:{" "}
                {money(creditLimit)}
              </span>
            </div>
            <span className="font-bold text-amber-800 font-mono">
              المديونية بعد الفاتورة: {money(currentDebt + remaining)}
            </span>
          </div>
        )}
      </div>

      {/* 3. PRODUCT SEARCH & ITEMS TABLE */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-primary" />
            <span>جدول أصناف الفاتورة ({formatArNumber(items.length)})</span>
          </h3>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-2.5" />
            <input
              type="text"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matchingCatalog.length > 0) {
                  e.preventDefault();
                  handleAddProduct(matchingCatalog[0]);
                }
              }}
              placeholder="ابحث لإضافة صنف بالاسم أو الباركود..."
              className="w-full bg-gray-50 border border-border rounded-xl pr-9 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary"
            />
            {matchingCatalog.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-border rounded-xl shadow-lg z-20 max-h-56 overflow-y-auto">
                {matchingCatalog.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleAddProduct(p)}
                    className="w-full text-right p-2.5 hover:bg-slate-50 border-b border-border last:border-0 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <p className="font-bold text-foreground">{p.name}</p>
                      <span className="text-[10px] text-text-muted font-mono">
                        {p.barcode || p.sku || `#${p.id}`} • متاح: {formatArNumber(p.stock_quantity ?? p.stock ?? 0)}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-primary">
                      {money(Number(p.sale_price ?? p.selling_price ?? p.price ?? 0))}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {loadingLookups ? (
          <div className="py-8 text-center text-xs text-text-muted">جاري تحميل الأصناف والعملاء...</div>
        ) : catalogProducts.length === 0 && items.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-xs text-text-muted border border-dashed border-border rounded-2xl">
            <p className="font-bold text-foreground">لا توجد منتجات مسجلة في الكتالوج حالياً</p>
            <Link
              href="/admin/products/new"
              className="inline-flex items-center gap-1.5 text-primary font-bold hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> أضف منتجاً جديداً أولاً
            </Link>
          </div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center space-y-3 text-xs text-text-muted border border-dashed border-border rounded-2xl">
            <p className="font-bold text-foreground">ابحث عن صنف أعلاه أو اختر من الكتالوج السريع:</p>
            <div className="flex flex-wrap items-center justify-center gap-2 px-4">
              {catalogProducts.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleAddProduct(p)}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-[#ECFDF5] border border-border rounded-xl font-bold text-foreground flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-primary" />
                  <span>{p.name}</span>
                  <span className="font-mono text-primary">
                    ({money(Number(p.sale_price ?? p.selling_price ?? p.price ?? 0))})
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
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
                    <td className="py-3 px-3 font-bold text-foreground">{it.name}</td>
                    <td className="py-3 px-3 text-text-muted">{it.unit}</td>
                    <td className="py-3 px-3 font-mono text-primary font-bold">
                      {formatArNumber(it.availableStock)}
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={it.qty}
                        onChange={(e) => {
                          const updated = [...items];
                          const q = Math.max(0, parseFloat(e.target.value) || 0);
                          updated[idx].qty = q;
                          updated[idx].total = Math.max(
                            0,
                            q * updated[idx].price - updated[idx].discount
                          );
                          setItems(updated);
                        }}
                        className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={it.price}
                        onChange={(e) => {
                          const updated = [...items];
                          const p = Math.max(0, parseFloat(e.target.value) || 0);
                          updated[idx].price = p;
                          updated[idx].total = Math.max(
                            0,
                            updated[idx].qty * p - updated[idx].discount
                          );
                          setItems(updated);
                        }}
                        className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono font-black text-primary"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={it.discount}
                        onChange={(e) => {
                          const updated = [...items];
                          const d = Math.max(0, parseFloat(e.target.value) || 0);
                          updated[idx].discount = d;
                          updated[idx].total = Math.max(
                            0,
                            updated[idx].qty * updated[idx].price - d
                          );
                          setItems(updated);
                        }}
                        className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono text-primary"
                      />
                    </td>
                    <td className="py-3 px-3 font-mono font-black text-foreground">
                      {money(it.total)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.id)}
                        className="p-1.5 text-text-muted hover:text-danger rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
                  { id: "cash", label: "نقدي" },
                  { id: "card", label: "فيزا / شبكة" },
                  { id: "credit", label: "آجل (ديون)" },
                  { id: "vodafone_cash", label: "محفظة إلكترونية" },
                  { id: "instapay", label: "تحويل فوري" },
                  { id: "mixed", label: "مختلط" },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(pm.id as any);
                      setPaidTouched(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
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
                min="0"
                value={paidAmount}
                onChange={(e) => {
                  setPaidTouched(true);
                  setPaidAmount(parseFloat(e.target.value) || 0);
                }}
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
            <Coins className="w-4 h-4 text-primary" /> الحسابات والمجاميع النهائية
          </h3>

          <div className="flex justify-between text-text-muted">
            <span>المجموع الفرعي للأصناف:</span>
            <span className="font-mono font-bold text-foreground">{money(subtotal)}</span>
          </div>

          <div className="flex justify-between items-center text-text-muted">
            <span>خصم إضافي على الفاتورة:</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={overallDiscount}
              onChange={(e) => setOverallDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-24 bg-gray-50 border border-border rounded-lg p-1 text-left font-mono font-bold text-primary"
            />
          </div>

          <div className="flex justify-between items-center text-text-muted">
            <span>
              ضريبة القيمة المضافة ({formatArNumber(vatRate)}% {vatMode === "inclusive" ? "شامل" : "غير شامل"}):
            </span>
            <span className="font-mono font-bold text-foreground">{money(totalTax)}</span>
          </div>

          <div className="flex justify-between items-center text-text-muted">
            <span>رسوم التوصيل والشحن:</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-24 bg-gray-50 border border-border rounded-lg p-1 text-left font-mono font-bold"
            />
          </div>

          <div className="flex justify-between text-base font-black text-foreground pt-3 border-t border-border">
            <span>صافي الفاتورة الإجمالي:</span>
            <span className="text-primary font-mono text-lg">{money(totalNet)}</span>
          </div>

          <div className="flex justify-between text-xs text-text-muted pt-1">
            <span>المبلغ المدفوع:</span>
            <span className="font-mono font-bold text-foreground">{money(paidAmount)}</span>
          </div>

          {remaining > 0.005 ? (
            <div className="flex justify-between text-xs text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200">
              <span>المتبقي آجل على العميل:</span>
              <span className="font-mono">{money(remaining)}</span>
            </div>
          ) : change > 0.005 ? (
            <div className="flex justify-between text-xs text-[#0A3A2C] font-bold bg-[#ECFDF5] p-2.5 rounded-xl border border-[#BBF7D0]">
              <span>الباقي فكة للعميل:</span>
              <span className="font-mono">{money(change)}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Mobile Sticky Bottom Submit Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] text-text-muted block">صافي الفاتورة ({items.length})</span>
            <span className="text-base font-black text-primary font-mono">{money(totalNet)}</span>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || items.length === 0}
            className="flex items-center justify-center gap-2 bg-primary text-white px-5 py-3 min-h-11 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 disabled:opacity-50 transition-all cursor-pointer shrink-0"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{submitting ? "جاري الحفظ..." : "حفظ واعتماد"}</span>
          </button>
        </div>
      </div>
      <div className="h-20 lg:hidden" aria-hidden="true" />
    </div>
  );
}
