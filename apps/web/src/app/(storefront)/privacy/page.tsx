"use client";

import Link from "next/link";
import { Shield, Lock, Eye, CheckCircle2 } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function PrivacyPolicyPage() {
  const { isTenantContext, store, storeHref } = useStorefront();
  const brandName = isTenantContext ? store?.name || "المتجر" : "مقترن كاشير";
  const customPrivacyPolicy = isTenantContext
    ? store?.policies?.privacy_policy?.trim() || ""
    : "";

  const policies = [
    {
      icon: <Eye size={28} />,
      title: "المعلومات التي نجمعها",
      color: "bg-blue-50 text-blue-600",
      items: isTenantContext
        ? [
            "بيانات التواصل والتوصيل: الاسم، رقم الجوال، البريد الإلكتروني، والعنوان.",
            "تفاصيل الطلبات وسجل المشتريات اللازمة لإتمام الخدمة.",
            "بيانات الجلسة الأساسية لتحسين سرعة واستقرار التصفح.",
          ]
        : [
            "بيانات الحساب والنشاط التجاري عند التسجيل في المنصة.",
            "سجلات الفواتير والمخزون المملوكة حصرياً لحساب المتجر.",
            "البيانات التقنية اللازمة لأمان الحساب ومراقبة الأداء.",
          ],
    },
    {
      icon: <Shield size={28} />,
      title: "كيف نستخدم معلوماتك؟",
      color: "bg-emerald-50 text-[#0F4C3A]",
      items: isTenantContext
        ? [
            "معالجة طلباتك وتجهيزها وتوصيلها بدقة.",
            "التواصل معك بخصوص حالة الطلب أو التعديلات المطلوبة.",
            "الرد على استفسارات خدمة العملاء وتقديم الدعم.",
          ]
        : [
            "تشغيل نظام نقاط البيع والمخزون والتقارير المالية للمتجر.",
            "توفير الدعم الفني وتأمين الوصول للحسابات والصلاحيات.",
            "الامتثال للمتطلبات النظامية والمحاسبية المعتمدة.",
          ],
    },
    {
      icon: <Lock size={28} />,
      title: "أمن وحماية البيانات",
      color: "bg-orange-50 text-orange-600",
      items: [
        "لا نبيع أو نؤجر بياناتك الشخصية لأي طرف ثالث إطلاقاً.",
        "نستخدم اتصالات مشفرة وعزل كامل لبيانات كل متجر على حدة.",
        "يحق لك طلب تحديث بياناتك أو حذفها وفق الأنظمة المعمول بها.",
      ],
    },
  ];

  return (
    <PageGuard pageKey="page_privacy">
      <div className="bg-[#f9fafb] min-h-screen">
        <div className="bg-gray-900 text-white py-16 sm:py-20">
          <div className="container mx-auto px-4 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-5">
              <Shield size={32} className="text-emerald-400" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">سياسة الخصوصية</h1>
            <p className="text-gray-300 max-w-2xl text-sm sm:text-base">
              {`في ${brandName}، نلتزم بحماية خصوصيتك وبياناتك بأعلى معايير الأمان والشفافية.`}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-14 max-w-6xl">
          {customPrivacyPolicy ? (
            <div className="bg-white rounded-3xl p-7 sm:p-10 shadow-sm border border-gray-100 max-w-4xl mx-auto">
              <h2 className="text-xl font-bold text-gray-900 mb-4 pb-3 border-b border-gray-100">
                {`سياسة الخصوصية الخاصة بـ ${brandName}`}
              </h2>
              <div className="text-sm sm:text-base text-gray-700 leading-8 whitespace-pre-line break-words">
                {customPrivacyPolicy}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
              {policies.map((policy, index) => (
                <div
                  key={index}
                  className="bg-white rounded-3xl p-7 shadow-sm border border-gray-100"
                >
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 ${policy.color}`}
                  >
                    {policy.icon}
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 mb-5">{policy.title}</h2>
                  <ul className="space-y-3.5">
                    {policy.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-gray-600">
                        <CheckCircle2 size={18} className="text-[#0F4C3A] shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div className="mt-12 bg-blue-50 border border-blue-100 rounded-3xl p-8 text-center max-w-3xl mx-auto">
            <h3 className="text-xl font-bold text-blue-950 mb-3">هل لديك استفسار حول بياناتك؟</h3>
            <p className="text-blue-800 mb-6 text-sm sm:text-base">
              يسعدنا الرد على أي أسئلة تتعلق بالخصوصية أو إدارة البيانات.
            </p>
            <Link
              href={storeHref("/contact")}
              className="inline-block bg-blue-600 text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-blue-700 transition-colors"
            >
              تواصل مع فريق الخصوصية
            </Link>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
