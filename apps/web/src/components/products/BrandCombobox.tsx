"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Loader2,
  Plus,
  Search,
  Tag,
  X,
  AlertCircle,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

export interface BrandOption {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string;
  logo_url?: string | null;
  is_active?: boolean;
}

export interface BrandComboboxProps {
  value: number | null;
  brandName?: string;
  onChange: (brandId: number | null, brand: BrandOption | null) => void;
  placeholder?: string;
  className?: string;
}

function getBrandInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

function BrandThumb({ brand, size = "sm" }: { brand: Pick<BrandOption, "name" | "logo_url">; size?: "sm" | "md" }) {
  const [imgError, setImgError] = useState(false);
  const src = useMemo(() => resolveMediaPreviewUrl(brand.logo_url), [brand.logo_url]);
  const dimClass = size === "md" ? "w-8 h-8 text-xs" : "w-6 h-6 text-[10px]";

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={brand.name}
        onError={() => setImgError(true)}
        className={`${dimClass} rounded-md object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 p-0.5`}
      />
    );
  }

  return (
    <span
      className={`${dimClass} rounded-md bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#0F4C3A]/15 dark:border-[#22C55E]/25 inline-flex items-center justify-center font-black shrink-0`}
      aria-hidden="true"
    >
      {getBrandInitials(brand.name)}
    </span>
  );
}

