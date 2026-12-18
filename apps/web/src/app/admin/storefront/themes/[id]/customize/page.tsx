"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, Save, UploadCloud } from "lucide-react";
import { storefrontThemesApi, type StorefrontThemeInstance } from "@/lib/storefront-themes-api";

export default function ThemeCustomizePage() {
  const params = useParams<{ id: string }>();
  const instanceId = Number(params.id);
  const [instance, setInstance] = useState<StorefrontThemeInstance | null>(null);
  const [draftJson, setDraftJson] = useState("{}");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await storefrontThemesApi.instances();
        const found = (res.data ?? []).find((row) => row.id === instanceId) ?? null;
        if (cancelled) return;
        setInstance(found);
        setDraftJson(JSON.stringify(found?.draft_overrides ?? {}, null, 2));
      } catch (err: unknown) {
        if (!cancelled) setMessage(err instanceof Error ? err.message : "تعذر التحميل");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [instanceId]);

  const saveDraft = async () => {
    setBusy(true);
    try {
      const parsed = JSON.parse(draftJson) as Record<string, unknown>;
      const res = await storefrontThemesApi.updateDraft(instanceId, parsed);
      setInstance(res.data);
      setMessage("تم حفظ المسودة");
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل حفظ المسودة");
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      const res = await storefrontThemesApi.publish(instanceId);
      setInstance(res.data);
      setMessage("تم النشر إلى المتجر الحي");
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل النشر");
    } finally {
      setBusy(false);
    }
  };

  const preview = async () => {
    setBusy(true);
    try {
      const res = await storefrontThemesApi.previewToken(instanceId);
      const token = res.data.token;
      window.open(`/store?theme_preview=${encodeURIComponent(token)}`, "_blank", "noopener,noreferrer");
      setMessage("تم فتح المعاينة برمز مؤقت");
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل إنشاء رمز المعاينة");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/admin/storefront/themes"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)]"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            العودة للثيمات
          </Link>
          <h1 className="text-xl font-extrabold text-[var(--mq-text,#1F2937)] mt-1">
            محرر الثيم {instance ? `— ${instance.name}` : `#${instanceId}`}
          </h1>
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)]">
            مسودة / نشر / معاينة (ثلاث لوحات مبسّطة في هذه النسخة).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveDraft()}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20"
          >
            <Save className="w-3.5 h-3.5" />
            حفظ المسودة
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void preview()}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-[var(--mq-radius,8px)] border border-[var(--mq-emerald,#22C55E)]/30 text-[var(--mq-emerald-text,#16a34a)]"
          >
            <Eye className="w-3.5 h-3.5" />
            معاينة
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void publish()}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)] text-white"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            نشر
          </button>
        </div>
      </div>

      {message && (
        <p className="text-xs font-bold px-3 py-2 rounded-[var(--mq-radius,8px)] bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-pine,#0F4C3A)]">
          {message}
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] bg-white p-3 text-xs space-y-2">
          <h2 className="font-extrabold text-[var(--mq-text,#1F2937)]">القوالب / الأقسام</h2>
          <p className="text-[var(--mq-text-muted,#4B5563)]">index (من الحزمة)</p>
          <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">
            التحرير التفصيلي للأقسام يأتي من مخطط الحزمة؛ هنا تعدّل overrides JSON بأمان.
          </p>
        </div>
        <div className="border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] bg-[var(--mq-canvas,#F8FAFC)] p-3 text-xs">
          <h2 className="font-extrabold text-[var(--mq-text,#1F2937)] mb-2">معاينة المتجر</h2>
          <p className="text-[var(--mq-text-muted,#4B5563)]">
            استخدم زر المعاينة لفتح الواجهة برمز مسودة مؤقت (`theme_preview`).
          </p>
        </div>
        <div className="border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] bg-white p-3 space-y-2">
          <h2 className="text-xs font-extrabold text-[var(--mq-text,#1F2937)]">إعدادات المسودة (JSON)</h2>
          <textarea
            value={draftJson}
            onChange={(e) => setDraftJson(e.target.value)}
            rows={16}
            className="w-full font-mono text-[11px] border border-[var(--mq-pine,#0F4C3A)]/15 rounded-[var(--mq-radius,8px)] p-2"
            dir="ltr"
          />
        </div>
      </div>
    </div>
  );
}
