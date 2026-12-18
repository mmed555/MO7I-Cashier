"use client";

import { useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  UploadedGalleryImage,
  uploadProductImageFile,
} from "@/lib/image-compression";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

interface ProductImageGalleryUploaderProps {
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  images: UploadedGalleryImage[];
  onChange: (images: UploadedGalleryImage[]) => void;
  maxImages?: number;
  compact?: boolean;
  folder?: "products" | "categories" | "logos" | "general";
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
      className={`rounded-2xl border border-border bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 ${
        compact ? "p-3.5 space-y-3" : "p-5 space-y-4"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ImagePlus className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-extrabold text-foreground">{title}</h4>
              {badgeLabel && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                  {badgeLabel}
                </span>
              )}
              <span className="text-[10px] font-bold text-text-muted">
                ({images.length}/{maxImages})
              </span>
            </div>
            {subtitle && (
              <p className="text-[11px] text-text-muted mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || images.length >= maxImages}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white text-[11px] font-bold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UploadCloud className="w-3.5 h-3.5" />
            )}
            <span>{isUploading ? `رفع (${uploadCount})...` : "رفع صور"}</span>
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isUploading || images.length >= maxImages}
            title="التقاط صورة بالكاميرا"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-foreground text-[11px] font-bold transition-colors disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">كاميرا</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            disabled={images.length >= maxImages}
            title="إضافة عبر رابط خارجي"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-foreground text-[11px] font-bold transition-colors disabled:opacity-50"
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
        <div className="flex items-center gap-2 bg-gray-50 p-2 rounded-xl border border-border">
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
            className="flex-1 bg-white border border-border rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={handleAddExternalUrl}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90"
          >
            إضافة
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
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
          compact ? "py-3 px-3" : "py-5 px-4"
        } ${
          isDragging
            ? "border-primary bg-emerald-50/70"
            : "border-gray-200 hover:border-primary/50 bg-gray-50/60"
        }`}
      >
        <div className="flex flex-col items-center justify-center gap-1 text-text-muted">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <UploadCloud className="w-4 h-4 text-primary" />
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
              ? "grid-cols-3 sm:grid-cols-5"
              : "grid-cols-2 sm:grid-cols-4 md:grid-cols-5"
          }`}
        >
          {images.map((img, idx) => {
            const previewSrc =
              resolveMediaPreviewUrl(img.thumbnail_url || img.url) || img.url;
            return (
              <div
                key={`${img.url}-${idx}`}
                className={`group relative rounded-xl border overflow-hidden bg-gray-50 ${
                  img.is_primary
                    ? "border-primary ring-2 ring-primary/20"
                    : "border-border"
                }`}
              >
                <div className="aspect-square w-full overflow-hidden bg-white">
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
                  <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-primary text-white text-[9px] font-black shadow-xs flex items-center gap-0.5">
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
    </div>
  );
}
