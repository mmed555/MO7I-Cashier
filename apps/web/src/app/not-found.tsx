import { headers } from "next/headers";
import Link from "next/link";
import { ArrowLeft, Home, LogIn, ShoppingBag } from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { AdminNotFoundView } from "@/components/errors/AdminNotFoundView";
import { BackButton } from "@/components/errors/BackButton";
import { StorefrontNotFoundView } from "@/components/errors/StorefrontNotFoundView";
import StorefrontShell from "@/components/storefront/StorefrontShell";
import { fetchInitialStorefrontCatalog } from "@/lib/storefront-server";

export const dynamic = "force-dynamic";

export default async function NotFoundPage() {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") || "";
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");

  // Internal Super Admin console
  if (pathname === "/super-admin" || pathname.startsWith("/super-admin/")) {
    return <AdminNotFoundView variant="super-admin" fullPage />;
  }

  // Internal Store Admin panel
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <AdminNotFoundView variant="admin" fullPage />;
  }

  // Customer tenant storefront hosts (e.g. elbasha.muqtaren.com/missing) or /store
  if (tenantSlug || customDomain || pathname === "/store" || pathname.startsWith("/store/")) {
    const initialCatalog = await fetchInitialStorefrontCatalog({
      slug: tenantSlug,
      customDomain,
    });

    return (
      <StorefrontShell
        initialTenantSlug={tenantSlug}
        initialCustomDomain={customDomain}
        initialCatalog={initialCatalog}
        forceStorefrontChrome
      >
        <StorefrontNotFoundView store={initialCatalog?.store ?? null} />
      </StorefrontShell>
    );
  }

  // Platform landing / public host fallback
  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-[var(--mq-canvas,#F8FAFC)] dark:bg-[#081b14] flex items-center justify-center px-4 py-16"
    >
      <div className="relative max-w-lg w-full overflow-hidden bg-white dark:bg-[#0e261d] rounded-3xl border border-gray-200/80 dark:border-white/10 shadow-sm text-center">
        <div className="h-1.5 w-full bg-gradient-to-l from-[#0F4C3A] via-[#22C55E] to-[#F6C667]" />
        <div className="p-8 sm:p-12">
          <div className="flex justify-center mb-6">
            <div className="dark:hidden">
              <MuqtarinLogo size={34} wordmarkVariant="dark" layout="horizontal" />
            </div>
            <div className="hidden dark:block">
              <MuqtarinLogo size={34} wordmarkVariant="light" layout="horizontal" />
            </div>
          </div>

          <p className="text-7xl font-black tracking-tight text-[#0F4C3A]/15 dark:text-white/10 select-none leading-none mb-2">
            404
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1F2937] dark:text-[#F8FAFC] mb-3">
            عذراً، الصفحة غير موجودة
          </h1>
          <p className="text-sm sm:text-base text-[#334155] dark:text-[#8fa89e] leading-relaxed mb-8">
            الرابط الذي حاولت الوصول إليه غير متاح أو ربما تم نقله. يمكنك العودة إلى الصفحة الرئيسية أو تسجيل الدخول إلى حسابك.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-lg bg-[#0F4C3A] text-white font-bold text-sm hover:bg-[#0b3a2c] transition-colors"
            >
              <Home size={16} />
              <span>الصفحة الرئيسية</span>
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-emerald-50 dark:bg-[#133327] text-[#0F4C3A] dark:text-[#86EFAC] border border-emerald-200/80 dark:border-[#22C55E]/30 font-bold text-sm hover:bg-emerald-100/70 dark:hover:bg-[#164233] transition-colors"
            >
              <LogIn size={16} />
              <span>تسجيل الدخول</span>
            </Link>
            <Link
              href="/store"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-gray-100 dark:bg-[#133327] text-gray-800 dark:text-gray-100 font-bold text-sm hover:bg-gray-200 dark:hover:bg-[#164233] transition-colors"
            >
              <ShoppingBag size={16} />
              <span>معاينة المتجر</span>
              <ArrowLeft size={15} />
            </Link>
          </div>

          <div className="mt-6">
            <BackButton
              fallbackHref="/"
              className="h-9 border-0 bg-transparent dark:bg-transparent shadow-none hover:bg-transparent dark:hover:bg-transparent text-xs text-gray-500 dark:text-[#8fa89e]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
