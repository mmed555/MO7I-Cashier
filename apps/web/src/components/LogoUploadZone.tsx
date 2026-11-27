"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { UploadCloud, Image, Trash2, CheckCircle, AlertCircle } from "lucide-react";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

interface LogoUploadZoneProps {
  id: string;
  label: string;
  dimensions: string;
  description: string;
  value?: string;
  onChange: (newValue: string) => void;
  className?: string;
}

export default function LogoUploadZone({
  id,
  label,
  dimensions,
  description,
  value,
  onChange,
  className = "",
}: LogoUploadZoneProps) {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasPreview = Boolean(value && value.trim() !== "");
  const previewUrl = useMemo(() => resolveMediaPreviewUrl(value), [value]);

  useEffect(() => {
    setPreviewError(null);
  }, [value, previewUrl]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setPreviewError("الرجاء اختيار ملف صورة فقط (PNG، JPG، SVG، ICO)");
      return;
    }

    setPreviewError(null);
    setUploading(true);
    setProgress(0);

    const reader = new FileReader();
    reader.onerror = () => {
      setUploading(false);
      setPreviewError("تعذر قراءة الملف. جرّب صورة أصغر أو بصيغة أخرى.");
    };
    reader.onload = (event) => {
      const base64Url = event.target?.result as string;
      if (!base64Url || !base64Url.startsWith("data:image/")) {
        setUploading(false);
        setPreviewError("تعذر إنشاء معاينة للصورة. تأكد من صحة الملف.");
        return;
      }

      const interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setTimeout(() => {
              setUploading(false);
              onChange(base64Url);
            }, 400);
            return 100;
          }
          return prev + 10;
        });
      }, 80);
    };

    reader.readAsDataURL(file);
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
    setPreviewError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePreviewError = () => {
    setPreviewError(
      "تعذر تحميل معاينة الشعار. احفظ الإعدادات ثم حدّث الصفحة، أو ارفع الملف من جديد.",
    );
  };

  return (
    <div className={`space-y-2 text-right ${className}`}>
      <div className="flex justify-between items-center">
        <label className="block text-xs font-black text-gray-700">{label}</label>
        <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold font-mono">
          {dimensions}
        </span>
      </div>
      <p className="text-[10px] text-text-muted leading-tight">{description}</p>

      {previewError && (
        <p className="flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-50 border border-red-100 rounded-lg px-2 py-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          {previewError}
        </p>
      )}

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={!uploading && !hasPreview ? onButtonClick : undefined}
        className={`relative border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center gap-3 transition-all duration-300 min-h-[125px] ${
          dragActive
            ? "border-primary bg-primary/5 scale-[0.98]"
            : hasPreview
              ? "border-border bg-gray-50/50 hover:bg-gray-50"
              : "border-gray-200 hover:border-primary/50 hover:bg-gray-50 cursor-pointer"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          id={id}
          className="hidden"
          accept="image/*"
          onChange={handleChange}
          disabled={uploading}
        />

        {uploading && (
          <div className="w-full flex flex-col items-center justify-center p-2 text-center space-y-2">
            <div className="relative w-10 h-10 flex items-center justify-center">
              <span className="w-8 h-8 border-4 border-gray-200 border-t-primary rounded-full animate-spin" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-700">جاري رفع الملف...</p>
              <p className="text-[10px] font-mono text-primary font-black mt-1">{progress}%</p>
            </div>
            <div className="w-3/4 bg-gray-200 h-1 rounded-full overflow-hidden">
              <div
                className="bg-primary h-full transition-all duration-100 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {!uploading && hasPreview && (
          <div className="w-full flex items-center justify-between gap-3 p-1.5 rounded-lg border border-border bg-white shadow-xs">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-lg bg-gray-100 border border-border flex items-center justify-center overflow-hidden p-1">
                {previewUrl && !previewError ? (
                  <img
                    src={previewUrl}
                    alt="معاينة الشعار"
                    className="max-w-full max-h-full object-contain"
                    onError={handlePreviewError}
                  />
                ) : (
                  <Image className="w-5 h-5 text-gray-400" />
                )}
              </div>
              <div className="truncate max-w-[150px]">
                <p className="text-[11px] font-bold text-gray-700 truncate">
                  {value?.startsWith("data:image/") ? "شعار_مرفوع.png" : value?.split("/").pop() || "شعار_مرفوع.png"}
                </p>
                <span className="text-[9px] text-[var(--success-color,#10b981)] font-bold flex items-center gap-1">
                  <CheckCircle className="w-2.5 h-2.5" /> مرفوع بنجاح
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemove}
              className="text-gray-400 hover:text-[var(--danger-color,#ef4444)] p-2 rounded-lg hover:bg-red-50 transition-colors"
              title="حذف الملف"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {!uploading && !hasPreview && (
          <div className="text-center flex flex-col items-center justify-center pointer-events-none">
            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-2">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-gray-700">اسحب وأفلت الشعار هنا</p>
            <p className="text-[10px] text-gray-400 mt-1">أو انقر لاختيار الملف من جهازك</p>
          </div>
        )}
      </div>
    </div>
  );
}