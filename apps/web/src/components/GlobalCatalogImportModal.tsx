"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Barcode,
  BookCheck,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import {
  bulkImportCatalogProducts,
  fetchGlobalCatalogCategories,
  searchGlobalCatalog,
  type BulkImportItemInput,
  type BulkImportResult,
  type GlobalCatalogCategoryCount,
  type GlobalCatalogProduct,
} from "@/lib/global-catalog-api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

interface StagingOverrides {
  selling_price: string;
  purchase_price: string;
  stock_quantity: string;
}

interface GlobalCatalogImportModalProps {
  open: boolean;
  onClose: () => void;
  mode: "select_single" | "bulk_import";
  onSelectSingle?: (product: GlobalCatalogProduct) => void;
  onBulkImported?: (result: BulkImportResult) => void;
}

export default function GlobalCatalogImportModal({
  open,
  onClose,
  mode,
  onSelectSingle,
  onBulkImported,
}: GlobalCatalogImportModalProps) {
  const { symbol } = useStoreCurrency();

  const [query, setQuery] = useState("");
  const [barcodeQuery, setBarcodeQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("الكل");
  const [categories, setCategories] = useState<GlobalCatalogCategoryCount[]>([]);

  const [items, setItems] = useState<GlobalCatalogProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  // Bulk mode selection + per-item overrides
  const [selectedMap, setSelectedMap] = useState<Record<number, GlobalCatalogProduct>>({});
  const [overridesMap, setOverridesMap] = useState<Record<number, StagingOverrides>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkImportResult | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetchGlobalCatalogCategories()
      .then((cats) => {
        if (active) setCategories(cats);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const loadCatalog = useCallback(
    async (targetPage = 1) => {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await searchGlobalCatalog({
          q: query.trim() || undefined,
          barcode: barcodeQuery.trim() || undefined,
          category: selectedCategory !== "الكل" ? selectedCategory : undefined,
          page: targetPage,
          per_page: 20,
        });
        setItems(Array.isArray(res?.data) ? res.data : []);
        setPage(res?.current_page ?? 1);
        setLastPage(res?.last_page ?? 1);
        setTotal(res?.total ?? 0);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "تعذر تحميل الكتالوج المعتمد."
        );
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [query, barcodeQuery, selectedCategory]
  );

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      loadCatalog(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [open, query, barcodeQuery, selectedCategory, loadCatalog]);

  if (!open) return null;

  const handleClose = () => {
    setBulkSummary(null);
    onClose();
  };

  const selectedList = Object.values(selectedMap);

  const toggleSelectItem = (item: GlobalCatalogProduct) => {
    if (item.already_in_store) return;

    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = item;
      }
      return next;
    });

    setOverridesMap((prev) => {
      if (prev[item.id]) return prev;
      return {
        ...prev,
        [item.id]: {
          selling_price:
            item.suggested_retail_price != null
              ? String(item.suggested_retail_price)
              : "0",
          purchase_price: "0",
          stock_quantity: "0",
        },
      };
    });
  };

  const updateOverride = (
    id: number,
    field: keyof StagingOverrides,
    value: string
  ) => {
    setOverridesMap((prev) => ({
      ...prev,
      [id]: {
        selling_price: prev[id]?.selling_price ?? "0",
        purchase_price: prev[id]?.purchase_price ?? "0",
        stock_quantity: prev[id]?.stock_quantity ?? "0",
        [field]: value,
      },
    }));
  };

  const handleRunBulkImport = async () => {
    if (selectedList.length === 0 || isImporting) return;
    setIsImporting(true);
    setErrorMsg("");
    setBulkSummary(null);

    try {
      const payload: BulkImportItemInput[] = selectedList.map((item) => {
        const ov = overridesMap[item.id];
        return {
          catalog_product_id: item.id,
          selling_price: Math.max(0, Number(ov?.selling_price ?? item.suggested_retail_price ?? 0) || 0),
          purchase_price: Math.max(0, Number(ov?.purchase_price ?? 0) || 0),
          stock_quantity: Math.max(0, Number(ov?.stock_quantity ?? 0) || 0),
        };
      });

      const res = await bulkImportCatalogProducts(payload);
      setBulkSummary(res.data);
      setSelectedMap({});
      await loadCatalog(page);
      onBulkImported?.(res.data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "حدث خطأ أثناء الاستيراد الجماعي."
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
    >
      <div className="bg-white rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-l from-[#0F4C3A] to-[#145C46] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <BookCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black">
                  {mode === "select_single"
                    ? "استيراد منتج معتمد وتعبئة النموذج"
                    : "الكتالوج العام الموحّد — استيراد سريع للمتجر"}
                </h3>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-200/30 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  مراجع ومعتمد
                </span>
              </div>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                جميع الأصناف الظاهرة تمت مراجعة بياناتها وصورها ووحداتها من الإدارة — يتم تصفير التكلفة والرصيد تلقائياً لخصوصية متجرك
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="p-4 border-b border-border bg-gray-50/70 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-7 relative">
              <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث باسم المنتج بالعربي أو الإنجليزي أو الماركة..."
                className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-border bg-white text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>

            <div className="md:col-span-5 relative">
              <Barcode className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={barcodeQuery}
                onChange={(e) => setBarcodeQuery(e.target.value)}
                placeholder="امسح أو اكتب الباركود..."
                dir="ltr"
                className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-border bg-white text-xs font-mono font-semibold text-right outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
          </div>

          {/* Categories Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("الكل")}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors ${
                selectedCategory === "الكل"
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-text-muted border-border hover:border-primary/40"
              }`}
            >
              الكل ({formatArNumber(total)})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors ${
                  selectedCategory === cat.name
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-text-muted border-border hover:border-primary/40"
                }`}
              >
                {cat.name} ({formatArNumber(cat.products_count)})
              </button>
            ))}
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {bulkSummary && (
          <div className="mx-4 mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                تم استيراد {formatArNumber(bulkSummary.imported_count)} صنف بنجاح إلى متجرك
                {bulkSummary.skipped_duplicates_count > 0 &&
                  ` • تم تخطي ${formatArNumber(bulkSummary.skipped_duplicates_count)} مكرر`}
                {bulkSummary.errors_count > 0 &&
                  ` • ${formatArNumber(bulkSummary.errors_count)} تعذر استيراده`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="px-3 py-1 bg-emerald-700 text-white rounded-lg font-bold text-[11px] hover:bg-emerald-800"
            >
              عرض الأصناف في المتجر
            </button>
          </div>
        )}

        {/* Results Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-16 text-center text-text-muted">
              <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-2" />
              <p className="text-xs font-bold">جاري البحث في الكتالوج المعتمد...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-text-muted space-y-2">
              <Package className="w-12 h-12 mx-auto text-gray-300" />
              <p className="text-sm font-black text-foreground">
                لا توجد أصناف معتمدة مطابقة لبحثك حالياً
              </p>
              <p className="text-xs">
                جرّب البحث بكلمات أقصر أو امسح الباركود، أو أضف الصنف يدوياً ورشّحه للكتالوج ليراجعه فريق المنصة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.map((item) => {
                const thumbUrl = resolveMediaPreviewUrl(
                  item.primary_thumbnail_url || item.primary_image_url
                );
                const isSelected = Boolean(selectedMap[item.id]);
                const isDuplicate = Boolean(item.already_in_store);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (mode === "bulk_import" && !isDuplicate) {
                        toggleSelectItem(item);
                      }
                    }}
                    className={`rounded-2xl border p-3.5 transition-all flex gap-3.5 ${
                      mode === "bulk_import" && !isDuplicate ? "cursor-pointer" : ""
                    } ${
                      isDuplicate
                        ? "bg-gray-50 border-gray-200 opacity-80"
                        : isSelected
                          ? "bg-emerald-50/70 border-primary ring-2 ring-primary/20"
                          : "bg-white border-border hover:border-primary/50 hover:shadow-xs"
                    }`}
                  >
                    {mode === "bulk_import" && (
                      <div className="pt-1 shrink-0">
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                            isDuplicate
                              ? "bg-gray-200 border-gray-300 text-gray-400"
                              : isSelected
                                ? "bg-primary border-primary text-white"
                                : "bg-white border-gray-300"
                          }`}
                        >
                          {(isSelected || isDuplicate) && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    )}

                    {/* Thumbnail */}
                    <div className="w-16 h-16 rounded-xl bg-gray-100 border border-border overflow-hidden flex items-center justify-center shrink-0">
                      {thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-gray-400" />
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-black text-foreground truncate">
                            {item.name}
                          </h4>
                          {item.name_en && (
                            <p className="text-[11px] text-text-muted truncate" dir="ltr">
                              {item.name_en}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#0A3A2C] shrink-0">
                          <ShieldCheck className="w-3 h-3" />
                          معتمد
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        {item.category_name && (
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-bold flex items-center gap-1">
                            <Tag className="w-3 h-3" />
                            {item.category_name}
                          </span>
                        )}
                        {item.brand && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold">
                            {item.brand}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold flex items-center gap-1">
                          <Layers className="w-3 h-3" />
                          {formatArNumber(item.units_json?.length || 1)} وحدة
                        </span>
                        {item.barcode && (
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-mono font-bold">
                            {item.barcode}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="text-[11px] text-text-muted">
                          {item.suggested_retail_price != null && item.suggested_retail_price > 0 ? (
                            <span>
                              سعر استرشادي:{" "}
                              <strong className="text-foreground">
                                {formatArNumber(item.suggested_retail_price)} {symbol}
                              </strong>
                            </span>
                          ) : (
                            <span>السعر يحدد عندك</span>
                          )}
                        </div>

                        {isDuplicate ? (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-lg">
                            موجود بمتجرك: {item.existing_product?.name}
                          </span>
                        ) : mode === "select_single" ? (
                          <button
                            type="button"
                            onClick={() => onSelectSingle?.(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white text-[11px] font-black hover:bg-primary/90 transition-colors"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>اختيار وتعبئة النموذج</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {lastPage > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => loadCatalog(page - 1)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-bold disabled:opacity-40"
              >
                السابق
              </button>
              <span className="text-xs font-bold text-text-muted">
                صفحة {formatArNumber(page)} من {formatArNumber(lastPage)}
              </span>
              <button
                type="button"
                disabled={page >= lastPage || loading}
                onClick={() => loadCatalog(page + 1)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-bold disabled:opacity-40"
              >
                التالي
              </button>
            </div>
          )}
        </div>

        {/* Bulk Staging Footer */}
        {mode === "bulk_import" && (
          <div className="border-t border-border bg-gray-50 p-4 space-y-3">
            {selectedList.length > 0 && (
              <div className="max-h-44 overflow-y-auto bg-white rounded-2xl border border-border divide-y divide-border">
                {selectedList.map((item) => {
                  const ov = overridesMap[item.id] ?? {
                    selling_price:
                      item.suggested_retail_price != null
                        ? String(item.suggested_retail_price)
                        : "0",
                    purchase_price: "0",
                    stock_quantity: "0",
                  };
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="font-bold text-foreground min-w-[160px] flex-1 truncate">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] text-text-muted">
                          <span>سعر البيع ({symbol}):</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={ov.selling_price}
                            onChange={(e) =>
                              updateOverride(item.id, "selling_price", e.target.value)
                            }
                            className="w-20 px-2 py-1 rounded-lg border border-border font-bold text-foreground text-center"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-text-muted">
                          <span>التكلفة:</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={ov.purchase_price}
                            onChange={(e) =>
                              updateOverride(item.id, "purchase_price", e.target.value)
                            }
                            className="w-20 px-2 py-1 rounded-lg border border-border font-bold text-foreground text-center"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-text-muted">
                          <span>الرصيد:</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={ov.stock_quantity}
                            onChange={(e) =>
                              updateOverride(item.id, "stock_quantity", e.target.value)
                            }
                            className="w-20 px-2 py-1 rounded-lg border border-border font-bold text-foreground text-center"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item)}
                          className="p-1 text-red-500 hover:bg-red-50 rounded-lg"
                          title="إزالة من التحديد"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-text-muted font-bold">
                {selectedList.length > 0 ? (
                  <span className="text-primary">
                    تم تحديد {formatArNumber(selectedList.length)} صنف للاستيراد
                  </span>
                ) : (
                  <span>اختر صنفاً أو أكثر من القائمة لاستيراده إلى متجرك دفعة واحدة</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-xl bg-white border border-border text-xs font-bold text-text-muted hover:bg-gray-100"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  disabled={selectedList.length === 0 || isImporting}
                  onClick={handleRunBulkImport}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-white text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 disabled:opacity-50"
                >
                  {isImporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {isImporting
                      ? "جاري الاستيراد..."
                      : `استيراد المحدد (${formatArNumber(selectedList.length)})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
