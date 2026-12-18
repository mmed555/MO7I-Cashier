"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { authFetch, getStoredUser } from "@/lib/api";
import { resolveStoreNameFromSettings } from "@/lib/round7-helpers";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { buildCompactMatrix } from "@/lib/barcode-svg";
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  Copy,
  Filter,
  MessageCircle,
  Package,
  Printer,
  Search,
  Send,
  Square,
  Store,
} from "lucide-react";

interface CatalogUnit {
  id: string;
  name: string;
  factor: number;
  barcode: string;
  retailPrice: number;
  semiWholesalePrice: number;
  wholesalePrice: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
}

interface CatalogProduct {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  stock: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  units: CatalogUnit[];
}

type PriceTier = "all_units" | "retail" | "semi_wholesale" | "wholesale";

function mapCatalogProduct(raw: Record<string, unknown>): CatalogProduct {
  const id = Number(raw.id ?? 0);
  const price = Number(raw.sale_price ?? raw.selling_price ?? raw.price ?? 0);
  const rawUnits = Array.isArray(raw.units) ? (raw.units as Array<Record<string, unknown>>) : [];
  const productThumb =
    typeof raw.thumbnail_url === "string"
      ? raw.thumbnail_url
      : typeof raw.image_url === "string"
      ? raw.image_url
      : typeof raw.image === "string"
      ? raw.image
      : null;

  const units: CatalogUnit[] =
    rawUnits.length > 0
      ? rawUnits.map((u, idx) => ({
          id: String(u.id ?? idx + 1),
          name: String(u.name ?? raw.unit ?? "قطعة"),
          factor: Math.max(0.0001, Number(u.factor ?? 1) || 1),
          barcode: String(u.barcode ?? (idx === 0 ? raw.barcode ?? "" : "")),
          retailPrice: Number(u.selling_price ?? u.price ?? price),
          semiWholesalePrice: Number(u.half_wholesale_price ?? u.selling_price ?? price),
          wholesalePrice: Number(u.wholesale_price ?? u.selling_price ?? price),
          imageUrl: typeof u.image_url === "string" ? u.image_url : typeof u.image === "string" ? u.image : null,
          thumbnailUrl: typeof u.thumbnail_url === "string" ? u.thumbnail_url : null,
        }))
      : [
          {
            id: "base",
            name: String(raw.unit ?? "قطعة"),
            factor: 1,
            barcode: String(raw.barcode ?? ""),
            retailPrice: price,
            semiWholesalePrice: Number(raw.half_wholesale_price ?? raw.semi_wholesale_price ?? price),
            wholesalePrice: Number(raw.wholesale_price ?? price),
            imageUrl: productThumb,
            thumbnailUrl: productThumb,
          },
        ];

  return {
    id,
    name: String(raw.name ?? ""),
    sku: String(raw.sku ?? `PRD-${String(id).padStart(4, "0")}`),
    barcode: String(raw.barcode ?? ""),
    category: String(raw.category ?? "عام"),
    stock: Number(raw.stock ?? raw.stock_quantity ?? 0),
    imageUrl: typeof raw.image_url === "string" ? raw.image_url : productThumb,
    thumbnailUrl: productThumb,
    units,
  };
}