export default function BrandCombobox({
  value,
  brandName,
  onChange,
  placeholder = "اختر العلامة التجارية / الشركة...",
  className = "",
}: BrandComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const quickNameInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  // Quick-add modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickNameEn, setQuickNameEn] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState("");

  const fetchBrands = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await apiFetch<{ status?: string; data?: BrandOption[] }>("/api/brands");
      const list = Array.isArray(res?.data) ? res.data : [];
      setBrands(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "تعذر تحميل العلامات التجارية.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    apiFetch<{ status?: string; data?: BrandOption[] }>("/api/brands")
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setBrands(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "تعذر تحميل العلامات التجارية.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 30);
    const onPointerDown = (e: MouseEvent) => {
      if (quickAddOpen) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !quickAddOpen) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, quickAddOpen]);

  useEffect(() => {
    if (!quickAddOpen) return;
    const timer = window.setTimeout(() => quickNameInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !quickSaving) {
        setQuickAddOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [quickAddOpen, quickSaving]);

  const selectedBrand = useMemo(() => {
    if (value === null) return null;
    return brands.find((b) => b.id === value) ?? null;
  }, [brands, value]);

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter((b) => {
      const nameMatch = b.name.toLowerCase().includes(q);
      const enMatch = (b.name_en || "").toLowerCase().includes(q);
      const slugMatch = (b.slug || "").toLowerCase().includes(q);
      return nameMatch || enMatch || slugMatch;
    });
  }, [brands, search]);

  const handleOpenQuickAdd = () => {
    setQuickError("");
    setQuickName(search.trim());
    setQuickNameEn("");
    setQuickAddOpen(true);
  };

  const handleQuickCreate = async () => {
    const trimmedName = quickName.trim();
    if (!trimmedName) {
      setQuickError("يرجى إدخال اسم الشركة أو العلامة التجارية.");
      return;
    }

    setQuickSaving(true);
    setQuickError("");
    try {
      const res = await apiFetch<{ status?: string; data?: BrandOption }>("/api/brands", {
        method: "POST",
        body: {
          name: trimmedName,
          name_en: quickNameEn.trim() || null,
          is_active: true,
        },
      });
      const created = res?.data;
      if (!created || typeof created.id !== "number") {
        throw new Error("استجابة الخادم غير مكتملة عند إنشاء العلامة التجارية.");
      }

      setBrands((prev) => {
        const exists = prev.some((b) => b.id === created.id);
        return exists ? prev.map((b) => (b.id === created.id ? created : b)) : [created, ...prev];
      });
      onChange(created.id, created);
      setQuickAddOpen(false);
      setOpen(false);
      setSearch("");
    } catch (err) {
      if (err instanceof ApiError) {
        const firstFieldError = err.errors
          ? Object.values(err.errors).flat().find(Boolean)
          : undefined;
        setQuickError(firstFieldError || err.message || "تعذر إضافة العلامة التجارية.");
      } else {
        setQuickError(err instanceof Error ? err.message : "تعذر إضافة العلامة التجارية.");
      }
    } finally {
      setQuickSaving(false);
    }
  };

  const hasSelection = value !== null || Boolean(brandName?.trim());

  return (
    <div ref={containerRef} dir="rtl" className={`relative w-full ${className}`}>
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-start text-xs font-semibold text-[#1F2937] dark:text-slate-100 flex items-center justify-between gap-2 transition-colors hover:border-[#0F4C3A]/50 dark:hover:border-[#22C55E]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {selectedBrand ? (
              <>
                <BrandThumb brand={selectedBrand} />
                <span className="truncate font-bold">{selectedBrand.name}</span>
                {selectedBrand.name_en && (
                  <span dir="ltr" className="truncate text-[11px] font-medium text-[#334155] dark:text-slate-400">
                    {selectedBrand.name_en}
                  </span>
                )}
              </>
            ) : brandName?.trim() ? (
              <>
                <BrandThumb brand={{ name: brandName.trim(), logo_url: null }} />
                <span className="truncate font-bold">{brandName.trim()}</span>
              </>
            ) : (
              <>
                <Tag className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                <span className="truncate text-slate-400 dark:text-slate-500 font-medium">
                  {placeholder}
                </span>
              </>
            )}
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {hasSelection && <span className="w-5" aria-hidden="true" />}
            <ChevronDown
              className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
                open ? "rotate-180 text-[#0F4C3A] dark:text-[#22C55E]" : ""
              }`}
            />
          </span>
        </button>

        {hasSelection && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange(null, null);
            }}
            aria-label="مسح العلامة التجارية"
            title="مسح الاختيار"
            className="absolute end-8 p-1 rounded-md text-slate-400 hover:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]/40"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 start-0 end-0 mt-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute start-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (filteredBrands.length === 1) {
                      const only = filteredBrands[0];
                      onChange(only.id, only);
                      setOpen(false);
                      setSearch("");
                    }
                  }
                }}
                placeholder="ابحث باسم الشركة أو العلامة..."
                className="w-full h-9 ps-8 pe-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="مسح البحث"
                  className="absolute end-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {loading ? (
              <div className="space-y-1.5 p-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-9 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse"
                  />
                ))}
              </div>
            ) : loadError ? (
              <div className="p-3 text-center space-y-2">
                <p className="text-[11px] font-semibold text-[#ef4444] flex items-center justify-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{loadError}</span>
                </p>
                <button
                  type="button"
                  onClick={fetchBrands}
                  className="text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:underline"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : filteredBrands.length === 0 ? (
              <div className="p-3 text-center space-y-1.5">
                <p className="text-xs font-semibold text-[#334155] dark:text-slate-400">
                  {search.trim()
                    ? `لا توجد علامة تجارية مطابقة لـ "${search.trim()}"`
                    : "لا توجد علامات تجارية مضافة بعد"}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  أضف شركتك الأولى الآن مثل: تايجر أو بيج شيبس
                </p>
              </div>
            ) : (
              filteredBrands.map((brand) => {
                const isSelected = value === brand.id;
                const isInactive = brand.is_active === false;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(brand.id, brand);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={`w-full px-2.5 py-2 rounded-md text-start flex items-center justify-between gap-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40 ${
                      isSelected
                        ? "bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] font-bold"
                        : "text-[#1F2937] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <BrandThumb brand={brand} />
                      <span className="truncate">{brand.name}</span>
                      {brand.name_en && (
                        <span
                          dir="ltr"
                          className="truncate text-[11px] text-[#334155] dark:text-slate-400 font-medium"
                        >
                          {brand.name_en}
                        </span>
                      )}
                      {isInactive && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold shrink-0">
                          غير نشط
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="p-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
            <button
              type="button"
              onClick={handleOpenQuickAdd}
              className="w-full h-10 px-3 rounded-md text-xs font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:bg-[#0F4C3A]/10 dark:hover:bg-[#22C55E]/15 flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
            >
              <Plus className="w-4 h-4" />
              <span>+ إضافة شركة سريعة</span>
            </button>
          </div>
        </div>
      )}

      {quickAddOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          onClick={(e) => {
            e.stopPropagation();
            if (!quickSaving) setQuickAddOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-brand-title"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="quick-brand-title" className="text-sm font-black text-[#1F2937] dark:text-slate-100">
                    إضافة شركة / علامة تجارية سريعة
                  </h3>
                  <p className="text-[11px] text-[#334155] dark:text-slate-400">
                    تُحفظ وتُختار مباشرة دون فقدان بيانات الصنف الحالي
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={quickSaving}
                onClick={() => setQuickAddOpen(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {quickError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-xs font-bold text-[#ef4444] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{quickError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                  اسم الشركة / العلامة (عربي) *
                </label>
                <input
                  ref={quickNameInputRef}
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickCreate();
                    }
                  }}
                  placeholder="مثال: تايجر"
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                  الاسم بالإنجليزية (اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={quickNameEn}
                  onChange={(e) => setQuickNameEn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickCreate();
                    }
                  }}
                  placeholder="e.g. Tiger"
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={quickSaving}
                onClick={() => setQuickAddOpen(false)}
                className="h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={quickSaving}
                onClick={() => void handleQuickCreate()}
                className="h-11 px-5 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-black flex items-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/60"
              >
                {quickSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{quickSaving ? "جاري الإضافة..." : "حفظ واختيار"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
