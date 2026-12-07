"use client";

import { useEffect, useState } from "react";
import { Wrench, Ban, Clock, AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { authFetch, getStoredToken, getStoredUser } from "@/lib/api";

export interface PageStatus {
  page_key?: string;
  is_active: boolean;
  status: "active" | "maintenance" | "disabled" | "coming_soon";
  status_message: string | null;
  name_ar: string;
  name_en: string;
  required_feature?: string | null;
}

interface PageGuardProps {
  pageKey: string;
  children: React.ReactNode;
}

const MANIFEST_CACHE_KEY = "muqtaren_manifest_cache_v1";
const MANIFEST_TTL_MS = 60_000;

let memoryManifest: { pages: PageStatus[]; fetchedAt: number } | null = null;
let inflightManifestPromise: Promise<PageStatus[]> | null = null;

const PUBLIC_FALLBACK_PAGES: Record<string, { name_ar: string; name_en: string }> = {
  auth_login: { name_ar: "تسجيل الدخول", name_en: "Login" },
  auth_register: { name_ar: "إنشاء حساب جديد", name_en: "Register" },
  page_terms: { name_ar: "الشروط والأحكام", name_en: "Terms & Conditions" },
  page_privacy: { name_ar: "سياسة الخصوصية", name_en: "Privacy Policy" },
  page_return_policy: { name_ar: "سياسة الإرجاع والاستبدال", name_en: "Return Policy" },
  storefront_about: { name_ar: "من نحن", name_en: "About Us" },
  storefront_contact: { name_ar: "تواصل معنا", name_en: "Contact Us" },
  storefront_shop: { name_ar: "المتجر", name_en: "Shop" },
  storefront_cart: { name_ar: "سلة المشتريات", name_en: "Cart" },
  storefront_checkout: { name_ar: "إتمام الطلب", name_en: "Checkout" },
  storefront_wishlist: { name_ar: "المفضلة", name_en: "Wishlist" },
  storefront_compare: { name_ar: "المقارنة", name_en: "Compare" },
};

function readCachedManifest(): PageStatus[] | null {
  const now = Date.now();
  if (memoryManifest && now - memoryManifest.fetchedAt < MANIFEST_TTL_MS) {
    return memoryManifest.pages;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(MANIFEST_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { pages?: PageStatus[]; fetchedAt?: number };
    if (Array.isArray(parsed?.pages) && typeof parsed?.fetchedAt === "number" && now - parsed.fetchedAt < MANIFEST_TTL_MS) {
      memoryManifest = { pages: parsed.pages, fetchedAt: parsed.fetchedAt };
      return parsed.pages;
    }
  } catch {
    // ignore cache errors
  }
  return null;
}

function writeCachedManifest(pages: PageStatus[]) {
  const entry = { pages, fetchedAt: Date.now() };
  memoryManifest = entry;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(entry));
    } catch {
      // ignore storage quota
    }
  }
}

async function fetchManifestOnce(signal?: AbortSignal): Promise<PageStatus[]> {
  const cached = readCachedManifest();
  if (cached) return cached;

  if (!inflightManifestPromise) {
    inflightManifestPromise = (async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await authFetch(`/api/system-pages/manifest`, {
          signal: signal ?? controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const val = await res.json();
        const pagesList: PageStatus[] = Array.isArray(val)
          ? val
          : Array.isArray(val?.pages)
            ? val.pages
            : [];
        if (pagesList.length > 0) {
          writeCachedManifest(pagesList);
        }
        return pagesList;
      } finally {
        clearTimeout(timeoutId);
        inflightManifestPromise = null;
      }
    })();
  }
  return inflightManifestPromise;
}

function getFallbackPage(pageKey: string): PageStatus | null {
  const info = PUBLIC_FALLBACK_PAGES[pageKey];
  if (!info) return null;
  return {
    page_key: pageKey,
    is_active: true,
    status: "active",
    status_message: null,
    name_ar: info.name_ar,
    name_en: info.name_en,
  };
}

function getCachedFeatures(): { isSuperAdmin: boolean; features: Record<string, boolean> | null } {
  const user = getStoredUser<{
    user_type?: string;
    tenant?: { plan?: { features_json?: Record<string, boolean> } };
  }>();
  if (!user) return { isSuperAdmin: false, features: null };
  if (user.user_type === "super_admin") return { isSuperAdmin: true, features: {} };
  if (user.tenant?.plan?.features_json) {
    return { isSuperAdmin: false, features: user.tenant.plan.features_json };
  }
  return { isSuperAdmin: false, features: null };
}

