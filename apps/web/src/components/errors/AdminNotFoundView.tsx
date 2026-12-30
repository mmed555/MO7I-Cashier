import Link from "next/link";
import {
  Activity,
  BarChart3,
  Building2,
  Compass,
  LayoutDashboard,
  Package,
  Palette,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { BackButton } from "./BackButton";

export interface AdminNotFoundViewProps {
  variant?: "admin" | "super-admin";
  fullPage?: boolean;
}

const ADMIN_QUICK_LINKS = [
  { href: "/admin/products", label: "المنتجات", icon: Package },
  { href: "/admin/sales/invoices", label: "الفواتير", icon: ReceiptText },
  { href: "/admin/reports/sales", label: "التقارير", icon: BarChart3 },
  { href: "/admin/settings", label: "الإعدادات", icon: Settings },
];

const SUPER_ADMIN_QUICK_LINKS = [
  { href: "/super-admin/tenants", label: "المتاجر", icon: Building2 },
  { href: "/super-admin/health", label: "حالة النظام", icon: Activity },
  { href: "/super-admin/themes", label: "الثيمات", icon: Palette },
  { href: "/super-admin/plans", label: "الباقات", icon: ShieldCheck },
];

export function AdminNotFoundView({
  variant = "admin",
  fullPage = false,
}: AdminNotFoundViewProps) {
  const isSuperAdmin = variant === "super-admin";

  const primaryHref = isSuperAdmin ? "/super-admin" : "/admin";
  const primaryLabel = isSuperAdmin ? "العودة إلى لوحة المنصة" : "العودة إلى لوحة التحكم";
  const secondaryHref = isSuperAdmin ? "/super-admin/tenants" : "/admin/pos";
  const secondaryLabel = isSuperAdmin ? "إدارة المتاجر" : "فتح نقطة البيع (POS)";
  const SecondaryIcon = isSuperAdmin ? Building2 : ShoppingCart;
  const badgeText = isSuperAdmin ? "بوابة إدارة المنصة · خطأ 404" : "الإدارة الداخلية · خطأ 404";
  const quickLinks = isSuperAdmin ? SUPER_ADMIN_QUICK_LINKS : ADMIN_QUICK_LINKS;

  return (
    <div
      dir="rtl"
      className={
        fullPage
          ? "min-h-dvh bg-[var(--mq-canvas,#F8FAFC)] dark:bg-[#081b14] flex items-center justify-center px-4 py-12"
          : "min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-10"
      }
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#0e261d] shadow-sm">
        <div className="h-1.5 w-full bg-gradient-to-l from-[#0F4C3A] via-[#22C55E] to-[#F6C667]" />

        <div className="p-7 sm:p-10 text-center">
          <div className="flex justify-center mb-6">
            <div className="dark:hidden">
              <MuqtarinLogo
                size={32}
                wordmarkVariant="dark"
                layout="horizontal"
                productName={isSuperAdmin ? "Platform Console" : "MUQTAREN Cashier"}
              />
            </div>
            <div className="hidden dark:block">
              <MuqtarinLogo
                size={32}
                wordmarkVariant="light"
                layout="horizontal"
                productName={isSuperAdmin ? "Platform Console" : "MUQTAREN Cashier"}
              />
            </div>
          </div>

          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#22C55E] border border-[#0F4C3A]/15 dark:border-[#22C55E]/25">
            <Compass size={32} strokeWidth={1.8} />
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 dark:bg-[#22C55E]/15 border border-emerald-200/70 dark:border-[#22C55E]/30 px-3.5 py-1 text-xs font-bold text-[#0F4C3A] dark:text-[#86EFAC] mb-4">
            <span>{badgeText}</span>
          </div>

          <p className="text-6xl sm:text-7xl font-black tracking-tight text-[#0F4C3A]/15 dark:text-white/10 select-none leading-none mb-2">
            404
          </p>

          <h1 className="text-2xl sm:text-3xl font-black text-[#1F2937] dark:text-[#F8FAFC] mb-3">
            الصفحة الإدارية غير موجودة
          </h1>
          <p className="mx-auto max-w-lg text-sm sm:text-base text-[#334155] dark:text-[#8fa89e] leading-relaxed mb-8">
            {isSuperAdmin
              ? "تعذّر العثور على شاشة الإدارة المطلوبة داخل لوحة تحكم المنصة. ربما تم تحديث الرابط أو نقل الصفحة إلى قسم آخر."
              : "تعذّر العثور على الصفحة أو السجل المطلوب داخل لوحة إدارة المتجر. تحقّق من صحة الرابط أو انتقل سريعاً إلى أحد الأقسام الرئيسية."}
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 mb-8">
            <Link
              href={primaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-lg bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0b3a2c] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0e261d]"
            >
              <LayoutDashboard size={16} />
              <span>{primaryLabel}</span>
            </Link>
            <Link
              href={secondaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-emerald-50 dark:bg-[#133327] text-[#0F4C3A] dark:text-[#86EFAC] border border-emerald-200/80 dark:border-[#22C55E]/30 text-sm font-bold hover:bg-emerald-100/70 dark:hover:bg-[#164233] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0e261d]"
            >
              <SecondaryIcon size={16} />
              <span>{secondaryLabel}</span>
            </Link>
            <BackButton fallbackHref={primaryHref} className="w-full sm:w-auto" />
          </div>

          <div className="border-t border-gray-100 dark:border-white/10 pt-6">
            <p className="text-xs font-bold text-gray-500 dark:text-[#8fa89e] mb-3">
              انتقال سريع
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#081b14]/60 px-3 py-2 text-xs font-bold text-[#334155] dark:text-gray-200 hover:border-[#0F4C3A]/40 dark:hover:border-[#22C55E]/40 hover:text-[#0F4C3A] dark:hover:text-[#86EFAC] transition-colors"
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
