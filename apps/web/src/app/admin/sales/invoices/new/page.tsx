"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";
import {
  useStoreCurrency,
  formatCurrency,
  formatArNumber,
} from "@/lib/store-currency";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";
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
  Camera,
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

  const [isCashier, setIsCashier] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);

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
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [cardAmount, setCardAmount] = useState<number>(0);
  const [paidTouched, setPaidTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const submitInFlightRef = useRef(false);

  useEffect(() => {
    const user = getStoredUser<{ role?: string; user_role?: string }>();
    const role = String(user?.role ?? user?.user_role ?? "").toLowerCase();
    setIsCashier(role === "cashier");
  }, []);

  const loadLookups = useCallback(async () => {
    setLoadingLookups(true);
    setLookupError(null);
    const errors: string[] = [];
    try {
      const [prodRes, custRes, whRes] = await Promise.all([
        fetch(`${API_BASE}/products?pos_compact=1&per_page=100`, { headers: getAuthHeaders() })
          .then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }))
          .catch(() => ({ ok: false, status: 0, json: null })),
        fetch(`${API_BASE}/customers?per_page=100`, { headers: getAuthHeaders() })
          .then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }))
          .catch(() => ({ ok: false, status: 0, json: null })),
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() })
          .then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }))
          .catch(() => ({ ok: false, status: 0, json: null })),
      ]);

      const rawProds = prodRes.json?.data?.data ?? prodRes.json?.data ?? [];
      if (prodRes.ok && Array.isArray(rawProds)) {
        setCatalogProducts(rawProds);
      } else {
        errors.push("المنتجات");
      }

      const rawCusts = custRes.json?.data?.data ?? custRes.json?.data ?? [];
      if (custRes.ok && Array.isArray(rawCusts)) {
        setCustomers(rawCusts);
      } else if (custRes.status !== 403) {
        errors.push("العملاء");
      }

      const rawWhs = whRes.json?.data?.data ?? whRes.json?.data ?? [];
      if (whRes.ok && Array.isArray(rawWhs) && rawWhs.length > 0) {
        setWarehouses(rawWhs);
        setWarehouseId((prev) => prev || String(rawWhs[0].id));
        setWarehouseName((prev) => prev || rawWhs[0].name_ar || rawWhs[0].name || "المخزن الرئيسي");
      } else if (!whRes.ok && whRes.status !== 403 && whRes.status !== 404) {
        errors.push("المخازن");
      }

      if (errors.length > 0) {
        setLookupError(`تعذر تحميل بعض البيانات: ${errors.join("، ")}.`);
      }
    } finally {
      setLoadingLookups(false);
    }
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    if (invoiceType !== "delivery" && deliveryFee !== 0) {
      setDeliveryFee(0);
    }
  }, [invoiceType, deliveryFee]);

  const subtotal = items.reduce((sum, it) => sum + it.total, 0);
  const clampedOverallDiscount = Math.min(Math.max(0, overallDiscount), subtotal);
  const effectiveDeliveryFee = invoiceType === "delivery" ? Math.max(0, deliveryFee) : 0;
  const taxableBase = Math.max(0, subtotal - clampedOverallDiscount);
  const taxBreakdown = calcTax(taxableBase);
  const totalTax = taxBreakdown.tax;
  const totalNet = Math.max(
    0,
    Math.round(((vatMode === "exclusive" ? taxBreakdown.gross : taxableBase) + effectiveDeliveryFee) * 100) / 100
  );

  useEffect(() => {
    if (!paidTouched) {
      if (paymentMethod === "credit") {
        setPaidAmount(0);
      } else if (paymentMethod === "mixed") {
        const rounded = Math.round(totalNet * 100) / 100;
        setCashAmount(rounded);
        setCardAmount(0);
        setPaidAmount(rounded);
      } else {
        setPaidAmount(Math.round(totalNet * 100) / 100);
      }
    }
  }, [totalNet, paymentMethod, paidTouched]);

  const effectivePaid = paymentMethod === "mixed" ? Math.max(0, cashAmount) + Math.max(0, cardAmount) : Math.max(0, paidAmount);
  const remaining = Math.max(0, Math.round((totalNet - effectivePaid) * 100) / 100);
  const change = Math.max(0, Math.round((effectivePaid - totalNet) * 100) / 100);

  const handleAddProduct = useCallback(
    (p: any) => {
      const price =
        invoiceType === "wholesale" && Number(p.wholesale_price) > 0
          ? Number(p.wholesale_price)
          : Number(p.sale_price ?? p.selling_price ?? p.price ?? 0);

      setItems((prev) => {
        const existingIdx = prev.findIndex((it) => it.product_id === p.id);
        if (existingIdx >= 0) {
          return prev.map((it, idx) => {
            if (idx !== existingIdx) return it;
            const nextQty = it.qty + 1;
            return {
              ...it,
              qty: nextQty,
              total: Math.max(0, nextQty * it.price - it.discount),
            };
          });
        }
        return [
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
        ];
      });
      setProductQuery("");
    },
    [invoiceType]
  );

  const handleCameraScan = useCallback(
    async (rawCode: string): Promise<CameraScanFeedback | null> => {
      const code = rawCode.trim();
      if (!code) return null;

      const localMatch = catalogProducts.find(
        (p) =>
          String(p.barcode ?? "").trim() === code ||
          String(p.sku ?? "").trim().toLowerCase() === code.toLowerCase()
      );
      if (localMatch) {
        const exists = items.some((it) => it.product_id === localMatch.id);
        handleAddProduct(localMatch);
        return {
          type: exists ? "updated" : "added",
          code,
          message: exists ? `تمت زيادة كمية: ${localMatch.name}` : `تمت إضافة: ${localMatch.name}`,
          timestamp: Date.now(),
        };
      }

      try {
        const res = await fetch(
          `${API_BASE}/products?pos_compact=1&per_page=10&search=${encodeURIComponent(code)}`,
          { headers: getAuthHeaders() }
        );
        const json = await res.json().catch(() => null);
        const rows = (json?.data?.data ?? json?.data ?? []) as any[];
        const exact =
          rows.find(
            (p) =>
              String(p.barcode ?? "").trim() === code ||
              String(p.sku ?? "").trim().toLowerCase() === code.toLowerCase()
          ) ?? null;
        if (exact) {
          setCatalogProducts((prev) =>
            prev.some((x) => x.id === exact.id) ? prev : [exact, ...prev]
          );
          const exists = items.some((it) => it.product_id === exact.id);
          handleAddProduct(exact);
          return {
            type: exists ? "updated" : "added",
            code,
            message: exists ? `تمت زيادة كمية: ${exact.name}` : `تمت إضافة: ${exact.name}`,
            timestamp: Date.now(),
          };
        }
      } catch {
        // Fall through to error feedback
      }

      return {
        type: "error",
        code,
        message: "لم يتم العثور على صنف مطابق لهذا الباركود",
        timestamp: Date.now(),
      };
    },
    [catalogProducts, handleAddProduct, items]
  );

  const handleUpdateItemQty = (id: string, rawVal: string) => {
    const q = Math.max(0, parseFloat(rawVal) || 0);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const clampedDiscount = Math.min(it.discount, q * it.price);
        return {
          ...it,
          qty: q,
          discount: clampedDiscount,
          total: Math.max(0, q * it.price - clampedDiscount),
        };
      })
    );
  };

  const handleUpdateItemPrice = (id: string, rawVal: string) => {
    const p = Math.max(0, parseFloat(rawVal) || 0);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const clampedDiscount = Math.min(it.discount, it.qty * p);
        return {
          ...it,
          price: p,
          discount: clampedDiscount,
          total: Math.max(0, it.qty * p - clampedDiscount),
        };
      })
    );
  };

  const handleUpdateItemDiscount = (id: string, rawVal: string) => {
    const rawD = Math.max(0, parseFloat(rawVal) || 0);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const maxD = it.qty * it.price;
        const d = Math.min(rawD, maxD);
        return {
          ...it,
          discount: d,
          total: Math.max(0, maxD - d),
        };
      })
    );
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

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitInFlightRef.current) return;

    setErrorMessage("");
    setSuccessMessage("");

    if (!customerName.trim()) {
      setErrorMessage("يرجى إدخال اسم العميل.");
      return;
    }
    if (items.length === 0) {
      setErrorMessage("يرجى إضافة صنف واحد على الأقل.");
      return;
    }
    if (items.some((it) => !Number.isFinite(it.qty) || it.qty <= 0)) {
      setErrorMessage("يجب أن تكون كمية كل صنف أكبر من صفر.");
      return;
    }
    if (items.some((it) => it.price < 0 || it.discount < 0 || it.discount > it.qty * it.price)) {
      setErrorMessage("تحقق من أسعار وخصومات الأصناف.");
      return;
    }
    if (overallDiscount > subtotal) {
      setErrorMessage("الخصم الإضافي لا يمكن أن يتجاوز المجموع الفرعي.");
      return;
    }

    if (invoiceType !== "quotation") {
      if (paymentMethod === "credit" && !customerId) {
        setErrorMessage("البيع الآجل يتطلب اختيار عميل مسجل أولاً.");
        return;
      }
      if (paymentMethod !== "credit" && effectivePaid < 0) {
        setErrorMessage("المبلغ المدفوع لا يمكن أن يكون سالباً.");
        return;
      }
      if (paymentMethod === "mixed" && cashAmount + cardAmount <= 0 && totalNet > 0) {
        setErrorMessage("يرجى إدخال مبالغ الدفع النقدي والبطاقة.");
        return;
      }
      if (
        (paymentMethod === "card" || paymentMethod === "vodafone_cash" || paymentMethod === "instapay") &&
        effectivePaid + 0.01 < totalNet
      ) {
        setErrorMessage("المبلغ المحصل أقل من صافي الفاتورة. اختر دفع آجل أو مختلط إذا كان السداد جزئياً.");
        return;
      }
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      if (invoiceType === "quotation") {
        const res = await fetch(`${API_BASE}/quotations`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            customer_id: customerId,
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim() || null,
            notes: notes.trim() || null,
            items: items.map((it) => {
              const lineGross = it.qty * it.price;
              const discountRate = lineGross > 0 ? Math.min(100, (it.discount / lineGross) * 100) : 0;
              return {
                product_id: it.product_id,
                product_name: it.name,
                unit_name: it.unit,
                quantity: it.qty,
                unit_price: it.price,
                discount_rate: Math.round(discountRate * 100) / 100,
                tax_rate: vatMode === "exclusive" ? vatRate : 0,
              };
            }),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && (data.success || data.status === "success")) {
          setSuccessMessage("تم حفظ عرض السعر بنجاح.");
          router.push(isCashier ? "/admin/sales" : "/admin/quotations");
        } else {
          setErrorMessage(data?.message || "تعذر حفظ عرض السعر.");
        }
        return;
      }

      const res = await fetch(`${API_BASE}/sales/invoices`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          invoice_type: invoiceType,
          source: "ADMIN",
          customer_id: customerId,
          customer_name: customerName.trim(),
          client_phone: customerPhone.trim() || null,
          warehouse_id: warehouseId ? Number(warehouseId) : null,
          warehouse_name: warehouseName,
          payment_method: paymentMethod,
          discount_amount: clampedOverallDiscount,
          delivery_fee: effectiveDeliveryFee,
          paid_amount: effectivePaid,
          cash_amount: paymentMethod === "mixed" ? Math.max(0, cashAmount) : undefined,
          card_amount: paymentMethod === "mixed" ? Math.max(0, cardAmount) : undefined,
          notes: notes.trim() || null,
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
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        router.push("/admin/sales");
      } else {
        setErrorMessage(data?.message || "تعذر حفظ واعتماد الفاتورة.");
      }
    } catch {
      setErrorMessage("تعذر الاتصال بالخادم لحفظ المستند.");
    } finally {
      submitInFlightRef.current = false;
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

  const isQuotation = invoiceType === "quotation";
  const hasCreditLimitExceeded =
    !isQuotation && paymentMethod === "credit" && customerId && creditLimit > 0 && currentDebt + remaining > creditLimit;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8">
      {/* 1. TOP HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales"
            aria-label="العودة لسجل المبيعات"
            className="min-w-10 min-h-10 flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-colors shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">
              {isQuotation ? "إنشاء عرض سعر مبدئي" : "إنشاء فاتورة مبيعات جديدة"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isQuotation
                ? "حفظ عرض سعر للعميل بدون خصم من المخزون أو الخزينة"
                : "إصدار فواتير قطاعي وجملة، توصيل منازل، والبيع الآجل من المخزون الفعلي"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link
            href="/admin/sales"
            className="flex-1 sm:flex-none flex items-center justify-center px-4 min-h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-lg text-xs transition-colors"
          >
            إلغاء
          </Link>
          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#0F4C3A] text-white px-5 min-h-11 rounded-lg text-xs font-black shadow-sm hover:bg-[#0A3A2C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>
              {submitting
                ? "جاري الحفظ..."
                : isQuotation
                ? "حفظ عرض السعر"
                : "حفظ واعتماد الفاتورة"}
            </span>
          </button>
        </div>
      </div>

      {lookupError && (
        <div role="alert" className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl text-amber-800 dark:text-amber-200 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{lookupError}</span>
          </div>
          <button
            type="button"
            onClick={loadLookups}
            className="px-3 py-1.5 min-h-9 rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
          >
            إعادة التحميل
          </button>
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div role="status" className="p-3.5 bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border border-[#BBF7D0] dark:border-[#0F4C3A] rounded-xl text-[#0A3A2C] dark:text-[#86EFAC] text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 2. INVOICE META & CLIENT SETTINGS */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">نوع المستند *</label>
            <select
              value={invoiceType}
              onChange={(e) => setInvoiceType(e.target.value as any)}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
            >
              <option value="standard">فاتورة بيع عادية (قطاعي)</option>
              <option value="wholesale">فاتورة بيع جملة ونصف جملة</option>
              <option value="delivery">فاتورة توصيل وشحن منازل</option>
              <option value="quotation">عرض سعر مبدئي</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">العميل المسجل</label>
            <select
              value={customerId ?? ""}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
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
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">اسم العميل *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">المخزن المسحوب منه</label>
            <select
              value={warehouseId}
              disabled={isQuotation}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                const w = warehouses.find((wh) => String(wh.id) === e.target.value);
                if (w) setWarehouseName(w.name_ar || w.name || "المخزن الرئيسي");
              }}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] disabled:opacity-50 text-slate-900 dark:text-slate-100"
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
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">رقم هاتف العميل</label>
            <input
              type="tel"
              dir="ltr"
              placeholder="اختياري"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A] text-start"
            />
          </div>
        </div>

        {!isQuotation && paymentMethod === "credit" && customerId && (
          <div
            className={`p-4 border rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs ${
              hasCreditLimitExceeded
                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200"
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                <b>بيانات الحساب الآجل:</b> الرصيد السابق: {money(currentDebt)} • الحد الائتماني: {money(creditLimit)}
                {hasCreditLimitExceeded && " — تنبيه: تم تجاوز الحد الائتماني!"}
              </span>
            </div>
            <span className="font-bold font-mono tabular-nums">
              المديونية بعد الفاتورة: {money(currentDebt + remaining)}
            </span>
          </div>
        )}
      </div>

      {/* 3. PRODUCT SEARCH & ITEMS TABLE */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
            <span>جدول الأصناف ({formatArNumber(items.length)})</span>
          </h2>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                placeholder="ابحث بالاسم أو الباركود..."
                className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-9 pe-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
              />
              {matchingCatalog.length > 0 && (
                <div className="absolute top-full inset-x-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 max-h-60 overflow-y-auto">
                  {matchingCatalog.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleAddProduct(p)}
                      className="w-full text-start p-3 hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-0 flex items-center justify-between text-xs cursor-pointer gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-slate-100 truncate">{p.name}</p>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span dir="ltr">{p.barcode || p.sku || `#${p.id}`}</span> • متاح: {formatArNumber(p.stock_quantity ?? p.stock ?? 0)}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80] shrink-0">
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
              aria-label="مسح الباركود بالكاميرا"
              title="مسح الباركود بالكاميرا"
              className="min-w-11 min-h-11 px-3 flex items-center justify-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-lg text-xs font-bold shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span className="hidden md:inline">مسح</span>
            </button>
          </div>
        </div>

        {loadingLookups ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">جاري تحميل الأصناف والعملاء...</div>
        ) : catalogProducts.length === 0 && items.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
            <p className="font-bold text-slate-900 dark:text-slate-100">لا توجد منتجات مسجلة في الكتالوج حالياً</p>
            {!isCashier && (
              <Link
                href="/admin/products/new"
                className="inline-flex items-center gap-1.5 text-[#0F4C3A] dark:text-[#4ADE80] font-bold hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> أضف منتجاً جديداً أولاً
              </Link>
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center space-y-3 text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
            <p className="font-bold text-slate-900 dark:text-slate-100">ابحث عن صنف، امسح الباركود بالكاميرا، أو اختر سريعاً:</p>
            <div className="flex flex-wrap items-center justify-center gap-2 px-4">
              {catalogProducts.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleAddProduct(p)}
                  className="px-3 min-h-10 bg-slate-50 dark:bg-slate-800 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-[#4ADE80]" />
                  <span>{p.name}</span>
                  <span className="font-mono text-[#0F4C3A] dark:text-[#4ADE80]">
                    ({money(Number(p.sale_price ?? p.selling_price ?? p.price ?? 0))})
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-start text-xs min-w-[680px]">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold">
                <tr>
                  <th className="py-3 px-3 text-start">الصنف</th>
                  <th className="py-3 px-3 text-start">الوحدة</th>
                  <th className="py-3 px-3 text-start">المخزون المتاح</th>
                  <th className="py-3 px-3 text-start">الكمية</th>
                  <th className="py-3 px-3 text-start">السعر</th>
                  <th className="py-3 px-3 text-start">الخصم</th>
                  <th className="py-3 px-3 text-start">الإجمالي</th>
                  <th className="py-3 px-3 text-center">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((it) => {
                  const exceedsStock = !isQuotation && it.availableStock >= 0 && it.qty > it.availableStock;
                  return (
                    <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                        {it.name}
                        {exceedsStock && (
                          <span className="block text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                            الكمية تتجاوز المخزون المتاح
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400">{it.unit}</td>
                      <td className="py-3 px-3 font-mono text-[#0F4C3A] dark:text-[#4ADE80] font-bold">
                        {formatArNumber(it.availableStock)}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="any"
                          value={it.qty}
                          onChange={(e) => handleUpdateItemQty(it.id, e.target.value)}
                          className={`w-20 min-h-10 bg-white dark:bg-slate-800 border rounded-lg px-2 text-base sm:text-xs font-mono font-bold text-slate-900 dark:text-slate-100 ${
                            exceedsStock
                              ? "border-amber-500"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={it.price}
                          onChange={(e) => handleUpdateItemPrice(it.id, e.target.value)}
                          className="w-24 min-h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-base sm:text-xs font-mono font-black text-[#0F4C3A] dark:text-[#4ADE80]"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          max={it.qty * it.price}
                          value={it.discount}
                          onChange={(e) => handleUpdateItemDiscount(it.id, e.target.value)}
                          className="w-20 min-h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-base sm:text-xs font-mono text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-black text-slate-900 dark:text-slate-100 tabular-nums">
                        {money(it.total)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          aria-label={`حذف ${it.name}`}
                          onClick={() => handleRemoveItem(it.id)}
                          className="min-w-9 min-h-9 inline-flex items-center justify-center text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. TOTALS & PAYMENT SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <CreditCard className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />{" "}
            {isQuotation ? "ملاحظات عرض السعر" : "خيارات الدفع والتحصيل"}
          </h2>

          {!isQuotation && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">طريقة الدفع *</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                      className={`min-h-11 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        paymentMethod === pm.id
                          ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-xs"
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === "mixed" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">المدفوع نقداً</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={cashAmount}
                      onChange={(e) => {
                        setPaidTouched(true);
                        const c = Math.max(0, parseFloat(e.target.value) || 0);
                        setCashAmount(c);
                        setCardAmount(Math.max(0, Math.round((totalNet - c) * 100) / 100));
                      }}
                      className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 text-base sm:text-sm font-mono font-black text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">المدفوع بطاقة</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={cardAmount}
                      onChange={(e) => {
                        setPaidTouched(true);
                        const k = Math.max(0, parseFloat(e.target.value) || 0);
                        setCardAmount(k);
                        setCashAmount(Math.max(0, Math.round((totalNet - k) * 100) / 100));
                      }}
                      className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 text-base sm:text-sm font-mono font-black text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">المبلغ المدفوع محصلاً *</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => {
                      setPaidTouched(true);
                      setPaidAmount(Math.max(0, parseFloat(e.target.value) || 0));
                    }}
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 text-base sm:text-sm font-mono font-black text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">ملاحظات إضافية</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-base sm:text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
            />
          </div>
        </div>

        {/* Totals Breakdown */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <Coins className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" /> الحسابات والمجاميع النهائية
          </h2>

          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>المجموع الفرعي للأصناف:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">{money(subtotal)}</span>
          </div>

          {!isQuotation && (
            <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
              <span>خصم إضافي على الفاتورة:</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max={subtotal}
                step="0.01"
                value={overallDiscount}
                onChange={(e) => setOverallDiscount(Math.max(0, Math.min(subtotal, parseFloat(e.target.value) || 0)))}
                className="w-24 min-h-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-end font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80]"
              />
            </div>
          )}

          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
            <span>
              ضريبة القيمة المضافة ({formatArNumber(vatRate)}% {vatMode === "inclusive" ? "شامل" : "غير شامل"}):
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">{money(totalTax)}</span>
          </div>

          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
            <span>رسوم التوصيل والشحن:</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              disabled={invoiceType !== "delivery"}
              value={effectiveDeliveryFee}
              onChange={(e) => setDeliveryFee(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-24 min-h-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-end font-mono font-bold text-slate-900 dark:text-slate-100 disabled:opacity-40"
            />
          </div>

          <div className="flex justify-between text-base font-black text-slate-900 dark:text-slate-100 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span>{isQuotation ? "إجمالي عرض السعر:" : "صافي الفاتورة الإجمالي:"}</span>
            <span className="text-[#0F4C3A] dark:text-[#4ADE80] font-mono text-lg tabular-nums">{money(totalNet)}</span>
          </div>

          {!isQuotation && (
            <>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                <span>المبلغ المدفوع:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">{money(effectivePaid)}</span>
              </div>

              {remaining > 0.005 ? (
                <div className="flex justify-between text-xs text-amber-800 dark:text-amber-200 font-bold bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900">
                  <span>المتبقي آجل على العميل:</span>
                  <span className="font-mono tabular-nums">{money(remaining)}</span>
                </div>
              ) : change > 0.005 ? (
                <div className="flex justify-between text-xs text-[#0A3A2C] dark:text-[#4ADE80] font-bold bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 p-2.5 rounded-xl border border-[#BBF7D0] dark:border-[#0F4C3A]">
                  <span>الباقي فكة للعميل:</span>
                  <span className="font-mono tabular-nums">{money(change)}</span>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Mobile Sticky Bottom Submit Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {isQuotation ? "إجمالي العرض" : "صافي الفاتورة"} ({formatArNumber(items.length)})
            </span>
            <span className="text-base font-black text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">{money(totalNet)}</span>
          </div>
          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="flex items-center justify-center gap-2 bg-[#0F4C3A] text-white px-5 min-h-11 rounded-lg text-xs font-black shadow-sm hover:bg-[#0A3A2C] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{submitting ? "جاري الحفظ..." : isQuotation ? "حفظ العرض" : "حفظ واعتماد"}</span>
          </button>
        </div>
      </div>
      <div className="h-20 lg:hidden" aria-hidden="true" />

      <CameraBarcodeScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScan={handleCameraScan}
        showAddProductLink={false}
        initialContinuous={true}
        doneLabel="إنهاء المسح"
        summary={{
          itemCount: items.reduce((s, it) => s + it.qty, 0),
          totalLabel: money(totalNet),
        }}
        title="إضافة أصناف بالكاميرا"
        subtitle="وجّه الكاميرا نحو باركود المنتج لإضافته مباشرة إلى الفاتورة"
      />
    </form>
  );
}
