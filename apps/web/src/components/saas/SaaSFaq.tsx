"use client";

import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";

export default function SaaSFaq() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const faqs = [
    {
      q: "هل يعمل البرنامج فعلاً إذا انقطع الإنترنت بشكل كامل في المحل؟",
      a: "نعم بنسبة 100%. تطبيق سطح المكتب (المبني بـ Tauri و Rust) يحتوي على قاعدة بيانات SQLite مدمجة ومحرك مزامنة ذكي SyncQueue. يمكنك إصدار الفواتير، تطبيق الخصومات، استخدام قارئ الباركود، وطباعة الإيصال فوراً وفتح درج النقدية دون أي إنترنت. وعندما يعود الاتصال بالشبكة، يقوم النظام بمزامنة كافة الحركات تلقائياً في الخلفية مع الخادم السحابي دون أي تدخل منك.",
    },
    {
      q: "ما هي الأجهزة وطابعات الفواتير المتوافقة مع النظام؟",
      a: "يعمل MO7I-Cashier على أي حاسوب مكتبي أو لابتوب يعمل بنظام Windows (10/11) أو macOS، بالإضافة لأجهزة التابلت وهواتف Android و iOS. ويتوافق مع جميع طابعات الإيصالات الحرارية القياسية (80mm و 58mm) التي تدعم بروتوكول ESC/POS سواء كانت موصلة عبر USB أو عبر كيبل الشبكة LAN والواي فاي (Port 9100)، بالإضافة لأدراج النقدية وقوارئ الباركود وموازين الوزن الإلكترونية.",
    },
    {
      q: "هل النظام معتمد للفاتورة الإلكترونية الضريبية (ZATCA) في السعودية والضرائب المصرية؟",
      a: "نعم، النظام مصمم للامتثال التام لمتطلبات الفوترة الإلكترونية للمرحلتين الأولى والثانية (الربط والتكامل)، ويقوم بتوليد رمز الاستجابة السريع (QR Code) المشفر بمعيار TLV وحساب ضريبة القيمة المضافة وإصدار الفواتير المبسطة وفواتير الشركات B2B مع إمكانية أرشفة السجلات الضريبية وتصديرها.",
    },
    {
      q: "هل يمكنني استيراد قائمة منتجاتي ومخزوني الحالي من ملف Excel؟",
      a: "بالتأكيد. يوفر النظام قالب Excel بسيط يمكنك من خلاله رفع آلاف المنتجات بأسعارها، فئاتها، كميات المخزون، وأرقام الباركود بنقرة واحدة، كما يمكنك تصدير بياناتك في أي وقت بحرية تامة دون أي قيود.",
    },
    {
      q: "كيف أحصل على نطاق فرعي خاص بمتجري الإلكتروني؟",
      a: "بمجرد تسجيل حساب التاجر الخاص بك، يخصص لك النظام تلقائياً نطاقاً فرعياً فورياً (مثال: elbasha.casher.app) يحتوي على متجرك الإلكتروني للزبائن ولوحة إدارتك الخاصة، كما يمكنك لاحقاً ربط نطاقك المخصص بالكامل (مثل: yourstore.com) عبر باقة النمو أو المؤسسات بسهولة.",
    },
    {
      q: "هل أحتاج لإدخال بطاقة ائتمانية لبدء التجربة المجانية؟",
      a: "لا على الإطلاق. يمكنك بدء التجربة المجانية الكاملة لجميع ميزات النظام لمدة 14 يوماً بمجرد التسجيل برقم هاتفك أو بريدك الإلكتروني، دون الحاجة لإدخال أي بيانات بنكية.",
    },
  ];

  const toggle = (idx: number) => {
    setOpenIdx(openIdx === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-20 lg:py-28 bg-white dark:bg-slate-900 transition-colors">
      <div className="container mx-auto px-4 lg:px-8 max-w-4xl">
        <div className="text-center space-y-4 mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-extrabold">
            <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>إجابات واضحة لجميع أسئلتك</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            الأسئلة الشائعة
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 font-medium">
            كل ما ترغب بمعرفته حول منظومة MO7I-Cashier وطريقة عملها على أجهزتك.
          </p>
        </div>

        {/* Accordion */}
        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden transition-all duration-200 bg-slate-50/40 dark:bg-slate-800/40"
              >
                <button
                  onClick={() => toggle(idx)}
                  className="w-full text-right p-6 flex justify-between items-center gap-4 text-slate-900 dark:text-white font-bold text-base sm:text-lg hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-emerald-600" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="px-6 pb-6 pt-1 text-slate-600 dark:text-slate-300 text-sm leading-relaxed border-t border-slate-100 dark:border-slate-800/60 font-medium animate-in fade-in duration-200">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
