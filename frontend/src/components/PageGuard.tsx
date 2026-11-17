"use client";

import { useEffect, useState } from "react";
import { Wrench, Ban, Clock, AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";

interface PageStatus {
  is_active: boolean;
  status: "active" | "maintenance" | "disabled" | "coming_soon";
  status_message: string | null;
  name_ar: string;
  name_en: string;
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
        {/* Animated icon */}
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

          {/* Decorative dots */}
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
          <h1 className="text-2xl font-black text-gray-800 mb-3">الصفحة غير موجودة</h1>
          <p className="text-gray-500 leading-relaxed mb-6">
            {message || "هذه الصفحة غير نشطة حالياً."}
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

// ──────────────────────────────────────────────────────────────
// Main PageGuard Component
// ──────────────────────────────────────────────────────────────
export default function PageGuard({ pageKey, children }: PageGuardProps) {
  const [pageData, setPageData] = useState<PageStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`http://localhost:8001/api/system-pages?page_key=${pageKey}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Page not found");
        return res.json();
      })
      .then((pages: PageStatus[]) => {
        // API returns array; filter by page_key
        const found = Array.isArray(pages)
          ? pages.find((p: any) => p.page_key === pageKey)
          : null;
        setPageData(found || null);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setFetchError(true);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [pageKey]);

  // While loading, show a minimal skeleton (invisible to user — fast fetch)
  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-gray-200 border-t-[#008e5c] rounded-full animate-spin" />
      </div>
    );
  }

  // If API is unreachable or page_key not found → show content (fail-open for availability)
  if (fetchError || !pageData) {
    return <>{children}</>;
  }

  // Page is disabled completely (is_active = false)
  if (!pageData.is_active) {
    return <NotActiveScreen message={pageData.status_message} />;
  }

  // Page is active but has a special status
  switch (pageData.status) {
    case "maintenance":
      return <MaintenanceScreen name={pageData.name_ar} message={pageData.status_message} />;
    case "disabled":
      return <DisabledScreen name={pageData.name_ar} message={pageData.status_message} />;
    case "coming_soon":
      return <ComingSoonScreen name={pageData.name_ar} message={pageData.status_message} />;
    case "active":
    default:
      return <>{children}</>;
  }
}
