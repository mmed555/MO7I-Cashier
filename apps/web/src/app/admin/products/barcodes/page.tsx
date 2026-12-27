"use client";

import { useState, useEffect, useCallback } from "react";
import { authFetch, getStoredUser } from "@/lib/api";
import { resolveStoreNameFromSettings } from "@/lib/round7-helpers";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { buildBarcodeSvgSpec, buildCompactMatrix } from "@/lib/barcode-svg";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import Link from "next/link";
import {
  Barcode,
  Printer,
  Scale,
  Settings,
  Plus,
  Trash2,
  ArrowRight,
  Sparkles,
  Search,
  Eye,
  Download,
  RefreshCw,
  Layers,
  AlertCircle,
  QrCode,
} from "lucide-react";

interface QueueUnitOption {
  id: number | null;
  name: string;
  factor: number;
  barcode: string;
  price: number;
  thumbnailUrl?: string | null;
}

interface PrintQueueItem {
  queueKey: string;
  id: number;
  unitId?: number | null;
  factor: number;
  name: string;
  nameEn: string;
  barcode: string;
  sku: string;
  price: number;
  oldPrice?: number;
  unit: string;
  category: string;
  thumbnailUrl?: string | null;
  count: number;
  batchNo?: string;
  productionDate?: string;
  expiryDate?: string;
  isWeighed?: boolean;
  units: QueueUnitOption[];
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
  const [showUnitFactor, setShowUnitFactor] = useState(true);
  const [showExpiry, setShowExpiry] = useState(true);
  const [showBarcodeText, setShowBarcodeText] = useState(true);

