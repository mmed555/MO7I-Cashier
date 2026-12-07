"use client";

import { useEffect, useState } from "react";
import { Wrench, Ban, Clock, AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { authFetch } from "@/lib/api";

export interface PageStatus {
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
            🔧 تحت الصيانة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "هذه الصفحة تخضع حالياً لأعمال الصيانة والتطوير. نعمل على تحسين تجربتك وسنعود قريباً!"}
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
            🚫 غير متاحة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "هذه الصفحة غير متاحة حالياً. يرجى التواصل مع إدارة المتجر لمعرفة المزيد."}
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
            ⏳ قريباً
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name}</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "نعمل على إطلاق هذه الصفحة قريباً. ترقبوا التحديث القادم!"}
          </p>

          <div className="flex justify-center gap-2 mb-6">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="w-2 h-2 bg-purple-400 rounded-full animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>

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
            ⭐ ترقية الباقة مطلوبة
          </span>
          <h1 className="text-2xl font-black text-gray-800 mb-3">{name || "ميزة حصرية"}</h1>
          <p className="text-gray-600 leading-relaxed mb-6">
            هذه الصفحة تتطلب ميزة <strong className="text-amber-700 font-bold">({featureKey})</strong> غير المشمولة في باقتك الحالية. يرجى ترقية باقتك للوصول لهذه الإمكانية.
          </p>
          <div className="flex gap-3 justify-center">
            <Link
              href="/pricing"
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

// ──────────────────────────────────────────────────────────────
// Main PageGuard Component
// ──────────────────────────────────────────────────────────────
export default function PageGuard({ pageKey, children }: PageGuardProps) {
  const [pageData, setPageData] = useState<PageStatus | null>(null);
  const [tenantFeatures, setTenantFeatures] = useState<Record<string, boolean> | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    // Fetch both page status manifest and current tenant active features
    Promise.allSettled([
      authFetch(`/api/system-pages/manifest?page_key=${encodeURIComponent(pageKey)}`, {
        signal: controller.signal,
      }).then(async (res) => {
        if (!res.ok) {
          // Fallback to list query
          const fallback = await authFetch(`/api/system-pages?page_key=${encodeURIComponent(pageKey)}`, {
            signal: controller.signal,
          });
          if (!fallback.ok) throw new Error("Page not found");
          return fallback.json();
        }
        return res.json();
      }),
      authFetch(`/api/auth/me`, { signal: controller.signal }).then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([pageResult, meResult]) => {
        let foundPage: PageStatus | null = null;
        if (pageResult.status === "fulfilled" && pageResult.value) {
          const val = pageResult.value;
          const pagesList = Array.isArray(val)
            ? val
            : Array.isArray(val?.pages)
            ? val.pages
            : null;

          if (pagesList) {
            foundPage = pagesList.find((p: any) => p.page_key === pageKey) || null;
          } else if (val?.page_key === pageKey) {
            foundPage = val;
          }
        }

        // Essential core auth pages are active by default unless explicitly disabled
        const isCoreAuthPage = pageKey === "auth_login" || pageKey === "auth_register";
        if (!foundPage && isCoreAuthPage) {
          foundPage = {
            is_active: true,
            status: "active",
            status_message: null,
            name_ar: pageKey === "auth_login" ? "تسجيل الدخول" : "إنشاء حساب جديد",
            name_en: pageKey === "auth_login" ? "Login" : "Register",
          };
        }

        let features: Record<string, boolean> = {};
        if (meResult.status === "fulfilled" && meResult.value) {
          const userTenant = meResult.value.tenant;
          if (userTenant?.plan?.features_json) {
            features = { ...userTenant.plan.features_json };
          }
          // If super admin user without tenant, grant full access
          if (meResult.value.user?.user_type === "super_admin") {
            setHasAccess(true);
            setLoading(false);
            return;
          }
        }

        setPageData(foundPage);
        setTenantFeatures(features);

        // Fail-closed checks:
        if (!foundPage) {
          // If page manifest is loaded and page does not exist → fail closed
          setHasAccess(false);
        } else if (!foundPage.is_active || foundPage.status !== "active") {
          setHasAccess(false);
        } else if (foundPage.required_feature && !features[foundPage.required_feature]) {
          setHasAccess(false);
        } else {
          setHasAccess(true);
        }

        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          const isCoreAuthPage = pageKey === "auth_login" || pageKey === "auth_register";
          if (isCoreAuthPage) {
            setPageData({
              is_active: true,
              status: "active",
              status_message: null,
              name_ar: pageKey === "auth_login" ? "تسجيل الدخول" : "إنشاء حساب جديد",
              name_en: pageKey === "auth_login" ? "Login" : "Register",
            });
            setHasAccess(true);
          } else {
            setHasAccess(false);
          }
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [pageKey]);

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-gray-200 border-t-[#0F4C3A] rounded-full animate-spin" />
      </div>
    );
  }

  // Fails closed if page does not exist or access is denied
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
