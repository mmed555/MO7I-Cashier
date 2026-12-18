"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ImageIcon, Save, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { authFetch } from "@/lib/api";

export default function SuperAdminMediaSearchSettingsPage() {
  const [apiKey, setApiKey] = useState("");
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    authFetch("/api/settings?group=media_search")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const val = typeof data?.serper_api_key === "string" && data.serper_api_key.trim() !== ""
          ? data.serper_api_key
          : null;
        setMaskedKey(val);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل إعدادات مزود بحث الصور.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (clearKey = false) => {
    if (!clearKey && !apiKey.trim()) {
      setError("أدخل مفتاح Serper API الجديد أولاً.");
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await authFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group: "media_search",
          settings: {
            serper_api_key: clearKey ? "" : apiKey.trim(),
          },
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || "فشل حفظ الإعدادات");
      }

      const nextMasked =
        typeof body?.settings?.serper_api_key === "string" && body.settings.serper_api_key.trim() !== ""
          ? body.settings.serper_api_key
          : null;
      setMaskedKey(nextMasked);
      setApiKey("");
      setMessage(
        clearKey
          ? "تم مسح مفتاح Serper الخاص بالمنصة."
          : "تم حفظ وتشفير مفتاح Serper للمنصة بنجاح."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="max-w-2xl mx-auto p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-[#0F4C3A] flex items-center justify-center shrink-0">
          <ImageIcon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">إعدادات بحث صور المنتجات (Serper)</h1>
          <p className="text-sm text-gray-500">
            مفتاح المنصة الاحتياطي لبحث صور المنتجات بالاسم (الطبقة الثالثة بعد المكتبة المشتركة و Open Food Facts)
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-[#0A3A2C] space-y-1.5 leading-relaxed">
        <div className="font-black flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>آلية العمل الهجينة (Waterfall + Quota + BYOK)</span>
        </div>
        <p>
          1. البحث يبدأ مجاناً في <strong>مكتبة مقترن المشتركة</strong> ثم <strong>Open Food Facts</strong> دون استهلاك الرصيد.
        </p>
        <p>
          2. عند عدم كفاية النتائج، يُستخدم هذا المفتاح مع كاش 24 ساعة وفق الحصة الشهرية المحددة لكل باقة في{" "}
          <Link href="/super-admin/plans" className="underline font-black">
            منشئ الباقات
          </Link>
          ، أو مفتاح المتجر الخاص (BYOK) إن وُجد.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">جاري التحميل...</p>
      ) : (
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between text-xs bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5">
            <span className="font-bold text-gray-700">حالة مفتاح المنصة الحالي:</span>
            {maskedKey ? (
              <span className="font-mono font-bold text-emerald-700" dir="ltr">
                مفعّل ({maskedKey})
              </span>
            ) : (
              <span className="font-bold text-amber-700">غير مُعدّ حالياً</span>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-gray-800">مفتاح Serper API (google.serper.dev)</span>
            <input
              type="password"
              dir="ltr"
              autoComplete="new-password"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-emerald-700"
              placeholder={
                maskedKey ? "أدخل مفتاحاً جديداً لاستبدال المفتاح المحفوظ" : "أدخل مفتاح Serper API"
              }
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSave(false)}
              disabled={saving || !apiKey.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "جاري الحفظ..." : "حفظ المفتاح المشفّر"}
            </button>

            {maskedKey && (
              <button
                type="button"
                onClick={() => void handleSave(true)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                مسح مفتاح المنصة
              </button>
            )}
          </div>

          {message ? <p className="text-sm font-bold text-emerald-700">{message}</p> : null}
          {error ? <p className="text-sm font-bold text-red-600">{error}</p> : null}
        </div>
      )}

      <Link
        href="/super-admin/settings"
        className="inline-flex items-center gap-1 text-sm font-bold text-emerald-800 hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى إعدادات المنصة
      </Link>
    </div>
  );
}
