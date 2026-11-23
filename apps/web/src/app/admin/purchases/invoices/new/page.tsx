"use client";

import { useState, useId, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Receipt,
  Plus,
  Trash2,
  Barcode,
  Truck,
  Boxes,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Building2,
  Wallet,
  Sparkles,
  ArrowRight,
  Info,
  Save,
  ScanLine,
} from "lucide-react";

interface ProductOption {
  id: number;
  name: string;
  barcode: string;
  last_purchase_price: number;
  selling_price: number;
  wholesale_price: number;
  unit: string;
}

const AVAILABLE_PRODUCTS: ProductOption[] = [
  {
    id: 1,
    name: "حليب المراعي كامل الدسم 1 لتر",
    barcode: "6281001234567",
    last_purchase_price: 240.0,
    selling_price: 290.0,
    wholesale_price: 270.0,
    unit: "كرتونة (12)",
  },
  {
    id: 2,
    name: "زبادي المراعي طبيعي 105 جم",
    barcode: "6281009876543",
    last_purchase_price: 250.0,
    selling_price: 310.0,
    wholesale_price: 285.0,
    unit: "كرتونة (24)",
  },
  {
    id: 3,
    name: "أرز بسمتي هندي الشعلان 5 كجم",
    barcode: "6281005544332",
    last_purchase_price: 320.0,
    selling_price: 380.0,
    wholesale_price: 350.0,
    unit: "شيكارة",
  },
  {
    id: 4,
    name: "زيت عافية ذرة نقي 1.6 لتر",
    barcode: "6281008877665",
    last_purchase_price: 110.0,
    selling_price: 135.0,
    wholesale_price: 125.0,
    unit: "زجاجة",
  },
  {
    id: 5,
    name: "سكر أبيض ناعم الأسرة 1 كجم",
    barcode: "6281003322114",
    last_purchase_price: 32.0,
    selling_price: 40.0,
    wholesale_price: 36.0,
    unit: "كيس",
  },
];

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

  // Invoice Header State
  const [supplierId, setSupplierId] = useState("1");
  const [warehouseId, setWarehouseId] = useState("1");
  const [safeId, setSafeId] = useState("1");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [invoiceNumber, setInvoiceNumber] = useState(`PINV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-0005`);
  const [notes, setNotes] = useState("");

  // Barcode Auto-Add toggle & input
  const [autoAddBarcode, setAutoAddBarcode] = useState(true);
  const [scannedBarcode, setScannedBarcode] = useState("");
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Additional Charges
  const [shippingCost, setShippingCost] = useState<number>(300);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(14); // 14% VAT
  const [paidAmount, setPaidAmount] = useState<number>(5000);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer" | "check" | "card">("cash");

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Line items
  const [items, setItems] = useState<InvoiceLineItem[]>([
    {
      key: "item-1",
      product_id: 1,
      product_name: "حليب المراعي كامل الدسم 1 لتر",
      barcode: "6281001234567",
      unit_name: "كرتونة (12)",
      unit_factor: 12,
      quantity: 30,
      unit_price: 255.0, // Cost is higher than last_purchase_price (240.0) -> triggers margin alert!
      batch_number: "LOT-2026-NOV",
      expiry_date: "2027-06-30",
      last_cost: 240.0,
      new_selling_price: 310.0,
      new_wholesale_price: 285.0,
      show_margin_override: false,
    },
    {
      key: "item-2",
      product_id: 3,
      product_name: "أرز بسمتي هندي الشعلان 5 كجم",
      barcode: "6281005544332",
      unit_name: "شيكارة",
      unit_factor: 1,
      quantity: 15,
      unit_price: 320.0,
      batch_number: "RICE-IND-88",
      expiry_date: "2028-01-01",
      last_cost: 320.0,
      show_margin_override: false,
    },
  ]);

  // Calculations
  const itemsSubtotal = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const totalSubtotal = itemsSubtotal;

  // Landed cost calculator for an item:
  // Landed Cost = Line Price + (Freight * Line Subtotal / Total Items Subtotal) / Quantity
  const getLandedUnitCost = (item: InvoiceLineItem) => {
    if (item.quantity <= 0) return item.unit_price;
    const lineSubtotal = item.quantity * item.unit_price;
    const lineFreight = totalSubtotal > 0 && shippingCost > 0
      ? (shippingCost * (lineSubtotal / totalSubtotal))
      : 0;
    return (lineSubtotal + lineFreight) / item.quantity;
  };

  const taxAmount = (totalSubtotal - discountAmount) * (taxRate / 100);
  const netGrandTotal = Math.max(0, totalSubtotal - discountAmount + taxAmount + shippingCost);
  const remainingAmount = Math.max(0, netGrandTotal - paidAmount);

  // Barcode Auto Add Handler
  const handleBarcodeScan = (code: string) => {
    if (!code.trim()) return;

    const matchedProduct = AVAILABLE_PRODUCTS.find((p) => p.barcode === code.trim());
    if (matchedProduct) {
      setItems((prev) => {
        const existingIndex = prev.findIndex((i) => i.product_id === matchedProduct.id);
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex].quantity += 1;
          return updated;
        } else {
          return [
            ...prev,
            {
              key: `item-${Date.now()}`,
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
              show_margin_override: false,
            },
          ];
        }
      });
      setScannedBarcode("");
    } else {
      alert(`الباركود [${code}] غير مسجل بدليل المنتجات.`);
    }
  };

  const addNewEmptyRow = () => {
    const prod = AVAILABLE_PRODUCTS[0];
    setItems((prev) => [
      ...prev,
      {
        key: `item-${Date.now()}`,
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
          const p = AVAILABLE_PRODUCTS.find((x) => x.id === updates.product_id);
          if (p) {
            merged.product_name = p.name;
            merged.barcode = p.barcode;
            merged.unit_name = p.unit;
            merged.last_cost = p.last_purchase_price;
            merged.unit_price = p.last_purchase_price;
          }
        }
        return merged;
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      alert("يرجى إضافة صنف واحد على الأقل في الفاتورة");
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setSuccessMessage("تم حفظ وتأكيد فاتورة الشراء وتوريد الأصناف للمخزن بنجاح!");
      setTimeout(() => {
        router.push("/admin/purchases/invoices");
      }, 1200);
    }, 700);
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
            <Receipt className="w-5 h-5 text-primary" />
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
            disabled={isSubmitting}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? "جاري الحفظ والترحيل..." : "تأكيد وترحيل الفاتورة"}</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 rounded-2xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Global Margin Protection Warning Banner */}
      {marginAlertItems.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-900 rounded-2xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-black text-amber-800 text-sm">
              تنبيه حماية هامش الربح (Margin Protection Alert): {marginAlertItems.length} صنف بتكلفة شراء أعلى من السابقة!
            </div>
            <p className="text-amber-700">
              ارتفعت تكلفة استلام بعض الأصناف مقارنة بآخر تكلفة توريد مسجلة. يمكنك تحديث أسعار البيع القطاعي والجملة مباشرة في الجدول أدناه لحماية هامش ربحك التجاري.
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
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            >
              <option value="1">شركة المراعي لمنتجات الألبان (رصيد: 26,170 ج.م)</option>
              <option value="2">مجموعة الأهرام للمواد الغذائية (رصيد: 0.00 ج.م)</option>
              <option value="3">شركة النور للزيوت والسلع (رصيد: 22,600 ج.م)</option>
            </select>
          </div>

          {/* Destination Warehouse */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">مستودع الاستلام الوارد</label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            >
              <option value="1">مخزن الفرع الرئيسي (النرجس) - WH-001</option>
              <option value="2">مستودع التبريد والتجميد المركزي - WH-002</option>
              <option value="3">مستودع العبور اللوجستي - WH-003</option>
            </select>
          </div>

          {/* Invoice Date */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">تاريخ الفاتورة</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
            />
          </div>

          {/* Invoice Number */}
          <div>
            <label className="font-bold text-foreground block mb-1.5">رقم فاتورة الشراء</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Barcode Scanner Bar */}
        <div className="bg-primary/5 p-4 rounded-xl border border-primary/20 flex flex-col md:flex-row items-center justify-between gap-4 mt-2">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center">
              <ScanLine className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <span className="font-black text-xs text-foreground block">الإدخال السريع بالباركود (Auto-Add Scanner)</span>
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
                <th className="py-3 px-3 w-28">سعر الشراء (ج.م)</th>
                <th className="py-3 px-3">التكلفة بعد الشحن (Landed)</th>
                <th className="py-3 px-3">رقم التشغيلة والصلاحية</th>
                <th className="py-3 px-3">الإجمالي</th>
                <th className="py-3 px-3 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => {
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
                        {AVAILABLE_PRODUCTS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.barcode})
                          </option>
                        ))}
                      </select>
                      {/* Margin alert warning tag */}
                      {isCostIncreased && (
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>التكلفة زادت عن {item.last_cost} ج.م</span>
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

                      {/* On-the-fly selling price adjustment drawer */}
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
                      <span className="font-black text-primary block">{landed.toFixed(2)} ج.م</span>
                      <span className="text-[10px] text-text-muted">
                        {shippingCost > 0 ? "+ نصيب الشحن" : "شامل الشراء"}
                      </span>
                    </td>

                    {/* Batch & Expiry */}
                    <td className="py-3 px-3 min-w-[170px]">
                      <div className="space-y-1">
                        <input
                          type="text"
                          placeholder="رقم التشغيلة (Batch)"
                          value={item.batch_number}
                          onChange={(e) => updateItem(item.key, { batch_number: e.target.value })}
                          className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-[11px] focus:outline-none"
                        />
                        <input
                          type="date"
                          value={item.expiry_date}
                          onChange={(e) => updateItem(item.key, { expiry_date: e.target.value })}
                          className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-[11px] text-text-muted focus:outline-none"
                        />
                      </div>
                    </td>

                    {/* Subtotal */}
                    <td className="py-3 px-3 font-black text-foreground">
                      {(item.quantity * item.unit_price).toFixed(2)} ج.م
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
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Calculation & Payment Settlement Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Safe & Payment Details */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
          <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-3">
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span>تسوية السداد والخزينة</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-foreground block mb-1.5">طريقة الدفع</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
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
                <option value="1">الخزينة الرئيسية (رصيد: 45,000 ج.م)</option>
                <option value="2">حساب بنك مصر التجاري (رصيد: 180,000 ج.م)</option>
              </select>
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1.5">المبلغ المدفوع فوراً (ج.م)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Number(e.target.value))}
                className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-emerald-600 focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1.5">المتبقي لحساب المورد (آجل)</label>
              <input
                type="text"
                disabled
                value={`${remainingAmount.toFixed(2)} ج.م`}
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
            <Receipt className="w-4 h-4 text-primary" />
            <span>حساب الإجماليات والضرائب والشحن</span>
          </h3>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-text-muted">مجموع الأصناف:</span>
              <span className="font-bold text-foreground">{totalSubtotal.toFixed(2)} ج.م</span>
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
                <span className="text-text-muted text-[10px]">ج.م</span>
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
                  className="w-full bg-accent/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-emerald-600 text-left focus:outline-none"
                />
                <span className="text-text-muted text-[10px]">ج.م</span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted">ضريبة القيمة المضافة ({taxRate}%):</span>
              <span className="font-bold text-foreground">+{taxAmount.toFixed(2)} ج.م</span>
            </div>

            <div className="border-t border-border pt-3 flex justify-between items-center text-sm">
              <span className="font-black text-foreground">صافي إجمالي الفاتورة:</span>
              <span className="font-black text-xl text-primary">{netGrandTotal.toFixed(2)} ج.م</span>
            </div>

            <div className="flex justify-between items-center font-bold text-emerald-600 pt-1">
              <span>المبلغ المسدد (يخصم من الخزينة):</span>
              <span>{paidAmount.toFixed(2)} ج.م</span>
            </div>

            <div className="flex justify-between items-center font-bold text-rose-600">
              <span>المتبقي (يزيد مديونية المورد):</span>
              <span>{remainingAmount.toFixed(2)} ج.م</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
