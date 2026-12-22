"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Eye,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  Search,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  UploadedGalleryImage,
  uploadProductImageFile,
} from "@/lib/image-compression";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

interface ImageSearchCandidate {
  url: string;
  thumbnail_url: string;
  title: string;
  width: number | null;
  height: number | null;
  is_low_res: boolean;
  source: "shared_library" | "open_food_facts" | "serper" | string;
  source_label_ar: string;
  source_domain: string;
}

interface ImageSearchQuota {
  key_source: "tenant" | "platform" | "none";
  tenant_configured: boolean;
  platform_configured: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  limit_reached: boolean;
}

interface ImageSearchResponse {
  status: string;
  data: {
    query: string;
    packshot: boolean;
    results: ImageSearchCandidate[];
    sources_used: string[];
    web_search_skipped_reason: string | null;
    quota: ImageSearchQuota;
  };
}

interface ProductImageGalleryUploaderProps {
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  images: UploadedGalleryImage[];
  onChange: (images: UploadedGalleryImage[]) => void;
  maxImages?: number;
  compact?: boolean;
  folder?: "products" | "categories" | "logos" | "general";
  defaultSearchQuery?: string;
  searchBarcode?: string;
  unitName?: string;
  enableNameSearch?: boolean;
}

function normalizeOrders(list: UploadedGalleryImage[]): UploadedGalleryImage[] {
  const hasPrimary = list.some((item) => item.is_primary);
  return list.map((item, idx) => ({
    ...item,
    is_primary: hasPrimary ? Boolean(item.is_primary) : idx === 0,
    sort_order: idx,
  }));
}

