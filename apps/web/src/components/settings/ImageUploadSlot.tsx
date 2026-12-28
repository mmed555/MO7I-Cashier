"use client";

import { useId, useRef, useState } from "react";
import { UploadCloud, Loader2, Trash2, ImageIcon, RefreshCw } from "lucide-react";
import { authFetch } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

const ACCEPTED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const ACCEPT_ATTR = ".png,.jpg,.jpeg,.webp,.avif,.gif,image/png,image/jpeg,image/webp,image/avif,image/gif";
const MAX_BYTES = 8 * 1024 * 1024;

export interface ImageUploadSlotProps {
  label: string;
  hint?: string;
  value?: string | null;
  onChange: (url: string | null) => void;
  folder?: "logos" | "stamps";
  surface?: "light" | "dark" | "checker";
  aspect?: "square" | "wide" | "landscape";
  disabled?: boolean;
}

export function ImageUploadSlot({
  label,
  hint,
  value,
  onChange,
  folder = "logos",
  surface = "light",
  aspect = "landscape",
  disabled = false,
}: ImageUploadSlotProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  const previewUrl = resolveMediaPreviewUrl(value);

  const aspectClass =
    aspect === "square"
      ? "h-28"
      : aspect === "wide"
        ? "h-36"
        : "h-28";

  const surfaceClass =
    surface === "dark"
      ? "bg-slate-900 border-slate-700"
      : surface === "checker"
        ? "bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] border-border"
        : "bg-gray-50 border-border";

  const uploadFile = async (file: File) => {
    setError("");
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const validExt = ["png", "jpg", "jpeg", "webp", "avif", "gif"].includes(ext);

    if (!ACCEPTED_MIME_TYPES.has(file.type) && !validExt) {
      setError("صيغة الملف غير مدعومة. المسموح: PNG, JPG, JPEG, WebP, AVIF, GIF.");
      return;
    }

    if (file.size > MAX_BYTES) {
      setError("حجم الصورة يتجاوز الحد الأقصى المسموح (8 ميجابايت).");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);

      const res = await authFetch("/media/upload", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json().catch(() => null)) as {
        message?: string;
        data?: { url?: string; thumbnail_url?: string };
      } | null;

      if (!res.ok) {
        setError(payload?.message || "تعذر رفع الصورة. يرجى المحاولة مرة أخرى.");
        return;
      }

      const uploadedUrl = payload?.data?.url;
      if (!uploadedUrl) {
        setError("لم يتم إرجاع رابط الصورة من الخادم.");
        return;
      }

      onChange(uploadedUrl);
    } catch {
      setError("تعذر الاتصال بالخادم أثناء رفع الصورة.");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleClear = () => {
    setError("");
    onChange(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div
      dir="rtl"
      className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-3.5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <label
            htmlFor={inputId}
            className="block text-xs font-bold text-foreground cursor-pointer"
          >
            {label}
          </label>
          {hint && (
            <p className="mt-0.5 text-[10px] leading-relaxed text-text-muted">
              {hint}
            </p>
          )}
        </div>

        {previewUrl && !uploading && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              aria-label={`استبدال ${label}`}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-gray-50 px-2 py-1 text-[10px] font-bold text-foreground hover:bg-gray-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>تغيير</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={handleClear}
              aria-label={`حذف ${label}`}
              className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT_ATTR}
        disabled={disabled || uploading}
        onChange={handleFileChange}
        className="sr-only"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!disabled && !uploading) inputRef.current?.click();
        }}
        role="button"
        tabIndex={disabled || uploading ? -1 : 0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label={`رفع ${label}`}
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-colors ${aspectClass} ${surfaceClass} ${
          dragging
            ? "border-primary bg-emerald-50/70"
            : previewUrl
              ? "border-solid hover:border-primary/60"
              : "hover:border-primary/60 hover:bg-emerald-50/30"
        } ${disabled || uploading ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}
      >
        {uploading ? (
          <div className="flex flex-col items-center gap-1.5 px-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="text-[11px] font-bold text-primary">
              جاري رفع الصورة...
            </span>
          </div>
        ) : previewUrl ? (
          <div className="relative flex h-full w-full items-center justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={label}
              className="max-h-full max-w-full object-contain rounded-md"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 px-3 text-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-primary shadow-xs border border-border">
              {dragging ? (
                <ImageIcon className="w-4 h-4" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
            </div>
            <span className="text-[11px] font-bold text-foreground">
              اضغط للاختيار أو اسحب الصورة هنا
            </span>
            <span
              dir="ltr"
              className="text-[9px] font-semibold text-text-muted uppercase tracking-wide"
            >
              PNG · JPG · WebP · AVIF · GIF
            </span>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}
