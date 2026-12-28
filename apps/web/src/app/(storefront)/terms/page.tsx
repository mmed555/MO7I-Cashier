"use client";

import Link from "next/link";
import { FileText, UserCheck, CreditCard, RefreshCcw, Copyright } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function TermsPage() {
  const { isTenantContext, store, storeHref } = useStorefront();
  const brandName = isTenantContext ? store?.name || "المتجر" : "مقترن كاشير";
  const customTerms = isTenantContext
    ? store?.policies?.terms_conditions?.trim() || ""
    : "";

  const terms = [
    {
      icon: <UserCheck size={26} />,
      title: "الحساب والتسجيل",
      desc: "يجب تقديم بيانات دقيقة ومحدثة عند التسجيل أو إتمام الطلب، مع الحفاظ على سرية بيانات الدخول الخاصة بك.",
    },
    {
      icon: <CreditCard size={26} />,
      title: "الأسعار والفوترة",
      desc: isTenantContext
        ? "تعرض الأسعار بعملة المتجر المعتمدة وتشمل أو تُضاف إليها الضريبة حسب إعدادات المتجر المعلنة قبل تأكيد الطلب."
        : "تُحتسب اشتراكات المنصة وفق الباقة المختارة ودورة الفوترة الشهرية أو السنوية المعلنة في صفحة الأسعار.",
    },
    {
      icon: <RefreshCcw size={26} />,
      title: "الإلغاء والاسترجاع",
      desc: isTenantContext
        ? "تخضع طلبات الاسترجاع والاستبدال لسياسة الإرجاع الخاصة بالمتجر وفترة السماح المعلنة."
        : "يمكن تعديل الباقة أو إلغاء التجديد في أي وقت من لوحة التحكم وفق سياسة الاسترجاع المعلنة.",
    },
    {
      icon: <Copyright size={26} />,
      title: "حقوق الملكية الفكرية",
      desc: `جميع العلامات التجارية والمحتوى والبرمجيات المرتبطة بـ ${brandName} محمية بموجب الأنظمة المعمول بها ولا يجوز نسخها أو استغلالها دون إذن.`,
    },
  ];

  return (
    <PageGuard pageKey="page_terms">
      <div className="bg-[#f9fafb] min-h-screen">
        <div className="bg-white border-b border-gray-100 py-14">
          <div className="container mx-auto px-4 text-center">
            <div className="inline-flex items-center justify-center p-4 bg-orange-50 text-orange-500 rounded-full mb-5">
              <FileText size={34} />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-gray-900 mb-4">
              الشروط والأحكام
            </h1>
            <p className="text-gray-600 max-w-2xl mx-auto text-sm sm:text-base leading-relaxed">
              {`مرحباً بك في ${brandName}. باستخدامك للخدمة فإنك توافق على الالتزام بهذه الشروط والأحكام.`}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-14 max-w-6xl">
          {customTerms ? (
            <div className="min-w-0 h-auto overflow-visible bg-white p-7 sm:p-10 rounded-3xl border border-gray-100 shadow-sm max-w-4xl mx-auto">
              <h2 className="text-xl font-bold text-gray-900 mb-4 pb-3 border-b border-gray-100">
                {`الشروط والأحكام الخاصة بـ ${brandName}`}
              </h2>
              <div className="min-w-0 whitespace-pre-line break-words text-gray-700 text-sm sm:text-base leading-8">
                {customTerms}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
              {terms.map((term, index) => (
                <div
                  key={index}
                  className="min-w-0 h-auto overflow-visible bg-white p-7 sm:p-8 rounded-3xl border border-gray-100 shadow-sm"
                >
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center text-[#0F4C3A]">
                      {term.icon}
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{term.title}</h2>
                  </div>
                  <p className="min-w-0 whitespace-normal break-words text-gray-600 text-sm sm:text-base leading-relaxed">{term.desc}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-12 bg-[#0F4C3A] text-white rounded-3xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
            <div>
              <h3 className="text-xl font-bold mb-1">استمرارك يعني موافقتك</h3>
              <p className="text-white/80 text-sm">
                في حال وجود أي استفسار حول الشروط، تواصل معنا قبل متابعة الاستخدام.
              </p>
            </div>
            <Link
              href={storeHref(isTenantContext ? "/shop" : "/")}
              className="bg-white text-[#0F4C3A] px-7 py-3 rounded-xl font-bold text-sm hover:bg-gray-50 transition-colors whitespace-nowrap"
            >
              {isTenantContext ? "العودة للمتجر" : "العودة للرئيسية"}
            </Link>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
