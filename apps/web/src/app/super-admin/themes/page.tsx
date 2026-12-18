"use client";

import { useEffect, useState } from "react";
import { Palette, Plus, RefreshCw, Upload, Sparkles, Check } from "lucide-react";
import { superAdminApi, type CatalogThemeRecord } from "@/lib/super-admin-api";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

const PRICING_LABELS: Record<string, string> = {
  free: "مجاني",
  one_time: "شراء مرة واحدة",
  subscription: "اشتراك شهري",
};

export default function ThemesPage() {
  const [themes, setThemes] = useState<CatalogThemeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pricingModel, setPricingModel] = useState<"free" | "one_time" | "subscription">("free");
  const [isDefault, setIsDefault] = useState(false);
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");

  const loadThemes = async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.listCatalogThemes();
      setThemes(Array.isArray(res.data) ? res.data : []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "فشل تحميل كتالوج الثيمات";
      setToast({ type: "error", message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadThemes();
  }, []);

  const publishReference = async () => {
    setSubmitting(true);
    try {
      await superAdminApi.publishReferenceCatalogTheme();
      setToast({ type: "success", message: "تم نشر حزمة MUQTAREN المرجعية مجاناً" });
      await loadThemes();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "فشل نشر الحزمة المرجعية";
      setToast({ type: "error", message });
    } finally {
      setSubmitting(false);
    }
  };

  const publishUpload = async () => {
    if (!file) {
      setToast({ type: "error", message: "اختر ملف zip للحزمة" });
      return;
    }
    setSubmitting(true);
    try {
      await superAdminApi.publishCatalogTheme({
        package: file,
        pricing_model: pricingModel,
        is_platform_default: isDefault,
        handle: handle || undefined,
        name: name || undefined,
      });
      setToast({ type: "success", message: "تم رفع ونشر ثيم الكتالوج" });
      setShowModal(false);
      setFile(null);
      await loadThemes();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "فشل نشر الثيم";
      setToast({ type: "error", message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[var(--mq-text,#1F2937)] flex items-center gap-2">
            <Palette className="w-5 h-5 text-[var(--mq-pine,#0F4C3A)]" />
            سوق ثيمات واجهة المتجر
          </h1>
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)] mt-1">
            رفع ونشر حزم Storefront Theme Packages (ليست ألوان لوحة التحكم).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadThemes()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/15 text-[var(--mq-pine,#0F4C3A)] hover:bg-[var(--mq-canvas,#F8FAFC)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            تحديث
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void publishReference()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-[var(--mq-radius,8px)] border border-[var(--mq-emerald,#22C55E)]/30 text-[var(--mq-emerald-text,#16a34a)] hover:bg-[var(--mq-emerald,#22C55E)]/10"
          >
            <Sparkles className="w-3.5 h-3.5" />
            نشر الحزمة المرجعية
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)] text-white hover:bg-[var(--mq-pine,#0F4C3A)]/90"
          >
            <Plus className="w-3.5 h-3.5" />
            رفع ونشر ثيم
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`text-xs font-bold px-3 py-2 rounded-[var(--mq-radius,8px)] ${
            toast.type === "success"
              ? "bg-[var(--mq-emerald,#22C55E)]/10 text-[var(--mq-emerald-text,#16a34a)]"
              : "bg-red-50 text-red-700"
          }`}
        >
          {toast.message}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-[var(--mq-radius,8px)]" />
          ))}
        </div>
      ) : themes.length === 0 ? (
        <EmptyState
          icon={Palette}
          title="لا توجد ثيمات في الكتالوج"
          description="انشر الحزمة المرجعية أو ارفع zip صالحاً مع preview/cover."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {themes.map((theme) => (
            <article
              key={theme.id}
              className="bg-white border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] overflow-hidden"
            >
              <div className="h-28 bg-[var(--mq-canvas,#F8FAFC)] flex items-center justify-center text-[var(--mq-text-muted,#4B5563)] text-[10px] font-mono">
                {theme.cover_path || "بدون غلاف"}
              </div>
              <div className="p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[var(--mq-text,#1F2937)]">{theme.name}</h3>
                  {theme.is_platform_default && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--mq-emerald-text,#16a34a)]">
                      <Check className="w-3 h-3" /> افتراضي
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)] font-mono">{theme.handle}</p>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--mq-pine,#0F4C3A)]/8 text-[var(--mq-pine,#0F4C3A)]">
                    {PRICING_LABELS[theme.pricing_model] || theme.pricing_model}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text-muted,#4B5563)]">
                    {theme.status}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/10 shadow-xl p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-[var(--mq-text,#1F2937)] flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--mq-pine,#0F4C3A)]" />
              رفع حزمة ثيم
            </h2>
            <label className="block text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)] space-y-1">
              ملف zip
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs"
              />
            </label>
            <label className="block text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)] space-y-1">
              المعرّف (اختياري)
              <input
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full border border-[var(--mq-pine,#0F4C3A)]/15 rounded-[var(--mq-radius,8px)] px-2 py-1.5 text-xs"
              />
            </label>
            <label className="block text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)] space-y-1">
              الاسم (اختياري)
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-[var(--mq-pine,#0F4C3A)]/15 rounded-[var(--mq-radius,8px)] px-2 py-1.5 text-xs"
              />
            </label>
            <label className="block text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)] space-y-1">
              نموذج التسعير
              <select
                value={pricingModel}
                onChange={(e) => setPricingModel(e.target.value as typeof pricingModel)}
                className="w-full border border-[var(--mq-pine,#0F4C3A)]/15 rounded-[var(--mq-radius,8px)] px-2 py-1.5 text-xs"
              >
                <option value="free">مجاني</option>
                <option value="one_time">شراء مرة واحدة</option>
                <option value="subscription">اشتراك</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--mq-text,#1F2937)]">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              تعيين كافتراضي للمنصة
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3 py-1.5 text-xs font-bold rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/15"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void publishUpload()}
                className="px-3 py-1.5 text-xs font-bold rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)] text-white"
              >
                نشر
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
