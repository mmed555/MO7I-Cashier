"use client";

import React, { useState, useEffect, useRef } from "react";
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
  Clock,
  ArrowRight,
  Package,
  ShoppingBag,
  RefreshCw,
  Layers,
  X
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { useStoreCurrency } from "@/lib/store-currency";

export default function PriceCheckerPage() {
  const { symbol: currencySymbol, vatRate, vatMode, calcTax } = useStoreCurrency();
  const [barcodeInput, setBarcodeInput] = useState("");
  const [productData, setProductData] = useState<any | null>(null);
  const [quickSamples, setQuickSamples] = useState<Array<{ name: string; barcode: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [searchedBarcode, setSearchedBarcode] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Load real tenant products with barcodes as quick test chips
  useEffect(() => {
    let active = true;
    authFetch("/api/products?per_page=8")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const rows = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [];
        const samples = rows
          .filter((p: any) => p?.barcode || p?.sku)
          .slice(0, 5)
          .map((p: any) => ({
            name: String(p.name || p.name_ar || "صنف"),
            barcode: String(p.barcode || p.sku),
          }));
        setQuickSamples(samples);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isTouchDevice = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches;

  // Keep input focused at all times for hardware barcode scanner or instant typing (desktop/kiosk only)
  useEffect(() => {
    if (isTouchDevice()) return;
    const focusInput = () => {
      // Don't steal focus if user is selecting text or inside another active element
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus();
      }
    };
    focusInput();
    const interval = setInterval(focusInput, 2500);
    return () => clearInterval(interval);
  }, []);

  // Handle countdown auto-reset to idle screen
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setProductData(null);
      setNotFound(false);
      setSearchedBarcode("");
      setBarcodeInput("");
      setCountdown(null);
      if (inputRef.current && !isTouchDevice()) inputRef.current.focus();
      return;
    }
    timerRef.current = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown]);

  const handleScanOrSearch = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;

    setSearchedBarcode(trimmed);
    setIsLoading(true);
    setNotFound(false);

    try {
      let res = await authFetch(`/api/sales/price-check/${encodeURIComponent(trimmed)}`);
      if (!res.ok) {
        res = await authFetch(`/api/sales/price-check?barcode=${encodeURIComponent(trimmed)}`);
      }
      const data = await res.json().catch(() => null);

      if (res.ok && data?.status === "success" && data.data) {
        setProductData(data.data);
        setNotFound(false);
        setCountdown(15);
      } else {
        setProductData(null);
        setNotFound(true);
        setCountdown(8);
      }
    } catch {
      setProductData(null);
      setNotFound(true);
      setCountdown(8);
    } finally {
      setIsLoading(false);
      setBarcodeInput("");
      setTimeout(() => {
        if (inputRef.current && !isTouchDevice()) inputRef.current.focus();
      }, 50);
    }
  };

  const resetChecker = () => {
    setProductData(null);
    setNotFound(false);
    setSearchedBarcode("");
    setBarcodeInput("");
    setCountdown(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (inputRef.current && !isTouchDevice()) inputRef.current.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleScanOrSearch(barcodeInput);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Controls & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-[#ECFDF5] border border-[#DCFCE7] rounded-xl flex items-center justify-center text-primary">
            <Scan className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">جهاز فحص واستعلام الأسعار (Price Checker)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              شاشة تفاعلية تتيح مسح الباركود لمعرفة السعر الفوري المحدث والعروض الترويجية
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {countdown !== null && (
            <div className="flex items-center gap-2 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1.5 rounded-xl text-xs font-mono font-bold animate-pulse">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>إعادة الضبط بعد {countdown} ث</span>
            </div>
          )}

          {(productData || notFound) && (
            <button
              type="button"
              onClick={resetChecker}
              className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold"
              title="إعادة ضبط الشاشة فوراً"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">مسح الشاشة</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold"
            title="وضع الشاشة الكاملة للكشك"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden sm:inline">شاشة كاملة</span>
          </button>
        </div>
      </div>

      {/* Main Kiosk Container */}
      <div className="min-h-[640px] bg-gradient-to-b from-white via-slate-50/50 to-[#ECFDF5]/20 rounded-3xl border border-border shadow-xs p-5 sm:p-7 flex flex-col justify-between relative overflow-hidden">
        {/* Top Status & Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-border font-medium text-slate-600 shadow-2xs">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-ping shrink-0" />
            <span className="text-[#0A3A2C] font-bold">القارئ الآلي متصل ومستعد للمسح المباشر</span>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-border font-medium text-slate-600 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              {`الأسعار ${vatMode === "inclusive" ? "شاملة" : "غير شاملة"} ضريبة القيمة المضافة ${vatRate}%`}
            </span>
          </div>
        </div>

        {/* PERSISTENT SEARCH & SCAN BAR (ALWAYS VISIBLE & ACTIVE) */}
        <div className="pt-5 pb-3 max-w-2xl mx-auto w-full">
          <div className="bg-white p-2 rounded-2xl border-2 border-[#22C55E]/80 shadow-md transition-all focus-within:ring-4 focus-within:ring-[#22C55E]/20 focus-within:border-primary">
            <div className="flex items-center gap-2">
              <div className="p-2 text-primary bg-[#ECFDF5] rounded-xl shrink-0">
                <Barcode className="w-6 h-6" />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="امسح الباركود بالقارئ الآلي أو اكتبه هنا واضغط Enter..."
                className="flex-1 min-w-0 bg-transparent px-2 py-2 text-base font-mono text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-hidden"
              />
              {barcodeInput && (
                <button
                  type="button"
                  onClick={() => setBarcodeInput("")}
                  aria-label="مسح"
                  className="size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleScanOrSearch(barcodeInput)}
                disabled={isLoading || !barcodeInput.trim()}
                className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-40 text-white px-4 sm:px-5 py-2.5 min-h-11 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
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

          {/* Quick sample chips for one-click testing from tenant catalog */}
          {quickSamples.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs">
              <span className="text-[11px] text-slate-400 font-medium">أصناف سريعة للتجربة:</span>
              {quickSamples.map((sample) => (
                <button
                  key={sample.barcode}
                  type="button"
                  onClick={() => handleScanOrSearch(sample.barcode)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-[#ECFDF5] border border-slate-200 hover:border-[#4ADE80] rounded-lg text-[11px] text-slate-700 hover:text-[#0A3A2C] transition-all shadow-2xs cursor-pointer"
                >
                  <span>{sample.name}</span>
                  <span className="text-[10px] text-slate-400 font-mono">({sample.barcode})</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* DYNAMIC RESULT AREA */}
        <div className="my-auto py-4 flex flex-col items-center justify-center max-w-2xl mx-auto w-full">
          {/* State 1: Product Found */}
          {productData ? (
            <div className="w-full bg-white rounded-3xl p-4 sm:p-8 border-2 border-[#22C55E] shadow-xl space-y-5 animate-in zoom-in-95 duration-200 text-right">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[#0A3A2C] text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  تم التحقق من الصنف بنجاح
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-slate-400">
                    يمكنك مسح باركود صنف آخر في أي لحظة
                  </span>
                  <button
                    type="button"
                    onClick={resetChecker}
                    className="text-xs text-rose-500 hover:text-rose-700 font-medium flex items-center gap-1 cursor-pointer py-1 px-2 rounded-lg hover:bg-rose-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    إغلاق
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {(() => {
                  const previewImg = resolveMediaPreviewUrl(productData.image_url);
                  return previewImg ? (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0 shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewImg}
                        alt={productData.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-300 shrink-0">
                      <Package className="w-9 h-9" />
                    </div>
                  );
                })()}
                <div className="flex-1 min-w-0">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-800 leading-tight">
                    {productData.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-2.5 text-slate-500 text-xs font-medium">
                    <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-lg">
                      القسم: {typeof productData.category === "object" ? productData.category?.name : (productData.category || "عام")}
                    </span>
                    <span className="font-mono bg-slate-100 text-slate-700 px-3 py-1 rounded-lg">
                      الباركود: {productData.barcode}
                    </span>
                    <span className="bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0] px-3 py-1 rounded-lg font-bold">
                      الوحدة: {productData.unit || "قطعة"}
                      {Number(productData.conversion_factor || 1) > 1
                        ? ` (${productData.conversion_factor} وحدة أساسية)`
                        : ""}
                    </span>
                    {productData.stock !== undefined && (
                      <span className="bg-[#ECFDF5] text-[#0A3A2C] px-3 py-1 rounded-lg font-medium">
                        المتوفر:{" "}
                        {Number(
                          ((Number(productData.stock) || 0) / Math.max(0.0001, Number(productData.conversion_factor || 1))).toFixed(2)
                        )}{" "}
                        {productData.unit || "قطعة"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-unit tiers strip if more than 1 unit */}
              {Array.isArray(productData.units) && productData.units.length > 1 && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Layers className="w-4 h-4 text-primary" />
                    <span>الأسعار والوحدات المتوفرة لهذا الصنف</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {productData.units.map((u: any) => {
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
                              handleScanOrSearch(u.barcode);
                            } else {
                              setProductData((prev: any) =>
                                prev
                                  ? {
                                      ...prev,
                                      unit: u.name,
                                      product_unit_id: u.id,
                                      conversion_factor: u.factor ?? 1,
                                      sale_price: u.selling_price,
                                      price: u.selling_price,
                                      wholesale_price: u.wholesale_price ?? prev.wholesale_price,
                                      image_url: u.image_url ?? prev.image_url,
                                      barcode: u.barcode ?? prev.barcode,
                                    }
                                  : prev
                              );
                              setCountdown(15);
                            }
                          }}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border text-right transition-all cursor-pointer ${
                            isMatched
                              ? "bg-[#ECFDF5] border-[#22C55E] ring-1 ring-[#22C55E]"
                              : "bg-white border-slate-200 hover:border-[#4ADE80]"
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                            {uImg ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={uImg} alt={u.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-800 truncate">{u.name}</div>
                            <div className="text-[11px] font-black text-[#0A3A2C] font-mono">
                              {Number(u.selling_price || 0).toFixed(2)} {currencySymbol}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Special Offer Alert if active */}
              {productData.has_offer && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-right text-xs">
                  <div className="flex items-center gap-2.5">
                    <Tag className="w-5 h-5 text-rose-600 shrink-0" />
                    <div>
                      <span className="font-bold text-rose-900 block text-sm">عرض خاص وتخفيض فوري!</span>
                      <span className="text-rose-700">
                        {productData.offer_text || "هذا الصنف خاضع لعرض ترويجي لفترة محدودة"}
                      </span>
                    </div>
                  </div>
                  {productData.old_price && (
                    <div className="text-left font-mono">
                      <span className="text-xs text-slate-400 line-through block">
                        {Number(productData.old_price).toFixed(2)} {currencySymbol}
                      </span>
                      <span className="text-xs font-bold text-rose-600">سعر ترويجي</span>
                    </div>
                  )}
                </div>
              )}

              {/* Price Banner */}
              {(() => {
                const price = Number(productData.sale_price ?? productData.price) || 0;
                const breakdown = calcTax(price);
                return (
              <div className="bg-gradient-to-r from-[#ECFDF5] via-[#DCFCE7]/50 to-emerald-50 rounded-2xl p-4 sm:p-6 border border-[#BBF7D0] flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 text-right">
                <div>
                  <span className="text-xs font-bold text-[#0F4C3A] block mb-1">
                    {vatMode === "inclusive" ? "السعر النهائي شامل الضريبة" : "السعر قبل الضريبة (يُضاف عليها)"}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-5xl font-black text-[#0A3A2C] font-mono tracking-tight">
                      {(vatMode === "inclusive" ? breakdown.gross : breakdown.net).toFixed(2)}
                    </span>
                    <span className="text-base font-bold text-[#052E1C]">{currencySymbol}</span>
                  </div>
                </div>

                {/* VAT Breakdown */}
                <div className="bg-white p-3.5 rounded-xl border border-[#BBF7D0] text-xs space-y-1 min-w-44 shadow-2xs">
                  <div className="flex justify-between text-slate-500">
                    <span>قبل الضريبة:</span>
                    <span className="font-bold text-slate-800">
                      {breakdown.net.toFixed(2)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>ضريبة القيمة المضافة ({vatRate}%):</span>
                    <span className="font-bold text-slate-800">
                      {breakdown.tax.toFixed(2)} {currencySymbol}
                    </span>
                  </div>
                  {vatMode === "exclusive" && (
                    <div className="flex justify-between text-slate-700 font-bold pt-1 border-t border-slate-100">
                      <span>الإجمالي شامل الضريبة:</span>
                      <span>{breakdown.gross.toFixed(2)} {currencySymbol}</span>
                    </div>
                  )}
                </div>
              </div>
                );
              })()}

              {/* Wholesale Tier Notice if exists */}
              {productData.wholesale_price && Number(productData.wholesale_price) > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between text-right text-xs">
                  <div className="flex items-center gap-2.5">
                    <Tag className="w-5 h-5 text-amber-600 shrink-0" />
                    <div>
                      <span className="font-bold text-amber-900 block">عرض سعر الجملة متوفر!</span>
                      <span className="text-amber-700">
                        عند الشراء بالكرتون أو الجملة يبدأ السعر من{" "}
                        <strong className="font-mono text-amber-900">{Number(productData.wholesale_price).toFixed(2)} {currencySymbol}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : notFound ? (
            /* State 2: Not Found */
            <div className="bg-white rounded-3xl p-8 border-2 border-rose-400 shadow-xl space-y-4 max-w-md w-full animate-in zoom-in-95 duration-200 text-center">
              <div className="w-16 h-16 bg-rose-50 text-rose-600 border border-rose-100 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle className="w-9 h-9" />
              </div>
              <h2 className="text-xl font-bold text-slate-800">عفواً، الصنف غير مسجل!</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                لم يتم العثور على بيانات للرمز ({searchedBarcode || "الممسوح"}) في النظام.
                <br />
                يمكنك كتابة باركود آخر في الحقل أعلاه أو استخدام قارئ الباركود مباشرة.
              </p>
              <button
                type="button"
                onClick={resetChecker}
                className="inline-flex items-center gap-2 px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                مسح التنبيه
              </button>
            </div>
          ) : (
            /* State 3: Idle / Prompt to Scan */
            <div className="space-y-4 text-center py-6">
              {/* Pulsing Visual Scanner Target */}
              <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-[#DCFCE7] animate-ping opacity-60" />
                <div className="w-24 h-24 rounded-full bg-[#ECFDF5] border-2 border-[#4ADE80] flex items-center justify-center text-primary shadow-md">
                  <Barcode className="w-12 h-12 stroke-1 animate-pulse" />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-800">
                  مرر باركود الصنف أمام القارئ الآن
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  ضع ملصق باركود المنتج أمام الماسح الضوئي أو اكتب الرقم أعلاه للاستعلام الفوري
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Status Banner */}
        <div className="bg-white p-3 rounded-2xl border border-border flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 mt-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-primary" />
            <span>مقترن كاشير • شاشة استعلام الأسعار الفوري</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-400 font-mono">MUQTARIN POS Price Checker v2.1</span>
          </div>
        </div>
      </div>
    </div>
  );
}
