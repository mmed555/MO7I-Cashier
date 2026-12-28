"use client";

import Link from "next/link";
import { Clock, ExternalLink, Mail, MapPin, MessageCircle, Phone, Store } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

function safeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export default function Footer() {
  const { store, loading, categories, storeHref } = useStorefront();
  const storeName = store?.name || (loading ? "" : "المتجر الإلكتروني");
  const rawLogo = store?.logos?.logo_primary || store?.logo_url || null;
  const logoSrc = rawLogo ? resolveMediaPreviewUrl(rawLogo) || rawLogo : null;
  const tagline = store?.tagline?.trim() || "";
  const aboutSnippet = store?.about_us?.trim()
    ? store.about_us.trim().slice(0, 160) + (store.about_us.trim().length > 160 ? "…" : "")
    : "";
  const fullAddress = [store?.address, store?.contact?.city, store?.contact?.postal_code]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .join("، ");
  const mapUrl = safeExternalUrl(store?.contact?.map_url);
  const whatsappClean = (store?.contact?.whatsapp_number || "").replace(/[^\d]/g, "");
  const supportEmail = store?.contact?.support_email?.trim() || "";
  const secondaryPhone = store?.contact?.secondary_phone?.trim() || "";
  const workingHours = store?.contact?.working_hours?.trim() || "";

  const socialItems = [
    { key: "instagram", label: "Instagram", url: safeExternalUrl(store?.contact?.social?.instagram) },
    { key: "tiktok", label: "TikTok", url: safeExternalUrl(store?.contact?.social?.tiktok) },
    { key: "x", label: "X", url: safeExternalUrl(store?.contact?.social?.x) },
    { key: "facebook", label: "Facebook", url: safeExternalUrl(store?.contact?.social?.facebook) },
    { key: "snapchat", label: "Snapchat", url: safeExternalUrl(store?.contact?.social?.snapchat) },
    { key: "youtube", label: "YouTube", url: safeExternalUrl(store?.contact?.social?.youtube) },
  ].filter((item): item is { key: string; label: string; url: string } => Boolean(item.url));

  return (
    <footer className="bg-[#f9fafb] border-t border-gray-200 pt-14 pb-8 mt-16">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Column 1: Tenant Brand */}
          <div>
            <Link href={storeHref("/")} className="inline-flex items-center gap-3 mb-4">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt={storeName}
                  className="h-12 w-12 rounded-xl object-contain bg-white border border-gray-200 p-1 shrink-0"
                />
              ) : (
                <div className="h-11 w-11 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                  <Store size={20} />
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span className="font-black text-lg text-gray-900 leading-tight">{storeName}</span>
                {store?.store_name_en && (
                  <span className="text-xs font-medium text-gray-500" dir="ltr">
                    {store.store_name_en}
                  </span>
                )}
              </div>
            </Link>
            <p className="text-gray-600 text-sm leading-relaxed">
              {tagline || aboutSnippet || `تسوق مباشرة من ${storeName} مع متابعة فورية لحالة طلبك ودعم مباشر.`}
            </p>

            {socialItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mt-4">
                {socialItems.map((s) => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:border-[#0F4C3A] hover:text-[#0F4C3A] transition-colors"
                  >
                    <span>{s.label}</span>
                    <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">روابط سريعة</h4>
            <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
              <li>
                <Link href={storeHref("/shop")} className="hover:text-[#0F4C3A] transition-colors">
                  تصفح المتجر
                </Link>
              </li>
              <li>
                <Link href={storeHref("/about")} className="hover:text-[#0F4C3A] transition-colors">
                  من نحن
                </Link>
              </li>
              <li>
                <Link href={storeHref("/account/orders")} className="hover:text-[#0F4C3A] transition-colors">
                  تتبع طلباتك
                </Link>
              </li>
              <li>
                <Link href={storeHref("/returns")} className="hover:text-[#0F4C3A] transition-colors">
                  سياسة الاستبدال والاسترجاع
                </Link>
              </li>
              <li>
                <Link href={storeHref("/privacy")} className="hover:text-[#0F4C3A] transition-colors">
                  سياسة الخصوصية
                </Link>
              </li>
              <li>
                <Link href={storeHref("/terms")} className="hover:text-[#0F4C3A] transition-colors">
                  الشروط والأحكام
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Dynamic Categories */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">الأقسام</h4>
            {categories.length > 0 ? (
              <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
                {categories.slice(0, 6).map((cat) => (
                  <li key={cat.id}>
                    <Link
                      href={storeHref(`/shop?category=${encodeURIComponent(cat.name)}`)}
                      className="hover:text-[#0F4C3A] transition-colors"
                    >
                      {cat.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
                <li>
                  <Link href={storeHref("/shop")} className="hover:text-[#0F4C3A] transition-colors">
                    جميع المنتجات
                  </Link>
                </li>
                <li>
                  <Link href={storeHref("/wishlist")} className="hover:text-[#0F4C3A] transition-colors">
                    قائمة المفضلة
                  </Link>
                </li>
                <li>
                  <Link href={storeHref("/cart")} className="hover:text-[#0F4C3A] transition-colors">
                    سلة المشتريات
                  </Link>
                </li>
              </ul>
            )}
          </div>

          {/* Column 4: Full Tenant Contact */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">تواصل مع المتجر</h4>
            <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
              {fullAddress && (
                <li className="flex items-start gap-2.5">
                  <MapPin size={17} className="text-[#0F4C3A] mt-0.5 shrink-0" />
                  <div>
                    <span>{fullAddress}</span>
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs font-bold text-[#0F4C3A] hover:underline mt-0.5"
                      >
                        عرض على الخريطة
                      </a>
                    )}
                  </div>
                </li>
              )}
              {store?.phone && (
                <li className="flex items-center gap-2.5">
                  <Phone size={17} className="text-[#0F4C3A] shrink-0" />
                  <a href={`tel:${store.phone}`} dir="ltr" className="hover:text-[#0F4C3A]">
                    {store.phone}
                  </a>
                </li>
              )}
              {secondaryPhone && (
                <li className="flex items-center gap-2.5">
                  <Phone size={17} className="text-gray-400 shrink-0" />
                  <a href={`tel:${secondaryPhone}`} dir="ltr" className="hover:text-[#0F4C3A]">
                    {secondaryPhone}
                  </a>
                </li>
              )}
              {whatsappClean && (
                <li className="flex items-center gap-2.5">
                  <MessageCircle size={17} className="text-emerald-600 shrink-0" />
                  <a
                    href={`https://wa.me/${whatsappClean}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="hover:text-emerald-700 font-medium"
                  >
                    {store?.contact?.whatsapp_number}
                  </a>
                </li>
              )}
              {supportEmail && (
                <li className="flex items-center gap-2.5">
                  <Mail size={17} className="text-[#0F4C3A] shrink-0" />
                  <a href={`mailto:${supportEmail}`} dir="ltr" className="hover:text-[#0F4C3A] break-all">
                    {supportEmail}
                  </a>
                </li>
              )}
              {workingHours && (
                <li className="flex items-start gap-2.5">
                  <Clock size={17} className="text-[#0F4C3A] mt-0.5 shrink-0" />
                  <span>{workingHours}</span>
                </li>
              )}
              <li className="pt-1">
                <Link
                  href={storeHref("/contact")}
                  className="inline-flex items-center justify-center rounded-xl border border-[#0F4C3A] px-4 py-2 text-xs font-bold text-[#0F4C3A] hover:bg-[#0F4C3A] hover:text-white transition-colors"
                >
                  إرسال رسالة أو استفسار
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-gray-200 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-gray-500">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-center sm:text-start">
            <p>© {new Date().getFullYear()} {storeName}. جميع الحقوق محفوظة.</p>
            <span className="hidden sm:inline text-gray-300">|</span>
            <a
              href="https://cashier.muqtaren.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-[#0F4C3A] hover:underline"
            >
              <img
                src="/brand/muqtaren-symbol.svg"
                alt="مقترن كاشير"
                className="h-4 w-auto"
              />
              <span>تم بواسطة مقترن كاشير</span>
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-600">
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">الدفع عند الاستلام</span>
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">مدى / فيزا</span>
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">تحويل بنكي</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
