"use client";

import { useState, useEffect, useCallback } from "react";
import { authFetch, getStoredUser } from "@/lib/api";
import { resolveStoreNameFromSettings } from "@/lib/round7-helpers";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import Link from "next/link";
import {
  Barcode,
  Printer,
  Scale,
  Settings,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Search,
  Eye,
  Download,
  FileSpreadsheet,
  Upload,
  RefreshCw,
  Copy,
  Layers,
  Sliders,
  Calendar,
  AlertCircle,
  Building2,
  Tag,
  QrCode
} from "lucide-react";

interface PrintQueueItem {
  id: number;
  name: string;
  nameEn: string;
  barcode: string;
  sku: string;
  price: number;
  oldPrice?: number;
  unit: string;
  category: string;
  count: number;
  batchNo?: string;
  productionDate?: string;
  expiryDate?: string;
  isWeighed?: boolean;
}


export default function BarcodesAndScalesMasterPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<"designer" | "scales" | "generator">("designer");

  // Label Designer Options (Section 03)
  const [labelSize, setLabelSize] = useState<"38x25" | "50x25" | "50x30" | "40x30" | "a4">("38x25");
  const [barcodeType, setBarcodeType] = useState<"ean13" | "code128" | "qr">("ean13");
  const [storeNameAr, setStoreNameAr] = useState(
    () => ((getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? ""),
  );
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showOldPrice, setShowOldPrice] = useState(true);
  const [showUnit, setShowUnit] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showExpiry, setShowExpiry] = useState(true);
  const [showBarcodeText, setShowBarcodeText] = useState(true);
  const [fontSize, setFontSize] = useState<"small" | "medium" | "large">("medium");

  // Print Queue State (Section 04)
  const [queue, setQueue] = useState<PrintQueueItem[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<PrintQueueItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState<number>(0);
  const [searchToAdd, setSearchToAdd] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const fetchCatalog = useCallback(async () => {
    setIsCatalogLoading(true);
    try {
      const [res, settingsRes] = await Promise.all([
        authFetch("/api/products?per_page=500"),
        authFetch("/api/store/settings"),
      ]);
      const settingsJson = await settingsRes.json().catch(() => null);
      const cachedTenantName =
        (getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? "";
      const loadedStoreName = resolveStoreNameFromSettings(settingsJson, cachedTenantName);
      if (loadedStoreName) {
        setStoreNameAr(loadedStoreName);
      }
      const data = await res.json();
      if (data.status === "success") {
        const rows = (data.data?.data ?? data.data ?? []) as Array<Record<string, unknown>>;
        setCatalogProducts(
          rows.map((p) => ({
            id: Number(p.id ?? 0),
            name: String(p.name ?? ""),
            nameEn: String(p.name_en ?? p.english_name ?? ""),
            barcode: String(p.barcode ?? ""),
            sku: String(p.sku ?? `PRD-${String(p.id ?? 0).padStart(4, "0")}`),
            price: Number(p.sale_price ?? p.selling_price ?? p.price ?? 0),
            unit: String(p.unit ?? "قطعة"),
            category: String(p.category ?? ""),
            count: 1,
          })),
        );
      } else {
        setCatalogProducts([]);
      }
    } catch (err) {
      console.error("Error loading products for barcode queue:", err);
      setCatalogProducts([]);
    } finally {
      setIsCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Electronic Scale Barcode Settings (Section 02)
  const [scalePrefix, setScalePrefix] = useState("20");
  const [scaleMode, setScaleMode] = useState<"weight" | "price">("weight");
  const [scaleBrand, setScaleBrand] = useState<"dibal" | "cas" | "rongta" | "bizerba">("cas");
  const [simulatorBarcode, setSimulatorBarcode] = useState("200045003502");

  const activeItem = queue[selectedPreviewIndex] || queue[0];
  const totalLabelsToPrint = queue.reduce((sum, item) => sum + item.count, 0);

  // Scale Barcode Simulator Decoder Logic
  const decodeScaleBarcode = (code: string) => {
    if (!code || code.length < 12) {
      return { isValid: false, reason: "الباركود يجب أن يكون 12 أو 13 رقم بنمط EAN-13" };
    }
    const prefix = code.substring(0, 2);
    const plu = code.substring(2, 6);
    const rawValue = parseInt(code.substring(6, 11), 10);
    const checkDigit = code.substring(11, 12);

    if (prefix !== scalePrefix) {
      return { isValid: false, reason: `البادئة (${prefix}) لا تطابق بادئة الميزان المضبوطة (${scalePrefix})` };
    }

    const unitPrice = activeItem?.price || catalogProducts[0]?.price || 100;

    if (scaleMode === "weight") {
      const weightKg = rawValue / 1000;
      const totalPrice = weightKg * unitPrice;
      return {
        isValid: true,
        prefix,
        plu,
        mode: "وزن مدمج",
        rawWeight: `${formatArNumber(rawValue)} جرام`,
        weightKg: `${formatArNumber(weightKg, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} كجم`,
        calculatedPrice: `${formatArNumber(totalPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol} (بناءً على سعر الكيلو ${formatArNumber(unitPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol})`,
        checkDigit
      };
    } else {
      const totalPrice = rawValue / 100;
      const weightKg = unitPrice > 0 ? totalPrice / unitPrice : 0;
      return {
        isValid: true,
        prefix,
        plu,
        mode: "سعر إجمالي مدمج",
        rawPrice: `${formatArNumber(rawValue)}`,
        totalPrice: `${formatArNumber(totalPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`,
        calculatedWeight: `${formatArNumber(weightKg, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} كجم (بناءً على سعر الكيلو ${formatArNumber(unitPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol})`,
        checkDigit
      };
    }
  };

  const simulatorResult = decodeScaleBarcode(simulatorBarcode);

  // Auto Barcode Generator (Section 01)
  const [genPrefix, setGenPrefix] = useState("628");
  const [generatedBarcode, setGeneratedBarcode] = useState("6281144001230");

  const generateRandomEan13 = () => {
    const randomBody = Math.floor(100000000 + Math.random() * 900000000).toString();
    const raw12 = genPrefix + randomBody.substring(0, 9);
    
    // Calculate EAN-13 Check Digit
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = parseInt(raw12[i], 10);
      sum += (i % 2 === 0) ? digit : digit * 3;
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    const fullEan = raw12 + checkDigit.toString();
    setGeneratedBarcode(fullEan);
  };

  // Add Item to Queue
  const handleAddToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchToAdd.trim();
    if (!query) return;
    const match = catalogProducts.find(
      (p) =>
        p.name.includes(query) ||
        p.barcode.includes(query) ||
        p.sku.toLowerCase().includes(query.toLowerCase()),
    );
    if (!match) {
      setNotice(isCatalogLoading ? "جاري تحميل كتالوج الأصناف..." : "لم يُعثر على صنف مطابق في كتالوج المنتجات");
      return;
    }
    setNotice(null);
    setQueue([{ ...match, count: 1 }, ...queue.filter((q) => q.id !== match.id)]);
    setSearchToAdd("");
    setSelectedPreviewIndex(0);
  };

  // Bulk Set Copies
  const handleSetBulkCopies = (num: number) => {
    setQueue(queue.map(item => ({ ...item, count: num })));
  };

  // Import active catalog products
  const handleImportPriceChanged = () => {
    if (catalogProducts.length === 0) {
      setNotice("لا توجد أصناف في الكتالوج للاستيراد.");
      return;
    }
    const slice = catalogProducts.slice(0, 20).map((item) => ({ ...item, count: 1 }));
    setQueue(slice);
    setSelectedPreviewIndex(0);
    setNotice(`تم تحميل ${formatArNumber(slice.length)} صنفًا من الكتالوج إلى طابور الطباعة.`);
  };

  // Import from latest Purchase Order
  const handleImportFromPO = async () => {
    try {
      const res = await authFetch("/api/purchases");
      const json = await res.json().catch(() => null);
      const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.data) ? json.data.data : [];
      const latest = list[0];
      if (!latest || !Array.isArray(latest.items) || latest.items.length === 0) {
        setNotice("لا توجد فواتير شراء مسجلة تحتوي على أصناف للاستيراد.");
        return;
      }
      const mapped: PrintQueueItem[] = latest.items.map((it: Record<string, unknown>, idx: number) => {
        const prod = (it.product as Record<string, unknown> | undefined) ?? {};
        const matched = catalogProducts.find((c) => c.id === Number(it.product_id ?? prod.id));
        return {
          id: Number(it.product_id ?? prod.id ?? idx + 1),
          name: String(prod.name ?? matched?.name ?? it.product_name ?? `صنف #${idx + 1}`),
          nameEn: String(prod.name_en ?? matched?.nameEn ?? ""),
          barcode: String(prod.barcode ?? matched?.barcode ?? ""),
          sku: String(prod.sku ?? matched?.sku ?? `PRD-${String(it.product_id ?? idx + 1).padStart(4, "0")}`),
          price: Number(prod.sale_price ?? prod.selling_price ?? prod.price ?? matched?.price ?? 0),
          unit: String(prod.unit ?? matched?.unit ?? "قطعة"),
          category: String(prod.category ?? matched?.category ?? ""),
          count: Math.max(1, Math.round(Number(it.quantity ?? 1))),
        };
      });
      setQueue(mapped);
      setSelectedPreviewIndex(0);
      setNotice(`تم استيراد ${formatArNumber(mapped.length)} صنفًا من آخر فاتورة شراء بنجاح.`);
    } catch {
      setNotice("تعذر استيراد أصناف فاتورة الشراء.");
    }
  };

  const handleExportPlu = () => {
    const header = "PLU,Name,Barcode,Price\n";
    const rows = catalogProducts
      .map((p) => `${p.sku},"${p.name.replace(/"/g, '""')}",${p.barcode},${p.price}`)
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plu-${scaleBrand}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`تم تصدير ملف PLU المتوافق مع ميزان ${scaleBrand.toUpperCase()} (${formatArNumber(catalogProducts.length)} صنف).`);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-700 hover:underline">
            إغلاق
          </button>
        </div>
      )}
      {/* 1. TOP HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-foreground">
                إدارة وتصميم ملصقات الباركود والموازين الإلكترونية
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                محرك الباركود والموازين
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              مصمم ملصقات الرفوف، طابور الطباعة الجماعية، تفكيك باركود الميزان وتصدير ملفات الميزان
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <Printer className="w-4 h-4" />
            <span>{`طباعة الملصقات (${formatArNumber(totalLabelsToPrint)} ملصق)`}</span>
          </button>
        </div>
      </div>

      {/* 2. NAVIGATION TABS */}
      <div className="flex items-center gap-2 border-b border-border bg-white p-2 rounded-2xl shadow-sm overflow-x-auto">
        {[
          { id: "designer", name: "1. مصمم وطابور طباعة الملصقات", icon: Printer, badge: `${formatArNumber(totalLabelsToPrint)} ملصق` },
          { id: "scales", name: "2. محرك وإعدادات الموازين الإلكترونية", icon: Scale, badge: `بادئة: ${scalePrefix}` },
          { id: "generator", name: "3. المولد التلقائي الذكي للباركود", icon: QrCode },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-muted hover:bg-gray-100 hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.name}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-gray-200 text-text-muted"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ====================================================
          TAB 1: LABEL DESIGNER & PRINT QUEUE
          ==================================================== */}
      {activeTab === "designer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls & Options (4 Cols) */}
          <div className="min-w-0 lg:col-span-4 space-y-5">
            {/* Label Dimensions */}
            <div className="bg-white rounded-2xl border border-border shadow-sm p-5 space-y-4">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                <Settings className="w-4 h-4 text-primary" /> مقاس وشكل الملصق
              </h3>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">مقاس الملصق المستهدف:</label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { id: "38x25", title: "38 × 25 مم", desc: "استيكر البقالة والتجزئة القياسي للمنتج" },
                    { id: "50x25", title: "50 × 25 مم", desc: "استيكر الرفوف العريض" },
                    { id: "50x30", title: "50 × 30 مم", desc: "استيكر اللحوم والأجبان مع الصلاحية" },
                    { id: "40x30", title: "40 × 30 مم", desc: "ملصق الميزان الإلكتروني المباشر" },
                    { id: "a4", title: "ورق A4 (24 ملصق بالصفحة)", desc: "للطابعات المكتبية العادية الليزر والحبر" },
                  ].map((size) => (
                    <div
                      key={size.id}
                      onClick={() => setLabelSize(size.id as any)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                        labelSize === size.id
                          ? "bg-primary/10 border-primary shadow-xs"
                          : "bg-gray-50 border-border hover:bg-gray-100"
                      }`}
                    >
                      <div>
                        <span className={`text-xs font-bold ${labelSize === size.id ? "text-primary" : "text-foreground"}`}>
                          {size.title}
                        </span>
                        <p className="text-[10px] text-text-muted mt-0.5">{size.desc}</p>
                      </div>
                      <input
                        type="radio"
                        checked={labelSize === size.id}
                        onChange={() => setLabelSize(size.id as any)}
                        className="w-4 h-4 text-primary"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Barcode Type */}
              <div className="pt-2 border-t border-border">
                <label className="block text-xs font-bold text-foreground mb-1.5">نوع الترميز:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "ean13", label: "رمز دولي 13" },
                    { id: "code128", label: "رمز خطي 128" },
                    { id: "qr", label: "استجابة سريعة" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBarcodeType(t.id as any)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                        barcodeType === t.id
                          ? "bg-primary text-white border-primary"
                          : "bg-gray-50 text-text-muted border-border hover:bg-gray-100"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Elements Toggles */}
              <div className="space-y-2.5 pt-2 border-t border-border">
                <label className="text-xs font-bold text-foreground block mb-1">عناصر محتوى الملصق:</label>
                
                <div>
                  <label className="text-[11px] text-text-muted block mb-1">اسم المنشأة في الترويسة:</label>
                  <input
                    type="text"
                    value={storeNameAr}
                    onChange={(e) => setStoreNameAr(e.target.value)}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2 text-xs font-bold text-foreground"
                  />
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStoreName}
                      onChange={(e) => setShowStoreName(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>إظهار اسم المنشأة / الفرع</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPrice}
                      onChange={(e) => setShowPrice(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span className="font-bold text-foreground">إظهار سعر البيع بخط عريض</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOldPrice}
                      onChange={(e) => setShowOldPrice(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>إظهار السعر قبل الخصم (مشطوب) في العروض</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showUnit}
                      onChange={(e) => setShowUnit(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>إظهار اسم الوحدة (كيس / علبة / كجم)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showExpiry}
                      onChange={(e) => setShowExpiry(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>إظهار تاريخ الصلاحية ورقم التشغيلة (الأقدم أولاً)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showBarcodeText}
                      onChange={(e) => setShowBarcodeText(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>كتابة أرقام الباركود أسفل الخطوط</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Live Visual Render & Print Queue (8 Cols) */}
          <div className="min-w-0 lg:col-span-8 space-y-5">
            {/* Live Visual Preview Canvas */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-border space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-primary/10 text-primary rounded-lg">
                    <Eye className="w-4 h-4" />
                  </span>
                  <h4 className="text-xs font-bold text-foreground">
                    {`معاينة حية للملصق — مقاس ${labelSize} مم`}
                  </h4>
                </div>
                <span className="text-[11px] text-text-muted font-mono">
                  {activeItem ? activeItem.name : "لم يتم اختيار صنف"}
                </span>
              </div>

              {/* Interactive Render Container */}
              <div className="flex items-center justify-center p-8 bg-slate-50 border border-border/80 rounded-2xl">
                {activeItem ? (
                  <div
                    className={`bg-white text-black p-4 rounded-xl shadow-md border border-gray-200 flex flex-col justify-between transition-all duration-200 ${
                      labelSize === "38x25"
                        ? "w-72 min-h-[160px]"
                        : labelSize === "50x25"
                        ? "w-88 min-h-[170px]"
                        : labelSize === "50x30"
                        ? "w-88 min-h-[190px]"
                        : "w-80 min-h-[180px]"
                    }`}
                  >
                    {/* Header */}
                    {showStoreName && (
                      <div className="text-center border-b border-gray-200 pb-1">
                        <span className="text-[11px] font-black tracking-tight text-gray-800 block">
                          {storeNameAr || "اسم المتجر"}
                        </span>
                      </div>
                    )}

                    {/* Product Name & SKU */}
                    <div className="my-1 text-center">
                      <h5 className="text-xs font-black text-black leading-tight">
                        {activeItem.name}
                      </h5>
                      <span className="text-[10px] text-gray-500 font-mono block">
                        {activeItem.nameEn}
                      </span>
                    </div>

                    {/* Price Section */}
                    {showPrice && (
                      <div className="flex items-center justify-center gap-2 my-1 bg-gray-50 py-1 px-2 rounded-lg border border-gray-100">
                        {showOldPrice && activeItem.oldPrice && (
                          <span className="text-xs text-gray-400 line-through font-bold">
                            {formatArNumber(activeItem.oldPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                        <span className="text-base font-black text-black tracking-tight">
                          {`${formatArNumber(activeItem.price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                        </span>
                        {showUnit && (
                          <span className="text-[10px] font-bold text-gray-600">
                            / {activeItem.unit}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Expiry Details */}
                    {showExpiry && activeItem.expiryDate && (
                      <div className="flex items-center justify-between text-[9px] text-gray-600 font-mono border-t border-gray-100 pt-1">
                        <span>إنتاج: {activeItem.productionDate || "—"}</span>
                        <span>انتهاء: {activeItem.expiryDate}</span>
                      </div>
                    )}

                    {/* Barcode Graphic */}
                    <div className="text-center pt-1 mt-1 border-t border-gray-200 flex flex-col items-center">
                      {barcodeType === "qr" ? (
                        <div className="w-12 h-12 bg-black text-white flex items-center justify-center rounded p-1 mx-auto my-1">
                          <QrCode className="w-10 h-10 text-white" />
                        </div>
                      ) : (
                        <div className="w-full flex justify-center items-center py-1">
                          {/* Realistic barcode SVG simulation */}
                          <svg className="w-48 h-8" viewBox="0 0 100 24" preserveAspectRatio="none">
                            <rect x="0" y="0" width="2" height="24" fill="#000" />
                            <rect x="4" y="0" width="1" height="24" fill="#000" />
                            <rect x="7" y="0" width="3" height="24" fill="#000" />
                            <rect x="12" y="0" width="1" height="24" fill="#000" />
                            <rect x="15" y="0" width="2" height="24" fill="#000" />
                            <rect x="19" y="0" width="4" height="24" fill="#000" />
                            <rect x="25" y="0" width="1" height="24" fill="#000" />
                            <rect x="28" y="0" width="2" height="24" fill="#000" />
                            <rect x="32" y="0" width="3" height="24" fill="#000" />
                            <rect x="37" y="0" width="2" height="24" fill="#000" />
                            <rect x="41" y="0" width="1" height="24" fill="#000" />
                            <rect x="44" y="0" width="4" height="24" fill="#000" />
                            <rect x="50" y="0" width="2" height="24" fill="#000" />
                            <rect x="54" y="0" width="1" height="24" fill="#000" />
                            <rect x="57" y="0" width="3" height="24" fill="#000" />
                            <rect x="62" y="0" width="2" height="24" fill="#000" />
                            <rect x="66" y="0" width="4" height="24" fill="#000" />
                            <rect x="72" y="0" width="1" height="24" fill="#000" />
                            <rect x="75" y="0" width="3" height="24" fill="#000" />
                            <rect x="80" y="0" width="2" height="24" fill="#000" />
                            <rect x="84" y="0" width="1" height="24" fill="#000" />
                            <rect x="87" y="0" width="4" height="24" fill="#000" />
                            <rect x="93" y="0" width="2" height="24" fill="#000" />
                            <rect x="97" y="0" width="3" height="24" fill="#000" />
                          </svg>
                        </div>
                      )}
                      {showBarcodeText && (
                        <span className="text-[10px] font-mono tracking-widest text-black font-bold">
                          {activeItem.barcode}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">لا يوجد صنف محدد للمعاينة</p>
                )}
              </div>
            </div>

            {/* Print Queue Manager (Section 04) */}
            <div className="bg-white rounded-2xl border border-border shadow-sm p-5 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Layers className="w-4 h-4 text-primary" />
                    <span>طابور الطباعة الجماعية الذكي</span>
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {`إجمالي ${formatArNumber(queue.length)} أصناف • ${formatArNumber(totalLabelsToPrint)} ملصق حراري جاهز للطباعة`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={handleImportPriceChanged}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold rounded-xl border border-amber-200 transition-all flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>أصناف تغير سعرها اليوم</span>
                  </button>
                  <button
                    onClick={handleImportFromPO}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold rounded-xl border border-blue-200 transition-all flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>استيراد من فاتورة شراء</span>
                  </button>
                </div>
              </div>

              {/* Quick Add To Queue Search */}
              <form onSubmit={handleAddToQueue} className="flex gap-2">
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-text-muted absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="بحث سريع باسم الصنف أو الباركود لإضافته لطابور الطباعة..."
                    value={searchToAdd}
                    onChange={(e) => setSearchToAdd(e.target.value)}
                    className="w-full bg-gray-50 border border-border rounded-xl pr-10 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary text-foreground"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة للطابور</span>
                </button>
              </form>

              {/* Queue Table */}
              <div className="overflow-x-auto border border-border rounded-2xl">
                <table className="w-full text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold">
                    <tr>
                      <th className="py-2.5 px-3">الصنف</th>
                      <th className="py-2.5 px-3">الباركود</th>
                      <th className="py-2.5 px-3">سعر البيع</th>
                      <th className="py-2.5 px-3 text-center">عدد النسخ</th>
                      <th className="py-2.5 px-3 text-center">معاينة</th>
                      <th className="py-2.5 px-3 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-medium">
                    {queue.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-text-muted">
                          <Barcode className="w-8 h-8 mx-auto text-border mb-2" />
                          <p className="font-bold text-xs">طابور الطباعة فارغ — ابحث عن صنف من كتالوج المنتجات لإضافته</p>
                        </td>
                      </tr>
                    ) : (
                    queue.map((item, idx) => (
                      <tr
                        key={item.id}
                        className={`hover:bg-gray-50 transition-colors ${
                          selectedPreviewIndex === idx ? "bg-primary/5 font-bold" : ""
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-foreground block">{item.name}</span>
                          <span className="text-[10px] text-text-muted">{item.category}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-text-muted">{item.barcode}</td>
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {`${formatArNumber(item.price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={item.count}
                            onChange={(e) => {
                              const updated = [...queue];
                              updated[idx].count = parseInt(e.target.value) || 1;
                              setQueue(updated);
                            }}
                            className="w-16 bg-white border border-border rounded-lg p-1.5 text-center font-mono font-bold text-xs"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedPreviewIndex(idx)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              selectedPreviewIndex === idx
                                ? "bg-primary text-white"
                                : "text-text-muted hover:text-primary hover:bg-gray-100"
                            }`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setQueue(queue.filter((_, i) => i !== idx))}
                            className="p-1.5 text-text-muted hover:text-danger rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>

              {/* Bulk Actions */}
              <div className="flex items-center justify-between gap-2 pt-2 text-xs flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-text-muted">تعيين عدد النسخ للكل:</span>
                  {[1, 10, 24, 50, 100].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => handleSetBulkCopies(n)}
                      className="px-2 py-1 bg-gray-100 hover:bg-gray-200 text-foreground rounded-lg font-mono font-bold text-[11px]"
                    >
                      {formatArNumber(n)}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setQueue([])}
                  className="text-danger hover:underline font-bold text-[11px]"
                >
                  تفريغ طابور الطباعة
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          TAB 2: ELECTRONIC SCALES ENGINE (Section 02)
          ==================================================== */}
      {activeTab === "scales" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Scale Config & PLU Export */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-border">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <Scale className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-black text-foreground">
                  إعدادات وتزامن الموازين الإلكترونية
                </h3>
                <p className="text-xs text-text-muted">
                  تحديد بادئة الميزان ونمط الباركود وتصدير الأصناف لبرامج الميزان
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  بادئة باركود الميزان (خانتين):
                </label>
                <div className="flex gap-2">
                  {["20", "21", "22", "99"].map((pre) => (
                    <button
                      key={pre}
                      type="button"
                      onClick={() => setScalePrefix(pre)}
                      className={`px-4 py-2 rounded-xl text-xs font-mono font-black border transition-all ${
                        scalePrefix === pre
                          ? "bg-primary text-white border-primary shadow-xs"
                          : "bg-gray-50 border-border text-foreground hover:bg-gray-100"
                      }`}
                    >
                      {pre}
                    </button>
                  ))}
                  <input
                    type="text"
                    maxLength={2}
                    value={scalePrefix}
                    onChange={(e) => setScalePrefix(e.target.value)}
                    className="w-16 bg-gray-50 border border-border rounded-xl p-2 text-center font-mono font-bold text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  نمط قراءة وتفكيك باركود الميزان:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    onClick={() => setScaleMode("weight")}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      scaleMode === "weight"
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-gray-50 border-border text-foreground"
                    }`}
                  >
                    <span className="text-xs font-bold block">1. نمط الوزن المدمج</span>
                    <p className="text-[10px] text-text-muted mt-1 leading-relaxed">
                      الباركود يحمل الوزن الفعلي (جرامات). يكتشف الكاشير الوزن ويضربه بسعر الكيلو.
                    </p>
                  </div>

                  <div
                    onClick={() => setScaleMode("price")}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      scaleMode === "price"
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-gray-50 border-border text-foreground"
                    }`}
                  >
                    <span className="text-xs font-bold block">2. نمط السعر الإجمالي</span>
                    <p className="text-[10px] text-text-muted mt-1 leading-relaxed">
                      الباركود يحمل السعر الإجمالي. يحسب الكاشير الوزن التقديري بالقسمة على سعر الكيلو.
                    </p>
                  </div>
                </div>
              </div>

              {/* PLU Export */}
              <div className="p-4 bg-[#ECFDF5] border border-[#BBF7D0] rounded-2xl space-y-3">
                <span className="text-xs font-bold text-[#052E1C] block">
                  تصدير الأصناف الموزونة للموازين (ملف أصناف الميزان):
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={scaleBrand}
                    onChange={(e) => setScaleBrand(e.target.value as any)}
                    className="bg-white border border-border rounded-xl p-2 text-xs font-semibold"
                  >
                    <option value="cas">موازين CAS (CL-5000 / CL-5200)</option>
                    <option value="dibal">موازين Dibal</option>
                    <option value="rongta">موازين Rongta / Aclas</option>
                    <option value="bizerba">موازين Bizerba</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportPlu}
                    className="flex items-center justify-center gap-1.5 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl text-xs font-bold p-2 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل ملف الميزان</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Scale Barcode Decoder Simulator */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-border">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-black text-foreground">
                  محاكي قراءة وتفكيك باركود الميزان
                </h3>
                <p className="text-xs text-text-muted">
                  اختبر قراءة أي باركود صادر من الميزان وشاهد كيف يفسره الكاشير لحظياً
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  أدخل باركود ميزان تجريبي (13 رقم):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={13}
                    value={simulatorBarcode}
                    onChange={(e) => setSimulatorBarcode(e.target.value)}
                    className="flex-1 bg-gray-50 border border-border rounded-xl p-2.5 text-sm font-mono font-bold text-foreground tracking-widest"
                  />
                  <button
                    type="button"
                    onClick={() => setSimulatorBarcode(`20004500${Math.floor(100 + Math.random() * 800)}2`)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-foreground rounded-xl text-xs font-bold"
                  >
                    توليد عشوائي
                  </button>
                </div>
              </div>

              {/* Decoder breakdown card */}
              {simulatorResult.isValid ? (
                <div className="bg-gray-50 border border-border rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="text-xs font-black text-primary">تم التفكيك بنجاح ✅</span>
                    <span className="text-[10px] font-mono bg-[#DCFCE7] text-[#0F4C3A] px-2 py-0.5 rounded-full font-bold">
                      {simulatorResult.mode}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white p-2.5 rounded-xl border border-border">
                      <span className="text-[10px] text-text-muted block">بادئة الميزان:</span>
                      <span className="font-mono font-bold text-foreground text-sm">{simulatorResult.prefix}</span>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-border">
                      <span className="text-[10px] text-text-muted block">كود الصنف بالميزان:</span>
                      <span className="font-mono font-bold text-primary text-sm">{simulatorResult.plu}</span>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-border">
                      <span className="text-[10px] text-text-muted block">الوزن المكتشف:</span>
                      <span className="font-bold text-foreground">{simulatorResult.weightKg || simulatorResult.calculatedWeight}</span>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-border">
                      <span className="text-[10px] text-text-muted block">إجمالي السعر في الكاشير:</span>
                      <span className="font-black text-[#0A3A2C]">{simulatorResult.calculatedPrice || simulatorResult.totalPrice}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{simulatorResult.reason}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          TAB 3: AUTO BARCODE GENERATOR (Section 01)
          ==================================================== */}
      {activeTab === "generator" && (
        <div className="bg-white rounded-3xl border border-border shadow-sm p-6 w-full space-y-6">
          <div className="flex items-center gap-3 pb-3 border-b border-border">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-foreground">
                المولد التلقائي الذكي للباركود الدولي
              </h3>
              <p className="text-xs text-text-muted">
                توليد باركود فريد للأصناف والخدمات التي لا تحمل باركود مصنعي دولي مع حساب رقم التحقق
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                بادئة الباركود المحلي والدولي:
              </label>
              <div className="flex gap-2">
                {["622 (مصر)", "628 (السعودية)", "20 (داخلي)", "99 (خدمات)"].map((opt) => {
                  const val = opt.split(" ")[0];
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGenPrefix(val)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        genPrefix === val
                          ? "bg-primary text-white border-primary"
                          : "bg-gray-50 border-border text-foreground hover:bg-gray-100"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 bg-[#ECFDF5]/70 border border-[#BBF7D0] text-foreground rounded-2xl text-center space-y-3">
              <span className="text-xs text-[#0F4C3A] font-bold block">الباركود المولد الجاهز للاستخدام:</span>
              <div className="text-2xl font-mono font-black tracking-widest text-primary bg-white py-2 px-4 rounded-xl border border-[#BBF7D0] inline-block shadow-xs">
                {generatedBarcode}
              </div>
              <div>
                <button
                  type="button"
                  onClick={generateRandomEan13}
                  className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-xl shadow-md shadow-primary/20 transition-all inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>توليد كود باركود جديد</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