// ──────────────────────────────────────────────────────────────
// Overlay screens for each blocked state
// ──────────────────────────────────────────────────────────────
function MaintenanceScreen({ name, message }: { name: string; message: string | null }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-br from-amber-50 to-orange-50 px-4" dir="rtl">
      <div className="max-w-lg w-full text-center">
        <div className="relative mx-auto mb-8 w-32 h-32">
          <div className="absolute inset-0 bg-amber-100 rounded-full animate-ping opacity-30"></div>
          <div className="relative w-32 h-32 bg-amber-100 rounded-full flex items-center justify-center">
            <Wrench className="w-16 h-16 text-amber-500 animate-[spin_3s_linear_infinite]" />
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-lg border border-amber-100 p-10">
          <span className="inline-block bg-amber-100 text-amber-700 text-xs font-black px-4 py-1.5 rounded-full mb-4 tracking-wide">
            تحت الصيانة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "هذه الصفحة تخضع حالياً لأعمال الصيانة والتطوير. نعمل على تحسين تجربتك وسنعود قريباً."}
          </p>
          <div className="flex gap-3 justify-center">
            <Link
              href="/"
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-6 py-3 rounded-xl font-bold transition-colors"
            >
              <Home className="w-4 h-4" />
              العودة للرئيسية
            </Link>
            <button
              onClick={() => window.location.reload()}
              className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-6 py-3 rounded-xl font-bold transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة المحاولة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DisabledScreen({ name, message }: { name: string; message: string | null }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-br from-gray-50 to-slate-100 px-4" dir="rtl">
      <div className="max-w-lg w-full text-center">
        <div className="relative mx-auto mb-8 w-32 h-32">
          <div className="w-32 h-32 bg-gray-200 rounded-full flex items-center justify-center">
            <Ban className="w-16 h-16 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-lg border border-gray-100 p-10">
          <span className="inline-block bg-red-50 text-red-600 text-xs font-black px-4 py-1.5 rounded-full mb-4 tracking-wide">
            غير متاحة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "هذه الصفحة غير متاحة حالياً. يرجى التواصل مع إدارة المنصة أو المتجر لمعرفة المزيد."}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-gray-800 hover:bg-gray-900 text-white px-8 py-3 rounded-xl font-bold transition-colors"
          >
            <Home className="w-4 h-4" />
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

function ComingSoonScreen({ name, message }: { name: string; message: string | null }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-br from-violet-50 to-purple-50 px-4" dir="rtl">
      <div className="max-w-lg w-full text-center">
        <div className="relative mx-auto mb-8 w-32 h-32">
          <div className="absolute inset-0 bg-purple-100 rounded-full animate-pulse"></div>
          <div className="relative w-32 h-32 bg-purple-100 rounded-full flex items-center justify-center">
            <Clock className="w-16 h-16 text-purple-500" />
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-purple-100 p-10">
          <span className="inline-block bg-purple-100 text-purple-700 text-xs font-black px-4 py-1.5 rounded-full mb-4 tracking-wide">
            قريباً
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "نعمل على إطلاق هذه الصفحة قريباً. ترقبوا التحديث القادم."}
          </p>

          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-8 py-3 rounded-xl font-bold transition-colors"
          >
            <Home className="w-4 h-4" />
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

function NotActiveScreen({ message }: { message: string | null }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-br from-red-50 to-rose-50 px-4" dir="rtl">
      <div className="max-w-lg w-full text-center">
        <div className="w-32 h-32 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-8">
          <AlertTriangle className="w-16 h-16 text-red-400" />
        </div>
        <div className="bg-white rounded-3xl shadow-lg border border-red-100 p-10">
          <h1 className="text-2xl font-black text-gray-800 mb-3">الصفحة غير نشطة</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "تم إيقاف هذه الصفحة حالياً بواسطة إدارة المنصة."}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-8 py-3 rounded-xl font-bold transition-colors"
          >
            <Home className="w-4 h-4" />
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

