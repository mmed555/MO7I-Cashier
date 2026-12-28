"use client";

import Link from "next/link";
import { Target, ShieldCheck, Truck, Clock, Store, Layers } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

export default function AboutPage() {
  const { isTenantContext, store, storeHref } = useStorefront();
  const brandName = isTenantContext ? store?.name || "المتجر" : "مقترن كاشير";
  const tagline = isTenantContext ? store?.tagline?.trim() || "" : "";
  const customAboutUs = isTenantContext ? store?.about_us?.trim() || "" : "";
  const coverUrl = isTenantContext
    ? resolveMediaPreviewUrl(store?.logos?.storefront_cover)
    : null;

  const features = isTenantContext
    ? [
        {
          icon: <Store size={28} />,
          title: "تشكيلة متنوعة ومحدثة",
          desc: "منتجات مختارة بعناية مع تحديث فوري للأسعار والكميات المتوفرة.",
          color: "bg-emerald-50 text-[#0F4C3A]",
        },
        {
          icon: <Truck size={28} />,
          title: "تجهيز وتوصيل سريع",
          desc: "معالجة مباشرة للطلبات من نقطة البيع لضمان وصولها في أسرع وقت.",
          color: "bg-blue-50 text-blue-600",
        },
        {
          icon: <ShieldCheck size={28} />,
          title: "أسعار واضحة وشفافة",
          desc: "تفاصيل الفاتورة والضريبة واضحة قبل تأكيد الطلب دون رسوم خفية.",
          color: "bg-orange-50 text-orange-600",
        },
        {
          icon: <Clock size={28} />,
          title: "متابعة مستمرة",
          desc: "إمكانية متابعة حالة طلباتك والتواصل مع فريق المتجر بسهولة.",
          color: "bg-purple-50 text-purple-600",
        },
      ]
    : [
        {
          icon: <Layers size={28} />,
          title: "نظام متكامل للتجارة",
          desc: "نقاط بيع، إدارة مخزون، محاسبة، ومتجر إلكتروني متزامن في منصة واحدة.",
          color: "bg-emerald-50 text-[#0F4C3A]",
        },
        {
          icon: <ShieldCheck size={28} />,
          title: "امتثال وموثوقية",
          desc: "دعم الفوترة الضريبية، صلاحيات الفريق، وسجلات تدقيق كاملة لكل عملية.",
          color: "bg-blue-50 text-blue-600",
        },
        {
          icon: <Truck size={28} />,
          title: "إدارة الفروع والتوصيل",
          desc: "ربط فروعك ومناديب التوصيل والمبيعات الإلكترونية في لوحة تحكم موحدة.",
          color: "bg-orange-50 text-orange-600",
        },
        {
          icon: <Clock size={28} />,
          title: "عمل مستمر بدون انقطاع",
          desc: "البيع مستمر حتى عند ضعف الإنترنت مع مزامنة تلقائية عند عودة الاتصال.",
          color: "bg-purple-50 text-purple-600",
        },
      ];

  return (
    <PageGuard pageKey="storefront_about">
      <div className="bg-[#f9fafb] min-h-screen">
        <div
          className="relative bg-[#0F4C3A] text-white py-20 overflow-hidden"
          style={
            coverUrl
              ? {
                  backgroundImage: `linear-gradient(rgba(15, 76, 58, 0.82), rgba(15, 76, 58, 0.88)), url(${coverUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined
          }
        >
          <div className="container mx-auto px-4 text-center relative z-10">
            <h1 className="text-3xl sm:text-5xl font-black mb-4">من نحن</h1>
            <p className="text-base sm:text-lg text-white/85 max-w-2xl mx-auto leading-relaxed">
              {tagline
                ? tagline
                : isTenantContext
                  ? `${brandName} يقدم تجربة تسوق إلكترونية مباشرة ومرتبطة لحظياً بالمخزون ونظام نقاط البيع.`
                  : "مقترن كاشير منصة عربية سحابية متكاملة لإدارة نقاط البيع والمخزون والمحاسبة والمتاجر الإلكترونية."}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-14 max-w-6xl">
          {customAboutUs && (
            <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-gray-100 mb-10">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">
                {`نبذة عن ${brandName}`}
              </h2>
              <p className="text-gray-700 text-sm sm:text-base leading-8 whitespace-pre-line break-words">
                {customAboutUs}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-14">
            <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-gray-100">
              <Store size={36} className="text-[#0F4C3A] mb-5" />
              <h2 className="text-2xl font-bold text-gray-900 mb-3">رسالتنا</h2>
              <p className="text-gray-600 leading-relaxed">
                {isTenantContext
                  ? `نسعى في ${brandName} لتقديم تجربة طلب سهلة وسريعة لعملائنا، مع وضوح كامل في الأسعار وتوافر المنتجات.`
                  : "تمكين التجار وأصحاب الأنشطة التجارية في العالم العربي بأدوات تشغيل ومبيعات دقيقة وسهلة الاستخدام دون تعقيد تقني."}
              </p>
            </div>

            <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-gray-100">
              <Target size={36} className="text-orange-500 mb-5" />
              <h2 className="text-2xl font-bold text-gray-900 mb-3">رؤيتنا</h2>
              <p className="text-gray-600 leading-relaxed">
                {isTenantContext
                  ? `أن يكون ${brandName} خيارك الأول للتسوق اليومي الموثوق مع خدمة عملاء سريعة واستجابة فورية.`
                  : "توحيد تجربة البيع داخل الفرع وعبر الإنترنت في بنية واحدة سريعة وآمنة تساعد كل متجر على النمو."}
              </p>
            </div>
          </div>

          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
              {`لماذا تختار ${brandName}؟`}
            </h2>
            <p className="text-gray-500 text-sm sm:text-base">
              نلتزم بالوضوح والسرعة في كل خطوة.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
            {features.map((feature, idx) => (
              <div
                key={idx}
                className="bg-white p-7 rounded-2xl shadow-sm border border-gray-100 text-center"
              >
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5 ${feature.color}`}
                >
                  {feature.icon}
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>

          <div className="text-center">
            <Link
              href={storeHref(isTenantContext ? "/shop" : "/register")}
              className="inline-flex items-center justify-center bg-[#0F4C3A] text-white px-8 py-3.5 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
            >
              {isTenantContext ? "تصفح المنتجات الآن" : "ابدأ تجربتك المجانية"}
            </Link>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
