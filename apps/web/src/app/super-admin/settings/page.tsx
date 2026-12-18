"use client";

import React, { useEffect, useState } from "react";
import { Settings, Save, Image as ImageIcon } from "lucide-react";
import Alert from "../../../components/Alert";
import { authFetch } from "@/lib/api";
import {
  SaPageHeader,
  SaPanel,
  SaPanelHeader,
  SaButton,
} from "@/components/super-admin";
import { FaviconAssetGrid, LogoAssetGrid } from "./logo-asset-grids";

const DEFAULT_LOGOS = {
  logoLarge: "/brand/logo-horizontal.png",
  logoMedium: "/brand/logo-horizontal.png",
  logoSmall: "/brand/muqtaren-symbol.svg",
  logoHorizontal: "/brand/logo-horizontal.png",
  logoSquare: "/logo-square.png",
  fav512: "/fav-512.png",
  fav256: "/fav-256.png",
  fav128: "/fav-128.png",
  fav64: "/fav-64.png",
  fav32: "/fav-32.png",
  fav16: "/fav-16.png",
};

/**
 * Platform logo assets only.
 * Storefront theming belongs to the theme marketplace (Shopify-like), not here.
 * Admin chrome stays on fixed MUQTAREN tokens (`--mq-*`).
 */
export default function PlatformLogoSettingsPage() {
  const [logoTab, setLogoTab] = useState<"logos" | "favicons">("logos");
  const [saving, setSaving] = useState(false);
  const [logos, setLogos] = useState(DEFAULT_LOGOS);
  const [toast, setToast] = useState<{
    type: "success" | "danger" | "warning" | "info";
    title: string;
    description?: string;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    authFetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data === "object") {
          setLogos((prev) => ({
            ...prev,
            ...Object.fromEntries(
              Object.keys(prev).map((key) => [key, data[key] ?? prev[key as keyof typeof prev]]),
            ),
          }));
        }
      })
      .catch((err) => console.error("Error loading logo settings:", err));
  }, []);

  const handleChange = (key: string, value: string) => {
    setLogos((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const response = await authFetch("/api/settings", {
        method: "POST",
        body: JSON.stringify(logos),
      });
      if (response.ok) {
        setToast({
          type: "success",
          title: "تم الحفظ",
          description: "تم تحديث شعارات وأيقونات المنصة.",
        });
      } else {
        setToast({
          type: "danger",
          title: "فشل الحفظ",
          description: "تعذر حفظ الشعارات. حاول مرة أخرى.",
        });
      }
    } catch (e) {
      console.error(e);
      setToast({
        type: "danger",
        title: "خطأ اتصال",
        description: "تعذر الوصول إلى الخادم.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-5xl" dir="rtl">
      {toast && (
        <div className="fixed top-6 start-6 z-50 w-96 max-w-[calc(100vw-3rem)] shadow-lg animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert
            type={toast.type}
            title={toast.title}
            description={toast.description}
            onClose={() => setToast(null)}
          />
        </div>
      )}

      <SaPageHeader
        icon={Settings}
        title="شعارات المنصة"
        description="أصول الشعار والأيقونة لهوية MUQTAREN على مستوى المنصة. تخصيص واجهة المتجر يتم عبر متجر الثيمات — واجهة الإدارة ثابتة."
        actions={
          <SaButton onClick={handleSave} disabled={saving}>
            <Save className="w-3.5 h-3.5" />
            {saving ? "جاري الحفظ..." : "حفظ الشعارات"}
          </SaButton>
        }
      />

      <SaPanel flush>
        <SaPanelHeader
          title="الأصول البصرية"
          description="أحجام متعددة للشعار وأيقونات المتصفح/التطبيق."
          actions={
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--mq-text-muted,#4B5563)]">
              <ImageIcon className="w-3.5 h-3.5" />
              منصة فقط · ليس ثيم متجر
            </span>
          }
        />

        <div className="p-4 space-y-4">
          <div className="flex gap-1 border-b border-[var(--mq-pine,#0F4C3A)]/10">
            {(
              [
                ["logos", "شعارات"],
                ["favicons", "أيقونات"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLogoTab(id)}
                className={`px-3 py-2 text-xs font-bold border-b-2 -mb-px transition-colors ${
                  logoTab === id
                    ? "border-[var(--mq-pine,#0F4C3A)] text-[var(--mq-pine,#0F4C3A)]"
                    : "border-transparent text-[var(--mq-text-muted,#4B5563)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {logoTab === "logos" ? (
            <LogoAssetGrid idPrefix="platform" values={logos} onChange={handleChange} />
          ) : (
            <FaviconAssetGrid idPrefix="platform" values={logos} onChange={handleChange} />
          )}
        </div>
      </SaPanel>
    </div>
  );
}
