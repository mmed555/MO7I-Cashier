import Link from "next/link";
import { ArrowLeft, Home, MessageCircle, ShoppingBag, ShoppingCart, Store } from "lucide-react";
import type { StorefrontStoreInfo } from "@/components/storefront/StorefrontProvider";
import { BackButton } from "./BackButton";

export interface StorefrontNotFoundViewProps {
  store?: StorefrontStoreInfo | null;
  fullPage?: boolean;
}

function safeBrandColor(color?: string | null): string {
  if (!color) return "#0F4C3A";
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : "#0F4C3A";
}

export function StorefrontNotFoundView({
  store = null,
  fullPage = false,
}: StorefrontNotFoundViewProps) {
  const brandColor = safeBrandColor(store?.primary_color);
  const storeName = store?.name?.trim() || "المتجر";
  const logoUrl = store?.logo_url || store?.logos?.logo_primary || null;

  return (
    <div
      dir="rtl"
      className={
        fullPage
          ? "min-h-dvh bg-[#F8FAFC] dark:bg-[#081b14] flex items-center justify-center px-4 py-16"
          : "min-h-[60dvh] bg-[#F8FAFC] dark:bg-[#081b14] flex items-center justify-center px-4 py-14"
      }
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#0e261d] shadow-sm p-8 sm:p-12 text-center">
        <div
          className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-gray-100 dark:border-white/10 overflow-hidden shadow-xs"
          style={{ backgroundColor: `${brandColor}14`, color: brandColor }}
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={storeName}
              className="h-full w-full object-contain p-1.5"
            />
          ) : (
            <Store size={30} strokeWidth={1.8} />
          )}
        </div>

        <p
          className="text-7xl sm:text-8xl font-black tracking-tight select-none leading-none mb-2 opacity-15"
          style={{ color: brandColor }}
        >
          404
        </p>

        <h1 className="text-2xl sm:text-3xl font-black text-[#1F2937] dark:text-[#F8FAFC] mb-3">
          عذراً، لم نجد هذه الصفحة
        </h1>
        <p className="mx-auto max-w-md text-sm sm:text-base text-[#334155] dark:text-[#8fa89e] leading-relaxed mb-8">
          يبدو أن المنتج أو الصفحة التي تبحث عنها في{" "}
          <span className="font-bold text-[#1F2937] dark:text-white">{storeName}</span>{" "}
          غير متاحة حالياً أو تم تحديث رابطها. يمكنك متابعة التسوق بسهولة من الروابط التالية.
        </p>

        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 mb-7">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-lg text-white text-sm font-bold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2"
            style={{ backgroundColor: brandColor }}
          >
            <Home size={16} />
            <span>العودة للرئيسية</span>
          </Link>
          <Link
            href="/shop"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-gray-100 dark:bg-[#133327] text-gray-800 dark:text-gray-100 text-sm font-bold hover:bg-gray-200 dark:hover:bg-[#164233] transition-colors"
          >
            <ShoppingBag size={16} />
            <span>تصفح المنتجات</span>
            <ArrowLeft size={15} />
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 border-t border-gray-100 dark:border-white/10 pt-5 text-xs font-bold text-[#334155] dark:text-[#8fa89e]">
          <Link
            href="/cart"
            className="inline-flex items-center gap-1.5 hover:text-[#0F4C3A] dark:hover:text-[#86EFAC] transition-colors"
          >
            <ShoppingCart size={14} />
            <span>سلة التسوق</span>
          </Link>
          <span className="text-gray-300 dark:text-white/20" aria-hidden>
            •
          </span>
          <Link
            href="/contact"
            className="inline-flex items-center gap-1.5 hover:text-[#0F4C3A] dark:hover:text-[#86EFAC] transition-colors"
          >
            <MessageCircle size={14} />
            <span>تواصل معنا</span>
          </Link>
          <span className="text-gray-300 dark:text-white/20" aria-hidden>
            •
          </span>
          <BackButton
            fallbackHref="/"
            label="الرجوع"
            className="h-auto px-0 py-0 border-0 bg-transparent dark:bg-transparent shadow-none hover:bg-transparent dark:hover:bg-transparent text-xs font-bold hover:text-[#0F4C3A] dark:hover:text-[#86EFAC]"
          />
        </div>
      </div>
    </div>
  );
}
