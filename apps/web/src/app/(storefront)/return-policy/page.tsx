"use client";

import Link from "next/link";
import { Undo2, Clock, AlertTriangle, CheckCircle2, ShieldAlert, Truck, ShieldCheck } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function ReturnPolicyPage() {
  const { isTenantContext, store, storeHref } = useStorefront();
  const brandName = isTenantContext ? store?.name || "المتجر" : "مقترن كاشير";
  const customReturnPolicy = isTenantContext
    ? store?.policies?.return_policy?.trim() || ""
    : "";
  const customReturnSummary = isTenantContext
    ? store?.policies?.return_policy_summary?.trim() || ""
    : "";
  const customShippingPolicy = isTenantContext
    ? store?.policies?.shipping_policy?.trim() || ""
    : "";
  const customWarrantyPolicy = isTenantContext
    ? store?.policies?.warranty_policy?.trim() || ""
    : "";

  const policies = isTenantContext
    ? [
        {
          icon: <Clock size={28} />,
          title: "مدة الاسترجاع المسموحة",
          color: "bg-blue-50 text-blue-600",
          desc: "يمكن طلب إرجاع المنتجات غير القابلة للتلف خلال 3 أيام من الاستلام بشرط سلامة العبوة الأصلية وتوفر رقم الفاتورة.",
        },
        {
          icon: <AlertTriangle size={28} />,
          title: "المنتجات الاستهلاكية والطازجة",
          color: "bg-orange-50 text-orange-600",
          desc: "المنتجات سريعة التلف تُستبدل أو تُسترجع فوراً في حال وصولها تالفة أو غير مطابقة للطلب وقت الاستلام.",
        },
        {
          icon: <ShieldAlert size={28} />,
          title: "حالات لا يقبل فيها الإرجاع",
          color: "bg-red-50 text-red-600",
          desc: "لا يشمل الإرجاع المنتجات المفتوحة أو المستخدمة أو التي تضررت نتيجة سوء التخزين بعد التسليم.",
        },
        {
          icon: <CheckCircle2 size={28} />,
          title: "آلية استرداد المبلغ",
          color: "bg-emerald-50 text-[#0F4C3A]",
          desc: "بعد مراجعة المرتجع، يتم رد المبلغ بنفس وسيلة الدفع أو إضافته كرصيد في حساب العميل لدى المتجر.",
        },
      ]
    : [
        {
          icon: <Clock size={28} />,
          title: "الفترة التجريبية والإلغاء",
          color: "bg-blue-50 text-blue-600",
          desc: "تبدأ أي باقة بفترة تجربة مجانية 14 يوماً بدون التزام مالي، ويمكنك إلغاء الاشتراك قبل التجديد في أي وقت.",
        },
        {
          icon: <AlertTriangle size={28} />,
          title: "الخطط السنوية والشهرية",
          color: "bg-orange-50 text-orange-600",
          desc: "يمكن طلب استرداد قيمة الاشتراك السنوي خلال أول 14 يوماً من التفعيل في حال لم يناسب النظام احتياج نشاطك.",
        },
        {
          icon: <ShieldAlert size={28} />,
          title: "الرسوم غير القابلة للاسترداد",
          color: "bg-red-50 text-red-600",
          desc: "خدمات التخصيص أو الأجهزة الخارجية المشتراة من أطراف ثالثة تخضع لشروط المورد ولا تشملها رسوم الاشتراك البرمجي.",
        },
        {
          icon: <CheckCircle2 size={28} />,
          title: "تقديم طلب المراجعة",
          color: "bg-emerald-50 text-[#0F4C3A]",
          desc: "يتم معالجة طلبات الاسترداد المعتمدة خلال 5 إلى 10 أيام عمل على نفس وسيلة الدفع الأصلية.",
        },
      ];

  return (
    <PageGuard pageKey="page_return_policy">
      <div className="bg-[#f9fafb] min-h-screen">
        <div className="bg-gray-900 text-white py-16 sm:py-20">
          <div className="container mx-auto px-4 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-5">
              <Undo2 size={32} className="text-emerald-400" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">
              سياسة الإرجاع والاستبدال
            </h1>
            <p className="text-gray-300 max-w-2xl text-sm sm:text-base">
              {customReturnSummary ||
                `نحرص في ${brandName} على وضوح سياسات الاسترجاع والاستبدال لحفظ حقوق جميع الأطراف.`}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-14 max-w-5xl">
          {customReturnPolicy ? (
            <div className="bg-white rounded-3xl p-7 sm:p-10 shadow-sm border border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 mb-4 pb-3 border-b border-gray-100">
                {`سياسة الإرجاع والاستبدال الخاصة بـ ${brandName}`}
              </h2>
              <div className="text-gray-700 leading-8 text-sm sm:text-base whitespace-pre-line break-words">
                {customReturnPolicy}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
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
                  <h2 className="text-xl font-bold text-gray-900 mb-3">{policy.title}</h2>
                  <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
                    {policy.desc}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(customShippingPolicy || customWarrantyPolicy) && (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-7">
              {customShippingPolicy && (
                <div className="bg-white rounded-3xl p-7 shadow-sm border border-gray-100">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Truck size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">سياسة الشحن والتوصيل</h2>
                  </div>
                  <p className="text-gray-600 leading-relaxed text-sm sm:text-base whitespace-pre-line break-words">
                    {customShippingPolicy}
                  </p>
                </div>
              )}
              {customWarrantyPolicy && (
                <div className="bg-white rounded-3xl p-7 shadow-sm border border-gray-100">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#0F4C3A] flex items-center justify-center shrink-0">
                      <ShieldCheck size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">سياسة الضمان</h2>
                  </div>
                  <p className="text-gray-600 leading-relaxed text-sm sm:text-base whitespace-pre-line break-words">
                    {customWarrantyPolicy}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="mt-12 bg-red-50 border border-red-100 rounded-3xl p-8 text-center max-w-3xl mx-auto">
            <h3 className="text-xl font-bold text-red-950 mb-3">هل لديك طلب استرجاع أو استفسار؟</h3>
            <p className="text-red-800 mb-6 text-sm sm:text-base">
              تواصل معنا وأرفق رقم الفاتورة وسيتابع فريق الدعم طلبك مباشرة.
            </p>
            <Link
              href={storeHref("/contact")}
              className="inline-block bg-red-600 text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-red-700 transition-colors"
            >
              تقديم طلب عبر صفحة التواصل
            </Link>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
