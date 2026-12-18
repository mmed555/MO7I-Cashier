"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Palette, RefreshCw, Check, Upload } from "lucide-react";
import {
  storefrontThemesApi,
  type StorefrontCatalogTheme,
  type StorefrontThemeInstance,
} from "@/lib/storefront-themes-api";

export default function StorefrontThemesMarketplacePage() {
  const [catalog, setCatalog] = useState<StorefrontCatalogTheme[]>([]);
  const [instances, setInstances] = useState<StorefrontThemeInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [customFile, setCustomFile] = useState<File | null>(null);

  const load = async () => {
    setLoading(true);
    setMessage(null);
    const errors: string[] = [];
    try {
      const c = await storefrontThemesApi.catalog();
      setCatalog(c.data ?? []);
    } catch (err: unknown) {
      setCatalog([]);
      errors.push(err instanceof Error ? err.message : "تعذر تحميل الكتالوج");
    }
    try {
      const i = await storefrontThemesApi.instances();
      setInstances(i.data ?? []);
    } catch (err: unknown) {
      setInstances([]);
      errors.push(err instanceof Error ? err.message : "تعذر تحميل الثيمات المثبتة");
    }
    if (errors.length > 0) {
      setMessage(errors.join(" — "));
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const install = async (id: number) => {
    setBusyId(id);
    try {
      await storefrontThemesApi.installFree(id);
      setMessage("تم تثبيت الثيم المجاني");
      await load();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل التثبيت");
    } finally {
      setBusyId(null);
    }
  };

  const activate = async (id: number) => {
    setBusyId(id);
    try {
      await storefrontThemesApi.activate(id);
      setMessage("تم تفعيل الثيم");
      await load();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل التفعيل");
    } finally {
      setBusyId(null);
    }
  };

  const uploadCustom = async () => {
    if (!customFile) return;
    setBusyId(-1);
    try {
      await storefrontThemesApi.customUpload(customFile);
      setMessage("تم رفع الثيم الخاص");
      setCustomFile(null);
      await load();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "فشل الرفع");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[var(--mq-text,#1F2937)] flex items-center gap-2">
            <Palette className="w-5 h-5 text-[var(--mq-pine,#0F4C3A)]" />
            سوق ثيمات المتجر
          </h1>
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)] mt-1">
            ثبّت ثيماً مجانياً أو ارفع حزمة خاصة — يخص واجهة المتجر فقط.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/15"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          تحديث
        </button>
      </div>

      {message && (
        <p className="text-xs font-bold text-[var(--mq-pine,#0F4C3A)] bg-[var(--mq-canvas,#F8FAFC)] px-3 py-2 rounded-[var(--mq-radius,8px)]">
          {message}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold text-[var(--mq-text,#1F2937)]">الكتالوج</h2>
        {loading ? (
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)]">جاري التحميل…</p>
        ) : catalog.length === 0 ? (
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)]">لا توجد ثيمات منشورة بعد.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.map((theme) => (
              <article
                key={theme.id}
                className="border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] bg-white p-3 space-y-2"
              >
                <h3 className="text-sm font-extrabold">{theme.name}</h3>
                <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">{theme.description || theme.handle}</p>
                <p className="text-[10px] font-bold text-[var(--mq-pine,#0F4C3A)]">{theme.pricing_model}</p>
                {theme.pricing_model === "free" && (
                  <button
                    type="button"
                    disabled={busyId === theme.id}
                    onClick={() => void install(theme.id)}
                    className="text-xs font-bold px-3 py-1.5 rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)] text-white"
                  >
                    تثبيت مجاني
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold text-[var(--mq-text,#1F2937)]">الثيمات المثبتة</h2>
        {instances.length === 0 ? (
          <p className="text-xs text-[var(--mq-text-muted,#4B5563)]">لا توجد نسخ مثبتة.</p>
        ) : (
          <ul className="space-y-2">
            {instances.map((inst) => (
              <li
                key={inst.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--mq-radius,8px)] bg-white px-3 py-2"
              >
                <div>
                  <p className="text-sm font-extrabold text-[var(--mq-text,#1F2937)]">{inst.name}</p>
                  {inst.is_active && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--mq-emerald-text,#16a34a)]">
                      <Check className="w-3 h-3" /> نشط
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  {!inst.is_active && (
                    <button
                      type="button"
                      disabled={busyId === inst.id}
                      onClick={() => void activate(inst.id)}
                      className="text-xs font-bold px-2.5 py-1.5 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20"
                    >
                      تفعيل
                    </button>
                  )}
                  <Link
                    href={`/admin/storefront/themes/${inst.id}/customize`}
                    className="text-xs font-bold px-2.5 py-1.5 rounded-[var(--mq-radius,8px)] bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-pine,#0F4C3A)]"
                  >
                    تخصيص
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2 border border-dashed border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] p-3">
        <h2 className="text-sm font-extrabold flex items-center gap-2">
          <Upload className="w-4 h-4" />
          رفع ثيم خاص
        </h2>
        <input
          type="file"
          accept=".zip,application/zip"
          onChange={(e) => setCustomFile(e.target.files?.[0] ?? null)}
          className="text-xs"
        />
        <button
          type="button"
          disabled={!customFile || busyId === -1}
          onClick={() => void uploadCustom()}
          className="text-xs font-bold px-3 py-1.5 rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)] text-white disabled:opacity-50"
        >
          رفع
        </button>
      </section>
    </div>
  );
}
