"use client";

import React, { useState, useEffect, Suspense, useCallback, useRef } from "react";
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
  Camera,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";

interface ReturnItem {
  id: string;
  original_item_id?: number;
  product_id: number;
  product_name: string;
  barcode: string;
  unit: string;
  original_qty: number;
  returned_qty: number;
  remaining_qty: number;
  sold_price: number;
  discount_per_unit: number;
  net_price: number;
  return_qty: number;
  condition: "good" | "damaged" | "expired";
  reason: string;
  subtotal: number;
}

const REFUND_LABELS: Record<string, string> = {
  cash: "نقداً من الخزينة",
  card: "إرجاع للبطاقة",
  credit: "رصيد في حساب العميل",
  voucher: "قسيمة شراء",
};

function NewSalesReturnContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialInvoiceId = searchParams.get("invoice_id") || "";
  const { currencyCode, vatRate, vatMode, calcTax } = useStoreCurrency();
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [returnType, setReturnType] = useState<"linked" | "free">("linked");
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState(initialInvoiceId);
  const [isSearchingInvoice, setIsSearchingInvoice] = useState(Boolean(initialInvoiceId));
  const [invoiceMatches, setInvoiceMatches] = useState<any[]>([]);
  const [foundInvoice, setFoundInvoice] = useState<any>(null);
  const [invoiceSearchError, setInvoiceSearchError] = useState("");

  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);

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
  const [pdfOpen, setPdfOpen] = useState(false);

  const initialLoadedRef = useRef(false);
  const submitInFlightRef = useRef(false);
  const productAbortRef = useRef<AbortController | null>(null);
  const productBoxRef = useRef<HTMLDivElement | null>(null);
  const lastAuthAmountRef = useRef<number>(0);

  const resetAuthorization = useCallback(() => {
    setIsManagerAuthorized(false);
    setOverrideToken(null);
    setOverrideAuthorizerName("");
    lastAuthAmountRef.current = 0;
  }, []);

  const loadInvoiceDetails = useCallback(async (invoiceId: number | string) => {
    setIsSearchingInvoice(true);
    setInvoiceSearchError("");
    setInvoiceMatches([]);
    setFoundInvoice(null);
    setReturnItems([]);
    resetAuthorization();

    try {
      const detRes = await fetch(`${API_BASE}/sales/invoices/${invoiceId}`, {
        headers: getAuthHeaders(),
      });
      const detData = await detRes.json().catch(() => ({}));

      if (!detRes.ok || detData.status !== "success" || !detData.data) {
        setInvoiceSearchError(detData?.message || "تعذر جلب تفاصيل الفاتورة المحددة.");
        return false;
      }

      const inv = detData.data;
      if (inv.status === "voided") {
        setInvoiceSearchError("لا يمكن عمل مرتجع لفاتورة ملغاة.");
        return false;
      }
      if (inv.status === "fully_returned") {
        setInvoiceSearchError("تم إرجاع كامل أصناف هذه الفاتورة مسبقاً.");
        return false;
      }

      setFoundInvoice(inv);
      setCustomerName(inv.client_name || inv.customer_name || "عميل نقدي");
      setCustomerId(inv.customer_id ? Number(inv.customer_id) : null);

      const rawItems = Array.isArray(inv.items) ? inv.items : [];
      const invoiceSubtotal = Number(inv.subtotal ?? 0) || rawItems.reduce((s: number, it: any) => {
        const q = Number(it.quantity ?? 0);
        const p = Number(it.unit_price ?? 0);
        const d = Number(it.discount_amount ?? 0);
        return s + Math.max(0, q * p - d);
      }, 0);
      const invoiceDiscount = Math.max(0, Number(inv.discount_amount ?? 0));
      const invDiscountRatio = invoiceSubtotal > 0 ? Math.min(1, invoiceDiscount / invoiceSubtotal) : 0;

      const items: ReturnItem[] = rawItems
        .filter((it: any) => it.item_type !== "digital_service")
        .map((item: any) => {
          const soldPrice = Number(item.unit_price) || 0;
          const qty = Number(item.quantity) || 0;
          const alreadyReturned = Math.max(0, Number(item.returned_quantity) || 0);
          const remainingQty = Math.max(0, Math.round((qty - alreadyReturned) * 1000) / 1000);
          const itemLineDiscount = Math.max(0, Number(item.discount_amount) || 0);
          const itemDiscountPerUnit = qty > 0 ? itemLineDiscount / qty : 0;
          const afterItemDiscount = Math.max(0, soldPrice - itemDiscountPerUnit);
          const proratedInvDiscount = afterItemDiscount * invDiscountRatio;
          const totalDiscountPerUnit = itemDiscountPerUnit + proratedInvDiscount;
          const netPrice = Math.max(0, Math.round((soldPrice - totalDiscountPerUnit) * 100) / 100);

          return {
            id: `item-${item.id}`,
            original_item_id: item.id,
            product_id: item.product_id,
            product_name: item.product_name || item.product?.name || "صنف غير معروف",
            barcode: item.barcode || item.product?.barcode || "—",
            unit: item.unit_name || item.unit || "قطعة",
            original_qty: qty,
            returned_qty: alreadyReturned,
            remaining_qty: remainingQty,
            sold_price: soldPrice,
            discount_per_unit: Math.round(totalDiscountPerUnit * 100) / 100,
            net_price: netPrice,
            return_qty: 0,
            condition: "good",
            reason: "رغبة العميل",
            subtotal: 0,
          };
        });

      setReturnItems(items);
      if (items.length === 0) {
        setInvoiceSearchError("لا توجد أصناف مادية قابلة للإرجاع في هذه الفاتورة.");
        return false;
      }
      return true;
    } catch {
      setInvoiceSearchError("تعذر الاتصال بالخادم لجلب تفاصيل الفاتورة.");
      return false;
    } finally {
      setIsSearchingInvoice(false);
    }
  }, [resetAuthorization]);

  const handleSearchInvoice = useCallback(
    async (queryOverride?: string): Promise<boolean> => {
      const q = (queryOverride ?? invoiceSearchQuery).trim();
      if (!q) return false;
      setIsSearchingInvoice(true);
      setInvoiceSearchError("");
      setInvoiceMatches([]);
      setFoundInvoice(null);
      setReturnItems([]);

      try {
        const res = await fetch(
          `${API_BASE}/sales/invoices?search=${encodeURIComponent(q)}&per_page=10`,
          { headers: getAuthHeaders() }
        );
        const data = await res.json().catch(() => ({}));
        const rows = (data.data?.data ?? data.data ?? []) as any[];
        if (res.ok && data.status === "success" && rows.length > 0) {
          const exact = rows.find(
            (inv: any) =>
              String(inv.invoice_no ?? inv.invoice_number ?? "").toLowerCase() === q.toLowerCase() ||
              String(inv.id) === q
          );
          if (exact) {
            return await loadInvoiceDetails(exact.id);
          }
          if (rows.length === 1) {
            return await loadInvoiceDetails(rows[0].id);
          }
          setInvoiceMatches(rows);
          setIsSearchingInvoice(false);
          return false;
        }
        setInvoiceSearchError("لم يتم العثور على فاتورة مطابقة بهذا الرقم أو الاسم.");
        return false;
      } catch {
        setInvoiceSearchError("تعذر الاتصال بالخادم للبحث عن الفاتورة.");
        return false;
      } finally {
        setIsSearchingInvoice(false);
      }
    },
    [invoiceSearchQuery, loadInvoiceDetails]
  );

  // Single-run initial load for ?invoice_id= query param
  useEffect(() => {
    if (initialInvoiceId && !initialLoadedRef.current) {
      initialLoadedRef.current = true;
      setInvoiceSearchQuery(initialInvoiceId);
      void handleSearchInvoice(initialInvoiceId);
    }
  }, [initialInvoiceId, handleSearchInvoice]);

  // Debounced free-return product search
  useEffect(() => {
    if (returnType !== "free") return;
    const q = productSearchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      productAbortRef.current?.abort();
      const controller = new AbortController();
      productAbortRef.current = controller;
      try {
        const res = await fetch(
          `${API_BASE}/products?pos_compact=1&search=${encodeURIComponent(q)}&per_page=8`,
          { headers: getAuthHeaders(), signal: controller.signal }
        );
        const data = await res.json().catch(() => ({}));
        const rows = data?.data?.data ?? data?.data ?? [];
        if (Array.isArray(rows)) setSearchResults(rows);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      productAbortRef.current?.abort();
    };
  }, [productSearchQuery, returnType]);

  // Click-outside closes product search dropdown
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (productBoxRef.current && !productBoxRef.current.contains(e.target as Node)) {
        setSearchResults([]);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const addFreeProduct = useCallback((p: any) => {
    const price = Number(p.sale_price ?? p.selling_price ?? p.price ?? 0);
    setReturnItems((prev) => {
      const existing = prev.find((i) => i.product_id === p.id);
      if (existing) {
        return prev.map((it) => {
          if (it.id !== existing.id) return it;
          const nextQty = Math.round((it.return_qty + 1) * 1000) / 1000;
          return {
            ...it,
            return_qty: nextQty,
            subtotal: Math.round(nextQty * it.net_price * 100) / 100,
          };
        });
      }
      return [
        ...prev,
        {
          id: `free-${Date.now()}-${p.id}`,
          product_id: p.id,
          product_name: p.name,
          barcode: p.barcode || "—",
          unit: p.unit || "قطعة",
          original_qty: 9999,
          returned_qty: 0,
          remaining_qty: 9999,
          sold_price: price,
          discount_per_unit: 0,
          net_price: price,
          return_qty: 1,
          condition: "good",
          reason: "مرتجع حر",
          subtotal: price,
        },
      ];
    });
    setProductSearchQuery("");
    setSearchResults([]);
  }, []);

  const handleCameraScan = useCallback(
    async (rawCode: string): Promise<CameraScanFeedback | null> => {
      const code = rawCode.trim();
      if (!code) return null;

      if (returnType === "linked") {
        // If invoice already loaded, scanning a product barcode increments its return qty
        if (foundInvoice && returnItems.length > 0) {
          const itemMatch = returnItems.find(
            (it) => it.barcode && it.barcode !== "—" && it.barcode.trim() === code
          );
          if (itemMatch) {
            if (itemMatch.return_qty >= itemMatch.remaining_qty) {
              return {
                type: "error",
                code,
                message: `وصلت للحد الأقصى القابل للإرجاع لصنف: ${itemMatch.product_name}`,
                timestamp: Date.now(),
              };
            }
            const nextQty = Math.min(itemMatch.remaining_qty, itemMatch.return_qty + 1);
            setReturnItems((prev) =>
              prev.map((it) =>
                it.id === itemMatch.id
                  ? { ...it, return_qty: nextQty, subtotal: Math.round(nextQty * it.net_price * 100) / 100 }
                  : it
              )
            );
            return {
              type: "updated",
              code,
              message: `تم تحديد مرتجع: ${itemMatch.product_name} (${nextQty})`,
              timestamp: Date.now(),
            };
          }
        }
        setInvoiceSearchQuery(code);
        const ok = await handleSearchInvoice(code);
        return {
          type: ok ? "added" : "error",
          code,
          message: ok ? "تم تحميل الفاتورة بنجاح" : "لم يتم العثور على فاتورة أو صنف مطابق",
          timestamp: Date.now(),
        };
      }

      // Free return mode: look up product barcode
      try {
        const res = await fetch(
          `${API_BASE}/products?pos_compact=1&per_page=10&search=${encodeURIComponent(code)}`,
          { headers: getAuthHeaders() }
        );
        const json = await res.json().catch(() => null);
        const rows = (json?.data?.data ?? json?.data ?? []) as any[];
        const exact = rows.find(
          (p) =>
            String(p.barcode ?? "").trim() === code ||
            String(p.sku ?? "").trim().toLowerCase() === code.toLowerCase()
        );
        if (exact) {
          const exists = returnItems.some((i) => i.product_id === exact.id);
          addFreeProduct(exact);
          return {
            type: exists ? "updated" : "added",
            code,
            message: exists ? `تمت زيادة كمية: ${exact.name}` : `تمت إضافة: ${exact.name}`,
            timestamp: Date.now(),
          };
        }
      } catch {
        // Fall through to error
      }
      return {
        type: "error",
        code,
        message: "لم يتم العثور على صنف مطابق لهذا الباركود",
        timestamp: Date.now(),
      };
    },
    [returnType, foundInvoice, returnItems, handleSearchInvoice, addFreeProduct]
  );

  const updateItemQty = (id: string, qty: number) => {
    setReturnItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const maxQty = returnType === "linked" ? item.remaining_qty : item.original_qty;
        const validQty = Math.max(0, Math.min(maxQty, Math.round(qty * 1000) / 1000));
        return {
          ...item,
          return_qty: validQty,
          subtotal: Math.round(validQty * item.net_price * 100) / 100,
        };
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
  const totalItemsCount = Math.round(activeReturnItems.reduce((sum, item) => sum + item.return_qty, 0) * 1000) / 1000;
  const itemsRefundSubtotal = Math.round(activeReturnItems.reduce((sum, item) => sum + item.subtotal, 0) * 100) / 100;
  const taxBreakdown = calcTax(itemsRefundSubtotal);
  const totalTaxRefund = taxBreakdown.tax;
  const netRefundBeforeTax = taxBreakdown.net;
  const totalRefundAmount = vatMode === "exclusive" ? taxBreakdown.gross : itemsRefundSubtotal;

  const requiresSupervisorOverride = returnType === "free" || totalRefundAmount > 500;

  // Invalidate prior authorization if refund amount increases above what was authorized
  useEffect(() => {
    if (isManagerAuthorized && totalRefundAmount > lastAuthAmountRef.current + 0.01) {
      resetAuthorization();
    }
  }, [isManagerAuthorized, totalRefundAmount, resetAuthorization]);

  const handleSubmitReturn = async () => {
    if (submitInFlightRef.current) return;
    setSubmitError("");
    if (activeReturnItems.length === 0) {
      setSubmitError("يرجى تحديد كمية صنف واحد على الأقل للمرتجع.");
      return;
    }
    if (refundMethod === "credit" && !customerId) {
      setSubmitError("رد المبلغ كرصيد دائن يتطلب فاتورة مرتبطة بعميل مسجل.");
      return;
    }
    if (requiresSupervisorOverride && !isManagerAuthorized) {
      setOverrideModalOpen(true);
      return;
    }

    submitInFlightRef.current = true;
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
          discount_amount: Math.round(item.discount_per_unit * item.return_qty * 100) / 100,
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

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        setSuccessModal({
          id: data.data?.id,
          return_number: data.data?.return_no || data.data?.return_number || `#${data.data?.id}`,
          total_refund: Number(data.data?.net_refund ?? data.data?.total_amount ?? totalRefundAmount),
          method: refundMethod,
          date: formatArDate(data.data?.created_at || new Date(), true),
        });
      } else {
        setSubmitError(data?.message || "حدث خطأ أثناء معالجة فاتورة المرتجع.");
      }
    } catch {
      setSubmitError("تعذر الاتصال بالخادم لتسجيل فاتورة المرتجع. يرجى المحاولة مرة أخرى.");
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales/returns"
            aria-label="العودة لسجل المرتجعات"
            className="min-w-10 min-h-10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">إنشاء فاتورة مرتجع مبيعات</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              استرجاع بضاعة مباعة للعميل مع إعادة ترصيد المخزن والخزينة طبقاً للائحة
            </p>
          </div>
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setReturnType("linked");
              setReturnItems([]);
              setFoundInvoice(null);
              setInvoiceMatches([]);
              setInvoiceSearchError("");
              resetAuthorization();
            }}
            className={`flex-1 sm:flex-none px-3 min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              returnType === "linked"
                ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            بفاتورة أصلية
          </button>
          <button
            type="button"
            onClick={() => {
              setReturnType("free");
              setReturnItems([]);
              setFoundInvoice(null);
              setInvoiceMatches([]);
              setInvoiceSearchError("");
              setCustomerId(null);
              setCustomerName("عميل نقدي");
              resetAuthorization();
            }}
            className={`flex-1 sm:flex-none px-3 min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              returnType === "free"
                ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            مرتجع حر (بدون فاتورة)
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {returnType === "linked" ? (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <ReceiptText className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
                  البحث عن الفاتورة الأصلية
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">أدخل رقم الفاتورة أو امسح بالكاميرا</span>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={invoiceSearchQuery}
                    onChange={(e) => setInvoiceSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchInvoice();
                      }
                    }}
                    placeholder="رقم الفاتورة (مثال: INV-2026...)"
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500 font-mono"
                  />
                  {isSearchingInvoice && (
                    <RefreshCw className="w-4 h-4 text-slate-400 animate-spin absolute end-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  aria-label="مسح باركود الفاتورة أو الصنف بالكاميرا"
                  className="min-w-11 min-h-11 flex items-center justify-center bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-lg shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSearchInvoice()}
                  disabled={isSearchingInvoice || !invoiceSearchQuery.trim()}
                  className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-4 min-h-11 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-4 h-4" />
                  بحث
                </button>
              </div>

              {invoiceMatches.length > 1 && (
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-slate-700">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    تم العثور على عدة فواتير مطابقة — اختر الفاتورة المطلوبة:
                  </div>
                  {invoiceMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => void loadInvoiceDetails(m.id)}
                      className="w-full text-start px-3 py-2.5 min-h-11 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div>
                        <span dir="ltr" className="font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                          {m.invoice_no || `#${m.id}`}
                        </span>
                        <span className="mx-2 text-slate-400">•</span>
                        <span className="text-slate-800 dark:text-slate-200 font-semibold">{m.client_name || "عميل نقدي"}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                        {money(Number(m.total_net ?? 0))}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {invoiceSearchError && (
                <div role="alert" className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {invoiceSearchError}
                </div>
              )}

              {foundInvoice && (
                <div className="p-4 bg-[#ECFDF5]/70 dark:bg-[#0F4C3A]/20 border border-[#BBF7D0] dark:border-[#0F4C3A] rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BBF7D0] dark:border-[#0F4C3A] pb-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[#0F4C3A] dark:text-[#4ADE80]" />
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 font-mono">
                        فاتورة رقم: <span dir="ltr">{foundInvoice.invoice_no || foundInvoice.invoice_number}</span>
                      </span>
                    </div>
                    <span className="text-xs bg-white dark:bg-slate-900 text-[#0A3A2C] dark:text-[#86EFAC] px-2.5 py-1 rounded-full border border-[#BBF7D0] dark:border-[#0F4C3A] font-medium font-mono">
                      {formatArDate(foundInvoice.created_at || new Date())}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">العميل:</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {foundInvoice.client_name || foundInvoice.customer_name || "عميل نقدي"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">إجمالي الفاتورة:</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                        {money(Number(foundInvoice.total_net ?? foundInvoice.total_amount ?? 0))}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">الخصم الإجمالي:</span>
                      <span className="font-bold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                        {money(Number(foundInvoice.discount_amount ?? 0))}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">الكاشير:</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {foundInvoice.cashier?.name || foundInvoice.cashier_name || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <Package className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  إضافة أصناف المرتجع الحر
                </h2>
                <span className="text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900 px-2.5 py-0.5 rounded-full font-bold">
                  يتطلب اعتماد المشرف
                </span>
              </div>

              <div className="flex gap-2" ref={productBoxRef}>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={productSearchQuery}
                    onChange={(e) => setProductSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && searchResults.length > 0) {
                        e.preventDefault();
                        addFreeProduct(searchResults[0]);
                      }
                    }}
                    placeholder="ابحث باسم الصنف أو امسح الباركود..."
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-10 pe-4 py-2 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
                  />

                  {searchResults.length > 0 && (
                    <div className="absolute top-full inset-x-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 overflow-hidden max-h-60 overflow-y-auto">
                      {searchResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addFreeProduct(p)}
                          className="w-full text-start p-3 hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-0 flex items-center justify-between text-xs transition-colors cursor-pointer"
                        >
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100">{p.name}</p>
                            <p dir="ltr" className="text-slate-500 dark:text-slate-400 font-mono">{p.barcode || "بدون باركود"}</p>
                          </div>
                          <span className="font-bold text-[#0F4C3A] dark:text-[#4ADE80] font-mono">
                            {money(Number(p.sale_price ?? p.selling_price ?? p.price ?? 0))}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  aria-label="مسح باركود الصنف بالكاميرا"
                  className="min-w-11 min-h-11 flex items-center justify-center bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-lg shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Return Items Table */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/30">
              <h2 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                الأصناف المراد إرجاعها
                <span className="text-xs bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-900">
                  {formatArNumber(activeReturnItems.length)} محدد
                </span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">حدد الكمية وحالة الصنف وسبب الإرجاع</span>
            </div>

            {isSearchingInvoice ? (
              <div className="p-12 text-center text-slate-400">
                <RefreshCw className="w-10 h-10 animate-spin mx-auto mb-3 text-[#0F4C3A] dark:text-[#4ADE80]" />
                <p className="font-bold text-sm text-slate-600 dark:text-slate-300">جاري تحميل أصناف الفاتورة...</p>
              </div>
            ) : returnItems.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <RotateCcw className="w-12 h-12 stroke-1 mx-auto mb-3 text-slate-300 dark:text-slate-700" />
                <p className="font-bold text-sm text-slate-700 dark:text-slate-300">لا توجد أصناف في قائمة المرتجع حالياً</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {returnType === "linked"
                    ? "ابحث عن الفاتورة الأصلية لعرض الأصناف القابلة للإرجاع"
                    : "ابحث عن صنف أو امسح باركوده بالكاميرا"}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs min-w-[740px]">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3 text-start">الصنف والباركود</th>
                      <th className="p-3 text-center">المتاح للإرجاع</th>
                      <th className="p-3 text-center">كمية المرتجع</th>
                      <th className="p-3 text-center">سعر الوحدة الصافي</th>
                      <th className="p-3 text-center">حالة الصنف</th>
                      <th className="p-3 text-start">سبب الإرجاع</th>
                      <th className="p-3 text-center">الإجمالي المسترد</th>
                      {returnType === "free" && <th className="p-3 text-center">إجراء</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {returnItems.map((item) => {
                      const isSelected = item.return_qty > 0;
                      const fullyReturned = returnType === "linked" && item.remaining_qty <= 0;
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            fullyReturned
                              ? "opacity-50 bg-slate-50 dark:bg-slate-800/30"
                              : isSelected
                              ? "bg-rose-50/40 dark:bg-rose-950/20"
                              : "hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="p-3">
                            <p className="font-bold text-slate-900 dark:text-slate-100">{item.product_name}</p>
                            <span dir="ltr" className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{item.barcode}</span>
                          </td>
                          <td className="p-3 text-center font-mono">
                            {returnType === "linked" ? (
                              <div>
                                <span className={`font-bold ${fullyReturned ? "text-rose-600" : "text-[#0F4C3A] dark:text-[#4ADE80]"}`}>
                                  {formatArNumber(item.remaining_qty)} {item.unit}
                                </span>
                                {item.returned_qty > 0 && (
                                  <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                                    مُرجَع سابقاً: {formatArNumber(item.returned_qty)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                disabled={fullyReturned || item.return_qty <= 0}
                                onClick={() => updateItemQty(item.id, item.return_qty - 1)}
                                aria-label="تقليل الكمية"
                                className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition-colors cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min={0}
                                max={returnType === "linked" ? item.remaining_qty : item.original_qty}
                                disabled={fullyReturned}
                                value={item.return_qty}
                                onChange={(e) => updateItemQty(item.id, parseFloat(e.target.value) || 0)}
                                className="w-16 min-h-10 sm:min-h-8 text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg py-1 font-bold text-base sm:text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500 disabled:opacity-40"
                              />
                              <button
                                type="button"
                                disabled={fullyReturned || (returnType === "linked" && item.return_qty >= item.remaining_qty)}
                                onClick={() => updateItemQty(item.id, item.return_qty + 1)}
                                aria-label="زيادة الكمية"
                                className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition-colors cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{money(item.net_price)}</div>
                            {item.discount_per_unit > 0 && (
                              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
                                خصم: {money(item.discount_per_unit)}
                              </div>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <select
                              value={item.condition}
                              disabled={fullyReturned}
                              onChange={(e) => updateItemCondition(item.id, e.target.value as any)}
                              className="min-h-9 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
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
                              disabled={fullyReturned}
                              onChange={(e) => updateItemReason(item.id, e.target.value)}
                              placeholder="سبب الإرجاع..."
                              className="w-full min-h-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
                            />
                          </td>
                          <td className="p-3 text-center font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                            {item.subtotal > 0 ? money(item.subtotal) : "—"}
                          </td>
                          {returnType === "free" && (
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                aria-label={`حذف ${item.product_name}`}
                                onClick={() => removeItem(item.id)}
                                className="min-w-9 min-h-9 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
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
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <h2 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <Banknote className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
              طريقة رد المبلغ وتسوية المرتجع
            </h2>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">اسم العميل المستلم</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-9 pe-3 py-2 text-base sm:text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">طريقة رد المبلغ</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "cash", label: "نقداً من الخزينة", icon: Banknote },
                  { id: "card", label: "إرجاع للبطاقة", icon: CreditCard },
                  { id: "credit", label: "رصيد حساب العميل", icon: Coins },
                  { id: "voucher", label: "قسيمة شراء", icon: FileText },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = refundMethod === m.id;
                  const disabled = m.id === "credit" && !customerId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setRefundMethod(m.id as any)}
                      title={disabled ? "يتطلب عميلاً مسجلاً" : undefined}
                      className={`p-2.5 min-h-11 rounded-lg border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isSelected ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`} />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>
              {!customerId && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  ملاحظة: الرد كـ «رصيد حساب العميل» متاح فقط للفواتير المرتبطة بعميل مسجل.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">ملاحظات الكاشير / الإدارة</label>
              <textarea
                rows={2}
                value={cashierNotes}
                onChange={(e) => setCashierNotes(e.target.value)}
                placeholder="أي ملاحظات تخص حالة المرتجع أو موافقة خاصة..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
              />
            </div>

            {requiresSupervisorOverride && (
              <div className="p-4 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    اعتماد المشرف مطلوب ({returnType === "free" ? "مرتجع حر" : `مبلغ يتجاوز ${money(500)}`})
                  </span>
                </div>
                {isManagerAuthorized ? (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0A3A2C] dark:text-[#86EFAC] bg-[#DCFCE7]/70 dark:bg-[#0F4C3A]/30 p-2.5 rounded-lg">
                    <CheckCircle2 className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80] shrink-0" />
                    تم اعتماد العملية ({overrideAuthorizerName || "المشرف"})
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOverrideModalOpen(true)}
                    className="w-full min-h-11 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    تفويض المشرف الآن (PIN / كلمة المرور)
                  </button>
                )}
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl space-y-2 text-xs border border-slate-200 dark:border-slate-700">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>إجمالي الأصناف المرتجعة:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                  {formatArNumber(totalItemsCount)} قطعة
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>صافي قيمة البضاعة:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{money(netRefundBeforeTax)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>
                  ضريبة القيمة المضافة ({formatArNumber(vatRate)}% {vatMode === "inclusive" ? "شامل" : "غير شامل"}):
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{money(totalTaxRefund)}</span>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-700 pt-2 flex justify-between items-center text-sm font-bold">
                <span className="text-slate-900 dark:text-slate-100">إجمالي المبلغ المسترد:</span>
                <span className="text-lg text-rose-600 dark:text-rose-400 font-black font-mono tabular-nums">
                  {money(totalRefundAmount)}
                </span>
              </div>
            </div>

            {submitError && (
              <div role="alert" className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSubmitReturn()}
              disabled={isSubmitting || activeReturnItems.length === 0}
              className="w-full min-h-12 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نجاح إصدار المرتجع"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-4 text-slate-900 dark:text-slate-100">
            <div className="w-14 h-14 bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#BBF7D0] dark:border-[#0F4C3A] rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">تم إصدار فاتورة المرتجع بنجاح!</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                رقم المرتجع: <span dir="ltr">{successModal.return_number}</span>
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 text-start">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">المبلغ المسترد:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400 text-sm font-mono tabular-nums">
                  {money(Number(successModal.total_refund || 0))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">طريقة الرد:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {REFUND_LABELS[successModal.method] || successModal.method}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">التاريخ والوقت:</span>
                <span className="font-medium text-slate-700 dark:text-slate-300 font-mono">{successModal.date}</span>
              </div>
              <div className="flex justify-between text-[#0A3A2C] dark:text-[#86EFAC] font-bold border-t border-slate-200 dark:border-slate-700 pt-2">
                <span>تحديث المخزن:</span>
                <span>تم إرجاع الأصناف السليمة للأرصدة</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              {successModal.id && (
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="flex-1 min-h-11 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  طباعة PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => router.push("/admin/sales/returns")}
                className="flex-1 min-h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-bold text-xs transition-colors cursor-pointer"
              >
                سجل المرتجعات
              </button>
            </div>
          </div>
        </div>
      )}

      {successModal?.id && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="sales_return"
          documentId={successModal.id}
          title={`مرتجع مبيعات ${successModal.return_number}`}
          filename={`sales-return-${successModal.return_number}.pdf`}
        />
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
          lastAuthAmountRef.current = totalRefundAmount;
        }}
      />

      <CameraBarcodeScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScan={handleCameraScan}
        showAddProductLink={false}
        initialContinuous={returnType === "free" || Boolean(foundInvoice)}
        doneLabel="إغلاق الماسح"
        title={returnType === "linked" && !foundInvoice ? "مسح باركود الفاتورة" : "مسح باركود الصنف"}
        subtitle={
          returnType === "linked" && !foundInvoice
            ? "وجّه الكاميرا نحو باركود الفاتورة لتحميل أصنافها"
            : "وجّه الكاميرا نحو باركود الصنف لإضافته إلى قائمة المرتجع"
        }
      />
    </div>
  );
}

export default function NewSalesReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
          جاري تحميل شاشة المرتجعات...
        </div>
      }
    >
      <NewSalesReturnContent />
    </Suspense>
  );
}
