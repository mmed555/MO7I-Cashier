"use client";

import React, { useState, useEffect, Suspense, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RotateCcw,
  ArrowRight,
  Search,
  CheckCircle2,
  AlertTriangle,
  ReceiptText,
  User,
  CreditCard,
  Banknote,
  Coins,
  Package,
  ShieldAlert,
  Printer,
  Trash2,
  RefreshCw,
  FileText,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";

interface ReturnItem {
  id: string;
  original_item_id?: number;
  product_id: number;
  product_name: string;
  barcode: string;
  unit: string;
  original_qty: number;
  sold_price: number;
  discount_per_unit: number;
  net_price: number;
  return_qty: number;
  condition: "good" | "damaged" | "expired";
  reason: string;
  subtotal: number;
}

function NewSalesReturnContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialInvoiceId = searchParams.get("invoice_id") || "";
  const { currencyCode, vatRate, vatMode, calcTax } = useStoreCurrency();
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [returnType, setReturnType] = useState<"linked" | "free">("linked");
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState(initialInvoiceId);
  const [isSearchingInvoice, setIsSearchingInvoice] = useState(Boolean(initialInvoiceId));
  const [foundInvoice, setFoundInvoice] = useState<any>(null);
  const [invoiceSearchError, setInvoiceSearchError] = useState("");

  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);

  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);

  const [refundMethod, setRefundMethod] = useState<"cash" | "card" | "credit" | "voucher">("cash");
  const [customerName, setCustomerName] = useState("عميل نقدي");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [cashierNotes, setCashierNotes] = useState("");

  // Supervisor Override Authorization
  const [isManagerAuthorized, setIsManagerAuthorized] = useState(false);
  const [overrideAuthorizerName, setOverrideAuthorizerName] = useState("");
  const [overrideToken, setOverrideToken] = useState<string | null>(null);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [successModal, setSuccessModal] = useState<any>(null);

  const handleSearchInvoice = useCallback(async (queryOverride?: string) => {
    const q = (queryOverride ?? invoiceSearchQuery).trim();
    if (!q) return;
    setIsSearchingInvoice(true);
    setInvoiceSearchError("");
    setFoundInvoice(null);

    try {
      const res = await fetch(
        `${API_BASE}/sales/invoices?search=${encodeURIComponent(q)}`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      const rows = (data.data?.data ?? data.data ?? []) as any[];
      if (data.status === "success" && rows.length > 0) {
        const match =
          rows.find(
            (inv: any) =>
              String(inv.invoice_no ?? inv.invoice_number ?? "").toLowerCase() === q.toLowerCase() ||
              String(inv.id) === q
          ) || rows[0];

        const detRes = await fetch(`${API_BASE}/sales/invoices/${match.id}`, {
          headers: getAuthHeaders(),
        });
        const detData = await detRes.json();

        if (detData.status === "success" && detData.data) {
          const inv = detData.data;
          setFoundInvoice(inv);
          setCustomerName(inv.client_name || inv.customer_name || "عميل نقدي");
          setCustomerId(inv.customer_id ?? null);

          const items: ReturnItem[] = (inv.items || []).map((item: any) => {
            const soldPrice = Number(item.unit_price) || 0;
            const qty = Number(item.quantity) || 1;
            const discountPerUnit = (Number(item.discount_amount) || 0) / qty;
            const netPrice = Math.max(0, soldPrice - discountPerUnit);
            return {
              id: `item-${item.id}`,
              original_item_id: item.id,
              product_id: item.product_id,
              product_name: item.product_name || item.product?.name || "صنف غير معروف",
              barcode: item.barcode || item.product?.barcode || "—",
              unit: item.unit_name || item.unit || "قطعة",
              original_qty: qty,
              sold_price: soldPrice,
              discount_per_unit: discountPerUnit,
              net_price: netPrice,
              return_qty: 0,
              condition: "good",
              reason: "رغبة العميل",
              subtotal: 0,
            };
          });
          setReturnItems(items);
        } else {
          setInvoiceSearchError("تعذر جلب تفاصيل الفاتورة المحددة");
        }
      } else {
        setInvoiceSearchError("لم يتم العثور على فاتورة مطابقة بهذا الرقم");
      }
    } catch {
      setInvoiceSearchError("تعذر الاتصال بالخادم للبحث عن الفاتورة");
    } finally {
      setIsSearchingInvoice(false);
    }
  }, [invoiceSearchQuery]);

  useEffect(() => {
    if (initialInvoiceId) {
      setInvoiceSearchQuery(initialInvoiceId);
      handleSearchInvoice(initialInvoiceId);
    }
  }, [initialInvoiceId, handleSearchInvoice]);

  const handleSearchProducts = async (q: string) => {
    setProductSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/products?search=${encodeURIComponent(q)}&per_page=8`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      const rows = data?.data?.data ?? data?.data ?? [];
      if (Array.isArray(rows)) {
        setSearchResults(rows);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const addFreeProduct = (p: any) => {
    const existing = returnItems.find((i) => i.product_id === p.id);
    if (existing) {
      updateItemQty(existing.id, existing.return_qty + 1);
    } else {
      const price = Number(p.sale_price ?? p.selling_price ?? p.price ?? 0);
      setReturnItems((prev) => [
        ...prev,
        {
          id: `free-${Date.now()}-${p.id}`,
          product_id: p.id,
          product_name: p.name,
          barcode: p.barcode || "—",
          unit: p.unit || "قطعة",
          original_qty: 999,
          sold_price: price,
          discount_per_unit: 0,
          net_price: price,
          return_qty: 1,
          condition: "good",
          reason: "مرتجع حر",
          subtotal: price,
        },
      ]);
    }
    setProductSearchQuery("");
    setSearchResults([]);
  };

  const updateItemQty = (id: string, qty: number) => {
    setReturnItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const validQty = Math.max(0, Math.min(item.original_qty, qty));
          return {
            ...item,
            return_qty: validQty,
            subtotal: validQty * item.net_price,
          };
        }
        return item;
      })
    );
  };

  const updateItemCondition = (id: string, condition: "good" | "damaged" | "expired") => {
    setReturnItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, condition } : item))
    );
  };

  const updateItemReason = (id: string, reason: string) => {
    setReturnItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, reason } : item))
    );
  };

  const removeItem = (id: string) => {
    setReturnItems((prev) => prev.filter((item) => item.id !== id));
  };

  const activeReturnItems = returnItems.filter((item) => item.return_qty > 0);
  const totalItemsCount = activeReturnItems.reduce((sum, item) => sum + item.return_qty, 0);
  const totalRefundAmount = activeReturnItems.reduce((sum, item) => sum + item.subtotal, 0);
  const taxBreakdown = calcTax(totalRefundAmount);
  const totalTaxRefund = taxBreakdown.tax;
  const netRefundBeforeTax = taxBreakdown.net;

  const requiresSupervisorOverride = returnType === "free" || totalRefundAmount > 500;

  const handleSubmitReturn = async () => {
    setSubmitError("");
    if (activeReturnItems.length === 0) {
      setSubmitError("يرجى تحديد كمية صنف واحد على الأقل للمرتجع");
      return;
    }

    if (requiresSupervisorOverride && !isManagerAuthorized) {
      setOverrideModalOpen(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        return_type: returnType,
        original_invoice_id: foundInvoice?.id || null,
        original_invoice_no: foundInvoice?.invoice_no || foundInvoice?.invoice_number || null,
        customer_id: customerId,
        customer_name: customerName,
        client_name: customerName,
        refund_method: refundMethod === "credit" ? "client_credit" : refundMethod,
        cashier_notes: cashierNotes,
        reason: cashierNotes || activeReturnItems[0]?.reason || "إرجاع بضاعة",
        total_amount: totalRefundAmount,
        tax_amount: totalTaxRefund,
        override_token: overrideToken,
        items: activeReturnItems.map((item) => ({
          original_item_id: item.original_item_id,
          invoice_item_id: item.original_item_id,
          product_id: item.product_id,
          product_name: item.product_name,
          barcode: item.barcode,
          unit: item.unit,
          unit_name: item.unit,
          unit_price: item.sold_price,
          discount_amount: item.discount_per_unit * item.return_qty,
          net_price: item.net_price,
          quantity: item.return_qty,
          condition: item.condition,
          reason: item.reason,
          subtotal: item.subtotal,
        })),
      };

      const res = await fetch(`${API_BASE}/sales/returns`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.status === "success") {
        setSuccessModal({
          return_number: data.data?.return_no || data.data?.return_number || `#${data.data?.id}`,
          total_refund: Number(data.data?.net_refund ?? data.data?.total_amount ?? totalRefundAmount),
          method: refundMethod,
          date: formatArDate(data.data?.created_at || new Date(), true),
        });
      } else {
        setSubmitError(data.message || "حدث خطأ أثناء معالجة فاتورة المرتجع");
      }
    } catch {
      setSubmitError("تعذر الاتصال بالخادم لتسجيل فاتورة المرتجع. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales/returns"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-rose-50 border border-rose-100 rounded-xl flex items-center justify-center text-rose-600">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">إنشاء فاتورة مرتجع مبيعات</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              استرجاع بضاعة مباعة للعميل مع إعادة ترصيد المخزن والخزينة طبقاً للائحة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setReturnType("linked");
                setReturnItems([]);
                setFoundInvoice(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                returnType === "linked"
                  ? "bg-white text-rose-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              مرتجع بفاتورة أصلية
            </button>
            <button
              type="button"
              onClick={() => {
                setReturnType("free");
                setReturnItems([]);
                setFoundInvoice(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                returnType === "free"
                  ? "bg-white text-rose-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              مرتجع حر (بدون فاتورة)
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {returnType === "linked" ? (
            <div className="bg-white p-5 rounded-2xl border border-border shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <ReceiptText className="w-4 h-4 text-primary" />
                  البحث عن الفاتورة الأصلية
                </h3>
                <span className="text-xs text-slate-400">أدخل رقم الفاتورة أو اسم العميل</span>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={invoiceSearchQuery}
                    onChange={(e) => setInvoiceSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearchInvoice()}
                    placeholder="رقم الفاتورة (مثال: INV-20260417-XXXX)..."
                    className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-hidden focus:border-rose-500 focus:ring-1 focus:ring-rose-500 font-mono"
                  />
                  {isSearchingInvoice && (
                    <RefreshCw className="w-4 h-4 text-slate-400 animate-spin absolute left-3 top-3" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleSearchInvoice()}
                  disabled={isSearchingInvoice || !invoiceSearchQuery.trim()}
                  className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  بحث
                </button>
              </div>

              {invoiceSearchError && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {invoiceSearchError}
                </div>
              )}

              {foundInvoice && (
                <div className="p-4 bg-[#ECFDF5]/70 border border-[#DCFCE7] rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCFCE7] pb-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                      <span className="font-bold text-sm text-slate-800 font-mono">
                        فاتورة رقم: {foundInvoice.invoice_no || foundInvoice.invoice_number}
                      </span>
                    </div>
                    <span className="text-xs bg-white text-[#0A3A2C] px-2.5 py-1 rounded-full border border-[#BBF7D0] font-medium font-mono">
                      تاريخ: {formatArDate(foundInvoice.created_at || new Date())}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">العميل:</span>
                      <span className="font-bold text-slate-800">
                        {foundInvoice.client_name || foundInvoice.customer_name || "عميل نقدي"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">إجمالي الفاتورة:</span>
                      <span className="font-bold text-slate-800 font-mono">
                        {money(Number(foundInvoice.total_net ?? foundInvoice.total_amount ?? 0))}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">طريقة الدفع:</span>
                      <span className="font-bold text-slate-800">
                        {foundInvoice.payment_method || "نقدي"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الكاشير:</span>
                      <span className="font-bold text-slate-800">
                        {foundInvoice.cashier?.name || foundInvoice.cashier_name || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white p-5 rounded-2xl border border-border shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Package className="w-4 h-4 text-rose-600" />
                  إضافة أصناف المرتجع الحر
                </h3>
                <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full font-bold">
                  يتطلب اعتماد المشرف
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="text"
                  value={productSearchQuery}
                  onChange={(e) => handleSearchProducts(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && searchResults.length > 0) {
                      e.preventDefault();
                      addFreeProduct(searchResults[0]);
                    }
                  }}
                  placeholder="ابحث باسم الصنف أو امسح الباركود..."
                  className="w-full bg-slate-50 border border-border rounded-xl pr-10 pl-4 py-2.5 text-sm focus:outline-hidden focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />

                {searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-border rounded-xl shadow-lg z-20 overflow-hidden max-h-60 overflow-y-auto">
                    {searchResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addFreeProduct(p)}
                        className="w-full text-right p-3 hover:bg-slate-50 border-b border-border last:border-0 flex items-center justify-between text-xs transition-colors cursor-pointer"
                      >
                        <div>
                          <p className="font-bold text-slate-800">{p.name}</p>
                          <p className="text-slate-400 font-mono">{p.barcode || "بدون باركود"}</p>
                        </div>
                        <span className="font-bold text-primary font-mono">
                          {money(Number(p.sale_price ?? p.selling_price ?? p.price ?? 0))}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Return Items Table */}
          <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between bg-slate-50/50">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-slate-600" />
                الأصناف المراد إرجاعها
                <span className="text-xs bg-rose-50 text-rose-700 font-bold px-2 py-0.5 rounded-full border border-rose-100">
                  {formatArNumber(activeReturnItems.length)} صنف محدد
                </span>
              </h3>
              <span className="text-xs text-slate-400">حدد الكمية وحالة الصنف وسبب الإرجاع</span>
            </div>

            {isSearchingInvoice ? (
              <div className="p-12 text-center text-slate-400">
                <RefreshCw className="w-10 h-10 animate-spin mx-auto mb-3 text-primary" />
                <p className="font-bold text-sm text-slate-600">جاري تحميل أصناف الفاتورة...</p>
              </div>
            ) : returnItems.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <RotateCcw className="w-12 h-12 stroke-1 mx-auto mb-3 text-slate-300" />
                <p className="font-bold text-sm text-slate-600">لا توجد أصناف في قائمة المرتجع حالياً</p>
                <p className="text-xs text-slate-400 mt-1">
                  {returnType === "linked"
                    ? "ابحث عن الفاتورة الأصلية لعرض الأصناف القابلة للإرجاع"
                    : "ابحث عن صنف وأضفه للقائمة"}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-border">
                    <tr>
                      <th className="p-3">الصنف والباركود</th>
                      <th className="p-3 text-center">الكمية المباعة</th>
                      <th className="p-3 text-center">كمية المرتجع</th>
                      <th className="p-3 text-center">سعر الوحدة الصافي</th>
                      <th className="p-3 text-center">حالة الصنف</th>
                      <th className="p-3">سبب الإرجاع</th>
                      <th className="p-3 text-center">الإجمالي المسترد</th>
                      {returnType === "free" && <th className="p-3 text-center">إجراء</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {returnItems.map((item) => {
                      const isSelected = item.return_qty > 0;
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            isSelected ? "bg-rose-50/30" : "hover:bg-slate-50/50"
                          }`}
                        >
                          <td className="p-3">
                            <p className="font-bold text-slate-800">{item.product_name}</p>
                            <span className="text-[11px] font-mono text-slate-400">{item.barcode}</span>
                          </td>
                          <td className="p-3 text-center font-bold text-slate-600 font-mono">
                            {returnType === "linked" ? `${formatArNumber(item.original_qty)} ${item.unit}` : "—"}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateItemQty(item.id, item.return_qty - 1)}
                                aria-label="تقليل الكمية"
                                className="size-9 sm:size-7 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={item.original_qty}
                                value={item.return_qty}
                                onChange={(e) => updateItemQty(item.id, parseFloat(e.target.value) || 0)}
                                className="w-14 text-center border border-border rounded-md py-1.5 font-bold text-sm sm:text-xs font-mono focus:outline-hidden focus:border-rose-500"
                              />
                              <button
                                type="button"
                                onClick={() => updateItemQty(item.id, item.return_qty + 1)}
                                aria-label="زيادة الكمية"
                                className="size-9 sm:size-7 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <div className="font-bold text-slate-800 font-mono">{money(item.net_price)}</div>
                            {item.discount_per_unit > 0 && (
                              <div className="text-[10px] text-amber-600 font-mono">
                                خصم: {money(item.discount_per_unit)}
                              </div>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <select
                              value={item.condition}
                              onChange={(e) => updateItemCondition(item.id, e.target.value as any)}
                              className="bg-white border border-border rounded-lg px-2 py-1 text-xs focus:outline-hidden focus:border-rose-500"
                            >
                              <option value="good">سليم (يعاد للرف)</option>
                              <option value="damaged">تالف (مخزن التوالف)</option>
                              <option value="expired">منتهي الصلاحية</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <input
                              type="text"
                              value={item.reason}
                              onChange={(e) => updateItemReason(item.id, e.target.value)}
                              placeholder="سبب الإرجاع..."
                              className="w-full bg-slate-50 border border-border rounded-lg px-2 py-1 text-xs focus:outline-hidden focus:border-rose-500"
                            />
                          </td>
                          <td className="p-3 text-center font-bold text-rose-600 font-mono">
                            {item.subtotal > 0 ? money(item.subtotal) : "—"}
                          </td>
                          {returnType === "free" && (
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Refund Summary & Supervisor Auth */}
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-border shadow-xs space-y-5">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2 border-b border-border pb-3">
              <Banknote className="w-4 h-4 text-primary" />
              طريقة رد المبلغ وتسوية المرتجع
            </h3>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600">اسم العميل المستلم</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-slate-50 border border-border rounded-xl pr-9 pl-3 py-2 text-xs font-medium focus:outline-hidden focus:border-rose-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600">طريقة رد المبلغ</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "cash", label: "نقداً من الخزينة", icon: Banknote },
                  { id: "card", label: "إرجاع للبطاقة", icon: CreditCard },
                  { id: "credit", label: "رصيد في حساب العميل", icon: Coins },
                  { id: "voucher", label: "قسيمة شراء", icon: FileText },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = refundMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRefundMethod(m.id as any)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                        isSelected
                          ? "border-rose-500 bg-rose-50/50 text-rose-700"
                          : "border-border bg-slate-50 hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isSelected ? "text-rose-600" : "text-slate-500"}`} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600">ملاحظات الكاشير / الإدارة</label>
              <textarea
                rows={2}
                value={cashierNotes}
                onChange={(e) => setCashierNotes(e.target.value)}
                placeholder="أي ملاحظات تخص حالة المرتجع أو موافقة خاصة..."
                className="w-full bg-slate-50 border border-border rounded-xl p-3 text-xs focus:outline-hidden focus:border-rose-500"
              />
            </div>

            {requiresSupervisorOverride && (
              <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-bold text-amber-900">
                    اعتماد المشرف مطلوب ({returnType === "free" ? "مرتجع حر" : `مبلغ يتجاوز ${money(500)}`})
                  </span>
                </div>
                {isManagerAuthorized ? (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0A3A2C] bg-[#DCFCE7]/60 p-2 rounded-lg">
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                    تم اعتماد العملية ({overrideAuthorizerName || "المشرف"})
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOverrideModalOpen(true)}
                    className="w-full bg-amber-600 hover:bg-amber-700 text-white py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    تفويض المشرف الآن (PIN / كلمة المرور)
                  </button>
                )}
              </div>
            )}

            <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-xs border border-border">
              <div className="flex justify-between text-slate-600">
                <span>إجمالي الأصناف المرتجعة:</span>
                <span className="font-bold text-slate-800 font-mono">
                  {formatArNumber(totalItemsCount)} قطعة
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>صافي قيمة البضاعة:</span>
                <span className="font-bold text-slate-800 font-mono">{money(netRefundBeforeTax)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  ضريبة القيمة المضافة ({formatArNumber(vatRate)}% {vatMode === "inclusive" ? "شامل" : "غير شامل"}):
                </span>
                <span className="font-bold text-slate-800 font-mono">{money(totalTaxRefund)}</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between items-center text-sm font-bold">
                <span className="text-slate-800">إجمالي المبلغ المسترد:</span>
                <span className="text-lg text-rose-600 font-black font-mono">
                  {money(totalRefundAmount)}
                </span>
              </div>
            </div>

            {submitError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmitReturn}
              disabled={isSubmitting || activeReturnItems.length === 0}
              className="w-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white py-3.5 rounded-xl font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  جاري تسجيل المرتجع...
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" />
                  إصدار فاتورة المرتجع وصرف المبلغ
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Success Modal */}
      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl text-center space-y-4">
            <div className="w-14 h-14 bg-rose-50 text-rose-600 border border-rose-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-800">تم إصدار فاتورة المرتجع بنجاح!</h3>
              <p className="text-xs text-slate-500 mt-1 font-mono">
                رقم المرتجع: {successModal.return_number}
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-border text-xs space-y-2 text-right">
              <div className="flex justify-between">
                <span className="text-slate-500">المبلغ المسترد:</span>
                <span className="font-bold text-rose-600 text-sm font-mono">
                  {money(Number(successModal.total_refund || 0))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">طريقة الرد:</span>
                <span className="font-bold text-slate-800">
                  {successModal.method === "cash"
                    ? "نقداً من الخزينة"
                    : successModal.method === "card"
                    ? "إرجاع للبطاقة"
                    : successModal.method === "voucher"
                    ? "قسيمة شراء"
                    : "رصيد دائن"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">التاريخ والوقت:</span>
                <span className="font-medium text-slate-700 font-mono">{successModal.date}</span>
              </div>
              <div className="flex justify-between text-[#0A3A2C] font-bold border-t border-border pt-2">
                <span>تحديث المخزن:</span>
                <span>تم إرجاع الأصناف السليمة للأرصدة</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                طباعة إيصال المرتجع
              </button>
              <button
                type="button"
                onClick={() => router.push("/admin/sales/returns")}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                سجل المرتجعات
              </button>
            </div>
          </div>
        </div>
      )}

      <SupervisorOverrideModal
        isOpen={overrideModalOpen}
        onClose={() => setOverrideModalOpen(false)}
        actionCode="process_sales_return"
        actionName="اعتماد مرتجع مبيعات"
        actionDescription={
          returnType === "free"
            ? "تفويض تنفيذ مرتجع حر بدون فاتورة أصلية"
            : `تفويض مرتجع مبيعات بمبلغ ${money(totalRefundAmount)}`
        }
        metadata={{ return_type: returnType, total_refund: totalRefundAmount }}
        onSuccess={(data) => {
          setIsManagerAuthorized(true);
          setOverrideToken(data.override_token);
          setOverrideAuthorizerName(data.override?.supervisor_name || "المشرف");
        }}
      />
    </div>
  );
}

export default function NewSalesReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs font-bold text-slate-500">
          جاري تحميل شاشة المرتجعات...
        </div>
      }
    >
      <NewSalesReturnContent />
    </Suspense>
  );
}
