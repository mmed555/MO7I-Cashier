"use client";

import { useEffect, useState } from "react";
import { Save, Sparkles, ArrowRight } from "lucide-react";
import Link from "next/link";
import { authFetch } from "@/lib/api";

export default function SuperAdminNovaSettingsPage() {
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    authFetch("/api/settings?group=nova")
      .then((res) => res.json())
      .then((data) => {
        if (data?.nova_base_url) setBaseUrl(String(data.nova_base_url));
        if (data?.nova_model) setModel(String(data.nova_model));
        if (data?.nova_api_key) setApiKey("");
      })
      .catch(() => setError("تعذر تحميل إعدادات نوفا."))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await authFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group: "nova",
          settings: {
            nova_base_url: baseUrl,
            nova_model: model,
            nova_api_key: apiKey,
          },
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "فشل الحفظ");
      }
      setMessage("تم حفظ إعدادات مزود نوفا للمنصة بنجاح.");
      setApiKey("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="max-w-2xl mx-auto p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Sparkles className="h-8 w-8 text-emerald-700" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">إعدادات مزود نوفا</h1>
          <p className="text-sm text-gray-500">OpenAI-compatible — المنصة</p>
        </div>
      </div>
      <p className="text-sm text-gray-600">
        مفتاح المنصة الافتراضي (PlatformNovaKey). المتاجر في باقة Enterprise يمكنها استخدامه أو إعداد مفتاح
        خاص (BYOK).
      </p>

      {loading ? (
        <p className="text-gray-500">جاري التحميل...</p>
      ) : (
        <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <label className="block space-y-1">
            <span className="text-sm font-medium text-gray-800">عنوان API (Base URL)</span>
            <input
              type="url"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="https://api.openai.com/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-gray-800">الموديل</span>
            <input
              type="text"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-gray-800">مفتاح API</span>
            <input
              type="password"
              autoComplete="new-password"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="اتركه فارغاً للإبقاء على المفتاح الحالي"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "جاري الحفظ..." : "حفظ الإعدادات"}
          </button>
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
        </div>
      )}

      <Link
        href="/super-admin/settings"
        className="inline-flex items-center gap-1 text-sm text-emerald-800 hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى إعدادات المنصة
      </Link>
    </div>
  );
}