function FeatureRequiredScreen({ featureKey, name }: { featureKey: string; name: string }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-br from-amber-50 to-yellow-50 px-4" dir="rtl">
      <div className="max-w-lg w-full text-center">
        <div className="w-32 h-32 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-8">
          <AlertTriangle className="w-16 h-16 text-amber-500" />
        </div>
        <div className="bg-white rounded-3xl shadow-lg border border-amber-200 p-10">
          <span className="inline-block bg-amber-100 text-amber-800 text-xs font-black px-4 py-1.5 rounded-full mb-4 tracking-wide">
            ترقية الباقة مطلوبة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name || "ميزة حصرية"}</h1>
          <p className="text-gray-600 leading-relaxed mb-6">
            هذه الصفحة تتطلب ميزة <strong className="text-amber-700 font-bold">({featureKey})</strong> غير المشمولة في باقتك الحالية. يرجى ترقية باقتك للوصول لهذه الإمكانية.
          </p>
          <div className="flex gap-3 justify-center">
            <Link
              href="/admin/subscription"
              className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-8 py-3 rounded-xl font-bold transition-colors shadow-sm"
            >
              ترقية الباقة الآن
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-6 py-3 rounded-xl font-bold transition-colors"
            >
              <Home className="w-4 h-4" />
              الرئيسية
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function PageLoadingSkeleton() {
  return (
    <div className="min-h-[50vh] max-w-6xl mx-auto px-4 py-10 space-y-6 animate-pulse" dir="rtl">
      <div className="h-8 w-56 bg-slate-200 rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-32 bg-slate-100 rounded-2xl border border-slate-200/70" />
        <div className="h-32 bg-slate-100 rounded-2xl border border-slate-200/70" />
        <div className="h-32 bg-slate-100 rounded-2xl border border-slate-200/70" />
      </div>
      <div className="h-48 bg-slate-100 rounded-2xl border border-slate-200/70" />
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// Main PageGuard Component
// ──────────────────────────────────────────────────────────────
export default function PageGuard({ pageKey, children }: PageGuardProps) {
  const isPublicFastTrack = Boolean(PUBLIC_FALLBACK_PAGES[pageKey]);

  const [pageData, setPageData] = useState<PageStatus | null>(() => {
    const cached = readCachedManifest();
    if (cached) {
      return cached.find((p) => p.page_key === pageKey) || getFallbackPage(pageKey);
    }
    return isPublicFastTrack ? getFallbackPage(pageKey) : null;
  });
  const [tenantFeatures, setTenantFeatures] = useState<Record<string, boolean> | null>(() => {
    const { features } = getCachedFeatures();
    return features;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (isPublicFastTrack) return false;
    const cached = readCachedManifest();
    return !cached;
  });
  const [hasAccess, setHasAccess] = useState<boolean | null>(() => {
    if (isPublicFastTrack) return true;
    const cached = readCachedManifest();
    if (!cached) return null;
    const found = cached.find((p) => p.page_key === pageKey);
    if (!found || !found.is_active || found.status !== "active") return false;
    if (!found.required_feature) return true;
    const { isSuperAdmin, features } = getCachedFeatures();
    if (isSuperAdmin) return true;
    if (features) return Boolean(features[found.required_feature]);
    return null;
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const token = getStoredToken();

    const validate = async () => {
      try {
        const manifestPromise = fetchManifestOnce(controller.signal).catch(async () => {
          const fallback = await authFetch(`/api/system-pages?page_key=${encodeURIComponent(pageKey)}`, {
            signal: controller.signal,
          });
          if (!fallback.ok) throw new Error("Page not found");
          const list = await fallback.json();
          return Array.isArray(list) ? (list as PageStatus[]) : [];
        });

        const mePromise = token
          ? authFetch(`/api/auth/me`, { signal: controller.signal })
              .then((res) => (res.ok ? res.json() : null))
              .catch(() => null)
          : Promise.resolve(null);

        const [pagesList, meValue] = await Promise.all([manifestPromise, mePromise]);
        if (!active) return;

        let foundPage = pagesList.find((p) => p.page_key === pageKey) || null;
        if (!foundPage && isPublicFastTrack) {
          foundPage = getFallbackPage(pageKey);
        }

        let features: Record<string, boolean> = getCachedFeatures().features ?? {};
        if (meValue) {
          if (meValue.tenant?.plan?.features_json) {
            features = { ...meValue.tenant.plan.features_json };
          }
          if (meValue.user?.user_type === "super_admin") {
            setPageData(foundPage);
            setHasAccess(true);
            setLoading(false);
            return;
          }
        }

        setPageData(foundPage);
        setTenantFeatures(features);

        if (!foundPage) {
          setHasAccess(false);
        } else if (!foundPage.is_active || foundPage.status !== "active") {
          setHasAccess(false);
        } else if (foundPage.required_feature && !features[foundPage.required_feature]) {
          setHasAccess(false);
        } else {
          setHasAccess(true);
        }
        setLoading(false);
      } catch (err: unknown) {
        if (!active) return;
        if ((err as { name?: string })?.name === "AbortError") {
          if (isPublicFastTrack) {
            setPageData(getFallbackPage(pageKey));
            setHasAccess(true);
            setLoading(false);
          }
          return;
        }
        if (isPublicFastTrack) {
          setPageData(getFallbackPage(pageKey));
          setHasAccess(true);
        } else {
          setHasAccess(false);
        }
        setLoading(false);
      }
    };

    void validate();

    return () => {
      active = false;
      controller.abort();
    };
  }, [pageKey, isPublicFastTrack]);

  if (loading) {
    return <PageLoadingSkeleton />;
  }

  if (!pageData) {
    return <NotActiveScreen message="هذه الصفحة غير مسجلة في نظام إدارة الصفحات." />;
  }

  if (!pageData.is_active) {
    return <NotActiveScreen message={pageData.status_message} />;
  }

  if (pageData.status === "maintenance") {
    return <MaintenanceScreen name={pageData.name_ar} message={pageData.status_message} />;
  }

  if (pageData.status === "disabled") {
    return <DisabledScreen name={pageData.name_ar} message={pageData.status_message} />;
  }

  if (pageData.status === "coming_soon") {
    return <ComingSoonScreen name={pageData.name_ar} message={pageData.status_message} />;
  }

  if (pageData.required_feature && tenantFeatures && !tenantFeatures[pageData.required_feature]) {
    return (
      <FeatureRequiredScreen
        featureKey={pageData.required_feature}
        name={pageData.name_ar}
      />
    );
  }

  if (hasAccess === false) {
    return <NotActiveScreen message={pageData.status_message || "غير مسموح بالوصول إلى هذه الصفحة."} />;
  }

  return <>{children}</>;
}