export default function ProductImageGalleryUploader({
  title = "صور المنتج",
  subtitle = "اسحب الصور هنا أو اضغط للرفع، أو الصق مباشرة بـ Ctrl+V (يتم الضغط تلقائياً)",
  badgeLabel,
  images,
  onChange,
  maxImages = 10,
  compact = false,
  folder = "products",
  defaultSearchQuery = "",
  searchBarcode = "",
  unitName = "",
  enableNameSearch = true,
}: ProductImageGalleryUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [externalUrl, setExternalUrl] = useState("");
  const [previewImage, setPreviewImage] = useState<UploadedGalleryImage | null>(null);

  // Image Search Modal state
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [packshotOnly, setPackshotOnly] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResults, setSearchResults] = useState<ImageSearchCandidate[]>([]);
  const [searchQuota, setSearchQuota] = useState<ImageSearchQuota | null>(null);
  const [skippedReason, setSkippedReason] = useState<string | null>(null);
  const [sourcesUsed, setSourcesUsed] = useState<string[]>([]);
  const [hasSearchedOnce, setHasSearchedOnce] = useState(false);
  const [selectedCandidates, setSelectedCandidates] = useState<Record<string, ImageSearchCandidate>>({});
  const [importingUrls, setImportingUrls] = useState<Record<string, boolean>>({});
  const [isBatchImporting, setIsBatchImporting] = useState(false);

  const buildInitialSearchPhrase = () => {
    const base = defaultSearchQuery.trim();
    const u = unitName.trim();
    if (base && u && !base.toLowerCase().includes(u.toLowerCase())) {
      return `${base} ${u}`;
    }
    return base || u;
  };

  const runImageSearch = async (
    queryText: string,
    options?: { packshot?: boolean; forceWeb?: boolean }
  ) => {
    const cleanQ = queryText.trim();
    if (!cleanQ) {
      setSearchError("اكتب اسم المنتج للبحث عن صوره.");
      return;
    }

    const usePackshot = options?.packshot ?? packshotOnly;
    const forceWeb = options?.forceWeb ?? false;

    setIsSearching(true);
    setSearchError("");
    setHasSearchedOnce(true);

    try {
      const response = await apiFetch<ImageSearchResponse>("/api/media/search", {
        method: "GET",
        params: {
          q: cleanQ,
          unit: unitName.trim() || undefined,
          barcode: searchBarcode.trim() || undefined,
          packshot: usePackshot ? 1 : 0,
          force_web: forceWeb ? 1 : 0,
        },
      });

      const payload = response?.data;
      setSearchResults(Array.isArray(payload?.results) ? payload.results : []);
      setSearchQuota(payload?.quota ?? null);
      setSkippedReason(payload?.web_search_skipped_reason ?? null);
      setSourcesUsed(Array.isArray(payload?.sources_used) ? payload.sources_used : []);
      setSelectedCandidates({});
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "تعذر تنفيذ البحث عن الصور حالياً."
      );
    } finally {
      setIsSearching(false);
    }
  };

  const openSearchModal = () => {
    const initial = buildInitialSearchPhrase();
    setSearchQuery(initial);
    setSearchError("");
    setShowSearchModal(true);
    if (initial) {
      void runImageSearch(initial, { packshot: packshotOnly, forceWeb: false });
    } else {
      setSearchResults([]);
      setHasSearchedOnce(false);
    }
  };

  const importCandidateToGallery = async (
    candidate: ImageSearchCandidate
  ): Promise<UploadedGalleryImage> => {
    const res = await apiFetch<{
      status: string;
      data: {
        disk: string;
        path: string;
        thumbnail_path: string | null;
        url: string;
        thumbnail_url: string;
        mime_type: string;
        size_bytes: number;
      };
    }>("/api/media/import-from-url", {
      method: "POST",
      body: {
        url: candidate.url,
        folder,
        product_name: defaultSearchQuery.trim() || searchQuery.trim() || candidate.title,
        unit_name: unitName.trim() || undefined,
        barcode: searchBarcode.trim() || undefined,
        source: candidate.source,
      },
    });

    const data = res?.data;
    if (!data?.url) {
      throw new Error("استجابة استيراد الصورة غير مكتملة.");
    }

    return {
      disk: data.disk,
      path: data.path,
      thumbnail_path: data.thumbnail_path,
      url: data.url,
      thumbnail_url: data.thumbnail_url || data.url,
      mime_type: data.mime_type,
      size_bytes: data.size_bytes,
      alt_text: candidate.title || defaultSearchQuery.trim() || null,
    };
  };

  const handleImportSingle = async (candidate: ImageSearchCandidate) => {
    if (images.length >= maxImages) {
      setSearchError(`الحد الأقصى للصور هو ${maxImages} صور.`);
      return;
    }
    setSearchError("");
    setImportingUrls((prev) => ({ ...prev, [candidate.url]: true }));
    try {
      const imported = await importCandidateToGallery(candidate);
      onChange(normalizeOrders([...images, imported]));
      setSelectedCandidates((prev) => {
        const copy = { ...prev };
        delete copy[candidate.url];
        return copy;
      });
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "تعذر استيراد الصورة المختارة."
      );
    } finally {
      setImportingUrls((prev) => {
        const copy = { ...prev };
        delete copy[candidate.url];
        return copy;
      });
    }
  };

  const handleImportSelected = async () => {
    const picked = Object.values(selectedCandidates);
    if (picked.length === 0) return;

    const remainingSlots = Math.max(0, maxImages - images.length);
    if (remainingSlots === 0) {
      setSearchError(`الحد الأقصى للصور هو ${maxImages} صور.`);
      return;
    }

    const slice = picked.slice(0, remainingSlots);
    setIsBatchImporting(true);
    setSearchError("");

    const importedList: UploadedGalleryImage[] = [];
    const failedTitles: string[] = [];

    for (const candidate of slice) {
      try {
        const imported = await importCandidateToGallery(candidate);
        importedList.push(imported);
      } catch {
        failedTitles.push(candidate.title || candidate.source_domain);
      }
    }

    if (importedList.length > 0) {
      onChange(normalizeOrders([...images, ...importedList]));
      setSelectedCandidates({});
    }

    if (failedTitles.length > 0) {
      setSearchError(`تعذر استيراد ${failedTitles.length} صورة من المصادر الخارجية.`);
    } else if (importedList.length > 0) {
      setShowSearchModal(false);
    }

    setIsBatchImporting(false);
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (rawFiles.length === 0) {
      setErrorMsg("يرجى اختيار ملفات صور صالحة (JPG, PNG, WEBP).");
      return;
    }

    const remainingSlots = Math.max(0, maxImages - images.length);
    if (remainingSlots === 0) {
      setErrorMsg(`الحد الأقصى للصور هو ${maxImages} صور.`);
      return;
    }

    const filesToUpload = rawFiles.slice(0, remainingSlots);
    setErrorMsg("");
    setIsUploading(true);
    setUploadCount(filesToUpload.length);

    try {
      const uploaded: UploadedGalleryImage[] = [];
      for (const file of filesToUpload) {
        const result = await uploadProductImageFile(file, folder);
        uploaded.push(result);
      }

      const next = normalizeOrders([...images, ...uploaded]);
      onChange(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل رفع بعض الصور.");
    } finally {
      setIsUploading(false);
      setUploadCount(0);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedImages: File[] = [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      await handleFiles(pastedImages);
    }
  };

  const handleAddExternalUrl = () => {
    const trimmed = externalUrl.trim();
    if (!trimmed) return;
    if (
      !/^(https?:\/\/|\/api\/media\/|\/storage\/|data:image\/)/i.test(trimmed)
    ) {
      setErrorMsg("أدخل رابط صورة يبدأ بـ https:// أو /api/media/");
      return;
    }
    if (images.length >= maxImages) {
      setErrorMsg(`الحد الأقصى للصور هو ${maxImages} صور.`);
      return;
    }
    const next = normalizeOrders([
      ...images,
      {
        url: trimmed,
        thumbnail_url: trimmed,
        is_primary: images.length === 0,
      },
    ]);
    onChange(next);
    setExternalUrl("");
    setShowUrlInput(false);
    setErrorMsg("");
  };

  const handleSetPrimary = (index: number) => {
    const next = images.map((item, i) => ({
      ...item,
      is_primary: i === index,
      sort_order: i,
    }));
    onChange(next);
  };

  const handleRemove = (index: number) => {
    const filtered = images.filter((_, i) => i !== index);
    onChange(normalizeOrders(filtered));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(copy.map((item, idx) => ({ ...item, sort_order: idx })));
  };

  return (
    <div
      tabIndex={0}
      onPaste={handlePaste}
      className={`rounded-xl border border-slate-200 bg-white shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#22C55E]/30 dark:border-emerald-900/40 dark:bg-[#0e261d] ${
        compact ? "p-4 space-y-3" : "p-5 space-y-4"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary dark:bg-[#22C55E]/15 dark:text-[#22C55E] flex items-center justify-center shrink-0">
            <ImagePlus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-extrabold text-foreground dark:text-slate-100">{title}</h4>
              {badgeLabel && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200 dark:bg-[#22C55E]/15 dark:text-[#4ADE80] dark:border-emerald-800/60">
                  {badgeLabel}
                </span>
              )}
              <span className="text-[10px] font-bold text-text-muted dark:text-slate-400">
                ({images.length}/{maxImages})
              </span>
            </div>
            {subtitle && (
              <p className="text-[11px] text-text-muted dark:text-slate-400 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || images.length >= maxImages}
            className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg bg-[#0F4C3A] text-white text-[11px] font-bold hover:bg-[#0c3f30] transition-colors disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UploadCloud className="w-3.5 h-3.5" />
            )}
            <span>{isUploading ? `رفع (${uploadCount})...` : "رفع صور"}</span>
          </button>

          {enableNameSearch && (
            <button
              type="button"
              onClick={openSearchModal}
              disabled={images.length >= maxImages}
              title="البحث عن صور المنتج بالاسم"
              className="inline-flex h-9 items-center gap-1 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0F4C3A] border border-emerald-200 text-[11px] font-bold transition-colors disabled:opacity-50 dark:bg-[#133327] dark:hover:bg-[#194232] dark:text-[#4ADE80] dark:border-emerald-800/60"
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث بالاسم</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isUploading || images.length >= maxImages}
            title="التقاط صورة بالكاميرا"
            className="inline-flex h-9 items-center gap-1 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-foreground text-[11px] font-bold transition-colors disabled:opacity-50 dark:bg-[#081b14] dark:hover:bg-[#133327] dark:text-slate-200 dark:border dark:border-emerald-900/50"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">كاميرا</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            disabled={images.length >= maxImages}
            title="إضافة عبر رابط خارجي"
            className="inline-flex h-9 items-center gap-1 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-foreground text-[11px] font-bold transition-colors disabled:opacity-50 dark:bg-[#081b14] dark:hover:bg-[#133327] dark:text-slate-200 dark:border dark:border-emerald-900/50"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">رابط</span>
          </button>
        </div>
      </div>

      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* External URL Input */}
      {showUrlInput && (
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#081b14] p-2 rounded-xl border border-slate-200 dark:border-emerald-900/50">
          <input
            type="url"
            dir="ltr"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddExternalUrl();
              }
            }}
            placeholder="https://example.com/product.jpg"
            className="flex-1 bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-emerald-900/60 text-foreground dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#0F4C3A]"
          />
          <button
            type="button"
            onClick={handleAddExternalUrl}
            className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-white text-xs font-bold hover:bg-[#0c3f30]"
          >
            إضافة
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => {
          if (!isUploading && images.length < maxImages) {
            fileInputRef.current?.click();
          }
        }}
        className={`rounded-xl border-2 border-dashed cursor-pointer transition-all text-center ${
          compact ? "py-3.5 px-3" : "py-5 px-4"
        } ${
          isDragging
            ? "border-[#22C55E] bg-emerald-50/70 dark:bg-[#133327]"
            : "border-slate-200 hover:border-[#0F4C3A]/50 bg-slate-50/60 dark:border-emerald-900/60 dark:bg-[#081b14]/60 dark:hover:border-[#22C55E]/60"
        }`}
      >
        <div className="flex flex-col items-center justify-center gap-1 text-text-muted dark:text-slate-400">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground dark:text-slate-100">
            <UploadCloud className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span>اسحب الصور وأفلتها هنا أو انقر للاختيار</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px]">
            <ClipboardPaste className="w-3 h-3" />
            يمكنك لصق صورة من الحافظة مباشرة (Ctrl+V) • ضغط ذكي WebP تلقائي
          </span>
        </div>
      </div>

      {/* Thumbnails Grid */}
      {images.length > 0 && (
        <div
          className={`grid gap-2.5 ${
            compact
              ? "grid-cols-2 sm:grid-cols-3"
              : "grid-cols-2 sm:grid-cols-4 md:grid-cols-5"
          }`}
        >
          {images.map((img, idx) => {
            const previewSrc =
              resolveMediaPreviewUrl(img.thumbnail_url || img.url) || img.url;
            return (
              <div
                key={`${img.url}-${idx}`}
                className={`group relative rounded-xl border overflow-hidden bg-slate-50 dark:bg-[#081b14] ${
                  img.is_primary
                    ? "border-[#0F4C3A] ring-2 ring-[#0F4C3A]/20 dark:border-[#22C55E] dark:ring-[#22C55E]/25"
                    : "border-slate-200 dark:border-emerald-900/50"
                }`}
              >
                <div className="aspect-square w-full overflow-hidden bg-white dark:bg-[#0e261d]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt={img.alt_text || `صورة ${idx + 1}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>

                {/* Primary badge */}
                {img.is_primary && (
                  <span className="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded-md bg-[#0F4C3A] text-white text-[9px] font-black shadow-xs flex items-center gap-0.5 dark:bg-[#22C55E] dark:text-[#081b14]">
                    <Star className="w-2.5 h-2.5 fill-current" />
                    رئيسية
                  </span>
                )}

                {/* Hover Action Bar */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/45 to-transparent p-1.5 flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <div className="flex items-center gap-1">
                    {!img.is_primary && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetPrimary(idx);
                        }}
                        title="تعيين كصورة رئيسية"
                        className="p-1 rounded-md bg-white/90 hover:bg-white text-amber-600"
                      >
                        <Star className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewImage(img);
                      }}
                      title="معاينة بالحجم الكامل"
                      className="p-1 rounded-md bg-white/90 hover:bg-white text-gray-700"
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(idx, -1);
                        }}
                        title="تقديم"
                        className="p-1 rounded-md bg-white/90 hover:bg-white text-gray-700"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                    {idx < images.length - 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(idx, 1);
                        }}
                        title="تأخير"
                        className="p-1 rounded-md bg-white/90 hover:bg-white text-gray-700"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(idx);
                    }}
                    title="حذف الصورة"
                    className="p-1 rounded-md bg-red-600/90 hover:bg-red-600 text-white"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="text-xs font-bold text-foreground">
                {previewImage.alt_text || "معاينة الصورة"}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-gray-100 flex items-center justify-center max-h-[75vh] overflow-hidden p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveMediaPreviewUrl(previewImage.url) || previewImage.url}
                alt={previewImage.alt_text || "معاينة"}
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Search Product Image by Name Modal */}
      {showSearchModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            dir="rtl"
            className="relative max-w-4xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-border flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-gray-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-[#0F4C3A] flex items-center justify-center shrink-0">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                    <span>البحث عن صور المنتج بالاسم</span>
                    {unitName && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                        وحدة: {unitName}
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    بحث متدرج: مكتبة مقترن المشتركة ← Open Food Facts ← بحث الويب (يُحفظ داخل مساحة متجرك تلقائياً)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="p-2 rounded-xl hover:bg-gray-200/70 text-text-muted transition-colors"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Controls */}
            <div className="p-4 sm:p-5 border-b border-border space-y-3 bg-white">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void runImageSearch(searchQuery);
                      }
                    }}
                    placeholder="مثال: بيبسي 330 مل، حليب المراعي كرتونة، شيبس ليز..."
                    className="w-full pr-9 pl-3 py-2.5 bg-gray-50 border border-border rounded-xl text-xs font-semibold outline-none focus:border-primary text-foreground"
                    autoFocus
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void runImageSearch(searchQuery)}
                  disabled={isSearching || !searchQuery.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black transition-colors disabled:opacity-50 shrink-0"
                >
                  {isSearching ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  <span>{isSearching ? "جاري البحث..." : "بحث"}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !packshotOnly;
                      setPackshotOnly(next);
                      if (searchQuery.trim()) {
                        void runImageSearch(searchQuery, { packshot: next });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold transition-colors ${
                      packshotOnly
                        ? "bg-emerald-50 border-emerald-300 text-[#0F4C3A]"
                        : "bg-gray-50 border-border text-text-muted hover:bg-gray-100"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>صور منتج خلفية بيضاء (Packshot)</span>
                  </button>

                  {hasSearchedOnce && !sourcesUsed.includes("serper") && (
                    <button
                      type="button"
                      onClick={() => void runImageSearch(searchQuery, { forceWeb: true })}
                      disabled={isSearching || !searchQuery.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold transition-colors disabled:opacity-50"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>بحث أعمق في الويب</span>
                    </button>
                  )}
                </div>

                {/* Quota pill */}
                {searchQuota && (
                  <div className="flex items-center gap-1.5">
                    {searchQuota.tenant_configured ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-[#0F4C3A] border border-emerald-200 font-bold">
                        مفتاح BYOK خاص بالمتجر (بحث الويب مفتوح)
                      </span>
                    ) : searchQuota.platform_configured && searchQuota.limit !== null ? (
                      <span
                        className={`px-2.5 py-1 rounded-full border font-bold ${
                          searchQuota.limit_reached
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-gray-100 text-foreground border-border"
                        }`}
                      >
                        رصيد الويب الشهري: {searchQuota.remaining ?? 0} / {searchQuota.limit}
                      </span>
                    ) : searchQuota.platform_configured ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-[#0F4C3A] border border-emerald-200 font-bold">
                        بحث الويب: غير محدود
                      </span>
                    ) : null}
                  </div>
                )}
              </div>

              {skippedReason === "QUOTA_EXCEEDED" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    استُنفدت حصة بحث الويب الشهرية لباقتك — النتائج المجانية من مكتبة مقترن و Open Food Facts متاحة دائماً.
                  </span>
                  <Link
                    href="/admin/settings"
                    className="underline text-[#0F4C3A] font-black"
                  >
                    إضافة مفتاح Serper الخاص بمتجرك (BYOK)
                  </Link>
                </div>
              )}

              {skippedReason === "NO_PROVIDER_KEY" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    تم البحث في المصادر المجانية فقط (مكتبة مقترن و Open Food Facts) لعدم تفعيل مفتاح بحث الويب بعد.
                  </span>
                  <Link
                    href="/admin/settings"
                    className="underline text-primary font-bold"
                  >
                    إعداد مفتاح المتجر
                  </Link>
                </div>
              )}

              {searchError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                  {searchError}
                </div>
              )}
            </div>

            {/* Results Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-gray-50/50">
              {isSearching ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-border bg-white p-2.5 space-y-2 animate-pulse"
                    >
                      <div className="aspect-square rounded-xl bg-gray-200" />
                      <div className="h-3 bg-gray-200 rounded w-3/4" />
                      <div className="h-7 bg-gray-100 rounded-xl w-full" />
                    </div>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Search className="w-10 h-10 text-gray-300 mx-auto" />
                  <p className="text-xs font-bold text-foreground">
                    {hasSearchedOnce
                      ? "لم يتم العثور على صور مطابقة لهذا الاسم."
                      : "أدخل اسم الصنف واضغط بحث لاستعراض الصور."}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    جرّب كتابة الاسم التجاري أو العلامة بالإنجليزية أو إلغاء فلتر الخلفية البيضاء.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {searchResults.map((candidate) => {
                    const isSelected = Boolean(selectedCandidates[candidate.url]);
                    const isImportingThis = Boolean(importingUrls[candidate.url]);
                    const alreadyAdded = images.some(
                      (img) => img.url === candidate.url || img.alt_text === candidate.title && img.url.startsWith("/api/media/") && candidate.url === img.url
                    );
                    const previewSrc =
                      resolveMediaPreviewUrl(candidate.thumbnail_url || candidate.url) ||
                      candidate.thumbnail_url ||
                      candidate.url;

                    const sourceBadgeClass =
                      candidate.source === "shared_library"
                        ? "bg-emerald-600 text-white"
                        : candidate.source === "open_food_facts"
                          ? "bg-sky-600 text-white"
                          : "bg-slate-800/90 text-white";

                    return (
                      <div
                        key={candidate.url}
                        className={`rounded-2xl border bg-white overflow-hidden flex flex-col transition-all ${
                          isSelected
                            ? "border-primary ring-2 ring-primary/25 shadow-sm"
                            : "border-border hover:border-primary/40"
                        }`}
                      >
                        <div
                          onClick={() => {
                            setSelectedCandidates((prev) => {
                              const copy = { ...prev };
                              if (copy[candidate.url]) {
                                delete copy[candidate.url];
                              } else {
                                copy[candidate.url] = candidate;
                              }
                              return copy;
                            });
                          }}
                          className="relative aspect-square bg-white cursor-pointer overflow-hidden border-b border-border/60"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={previewSrc}
                            alt={candidate.title}
                            loading="lazy"
                            className="w-full h-full object-contain p-1.5"
                          />

                          {/* Select indicator */}
                          <span
                            className={`absolute top-2 left-2 w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "bg-primary border-primary text-white"
                                : "bg-white/90 border-gray-300 text-transparent"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>

                          {/* Source badge */}
                          <span
                            className={`absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-black shadow-xs ${sourceBadgeClass}`}
                          >
                            {candidate.source_label_ar}
                          </span>

                          {/* Dimensions & low-res warning */}
                          <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 pointer-events-none">
                            {candidate.width && candidate.height ? (
                              <span className="px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-mono font-bold">
                                {candidate.width}×{candidate.height}
                              </span>
                            ) : (
                              <span />
                            )}
                            {candidate.is_low_res && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                دقة منخفضة
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold text-foreground line-clamp-2 leading-snug">
                              {candidate.title}
                            </p>
                            <p className="text-[10px] text-text-muted truncate mt-0.5" dir="ltr">
                              {candidate.source_domain}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={
                              isImportingThis ||
                              isBatchImporting ||
                              alreadyAdded ||
                              images.length >= maxImages
                            }
                            onClick={() => void handleImportSingle(candidate)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-primary/10 hover:bg-primary text-[#0F4C3A] hover:text-white text-[11px] font-black transition-colors disabled:opacity-50"
                          >
                            {isImportingThis ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>جاري الاستيراد...</span>
                              </>
                            ) : alreadyAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>مضافة</span>
                              </>
                            ) : (
                              <>
                                <ImagePlus className="w-3.5 h-3.5" />
                                <span>إضافة للمعرض</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-border bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-text-muted font-semibold">
                متاح إضافة حتى <span className="font-black text-foreground">{Math.max(0, maxImages - images.length)}</span> صور أخرى لهذا المعرض
              </div>
              <div className="flex items-center gap-2">
                {Object.keys(selectedCandidates).length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleImportSelected()}
                    disabled={isBatchImporting || images.length >= maxImages}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black transition-colors disabled:opacity-50"
                  >
                    {isBatchImporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isBatchImporting
                        ? "جاري استيراد المحدد..."
                        : `استيراد المحدد (${Object.keys(selectedCandidates).length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSearchModal(false)}
                  className="px-4 py-2 rounded-xl border border-border hover:bg-gray-50 text-xs font-bold text-foreground"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
