"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ReceiptText,
  Plus,
  Trash2,
  Boxes,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Wallet,
  Save,
  ScanLine,
  Truck,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import type { Supplier, Warehouse } from "@/lib/domain-types";

interface ProductOption {
  id: number;
  name: string;
  barcode: string;
  last_purchase_price: number;
  selling_price: number;
  wholesale_price: number;
  unit: string;
}

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  code?: string;
  current_balance: number;
}

interface InvoiceLineItem {
  key: string;
  product_id: number;
  product_name: string;
  barcode: string;
  unit_name: string;
  unit_factor: number;
  quantity: number;
  unit_price: number;
  batch_number: string;
  expiry_date: string;
  last_cost: number;
  new_selling_price?: number;
  new_wholesale_price?: number;
  show_margin_override?: boolean;
}

export default function NewPurchaseInvoicePage() {
  const router = useRouter();
  const { symbol: currencySymbol, vatRate: storeVatRate } = useStoreCurrency();

  // Live reference data
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);

  // Invoice Header State
  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [safeId, setSafeId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");

  // Barcode Auto-Add toggle & input
  const [autoAddBarcode, setAutoAddBarcode] = useState(true);
  const [scannedBarcode, setScannedBarcode] = useState("");
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Additional Charges
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(storeVatRate);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer" | "check" | "card">("cash");

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Line items
  const [items, setItems] = useState<InvoiceLineItem[]>([]);

  useEffect(() => {
    setTaxRate(storeVatRate);
  }, [storeVatRate]);

  const loadReferenceData = useCallback(async () => {
    setIsLoadingRefs(true);
    try {
      const [prodRes, supRes, whRes, safeRes] = await Promise.all([
        authFetch("/api/products?per_page=500"),
        authFetch("/api/suppliers"),
        authFetch("/api/warehouses"),
        authFetch("/api/treasury/safes"),
      ]);

      if (prodRes.ok) {
        const prodJson = await prodRes.json();
        const rawList = Array.isArray(prodJson?.data?.data)
          ? prodJson.data.data
          : Array.isArray(prodJson?.data)
          ? prodJson.data
          : [];
        const mapped: ProductOption[] = rawList.map((p: Record<string, unknown>) => ({
          id: Number(p.id),
          name: String(p.name || ""),
          barcode: String(p.barcode || p.sku || ""),
          last_purchase_price: Number(p.purchase_price || p.cost_price || 0),
          selling_price: Number(p.selling_price || p.price || p.sale_price || 0),
          wholesale_price: Number(p.wholesale_price || 0),
          unit: String(p.unit || p.base_unit || "قطعة"),
        }));
        setProducts(mapped);
      }

      if (supRes.ok) {
        const supJson = await supRes.json();
        const list: Supplier[] = Array.isArray(supJson?.data) ? supJson.data : [];
        setSuppliers(list);
        if (list.length > 0) setSupplierId(String(list[0].id));
      }

      if (whRes.ok) {
        const whJson = await whRes.json();
        const list: Warehouse[] = Array.isArray(whJson?.data) ? whJson.data : [];
        setWarehouses(list);
        if (list.length > 0) setWarehouseId(String(list[0].id));
      }

      if (safeRes.ok) {
        const safeJson = await safeRes.json();
        const list: SafeOption[] = Array.isArray(safeJson?.data)
          ? safeJson.data
          : Array.isArray(safeJson?.safes)
          ? safeJson.safes
          : [];
        setSafes(list);
        if (list.length > 0) setSafeId(String(list[0].id));
      }
    } catch (err) {
      console.error("Failed to load reference data for new purchase invoice:", err);
      setErrorMessage("تعذر تحميل بيانات الموردين أو المستودعات أو المنتجات.");
    } finally {
      setIsLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  // Calculations
  const itemsSubtotal = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const totalSubtotal = itemsSubtotal;

  const getLandedUnitCost = (item: InvoiceLineItem) => {
    if (item.quantity <= 0) return item.unit_price;
    const lineSubtotal = item.quantity * item.unit_price;
    const lineFreight = totalSubtotal > 0 && shippingCost > 0 ? shippingCost * (lineSubtotal / totalSubtotal) : 0;
    return (lineSubtotal + lineFreight) / item.quantity;
  };

  const taxAmount = Math.max(0, totalSubtotal - discountAmount) * (taxRate / 100);
  const netGrandTotal = Math.max(0, totalSubtotal - discountAmount + taxAmount + shippingCost);
  const remainingAmount = Math.max(0, netGrandTotal - paidAmount);

  // Barcode Auto Add Handler
  const handleBarcodeScan = (code: string) => {
    if (!code.trim()) return;
    setErrorMessage(null);

    const matchedProduct = products.find((p) => p.barcode === code.trim());
    if (matchedProduct) {
      setItems((prev) => {
        const existingIndex = prev.findIndex((i) => i.product_id === matchedProduct.id);
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = { ...updated[existingIndex], quantity: updated[existingIndex].quantity + 1 };
          return updated;
        }
        return [
          ...prev,
          {
            key: `item-${Date.now()}-${matchedProduct.id}`,
            product_id: matchedProduct.id,
            product_name: matchedProduct.name,
            barcode: matchedProduct.barcode,
            unit_name: matchedProduct.unit,
            unit_factor: 1,
            quantity: 1,
            unit_price: matchedProduct.last_purchase_price,
            batch_number: "",
            expiry_date: "",
            last_cost: matchedProduct.last_purchase_price,
            new_selling_price: matchedProduct.selling_price,
            new_wholesale_price: matchedProduct.wholesale_price,
            show_margin_override: false,
          },
        ];
      });
      setScannedBarcode("");
    } else {
      setErrorMessage(`الباركود [${code}] غير مسجل بدليل المنتجات.`);
    }
  };

  const addNewEmptyRow = () => {
    if (products.length === 0) {
      setErrorMessage("لا توجد منتجات مسجلة بعد. أضف منتجاً من دليل المنتجات أولاً.");
      return;
    }
    const prod = products[0];
    setItems((prev) => [
      ...prev,
      {
        key: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: prod.id,
        product_name: prod.name,
        barcode: prod.barcode,
        unit_name: prod.unit,
        unit_factor: 1,
        quantity: 1,
        unit_price: prod.last_purchase_price,
        batch_number: "",
        expiry_date: "",
        last_cost: prod.last_purchase_price,
        new_selling_price: prod.selling_price,
        new_wholesale_price: prod.wholesale_price,
        show_margin_override: false,
      },
    ]);
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const updateItem = (key: string, updates: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((i) => {
        if (i.key !== key) return i;
        const merged = { ...i, ...updates };
        if (updates.product_id) {
          const p = products.find((x) => x.id === updates.product_id);
          if (p) {
            merged.product_name = p.name;
            merged.barcode = p.barcode;
            merged.unit_name = p.unit;
            merged.last_cost = p.last_purchase_price;
            merged.unit_price = p.last_purchase_price;
            merged.new_selling_price = p.selling_price;
            merged.new_wholesale_price = p.wholesale_price;
          }
        }
        return merged;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!supplierId) {
      setErrorMessage("يرجى اختيار المورد أولاً.");
      return;
    }
    if (!warehouseId) {
      setErrorMessage("يرجى اختيار المستودع المستلم.");
      return;
    }
    if (items.length === 0) {
      setErrorMessage("يرجى إضافة صنف واحد على الأقل في الفاتورة.");
      return;
    }
    if (paidAmount > 0 && !safeId) {
      setErrorMessage("يرجى اختيار الخزينة المسدد منها عند تسجيل دفعة نقدية.");
      return;
    }

    setIsSubmitting(true);
    try {
      const priceUpdates = items
        .filter((item) => item.show_margin_override && (item.new_selling_price || item.new_wholesale_price))
        .map((item) => ({
          product_id: item.product_id,
          selling_price: item.new_selling_price || undefined,
          wholesale_price: item.new_wholesale_price || undefined,
        }));

      const payload = {
        supplier_id: Number(supplierId),
        warehouse_id: Number(warehouseId),
        safe_id: paidAmount > 0 && safeId ? Number(safeId) : null,
        invoice_date: invoiceDate,
        invoice_number: invoiceNumber.trim() || undefined,
        discount_amount: Number(discountAmount) || 0,
        tax_amount: Number(taxAmount.toFixed(2)) || 0,
        shipping_cost: Number(shippingCost) || 0,
        paid_amount: Number(paidAmount) || 0,
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
        items: items.map((item) => ({
          product_id: item.product_id,
          unit_name: item.unit_name,
          unit_factor: Number(item.unit_factor) || 1,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          batch_number: item.batch_number.trim() || undefined,
          expiry_date: item.expiry_date || undefined,
        })),
        price_updates: priceUpdates.length > 0 ? priceUpdates : undefined,
      };

      const res = await authFetch("/api/purchases/invoices", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || json.status !== "success") {
        throw new Error(json.message || "تعذر حفظ فاتورة الشراء.");
      }

      setSuccessMessage(json.message || "تم حفظ وتأكيد فاتورة الشراء وتوريد الأصناف للمخزن بنجاح!");
      setTimeout(() => {
        router.push("/admin/purchases/invoices");
      }, 900);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء ترحيل الفاتورة.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Check if any items have a margin alert
  const marginAlertItems = items.filter((item) => {
    const landed = getLandedUnitCost(item);
    return item.last_cost > 0 && landed > item.last_cost;
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/purchases" className="text-xs text-text-muted hover:text-primary transition-colors">
              المشتريات
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">تسجيل فاتورة شراء واردة</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-primary" />
            <span>تسجيل فاتورة شراء واردة جديدة</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            إدخال بضاعة للمستودع مع التوزيع النسبي لتكاليف الشحن وحماية هوامش الربح
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/purchases"
            className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
          >
            إلغاء وعودة
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || isLoadingRefs}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? "جاري الحفظ والترحيل..." : "تأكيد وترحيل الفاتورة"}</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-[#22C55E]/10 border border-[#22C55E]/30 text-primary rounded-2xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-700 rounded-2xl text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Global Margin Protection Warning Banner */}
      {marginAlertItems.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-900 rounded-2xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-black text-amber-800 text-sm">
              تنبيه حماية هامش الربح: {marginAlertItems.length} صنف بتكلفة شراء أعلى من السابقة
            </div>
            <p className="text-amber-700">
              ارتفعت تكلفة استلام بعض الأصناف مقارنة بآخر تكلفة توريد مسجلة. يمكنك تحديث أسعار البيع مباشرة في الجدول أدناه.
            </p>
          </div>
        </div>
      )}

      {/* Invoice Header Details Card */}
      <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
        <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-3">
          <Building2 className="w-4 h-4 text-primary" />
          <span>البيانات الأساسية للفاتورة والاستلام</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Supplier */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">المورد والشركة</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              required
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            >
              <option value="">-- اختر المورد --</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} (الرصيد: {formatArNumber(sup.current_balance)} {currencySymbol})
                </option>
              ))}
            </select>
          </div>

          {/* Destination Warehouse */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">مستودع الاستلام الوارد</label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              required
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            >
              <option value="">-- اختر المستودع --</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} {wh.code ? `- ${wh.code}` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Invoice Date */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">تاريخ الفاتورة</label>
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              required
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            />
          </div>

          {/* Invoice Number */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">رقم فاتورة الشراء (اختياري)</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="توليد تلقائي عند الترك فارغاً"
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Barcode Scanner Bar */}
        <div className="bg-primary/5 p-4 rounded-xl border border-primary/20 flex flex-col md:flex-row items-center justify-between gap-4 mt-2">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <span className="font-black text-xs text-foreground block">الإدخال السريع بالباركود</span>
              <span className="text-[11px] text-text-muted">
                المسح المباشر يضيف الصنف أو يرفع كميته فوراً في الجدول
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-foreground">
              <input
                type="checkbox"
                checked={autoAddBarcode}
                onChange={(e) => setAutoAddBarcode(e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-0"
              />
              <span>تفعيل المسح التلقائي</span>
            </label>

            <div className="relative flex-1 md:w-64">
              <input
                ref={barcodeInputRef}
                type="text"
                value={scannedBarcode}
                onChange={(e) => setScannedBarcode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleBarcodeScan(scannedBarcode);
                  }
                }}
                placeholder="امسح الباركود أو اضغط Enter..."
                className="w-full bg-white border border-primary/30 rounded-xl px-3 py-2 text-xs font-mono font-bold focus:outline-none focus:border-primary shadow-sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Items Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between bg-accent/30">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-primary" />
            <h3 className="font-bold text-xs text-foreground">جدول أصناف وبنود الشحنة المستلمة</h3>
            <span className="text-xs font-bold text-text-muted bg-white px-2 py-0.5 rounded-full border border-border">
              {items.length} أصناف
            </span>
          </div>

          <button
            type="button"
            onClick={addNewEmptyRow}
            className="flex items-center gap-1.5 bg-primary/10 text-primary hover:bg-primary/20 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة صنف يدوي</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3 px-3">الصنف</th>
                <th className="py-3 px-3">الوحدة والمعامل</th>
                <th className="py-3 px-3 w-24">الكمية</th>
                <th className="py-3 px-3 w-28">سعر الشراء ({currencySymbol})</th>
                <th className="py-3 px-3">التكلفة بعد الشحن</th>
                <th className="py-3 px-3">رقم التشغيلة والصلاحية</th>
                <th className="py-3 px-3">الإجمالي</th>
                <th className="py-3 px-3 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-text-muted font-medium">
                    لم يتم إضافة أصناف بعد. امسح الباركود أو اضغط &quot;إضافة صنف يدوي&quot;.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const landed = getLandedUnitCost(item);
                  const isCostIncreased = item.last_cost > 0 && landed > item.last_cost;

                  return (
                    <tr key={item.key} className="hover:bg-accent/10 transition-colors">
                      {/* Product Selection */}
                      <td className="py-3 px-3 min-w-[220px]">
                        <select
                          value={item.product_id}
                          onChange={(e) => updateItem(item.key, { product_id: Number(e.target.value) })}
                          className="w-full bg-accent/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.barcode ? `(${p.barcode})` : ""}
                            </option>
                          ))}
                        </select>
                        {isCostIncreased && (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>التكلفة زادت عن {item.last_cost} {currencySymbol}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.key, { show_margin_override: !item.show_margin_override })
                              }
                              className="text-primary underline ml-1 hover:text-primary/80"
                            >
                              {item.show_margin_override ? "إخفاء الأسعار" : "تعديل سعر البيع"}
                            </button>
                          </div>
                        )}

                        {item.show_margin_override && (
                          <div className="mt-2 p-2.5 bg-accent/60 rounded-lg border border-border grid grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-text-muted block mb-0.5 font-bold">سعر البيع الجديد:</span>
                              <input
                                type="number"
                                step="0.01"
                                value={item.new_selling_price ?? ""}
                                onChange={(e) => updateItem(item.key, { new_selling_price: Number(e.target.value) })}
                                className="w-full bg-white border border-border rounded px-2 py-1 font-bold text-foreground"
                              />
                            </div>
                            <div>
                              <span className="text-text-muted block mb-0.5 font-bold">سعر الجملة الجديد:</span>
                              <input
                                type="number"
                                step="0.01"
                                value={item.new_wholesale_price ?? ""}
                                onChange={(e) => updateItem(item.key, { new_wholesale_price: Number(e.target.value) })}
                                className="w-full bg-white border border-border rounded px-2 py-1 font-bold text-foreground"
                              />
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Unit & Factor */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={item.unit_name}
                            onChange={(e) => updateItem(item.key, { unit_name: e.target.value })}
                            className="w-24 bg-accent/40 border border-border rounded-lg px-2 py-1.5 text-xs text-foreground focus:outline-none"
                          />
                          <span className="text-[10px] text-text-muted font-bold">معامل:</span>
                          <input
                            type="number"
                            step="0.0001"
                            value={item.unit_factor}
                            onChange={(e) => updateItem(item.key, { unit_factor: Number(e.target.value) })}
                            className="w-14 bg-accent/40 border border-border rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-foreground focus:outline-none"
                          />
                        </div>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.quantity}
                          onChange={(e) => updateItem(item.key, { quantity: Number(e.target.value) })}
                          className="w-full bg-accent/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                        />
                      </td>

                      {/* Unit Price */}
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => updateItem(item.key, { unit_price: Number(e.target.value) })}
                          className="w-full bg-accent/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                        />
                      </td>

                      {/* Landed Unit Cost */}
                      <td className="py-3 px-3">
                        <span className="font-black text-primary block">{landed.toFixed(2)} {currencySymbol}</span>
                        <span className="text-[10px] text-text-muted">
                          {shippingCost > 0 ? "+ نصيب الشحن" : "شامل الشراء"}
                        </span>
                      </td>

                      {/* Batch & Expiry */}
                      <td className="py-3 px-3 min-w-[170px]">
                        <div className="space-y-1">
                          <input
                            type="text"
                            placeholder="رقم التشغيلة"
                            value={item.batch_number}
                            onChange={(e) => updateItem(item.key, { batch_number: e.target.value })}
                            className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-[11px] focus:outline-none"
                          />
                          <input
                            type="date"
                            dir="ltr"
                            lang="en"
                            value={item.expiry_date}
                            onChange={(e) => updateItem(item.key, { expiry_date: e.target.value })}
                            className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-[11px] text-text-muted focus:outline-none"
                          />
                        </div>
                      </td>

                      {/* Subtotal */}
                      <td className="py-3 px-3 font-black text-foreground">
                        {(item.quantity * item.unit_price).toFixed(2)} {currencySymbol}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          className="p-1.5 text-text-muted hover:text-rose-600 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Calculation & Payment Settlement Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Safe & Payment Details */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
          <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-3">
            <Wallet className="w-4 h-4 text-primary" />
            <span>تسوية السداد والخزينة</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-foreground block mb-1.5">طريقة الدفع</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as "cash" | "bank_transfer" | "check" | "card")}
                className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
              >
                <option value="cash">نقداً من الخزينة</option>
                <option value="bank_transfer">تحويل بنكي</option>
                <option value="check">شيك بنكي</option>
                <option value="card">بطاقة دفع</option>
              </select>
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1.5">الخزينة المسدد منها</label>
              <select
                value={safeId}
                onChange={(e) => setSafeId(e.target.value)}
                disabled={paidAmount <= 0}
                className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary disabled:opacity-50"
              >
                <option value="">-- اختر الخزينة --</option>
                {safes.map((sf) => (
                  <option key={sf.id} value={sf.id}>
                    {sf.name_ar || sf.name || sf.code} (الرصيد: {formatArNumber(sf.current_balance)} {currencySymbol})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1.5">المبلغ المدفوع فوراً ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Number(e.target.value))}
                className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-primary focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1.5">المتبقي لحساب المورد (آجل)</label>
              <input
                type="text"
                disabled
                value={`${remainingAmount.toFixed(2)} ${currencySymbol}`}
                className="w-full bg-accent/70 border border-border rounded-xl px-3 py-2 text-xs font-black text-rose-600 cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-foreground block mb-1.5 text-xs">ملاحظات وبيان الشحنة</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="سجل أي ملاحظات خاصة بالشحنة أو رقم إذن الاستلام المخزني..."
              className="w-full bg-accent/40 border border-border rounded-xl p-3 text-xs focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Financial Breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3 text-xs">
          <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-3">
            <ReceiptText className="w-4 h-4 text-primary" />
            <span>حساب الإجماليات والضرائب والشحن</span>
          </h3>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-text-muted">مجموع الأصناف:</span>
              <span className="font-bold text-foreground">{totalSubtotal.toFixed(2)} {currencySymbol}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-primary" />
                <span>مصاريف الشحن والتفريغ (توزع على تكلفة الصنف):</span>
              </span>
              <div className="flex items-center gap-1 w-32">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={shippingCost}
                  onChange={(e) => setShippingCost(Number(e.target.value))}
                  className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-foreground text-left focus:outline-none"
                />
                <span className="text-text-muted text-[10px]">{currencySymbol}</span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted">خصم تجاري / ترويجي:</span>
              <div className="flex items-center gap-1 w-32">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Number(e.target.value))}
                  className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-primary text-left focus:outline-none"
                />
                <span className="text-text-muted text-[10px]">{currencySymbol}</span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted">نسبة ضريبة القيمة المضافة (%):</span>
              <div className="flex items-center gap-1 w-32">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-foreground text-left focus:outline-none"
                />
                <span className="text-text-muted text-[10px]">%</span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted">قيمة الضريبة ({taxRate}%):</span>
              <span className="font-bold text-foreground">+{taxAmount.toFixed(2)} {currencySymbol}</span>
            </div>

            <div className="border-t border-border pt-3 flex justify-between items-center text-sm">
              <span className="font-black text-foreground">صافي إجمالي الفاتورة:</span>
              <span className="font-black text-xl text-primary">{netGrandTotal.toFixed(2)} {currencySymbol}</span>
            </div>

            <div className="flex justify-between items-center font-bold text-primary pt-1">
              <span>المبلغ المسدد (يخصم من الخزينة):</span>
              <span>{paidAmount.toFixed(2)} {currencySymbol}</span>
            </div>

            <div className="flex justify-between items-center font-bold text-rose-600">
              <span>المتبقي (يزيد مديونية المورد):</span>
              <span>{remainingAmount.toFixed(2)} {currencySymbol}</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
