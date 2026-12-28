"use client";

import {
  MapPin,
  Phone,
  Mail,
  Send,
  MessageSquare,
  MessageCircle,
  Clock,
  ExternalLink,
  Share2,
} from "lucide-react";
import { useState } from "react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

function safeExternalUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

function buildWhatsAppUrl(raw?: string | null): string | null {
  const digits = raw?.replace(/\D+/g, "") || "";
  if (!digits) return null;
  return `https://wa.me/${digits}`;
}

export default function ContactPage() {
  const { isTenantContext, store } = useStorefront();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [isSubmitted, setIsSubmitted] = useState(false);

  const contact = store?.contact;
  const social = contact?.social;

  const supportEmail =
    contact?.support_email?.trim() ||
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
    "support@muqtaren.com";
  const supportPhone =
    store?.phone?.trim() ||
    (!isTenantContext ? process.env.NEXT_PUBLIC_SUPPORT_PHONE || "" : "");
  const secondaryPhone = contact?.secondary_phone?.trim() || "";
  const whatsappNumber = contact?.whatsapp_number?.trim() || "";
  const whatsappUrl = buildWhatsAppUrl(whatsappNumber);
  const workingHours = contact?.working_hours?.trim() || "";
  const mapUrl = safeExternalUrl(contact?.map_url);
  const fullAddress = [store?.address, contact?.city, contact?.postal_code]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" — ");

  const socialItems = [
    { key: "instagram", label: "إنستغرام", url: safeExternalUrl(social?.instagram) },
    { key: "tiktok", label: "تيك توك", url: safeExternalUrl(social?.tiktok) },
    { key: "x", label: "إكس (تويتر)", url: safeExternalUrl(social?.x) },
    { key: "facebook", label: "فيسبوك", url: safeExternalUrl(social?.facebook) },
    { key: "snapchat", label: "سناب شات", url: safeExternalUrl(social?.snapchat) },
    { key: "youtube", label: "يوتيوب", url: safeExternalUrl(social?.youtube) },
  ].filter((item): item is { key: string; label: string; url: string } => Boolean(item.url));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitted(true);
    setFormData({ name: "", email: "", subject: "", message: "" });
  };

  return (
    <PageGuard pageKey="storefront_contact">
      <div className="bg-[#f9fafb] min-h-screen overflow-x-hidden">
        <div className="bg-[#0F4C3A] text-white py-16 sm:py-20">
          <div className="container mx-auto px-4 text-center">
            <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-5 mx-auto">
              <MessageSquare size={32} className="text-white" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">تواصل معنا</h1>
            <p className="text-white/85 max-w-2xl mx-auto text-sm sm:text-base">
              {isTenantContext
                ? `فريق ${store?.name || "المتجر"} جاهز للرد على استفساراتك وملاحظاتك.`
                : "فريق دعم مقترن كاشير جاهز للإجابة عن استفسارات المبيعات والدعم الفني."}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-12 max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Contact Info Cards */}
            <div className="space-y-5">
              {(supportPhone || secondaryPhone) && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <div className="w-12 h-12 bg-emerald-50 text-[#0F4C3A] rounded-xl flex items-center justify-center mb-4">
                    <Phone size={22} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-2">الدعم الهاتفي</h3>
                  <div className="flex flex-col items-start gap-1">
                    {supportPhone && (
                      <a
                        href={`tel:${supportPhone}`}
                        dir="ltr"
                        className="text-lg font-bold text-[#0F4C3A] hover:underline"
                      >
                        {supportPhone}
                      </a>
                    )}
                    {secondaryPhone && (
                      <a
                        href={`tel:${secondaryPhone}`}
                        dir="ltr"
                        className="text-sm font-semibold text-gray-600 hover:text-[#0F4C3A] hover:underline"
                      >
                        {secondaryPhone}
                      </a>
                    )}
                  </div>
                </div>
              )}

              {whatsappUrl && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-4">
                    <MessageCircle size={22} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-1">واتساب</h3>
                  <p className="text-xs text-gray-500 mb-2">
                    تواصل معنا مباشرة عبر تطبيق واتساب.
                  </p>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline"
                  >
                    <span>{whatsappNumber}</span>
                    <ExternalLink size={14} />
                  </a>
                </div>
              )}

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center mb-4">
                  <Mail size={22} />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-1">البريد الإلكتروني</h3>
                <p className="text-xs text-gray-500 mb-2">
                  أرسل استفسارك وسنرد عليك في أقرب وقت.
                </p>
                <a
                  href={`mailto:${supportEmail}`}
                  dir="ltr"
                  className="text-sm font-bold text-gray-800 hover:text-[#0F4C3A] break-all"
                >
                  {supportEmail}
                </a>
              </div>

              {(fullAddress || mapUrl) && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center mb-4">
                    <MapPin size={22} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-1">عنوان المتجر</h3>
                  {fullAddress && (
                    <p className="text-sm text-gray-600 leading-relaxed break-words">
                      {fullAddress}
                    </p>
                  )}
                  {mapUrl && (
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] hover:underline"
                    >
                      <span>عرض الموقع على الخريطة</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              )}

              {workingHours && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center mb-4">
                    <Clock size={22} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-1">ساعات العمل</h3>
                  <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line break-words">
                    {workingHours}
                  </p>
                </div>
              )}

              {socialItems.length > 0 && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <div className="w-12 h-12 bg-gray-100 text-gray-700 rounded-xl flex items-center justify-center mb-4">
                    <Share2 size={22} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-3">تابعنا على</h3>
                  <div className="flex flex-wrap gap-2">
                    {socialItems.map((item) => (
                      <a
                        key={item.key}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-800 hover:border-[#0F4C3A] hover:text-[#0F4C3A] transition-colors"
                      >
                        <span>{item.label}</span>
                        <ExternalLink size={12} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Contact Form */}
            <div className="lg:col-span-2">
              <div className="bg-white p-6 sm:p-10 rounded-3xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold text-gray-900 mb-2">أرسل لنا رسالة</h2>
                <p className="text-sm text-gray-500 mb-6">
                  املأ النموذج التالي وسيتواصل معك الفريق المختص خلال ساعات العمل.
                </p>

                {isSubmitted ? (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-8 text-center">
                    <div className="w-14 h-14 bg-[#0F4C3A] text-white rounded-full flex items-center justify-center mx-auto mb-4">
                      <Send size={24} />
                    </div>
                    <h3 className="text-xl font-bold mb-2">تم استلام رسالتك بنجاح!</h3>
                    <p className="text-sm mb-5">
                      شكراً لتواصلك معنا، سنقوم بمراجعة رسالتك والرد عليك قريباً.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsSubmitted(false)}
                      className="text-sm font-bold text-[#0F4C3A] underline"
                    >
                      إرسال رسالة أخرى
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                          الاسم الكامل *
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm"
                          placeholder="أدخل اسمك"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                          البريد الإلكتروني *
                        </label>
                        <input
                          type="email"
                          required
                          dir="ltr"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm text-left"
                          placeholder="name@example.com"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        الموضوع *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm"
                        placeholder="بخصوص ماذا تود التواصل؟"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        الرسالة *
                      </label>
                      <textarea
                        required
                        rows={5}
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm resize-none"
                        placeholder="اكتب تفاصيل استفسارك..."
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full md:w-auto bg-[#0F4C3A] text-white px-8 py-3.5 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Send size={18} />
                      <span>إرسال الرسالة</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