export default function ProductCatalogExportPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storeName, setStoreName] = useState(
    () => ((getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? "متجر مُقترِن")
  );
  const [storePhone, setStorePhone] = useState("");
  const [storeLogo, setStoreLogo] = useState<string | null>(null);
  const [storefrontUrl, setStorefrontUrl] = useState("https://cashier.muqtaren.com");

  const [catalogTitle, setCatalogTitle] = useState("كتالوج الأسعار والوحدات المعتمد");
  const [catalogNote, setCatalogNote] = useState("الأسعار قابلة للتحديث — للطلب والاستفسار تواصل معنا عبر الواتساب.");
  const [priceTier, setPriceTier] = useState<PriceTier>("all_units");
  const [columnsPerRow, setColumnsPerRow] = useState<2 | 3>(2);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [isSendingWhatsapp, setIsSendingWhatsapp] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const [prodRes, settingsRes] = await Promise.all([
        authFetch("/api/products?per_page=500"),
        authFetch("/api/store/settings"),
      ]);
      if (typeof window !== "undefined") {
        setStorefrontUrl(window.location.origin);
      }
      const settingsJson = await settingsRes.json().catch(() => null);
      const cachedTenantName =
        (getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? "متجر مُقترِن";
      const resolvedName = resolveStoreNameFromSettings(settingsJson, cachedTenantName);
      if (resolvedName) setStoreName(resolvedName);
      const sData = (settingsJson?.data ?? {}) as Record<string, unknown>;
      if (typeof sData.phone === "string") setStorePhone(sData.phone);
      if (typeof sData.logo_url === "string") setStoreLogo(sData.logo_url);

      const prodJson = await prodRes.json().catch(() => null);
      const rows = (prodJson?.data?.data ?? prodJson?.data ?? []) as Array<Record<string, unknown>>;
      const mapped = rows.map(mapCatalogProduct);
      setProducts(mapped);
      setSelectedIds(mapped.slice(0, 24).map((p) => p.id));
    } catch {
      setBanner({ type: "error", text: "تعذر تحميل بيانات الكتالوج من الخادم." });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCatalog();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.units.some((u) => u.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, categoryFilter, inStockOnly]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds]
  );

  const toggleProduct = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredProducts.map((p) => p.id));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const buildWhatsAppMessage = () => {
    const itemsToShare = selectedProducts.length > 0 ? selectedProducts : filteredProducts.slice(0, 15);
    const tierLabel =
      priceTier === "wholesale"
        ? "أسعار الجملة"
        : priceTier === "semi_wholesale"
        ? "أسعار نصف الجملة"
        : priceTier === "retail"
        ? "أسعار القطاعي"
        : "كافة أسعار الوحدات";

    const lines: string[] = [
      `📋 *${catalogTitle}* — *${storeName}*`,
      `🏷️ الفئة: ${tierLabel} (${formatArNumber(itemsToShare.length)} صنف)`,
      "",
    ];

    itemsToShare.forEach((p, idx) => {
      lines.push(`*${idx + 1}. ${p.name}* (${p.sku})`);
      p.units.forEach((u) => {
        const factorText = u.factor > 1 ? ` ×${formatArNumber(u.factor)}` : "";
        if (priceTier === "wholesale") {
          lines.push(`   • ${u.name}${factorText}: ${formatArNumber(u.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`);
        } else if (priceTier === "semi_wholesale") {
          lines.push(`   • ${u.name}${factorText}: ${formatArNumber(u.semiWholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`);
        } else if (priceTier === "retail") {
          lines.push(`   • ${u.name}${factorText}: ${formatArNumber(u.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`);
        } else {
          lines.push(
            `   • ${u.name}${factorText}: قطاعي ${formatArNumber(u.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} | جملة ${formatArNumber(u.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`
          );
        }
      });
    });

    lines.push("", `🛒 تصفح المتجر: ${storefrontUrl}`, catalogNote);
    return lines.join("\n");
  };

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppMessage());
      setBanner({ type: "success", text: "تم نسخ نص الكتالوج المنسق للحافظة بنجاح." });
    } catch {
      setBanner({ type: "error", text: "تعذر النسخ التلقائي — يمكنك استخدام زر واتساب مباشر." });
    }
  };

  const handleOpenWhatsAppWeb = () => {
    const cleanPhone = whatsappPhone.replace(/\D/g, "");
    const text = encodeURIComponent(buildWhatsAppMessage());
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSendDirectViaApi = async () => {
    const cleanPhone = whatsappPhone.trim();
    if (!cleanPhone) {
      setBanner({ type: "error", text: "يرجى إدخال رقم هاتف التاجر/العميل للإرسال المباشر." });
      return;
    }
    setIsSendingWhatsapp(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          message: buildWhatsAppMessage(),
          message_type: "catalog",
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setBanner({ type: "success", text: `تم تسجيل وإرسال الكتالوج عبر بوابة واتساب إلى ${cleanPhone}.` });
      } else {
        setBanner({ type: "error", text: json?.message || "تعذر الإرسال عبر بوابة واتساب." });
      }
    } catch {
      setBanner({ type: "error", text: "حدث خطأ أثناء الاتصال بخدمة واتساب." });
    } finally {
      setIsSendingWhatsapp(false);
    }
  };

  const qrMatrix = useMemo(() => buildCompactMatrix(storefrontUrl), [storefrontUrl]);
  const logoPreview = resolveMediaPreviewUrl(storeLogo);
  const printableProducts = selectedProducts.length > 0 ? selectedProducts : filteredProducts;

  return (
    <div className="space-y-6">
      {/* Screen-only Header & Controls */}
      <div className="print:hidden space-y-5">
        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between ${
              banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="hover:underline">
              إغلاق
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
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
                  منشئ كتالوج PDF ومشاركة التجار عبر واتساب
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#ECFDF5] text-primary border border-[#BBF7D0]">
                  كتالوج الوحدات والأسعار
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                إصدار كتيّب أسعار بصور الوحدات (قطاعي / نصف جملة / جملة) مع التصدير PDF والمشاركة الفورية للعملاء
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-foreground px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
            >
              <Copy className="w-4 h-4" />
              <span>نسخ نص واتساب</span>
            </button>
            <button
              type="button"
              onClick={handleOpenWhatsAppWeb}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>فتح في واتساب</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>{`طباعة / تصدير PDF (${formatArNumber(printableProducts.length)} صنف)`}</span>
            </button>
          </div>
        </div>

        {/* Settings & Filters Panel */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-3">
            <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-primary" /> تخصيص ترويسة الكتالوج
            </label>
            <input
              type="text"
              value={catalogTitle}
              onChange={(e) => setCatalogTitle(e.target.value)}
              placeholder="عنوان الكتالوج"
              className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-bold"
            />
            <input
              type="text"
              value={catalogNote}
              onChange={(e) => setCatalogNote(e.target.value)}
              placeholder="ملاحظة أسفل الكتالوج"
              className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="lg:col-span-4 space-y-3">
            <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-primary" /> فئة الأسعار وتنسيق الصفحة
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={priceTier}
                onChange={(e) => setPriceTier(e.target.value as PriceTier)}
                className="bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-bold"
              >
                <option value="all_units">جدول وحدات شامل</option>
                <option value="retail">أسعار القطاعي فقط</option>
                <option value="semi_wholesale">أسعار نصف الجملة</option>
                <option value="wholesale">أسعار الجملة للتجار</option>
              </select>
              <select
                value={columnsPerRow}
                onChange={(e) => setColumnsPerRow(Number(e.target.value) as 2 | 3)}
                className="bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-bold"
              >
                <option value={2}>عمودان في الصفحة A4</option>
                <option value={3}>3 أعمدة في الصفحة A4</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث عن صنف..."
                  className="w-full bg-gray-50 border border-border rounded-xl pr-8 pl-2 py-2 text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <option value="all">كل الأقسام</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-emerald-600" /> إرسال مباشر عبر بوابة واتساب
            </label>
            <div className="flex gap-2">
              <input
                type="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="رقم التاجر (مثال: 966501234567)"
                className="flex-1 bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={isSendingWhatsapp}
                onClick={handleSendDirectViaApi}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingWhatsapp ? "جاري الإرسال..." : "إرسال"}</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
                <span>المتوفر بالمخزون فقط</span>
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={selectAllFiltered} className="text-primary font-bold hover:underline">
                  تحديد الكل ({formatArNumber(filteredProducts.length)})
                </button>
                <button type="button" onClick={clearSelection} className="text-text-muted hover:underline">
                  مسح التحديد
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Printable A4 RTL Catalog Sheet */}
      <div className="bg-white rounded-3xl border border-border shadow-sm p-6 print:border-0 print:shadow-none print:p-0 space-y-6">
        {/* Catalog Masthead */}
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#0F4C3A] pb-4">
          <div className="flex items-center gap-3">
            {logoPreview ? (
              <img
                src={logoPreview}
                alt={storeName}
                className="w-14 h-14 rounded-2xl object-cover border border-border"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-center text-[#0F4C3A]">
                <Store className="w-7 h-7" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-black text-[#0F4C3A]">{storeName}</h1>
              <p className="text-sm font-bold text-foreground">{catalogTitle}</p>
              <p className="text-[11px] text-text-muted">
                {storePhone ? `هاتف: ${storePhone} • ` : ""}
                {`عدد الأصناف: ${formatArNumber(printableProducts.length)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-left">
              <span className="text-[10px] text-text-muted block">امسح للطلب عبر المتجر</span>
              <span className="text-[10px] font-mono text-primary font-bold block max-w-[160px] truncate">
                {storefrontUrl}
              </span>
            </div>
            <svg
              className="w-16 h-16 border border-border rounded-lg p-1 bg-white"
              viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
              shapeRendering="crispEdges"
            >
              <rect width={qrMatrix.length} height={qrMatrix.length} fill="#ffffff" />
              {qrMatrix.map((row, r) =>
                row.map((filled, c) =>
                  filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F4C3A" /> : null
                )
              )}
            </svg>
          </div>
        </div>

        {/* Product Grid */}
        {isLoading ? (
          <div className="py-16 text-center text-xs font-bold text-text-muted">
            جاري تحميل أصناف ووحدات الكتالوج...
          </div>
        ) : printableProducts.length === 0 ? (
          <div className="py-16 text-center text-xs font-bold text-text-muted">
            لا توجد أصناف مطابقة للعرض حاليًا.
          </div>
        ) : (
          <div
            className={`grid gap-4 ${
              columnsPerRow === 3
                ? "grid-cols-1 md:grid-cols-3 print:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2 print:grid-cols-2"
            }`}
          >
            {printableProducts.map((product) => {
              const isSelected = selectedIds.includes(product.id);
              const heroImg = resolveMediaPreviewUrl(product.thumbnailUrl ?? product.imageUrl);
              return (
                <div
                  key={product.id}
                  className={`border rounded-2xl p-4 break-inside-avoid transition-all ${
                    isSelected
                      ? "border-primary/60 bg-white"
                      : "border-border bg-gray-50/50 opacity-75 print:opacity-100"
                  }`}
                >
                  <div className="flex items-start gap-3 pb-3 border-b border-border/70">
                    {heroImg ? (
                      <img
                        src={heroImg}
                        alt={product.name}
                        className="w-16 h-16 rounded-xl object-cover border border-border shrink-0 bg-white"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-gray-100 border border-border flex items-center justify-center text-gray-400 shrink-0">
                        <Package className="w-6 h-6" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-black text-foreground leading-snug">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => toggleProduct(product.id)}
                          className="print:hidden text-primary shrink-0"
                          title="تضمين/استبعاد من الكتالوج"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-text-muted" />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-text-muted mt-1 flex-wrap">
                        <span className="font-mono">{product.sku}</span>
                        <span>•</span>
                        <span>{product.category}</span>
                        {product.stock > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                            متوفر ({formatArNumber(product.stock)})
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-bold">
                            نفذ المخزون
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Unit Image & Pricing Table */}
                  <div className="mt-3 space-y-2">
                    {product.units.map((u) => {
                      const unitThumb = resolveMediaPreviewUrl(u.thumbnailUrl ?? u.imageUrl);
                      return (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 bg-gray-50 rounded-xl px-2.5 py-2 border border-border/60 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {unitThumb ? (
                              <img
                                src={unitThumb}
                                alt={u.name}
                                className="w-7 h-7 rounded-lg object-cover border border-border shrink-0"
                              />
                            ) : null}
                            <div className="min-w-0">
                              <span className="font-bold text-foreground block truncate">
                                {u.name}
                                {u.factor > 1 ? ` (×${formatArNumber(u.factor)})` : ""}
                              </span>
                              {u.barcode && (
                                <span className="text-[10px] font-mono text-text-muted block truncate">
                                  {u.barcode}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-left shrink-0">
                            {priceTier === "retail" && (
                              <span className="font-black text-[#0F4C3A]">
                                {`${formatArNumber(u.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                              </span>
                            )}
                            {priceTier === "semi_wholesale" && (
                              <span className="font-black text-blue-700">
                                {`${formatArNumber(u.semiWholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                              </span>
                            )}
                            {priceTier === "wholesale" && (
                              <span className="font-black text-purple-700">
                                {`${formatArNumber(u.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                              </span>
                            )}
                            {priceTier === "all_units" && (
                              <div className="flex flex-col items-end text-[11px] leading-tight">
                                <span className="font-black text-[#0F4C3A]">
                                  {`قطاعي: ${formatArNumber(u.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                                </span>
                                <span className="font-bold text-purple-700">
                                  {`جملة: ${formatArNumber(u.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-border pt-3 text-center text-[11px] text-text-muted font-medium">
          {catalogNote}
        </div>
      </div>
    </div>
  );
}
