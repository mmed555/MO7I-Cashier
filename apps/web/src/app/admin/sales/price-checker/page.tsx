"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Scan,
  Barcode,
  Search,
  Maximize,
  Minimize,
  Sparkles,
  Tag,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  Package,
  ShoppingBag,
  RefreshCw,
  Layers,
  X,
  Camera,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { useStoreCurrency } from "@/lib/store-currency";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";

interface PriceCheckUnit {
  id?: number | null;
  name: string;
  factor?: number;
  barcode?: string | null;
  selling_price?: number | string;
  wholesale_price?: number | string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
}

interface PriceCheckProduct {
  id?: number;
  name: string;
  barcode: string;
  sku?: string | null;
  category?: string | { name?: string } | null;
  unit?: string;
  product_unit_id?: number | null;
  conversion_factor?: number;
  sale_price?: number | string;
  price?: number | string;
  wholesale_price?: number | string | null;
  old_price?: number | string | null;
  has_offer?: boolean;
  offer_text?: string | null;
  stock?: number | string;
  is_taxable?: boolean;
  tax_amount?: number | string;
  net_price?: number | string;
  gross_price?: number | string;
  image_url?: string | null;
  units?: PriceCheckUnit[];
}

export default function PriceCheckerPage() {
  const { symbol: currencySymbol, vatRate, vatMode, calcTax } = useStoreCurrency();
  const [barcodeInput, setBarcodeInput] = useState("");
  const [productData, setProductData] = useState<PriceCheckProduct | null>(null);
  const [quickSamples, setQuickSamples] = useState<Array<{ name: string; barcode: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [searchedBarcode, setSearchedBarcode] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeLookupAbortRef = useRef<AbortController | null>(null);

  const isTouchDevice = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches;

  // Load real tenant products with barcodes as quick test chips
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    authFetch("/api/products?pos_compact=1&per_page=8", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const rows = Array.isArray(data?.data?.data)
          ? data.data.data
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data)
              ? data
              : [];
        const samples = rows
          .filter((p: { barcode?: string | null; sku?: string | null }) => p?.barcode || p?.sku)
          .slice(0, 5)
          .map((p: { name?: string; name_ar?: string; barcode?: string | null; sku?: string | null }) => ({
            name: String(p.name || p.name_ar || "صنف"),
            barcode: String(p.barcode || p.sku),
          }));
        setQuickSamples(samples);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Sync fullscreen state when user exits with Esc
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Keep input focused at all times for hardware scanner (desktop only, paused when camera modal open)
  useEffect(() => {
    if (isTouchDevice() || scannerOpen) return;
    const focusInput = () => {
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus();
      }
    };
    focusInput();
    const interval = setInterval(focusInput, 2500);
    return () => clearInterval(interval);
  }, [scannerOpen]);

  // Cancel any in-flight request on unmount
  useEffect(() => {
    return () => {
      activeLookupAbortRef.current?.abort();
    };
  }, []);

  // Handle countdown auto-reset to idle screen
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setProductData(null);
      setNotFound(false);
      setFetchError("");
      setSearchedBarcode("");
      setBarcodeInput("");
      setCountdown(null);
      if (inputRef.current && !isTouchDevice() && !scannerOpen) {
        inputRef.current.focus();
      }
      return;
    }
    timerRef.current = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown, scannerOpen]);

  const handleScanOrSearch = useCallback(async (code: string): Promise<PriceCheckProduct | null> => {
    const trimmed = code.trim();
    if (!trimmed) return null;

    activeLookupAbortRef.current?.abort();
    const controller = new AbortController();
    activeLookupAbortRef.current = controller;

    setSearchedBarcode(trimmed);
    setIsLoading(true);
    setNotFound(false);
    setFetchError("");

    try {
      const res = await authFetch(
        `/api/sales/price-check/${encodeURIComponent(trimmed)}`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return null;

      const data = await res.json().catch(() => null);

      if (res.ok && data?.status === "success" && data.data) {
        const found = data.data as PriceCheckProduct;
        setProductData(found);
        setNotFound(false);
        setFetchError("");
        setCountdown(15);
        return found;
      }

      if (res.status === 404) {
        setProductData(null);
        setNotFound(true);
        setFetchError("");
        setCountdown(8);
        return null;
      }

      setProductData(null);
      setNotFound(false);
      setFetchError(
        data?.message || "تعذر الاستعلام عن السعر من الخادم حالياً. يرجى المحاولة مرة أخرى.",
      );
      setCountdown(null);
      return null;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return null;
      }
      setProductData(null);
      setNotFound(false);
      setFetchError("تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.");
      setCountdown(null);
      return null;
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
        setBarcodeInput("");
        window.setTimeout(() => {
          if (inputRef.current && !isTouchDevice() && !scannerOpen) {
            inputRef.current.focus();
          }
        }, 50);
      }
    }
  }, [scannerOpen]);

  const handleCameraScan = useCallback(
    async (code: string): Promise<CameraScanFeedback | null> => {
      const trimmed = code.trim();
      if (!trimmed) return null;
      const found = await handleScanOrSearch(trimmed);
      if (found) {
        setScannerOpen(false);
        const price = Number(found.sale_price ?? found.price) || 0;
        return {
          type: "added",
          code: trimmed,
          message: `${found.name} — ${price.toFixed(2)} ${currencySymbol}`,
          timestamp: Date.now(),
        };
      }
      return {
        type: "error",
        code: trimmed,
        message: `لم يتم العثور على صنف بالرمز (${trimmed})`,
        timestamp: Date.now(),
      };
    },
    [currencySymbol, handleScanOrSearch],
  );

  const resetChecker = () => {
    activeLookupAbortRef.current?.abort();
    setProductData(null);
    setNotFound(false);
    setFetchError("");
    setSearchedBarcode("");
    setBarcodeInput("");
    setCountdown(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (inputRef.current && !isTouchDevice()) inputRef.current.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleScanOrSearch(barcodeInput);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Controls & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/admin/sales"
            aria-label="العودة إلى المبيعات"
            className="size-11 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 border border-[#DCFCE7] dark:border-[#22C55E]/30 rounded-xl flex items-center justify-center text-[#0F4C3A] dark:text-[#4ADE80] shrink-0">
            <Scan className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              فاحص واستعلام الأسعار
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              امسح الباركود بالكاميرا أو القارئ الآلي لمعرفة السعر المحدث والوحدات والعروض
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {countdown !== null && (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 px-3 min-h-11 rounded-xl text-xs font-mono font-bold">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>إعادة الضبط بعد {countdown} ث</span>
            </div>
          )}

          {(productData || notFound || fetchError) && (
            <button
              type="button"
              onClick={resetChecker}
              className="min-h-11 px-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold"
              title="إعادة ضبط الشاشة فوراً"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">مسح الشاشة</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-11 px-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold"
            title="وضع الشاشة الكاملة للكشك"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden sm:inline">شاشة كاملة</span>
          </button>
        </div>
      </div>

      {/* Main Kiosk Container */}
      <div className="min-h-[600px] bg-gradient-to-b from-white via-slate-50/50 to-[#ECFDF5]/20 dark:from-slate-900 dark:via-slate-900 dark:to-[#052E1C]/25 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-7 flex flex-col justify-between relative overflow-hidden">
        {/* Top Status & Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pb-4 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-medium text-slate-600 dark:text-slate-200 shadow-2xs">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shrink-0" />
            <span className="text-[#0A3A2C] dark:text-[#4ADE80] font-bold">
              القارئ الآلي والكاميرا جاهزان للمسح المباشر
            </span>
          </div>

          <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-medium text-slate-600 dark:text-slate-200 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-[#F6C667] shrink-0" />
            <span>
              {`الأسعار ${vatMode === "inclusive" ? "شاملة" : "غير شاملة"} ضريبة القيمة المضافة ${vatRate}%`}
            </span>
          </div>
        </div>

        {/* PERSISTENT SEARCH & SCAN BAR */}
        <div className="pt-5 pb-3 max-w-2xl mx-auto w-full">
          <div className="bg-white dark:bg-slate-800 p-2 rounded-2xl border-2 border-[#22C55E]/80 shadow-md transition-all focus-within:ring-4 focus-within:ring-[#22C55E]/20 focus-within:border-[#0F4C3A] dark:focus-within:border-[#4ADE80]">
            <div className="flex items-center gap-2">
              <div className="p-2 text-[#0F4C3A] dark:text-[#4ADE80] bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 rounded-xl shrink-0 hidden sm:flex">
                <Barcode className="w-6 h-6" />
              </div>
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="رقم الباركود أو SKU"
                placeholder="امسح الباركود أو اكتبه هنا واضغط Enter..."
                className="flex-1 min-w-0 bg-transparent px-2 py-2 text-base font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-sans focus:outline-hidden"
              />
              {barcodeInput && (
                <button
                  type="button"
                  onClick={() => setBarcodeInput("")}
                  aria-label="مسح النص"
                  className="size-11 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                aria-label="مسح الباركود بكاميرا الهاتف"
                title="مسح الباركود بكاميرا الهاتف"
                className="min-h-11 min-w-11 px-3 rounded-xl bg-[#ECFDF5] dark:bg-[#0F4C3A]/50 hover:bg-[#DCFCE7] dark:hover:bg-[#0F4C3A]/80 border border-[#22C55E]/40 text-[#0F4C3A] dark:text-[#4ADE80] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <Camera className="w-5 h-5" />
                <span className="hidden sm:inline">كاميرا</span>
              </button>
              <button
                type="button"
                onClick={() => void handleScanOrSearch(barcodeInput)}
                disabled={isLoading || !barcodeInput.trim()}
                className="bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-40 text-white px-4 sm:px-5 min-h-11 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
              >
                {isLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>استعلام</span>
              </button>
            </div>
          </div>

          {/* Quick sample chips */}
          {quickSamples.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                أصناف سريعة للتجربة:
              </span>
              {quickSamples.map((sample) => (
                <button
                  key={sample.barcode}
                  type="button"
                  onClick={() => void handleScanOrSearch(sample.barcode)}
                  className="inline-flex items-center gap-1.5 min-h-9 px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/40 border border-slate-200 dark:border-slate-700 hover:border-[#4ADE80] rounded-lg text-[11px] text-slate-700 dark:text-slate-200 hover:text-[#0A3A2C] dark:hover:text-emerald-200 transition-all shadow-2xs cursor-pointer"
                >
                  <span className="truncate max-w-[140px]">{sample.name}</span>
                  <span dir="ltr" className="text-[10px] text-slate-400 font-mono">
                    ({sample.barcode})
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* DYNAMIC RESULT AREA */}
        <div className="my-auto py-4 flex flex-col items-center justify-center max-w-2xl mx-auto w-full">
          {productData ? (
            <div className="w-full bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 border-2 border-[#22C55E] shadow-xl space-y-5 text-start">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 border border-[#BBF7D0] dark:border-[#22C55E]/40 text-[#0A3A2C] dark:text-[#4ADE80] text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  تم التحقق من الصنف بنجاح
                </div>

                <button
                  type="button"
                  onClick={resetChecker}
                  className="min-h-10 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer py-1 px-2.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <X className="w-4 h-4" />
                  إغلاق
                </button>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {(() => {
                  const previewImg = resolveMediaPreviewUrl(productData.image_url);
                  return previewImg ? (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 shrink-0 shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewImg}
                        alt={productData.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-300 dark:text-slate-600 shrink-0">
                      <Package className="w-9 h-9" />
                    </div>
                  );
                })()}
                <div className="flex-1 min-w-0">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
                    {productData.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-2.5 text-slate-600 dark:text-slate-300 text-xs font-medium">
                    <span className="bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg">
                      القسم:{" "}
                      {typeof productData.category === "object"
                        ? productData.category?.name || "عام"
                        : productData.category || "عام"}
                    </span>
                    <span className="bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg inline-flex items-center gap-1">
                      <span>الباركود:</span>
                      <span dir="ltr" className="font-mono font-bold">
                        {productData.barcode}
                      </span>
                    </span>
                    <span className="bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0A3A2C] dark:text-[#4ADE80] border border-[#BBF7D0] dark:border-[#22C55E]/30 px-3 py-1 rounded-lg font-bold">
                      الوحدة: {productData.unit || "قطعة"}
                      {Number(productData.conversion_factor || 1) > 1
                        ? ` (${productData.conversion_factor} وحدة أساسية)`
                        : ""}
                    </span>
                    {productData.stock !== undefined && (
                      <span className="bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0A3A2C] dark:text-[#4ADE80] px-3 py-1 rounded-lg font-medium">
                        المتوفر:{" "}
                        {Number(
                          (
                            (Number(productData.stock) || 0) /
                            Math.max(0.0001, Number(productData.conversion_factor || 1))
                          ).toFixed(2),
                        )}{" "}
                        {productData.unit || "قطعة"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-unit tiers strip */}
              {Array.isArray(productData.units) && productData.units.length > 1 && (
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Layers className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
                    <span>الأسعار والوحدات المتوفرة لهذا الصنف</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {productData.units.map((u) => {
                      const isMatched =
                        (productData.product_unit_id && u.id === productData.product_unit_id) ||
                        u.name === productData.unit;
                      const uImg = resolveMediaPreviewUrl(u.thumbnail_url || u.image_url);
                      return (
                        <button
                          key={`${u.id ?? u.name}`}
                          type="button"
                          onClick={() => {
                            if (u.barcode) {
                              void handleScanOrSearch(u.barcode);
                            } else {
                              setProductData((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      unit: u.name,
                                      product_unit_id: u.id,
                                      conversion_factor: u.factor ?? 1,
                                      sale_price: u.selling_price,
                                      price: u.selling_price,
                                      wholesale_price: u.wholesale_price ?? null,
                                      image_url: u.image_url ?? prev.image_url,
                                      barcode: u.barcode ?? prev.barcode,
                                      net_price: undefined,
                                      tax_amount: undefined,
                                      gross_price: undefined,
                                    }
                                  : prev,
                              );
                              setCountdown(15);
                            }
                          }}
                          className={`flex items-center gap-2.5 min-h-12 p-2 rounded-xl border text-start transition-all cursor-pointer ${
                            isMatched
                              ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/45 border-[#22C55E] ring-1 ring-[#22C55E]"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#4ADE80]"
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                            {uImg ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={uImg} alt={u.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {u.name}
                            </div>
                            <div className="text-[11px] font-black text-[#0A3A2C] dark:text-[#4ADE80] font-mono">
                              {Number(u.selling_price || 0).toFixed(2)} {currencySymbol}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Special Offer Alert */}
              {productData.has_offer && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-start text-xs">
                  <div className="flex items-center gap-2.5">
                    <Tag className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <div>
                      <span className="font-bold text-rose-900 dark:text-rose-200 block text-sm">
                        عرض خاص وتخفيض فوري!
                      </span>
                      <span className="text-rose-700 dark:text-rose-300">
                        {productData.offer_text || "هذا الصنف خاضع لعرض ترويجي لفترة محدودة"}
                      </span>
                    </div>
                  </div>
                  {productData.old_price && (
                    <div className="text-end font-mono">
                      <span className="text-xs text-slate-400 line-through block">
                        {Number(productData.old_price).toFixed(2)} {currencySymbol}
                      </span>
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        سعر ترويجي
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Price Banner */}
              {(() => {
                const rawPrice = Number(productData.sale_price ?? productData.price) || 0;
                const isTaxable = productData.is_taxable !== false;
                const computed = isTaxable
                  ? calcTax(rawPrice)
                  : { net: rawPrice, tax: 0, gross: rawPrice };
                const netPrice =
                  productData.net_price !== undefined ? Number(productData.net_price) : computed.net;
                const taxAmt =
                  productData.tax_amount !== undefined ? Number(productData.tax_amount) : computed.tax;
                const grossPrice =
                  productData.gross_price !== undefined
                    ? Number(productData.gross_price)
                    : computed.gross;

                return (
                  <div className="bg-gradient-to-r from-[#ECFDF5] via-[#DCFCE7]/50 to-emerald-50 dark:from-[#0F4C3A]/40 dark:via-[#0F4C3A]/25 dark:to-slate-800/80 rounded-2xl p-4 sm:p-6 border border-[#BBF7D0] dark:border-[#22C55E]/35 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 text-start">
                    <div>
                      <span className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-200 block mb-1">
                        {isTaxable
                          ? "السعر النهائي للعميل (شامل الضريبة)"
                          : "السعر النهائي للعميل (معفى من الضريبة)"}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl sm:text-5xl font-black text-[#0A3A2C] dark:text-white font-mono tracking-tight">
                          {grossPrice.toFixed(2)}
                        </span>
                        <span className="text-base font-bold text-[#052E1C] dark:text-[#4ADE80]">
                          {currencySymbol}
                        </span>
                      </div>
                    </div>

                    {/* VAT Breakdown */}
                    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#BBF7D0] dark:border-slate-700 text-xs space-y-1 min-w-44 w-full sm:w-auto shadow-2xs">
                      <div className="flex justify-between text-slate-500 dark:text-slate-400">
                        <span>قبل الضريبة:</span>
                        <span className="font-bold font-mono text-slate-800 dark:text-slate-100">
                          {netPrice.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-500 dark:text-slate-400">
                        <span>{isTaxable ? `الضريبة (${vatRate}%):` : "الضريبة (معفى):"}</span>
                        <span className="font-bold font-mono text-slate-800 dark:text-slate-100">
                          {taxAmt.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#0F4C3A] dark:text-[#4ADE80] font-bold pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span>الإجمالي النهائي:</span>
                        <span className="font-mono">
                          {grossPrice.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Wholesale Tier Notice */}
              {productData.wholesale_price && Number(productData.wholesale_price) > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-3.5 flex items-center gap-2.5 text-start text-xs">
                  <Tag className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <span className="font-bold text-amber-900 dark:text-amber-200 block">
                      عرض سعر الجملة متوفر!
                    </span>
                    <span className="text-amber-800 dark:text-amber-300">
                      عند الشراء بالكرتون أو الجملة يبدأ السعر من{" "}
                      <strong className="font-mono text-amber-900 dark:text-amber-100">
                        {Number(productData.wholesale_price).toFixed(2)} {currencySymbol}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : fetchError ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border-2 border-amber-400 dark:border-amber-600 shadow-xl space-y-4 max-w-md w-full text-center">
              <div className="w-16 h-16 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-800 rounded-full flex items-center justify-center mx-auto">
                <AlertTriangle className="w-9 h-9" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                حدث خطأ أثناء الاستعلام
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {fetchError}
              </p>
              <div className="flex items-center justify-center gap-2">
                {searchedBarcode && (
                  <button
                    type="button"
                    onClick={() => void handleScanOrSearch(searchedBarcode)}
                    className="min-h-11 inline-flex items-center gap-2 px-5 py-2 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    إعادة المحاولة
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetChecker}
                  className="min-h-11 inline-flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : notFound ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border-2 border-rose-400 dark:border-rose-700 shadow-xl space-y-4 max-w-md w-full text-center">
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-800 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle className="w-9 h-9" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                عفواً، الصنف غير مسجل!
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                لم يتم العثور على بيانات للرمز (
                <span dir="ltr" className="font-mono font-bold">
                  {searchedBarcode || "الممسوح"}
                </span>
                ) في النظام.
                <br />
                يمكنك إعادة المسح بالكاميرا أو كتابة باركود آخر في الحقل أعلاه.
              </p>
              <button
                type="button"
                onClick={resetChecker}
                className="min-h-11 inline-flex items-center gap-2 px-5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                مسح التنبيه
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-center py-6">
              <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
                <div className="w-24 h-24 rounded-full bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 border-2 border-[#4ADE80] flex items-center justify-center text-[#0F4C3A] dark:text-[#4ADE80] shadow-md">
                  <Barcode className="w-12 h-12 stroke-1" />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  مرر باركود الصنف أمام القارئ أو الكاميرا
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  استخدم الماسح الضوئي أو زر كاميرا الهاتف أو اكتب الرقم أعلاه للاستعلام الفوري عن السعر
                </p>
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="min-h-12 inline-flex items-center gap-2 px-6 py-3 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white rounded-xl text-sm font-bold shadow-sm transition-colors cursor-pointer sm:hidden"
              >
                <Camera className="w-5 h-5" />
                فتح كاميرا المسح الآن
              </button>
            </div>
          )}
        </div>

        {/* Bottom Status Banner */}
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 mt-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
            <span>مقترن كاشير • شاشة استعلام الأسعار الفوري</span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            MUQTAREN POS Price Checker v2.2
          </span>
        </div>
      </div>

      <CameraBarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleCameraScan}
        showAddProductLink={false}
        initialContinuous={false}
        doneLabel="إغلاق الماسح"
        title="مسح باركود للاستعلام عن السعر"
        subtitle="وجّه الكاميرا نحو باركود المنتج لعرض سعره فوراً"
      />
    </div>
  );
}