  // Print Queue State (Section 04)
  const [queue, setQueue] = useState<PrintQueueItem[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<PrintQueueItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState<number>(0);
  const [searchToAdd, setSearchToAdd] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const fetchCatalog = useCallback(async () => {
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
          rows.map((p) => {
            const productId = Number(p.id ?? 0);
            const sku = String(p.sku ?? `PRD-${String(productId).padStart(4, "0")}`);
            const basePrice = Number(p.sale_price ?? p.selling_price ?? p.price ?? 0);
            const baseUnitName = String(p.unit ?? "قطعة");
            const rawBarcode = String(p.barcode ?? "");
            const rawUnits = Array.isArray(p.units)
              ? (p.units as Array<Record<string, unknown>>)
              : [];

            const units: QueueUnitOption[] =
              rawUnits.length > 0
                ? rawUnits.map((u, idx) => ({
                    id: u.id != null ? Number(u.id) : null,
                    name: String(u.name ?? (idx === 0 ? baseUnitName : `وحدة ${idx + 1}`)),
                    factor: Math.max(0.0001, Number(u.factor ?? 1) || 1),
                    barcode: String(u.barcode ?? (idx === 0 ? rawBarcode : "")),
                    price: Number(u.selling_price ?? u.price ?? basePrice),
                    thumbnailUrl:
                      typeof u.thumbnail_url === "string"
                        ? u.thumbnail_url
                        : typeof u.image_url === "string"
                        ? u.image_url
                        : typeof p.thumbnail_url === "string"
                        ? p.thumbnail_url
                        : typeof p.image_url === "string"
                        ? p.image_url
                        : null,
                  }))
                : [
                    {
                      id: null,
                      name: baseUnitName,
                      factor: 1,
                      barcode: rawBarcode,
                      price: basePrice,
                      thumbnailUrl:
                        typeof p.thumbnail_url === "string"
                          ? p.thumbnail_url
                          : typeof p.image_url === "string"
                          ? p.image_url
                          : null,
                    },
                  ];

            const defaultUnit =
              units.find((_, idx) => Boolean(rawUnits[idx]?.is_default_sale)) ?? units[0];

            return {
              queueKey: `${productId}::${defaultUnit.id ?? defaultUnit.name}`,
              id: productId,
              unitId: defaultUnit.id,
              factor: defaultUnit.factor,
              name: String(p.name ?? ""),
              nameEn: String(p.name_en ?? p.english_name ?? ""),
              barcode: defaultUnit.barcode || rawBarcode || sku,
              sku,
              price: defaultUnit.price,
              unit: defaultUnit.name,
              category: String(p.category ?? ""),
              thumbnailUrl: defaultUnit.thumbnailUrl,
              count: 1,
              units,
            };
          }),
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
    const timer = setTimeout(() => {
      void fetchCatalog();
    }, 0);
    return () => clearTimeout(timer);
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

  // Helper to build a PrintQueueItem for a specific unit
  const buildItemForUnit = (
    product: PrintQueueItem,
    unitOpt: QueueUnitOption,
    count = 1
  ): PrintQueueItem => ({
    ...product,
    queueKey: `${product.id}::${unitOpt.id ?? unitOpt.name}`,
    unitId: unitOpt.id,
    factor: unitOpt.factor,
    unit: unitOpt.name,
    barcode: unitOpt.barcode || product.barcode || product.sku,
    price: unitOpt.price,
    thumbnailUrl: unitOpt.thumbnailUrl ?? product.thumbnailUrl ?? null,
    count,
  });

  // Add Item to Queue (matches product name, SKU, product barcode, or specific unit barcode)
  const handleAddToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchToAdd.trim();
    if (!query) return;
    const lowerQuery = query.toLowerCase();

    let matchedProduct: PrintQueueItem | undefined;
    let matchedUnit: QueueUnitOption | undefined;

    for (const p of catalogProducts) {
      const exactUnitMatch = p.units.find(
        (u) => u.barcode && u.barcode.toLowerCase() === lowerQuery
      );
      if (exactUnitMatch) {
        matchedProduct = p;
        matchedUnit = exactUnitMatch;
        break;
      }
    }

    if (!matchedProduct) {
      for (const p of catalogProducts) {
        const partialUnitMatch = p.units.find(
          (u) => u.barcode && u.barcode.toLowerCase().includes(lowerQuery)
        );
        if (
          partialUnitMatch ||
          p.name.toLowerCase().includes(lowerQuery) ||
          p.barcode.toLowerCase().includes(lowerQuery) ||
          p.sku.toLowerCase().includes(lowerQuery)
        ) {
          matchedProduct = p;
          matchedUnit = partialUnitMatch ?? p.units[0];
          break;
        }
      }
    }

    if (!matchedProduct) {
      setNotice(isCatalogLoading ? "جاري تحميل كتالوج الأصناف..." : "لم يُعثر على صنف أو وحدة مطابقة في كتالوج المنتجات");
      return;
    }

    const nextItem = matchedUnit
      ? buildItemForUnit(matchedProduct, matchedUnit, 1)
      : { ...matchedProduct, count: 1 };

    setNotice(
      matchedUnit && matchedProduct.units.length > 1
        ? `تمت إضافة «${matchedProduct.name}» بوحدة (${matchedUnit.name}) إلى طابور الطباعة.`
        : null
    );
    setQueue((prev) => [nextItem, ...prev.filter((q) => q.queueKey !== nextItem.queueKey)]);
    setSearchToAdd("");
    setSelectedPreviewIndex(0);
  };

  const handleSwitchQueueUnit = (queueKey: string, unitKey: string) => {
    setQueue((prev) => {
      const current = prev.find((q) => q.queueKey === queueKey);
      if (!current) return prev;
      const targetUnit = current.units.find(
        (u) => String(u.id ?? u.name) === unitKey
      );
      if (!targetUnit) return prev;
      const replacement = buildItemForUnit(current, targetUnit, current.count);
      const alreadyExists = prev.some(
        (q) => q.queueKey === replacement.queueKey && q.queueKey !== queueKey
      );
      if (alreadyExists) {
        return prev
          .filter((q) => q.queueKey !== queueKey)
          .map((q) =>
            q.queueKey === replacement.queueKey
              ? { ...q, count: q.count + replacement.count }
              : q
          );
      }
      return prev.map((q) => (q.queueKey === queueKey ? replacement : q));
    });
  };

  const handleAddAllUnitsForProduct = (item: PrintQueueItem) => {
    if (!item.units || item.units.length <= 1) return;
    setQueue((prev) => {
      const next = [...prev];
      for (const u of item.units) {
        const key = `${item.id}::${u.id ?? u.name}`;
        if (!next.some((q) => q.queueKey === key)) {
          next.push(buildItemForUnit(item, u, 1));
        }
      }
      return next;
    });
    setNotice(`تمت إضافة جميع وحدات «${item.name}» (${formatArNumber(item.units.length)} وحدات) إلى الطابور.`);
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
        const productId = Number(it.product_id ?? prod.id ?? idx + 1);
        const matched = catalogProducts.find((c) => c.id === productId);
        const poUnitId = it.product_unit_id != null ? Number(it.product_unit_id) : null;
        const poUnitName = typeof it.unit_name === "string" ? it.unit_name : undefined;
        const matchedUnit = matched?.units.find(
          (u) => (poUnitId !== null && u.id === poUnitId) || (poUnitName && u.name === poUnitName)
        );
        const unitName = String(matchedUnit?.name ?? poUnitName ?? prod.unit ?? matched?.unit ?? "قطعة");
        const factor = matchedUnit?.factor ?? Math.max(1, Number(it.conversion_factor ?? matched?.factor ?? 1));
        const sku = String(prod.sku ?? matched?.sku ?? `PRD-${String(productId).padStart(4, "0")}`);
        const fallbackUnits: QueueUnitOption[] = matched?.units ?? [
          {
            id: poUnitId,
            name: unitName,
            factor,
            barcode: String(matchedUnit?.barcode ?? prod.barcode ?? matched?.barcode ?? sku),
            price: Number(matchedUnit?.price ?? prod.sale_price ?? prod.selling_price ?? prod.price ?? matched?.price ?? 0),
            thumbnailUrl: matched?.thumbnailUrl ?? null,
          },
        ];

        return {
          queueKey: `${productId}::${poUnitId ?? matchedUnit?.id ?? unitName}-${idx}`,
          id: productId,
          unitId: poUnitId ?? matchedUnit?.id ?? null,
          factor,
          name: String(prod.name ?? matched?.name ?? it.product_name ?? `صنف #${idx + 1}`),
          nameEn: String(prod.name_en ?? matched?.nameEn ?? ""),
          barcode: String(matchedUnit?.barcode ?? prod.barcode ?? matched?.barcode ?? sku),
          sku,
          price: Number(matchedUnit?.price ?? prod.sale_price ?? prod.selling_price ?? prod.price ?? matched?.price ?? 0),
          unit: unitName,
          category: String(prod.category ?? matched?.category ?? ""),
          thumbnailUrl: matchedUnit?.thumbnailUrl ?? matched?.thumbnailUrl ?? null,
          count: Math.max(1, Math.round(Number(it.quantity ?? 1))),
          units: fallbackUnits,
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

  const renderBarcodeGraphic = (value: string, compact = false) => {
    if (barcodeType === "qr") {
      const matrix = buildCompactMatrix(value);
      return (
        <svg
          className={compact ? "w-10 h-10 mx-auto my-0.5" : "w-14 h-14 mx-auto my-1"}
          viewBox={`0 0 ${matrix.length} ${matrix.length}`}
          shapeRendering="crispEdges"
        >
          <rect width={matrix.length} height={matrix.length} fill="#ffffff" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#000000" /> : null
            )
          )}
        </svg>
      );
    }

    const spec = buildBarcodeSvgSpec(value, barcodeType);
    return (
      <svg
        className={compact ? "w-full h-7" : "w-52 h-10"}
        viewBox={`0 0 ${spec.totalModules} 28`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={spec.totalModules} height="28" fill="#ffffff" />
        {spec.bars.map((b, i) => (
          <rect key={i} x={b.x} y="0" width={b.w} height="28" fill="#000000" />
        ))}
      </svg>
    );
  };

  const renderLabelSticker = (item: PrintQueueItem, isPrint = false) => {
    const sizeClasses = isPrint
      ? labelSize === "38x25"
        ? "w-[38mm] h-[25mm] p-1.5"
        : labelSize === "50x25"
        ? "w-[50mm] h-[25mm] p-1.5"
        : labelSize === "50x30"
        ? "w-[50mm] h-[30mm] p-2"
        : labelSize === "40x30"
        ? "w-[40mm] h-[30mm] p-1.5"
        : "w-full min-h-[34mm] p-2.5 border border-gray-300 rounded-md"
      : labelSize === "38x25"
      ? "w-72 max-w-full min-h-[160px] p-4 rounded-xl shadow-md border border-gray-200"
      : labelSize === "50x25"
      ? "w-88 max-w-full min-h-[170px] p-4 rounded-xl shadow-md border border-gray-200"
      : labelSize === "50x30"
      ? "w-88 max-w-full min-h-[190px] p-4 rounded-xl shadow-md border border-gray-200"
      : "w-80 max-w-full min-h-[180px] p-4 rounded-xl shadow-md border border-gray-200";

    return (
      <div
        className={`bg-white text-black flex flex-col justify-between transition-all duration-200 ${sizeClasses}`}
      >
        {showStoreName && (
          <div className="text-center border-b border-gray-200 pb-0.5">
            <span className={`${isPrint ? "text-[8px]" : "text-[11px]"} font-black tracking-tight text-gray-800 block truncate`}>
              {storeNameAr || "اسم المتجر"}
            </span>
          </div>
        )}

        <div className="my-0.5 text-center">
          <h5 className={`${isPrint ? "text-[9px]" : "text-xs"} font-black text-black leading-tight line-clamp-1`}>
            {item.name}
          </h5>
          {!isPrint && item.nameEn && (
            <span className="text-[10px] text-gray-500 font-mono block truncate">
              {item.nameEn}
            </span>
          )}
        </div>

        {showPrice && (
          <div className={`flex items-center justify-center gap-1.5 flex-wrap ${isPrint ? "py-0.5" : "my-1 bg-gray-50 py-1 px-2 rounded-lg border border-gray-100"}`}>
            {showOldPrice && item.oldPrice && (
              <span className={`${isPrint ? "text-[8px]" : "text-xs"} text-gray-400 line-through font-bold`}>
                {formatArNumber(item.oldPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
            <span className={`${isPrint ? "text-[11px]" : "text-base"} font-black text-black tracking-tight`}>
              {`${formatArNumber(item.price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
            </span>
            {showUnit && (
              <span className={`${isPrint ? "text-[8px]" : "text-[10px]"} font-bold text-gray-700`}>
                {`/ ${item.unit}`}
              </span>
            )}
            {showUnitFactor && item.factor > 1 && (
              <span className={`${isPrint ? "text-[7px]" : "text-[10px]"} font-mono font-bold px-1 py-0.2 rounded bg-emerald-100 text-emerald-900`}>
                {`×${formatArNumber(item.factor)}`}
              </span>
            )}
          </div>
        )}

        {showExpiry && item.expiryDate && (
          <div className="flex items-center justify-between text-[8px] text-gray-600 font-mono border-t border-gray-100 pt-0.5">
            <span>إنتاج: {item.productionDate || "—"}</span>
            <span>انتهاء: {item.expiryDate}</span>
          </div>
        )}

        <div className="text-center pt-0.5 border-t border-gray-200 flex flex-col items-center">
          <div className="w-full flex justify-center items-center">
            {renderBarcodeGraphic(item.barcode, isPrint)}
          </div>
          {showBarcodeText && (
            <span className={`${isPrint ? "text-[8px]" : "text-[10px]"} font-mono tracking-widest text-black font-bold leading-none mt-0.5`}>
              {item.barcode}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-6">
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
              مصمم ملصقات الرفوف، طابور الطباعة الجماعية لكل وحدة، تفكيك باركود الميزان وتصدير ملفات الميزان
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={queue.length === 0}
            className="flex items-center gap-2 bg-primary disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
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
              onClick={() => setActiveTab(tab.id as "designer" | "scales" | "generator")}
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
                      onClick={() => setLabelSize(size.id as "38x25" | "50x25" | "50x30" | "40x30" | "a4")}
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
                        onChange={() => setLabelSize(size.id as "38x25" | "50x25" | "50x30" | "40x30" | "a4")}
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
                      onClick={() => setBarcodeType(t.id as "ean13" | "code128" | "qr")}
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
                    <span>إظهار اسم الوحدة (قطعة / كرتونة / كجم)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showUnitFactor}
                      onChange={(e) => setShowUnitFactor(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>إظهار معامل العبوة للوحدات الكبيرة (×12)</span>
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
                  {activeItem ? `${activeItem.name} (${activeItem.unit})` : "لم يتم اختيار صنف"}
                </span>
              </div>

              {/* Interactive Render Container */}
              <div className="flex items-center justify-center p-8 bg-slate-50 border border-border/80 rounded-2xl">
                {activeItem ? (
                  renderLabelSticker(activeItem, false)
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
                    placeholder="بحث باسم الصنف، SKU، أو باركود القطعة/الكرتونة لإضافته لطابور الطباعة..."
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
                      <th className="py-2.5 px-3">الوحدة</th>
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
                        <td colSpan={7} className="py-10 text-center text-text-muted">
                          <Barcode className="w-8 h-8 mx-auto text-border mb-2" />
                          <p className="font-bold text-xs">طابور الطباعة فارغ — ابحث عن صنف أو باركود وحدة لإضافته</p>
                        </td>
                      </tr>
                    ) : (
                    queue.map((item, idx) => {
                      const thumbUrl = resolveMediaPreviewUrl(item.thumbnailUrl);
                      return (
                      <tr
                        key={item.queueKey}
                        className={`hover:bg-gray-50 transition-colors ${
                          selectedPreviewIndex === idx ? "bg-primary/5 font-bold" : ""
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={item.name}
                                className="w-8 h-8 rounded-lg object-cover border border-border shrink-0"
                              />
                            ) : null}
                            <div>
                              <span className="font-bold text-foreground block">{item.name}</span>
                              <span className="text-[10px] text-text-muted">{item.category || item.sku}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col gap-1">
                            {item.units.length > 1 ? (
                              <select
                                value={String(item.unitId ?? item.unit)}
                                onChange={(e) => handleSwitchQueueUnit(item.queueKey, e.target.value)}
                                className="bg-white border border-border rounded-lg px-2 py-1 text-[11px] font-bold text-foreground"
                              >
                                {item.units.map((u) => (
                                  <option key={String(u.id ?? u.name)} value={String(u.id ?? u.name)}>
                                    {u.factor > 1 ? `${u.name} (×${formatArNumber(u.factor)})` : u.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs font-semibold text-foreground">{item.unit}</span>
                            )}
                            {item.units.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleAddAllUnitsForProduct(item)}
                                className="text-[10px] text-primary hover:underline text-right font-bold"
                              >
                                + كل الوحدات
                              </button>
                            )}
                          </div>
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
                              const nextCount = Math.max(1, parseInt(e.target.value, 10) || 1);
                              setQueue((prev) =>
                                prev.map((q) =>
                                  q.queueKey === item.queueKey ? { ...q, count: nextCount } : q
                                )
                              );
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
                      );
                    }))}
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
                    onChange={(e) => setScaleBrand(e.target.value as "dibal" | "cas" | "rongta" | "bizerba")}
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
              <div className="bg-white py-3 px-5 rounded-xl border border-[#BBF7D0] inline-flex flex-col items-center gap-2 shadow-xs">
                {renderBarcodeGraphic(generatedBarcode, false)}
                <div className="text-xl font-mono font-black tracking-widest text-primary">
                  {generatedBarcode}
                </div>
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

      {/* PRINT-ONLY STICKER SHEET */}
      {queue.length > 0 && (
        <div
          className={`hidden print:block bg-white ${
            labelSize === "a4" ? "grid grid-cols-3 gap-2 p-2" : "space-y-1"
          }`}
        >
          {queue.flatMap((item) =>
            Array.from({ length: Math.max(1, Math.min(1000, item.count)) }, (_, copyIdx) => (
              <div
                key={`${item.queueKey}-copy-${copyIdx}`}
                className={
                  labelSize === "a4"
                    ? "break-inside-avoid"
                    : "break-after-page break-inside-avoid flex items-center justify-center"
                }
              >
                {renderLabelSticker(item, true)}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
