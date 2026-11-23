"use client";

import { Star, Quote, Building2, Store } from "lucide-react";

export default function SaaSTestimonials() {
  const testimonials = [
    {
      quote: "انقطاع الإنترنت كان كابوساً حقيقياً في متجرنا ويتسبب في تكدس العملاء عند المحاسبة. مع تطبيق MO7I-Cashier لسطح المكتب، الكاشير يطبع الفاتورة ويفتح الدرج في أجزاء من الثانية دون أي اعتماد على الشبكة، وعندما يعود النت تتم المزامنة تلقائياً. نقلة نوعية!",
      author: "عبدالله الشمري",
      role: "مالك ومدير تنفيذي",
      business: "سوبرماركت وبقالة البركة (الرياض)",
      rating: 5,
    },
    {
      quote: "لدينا 3 فروع كافيه ومخبوزات. لوحة التحكم السحابية مكنتنا من مراقبة مبيعات كل فرع ومخزون حبوب القهوة لحظة بلحظة. كما أن شاشة المطبخ KDS ألغت تماماً أخطاء استلام الطلبات. نظام متكامل يستحق كل ريال.",
      author: "سارة المهندس",
      role: "مديرة العمليات",
      business: "سلسلة مقاهي روستري 9 (جدة)",
      rating: 5,
    },
    {
      quote: "إدارة المقاسات والألوان وطباعة ملصقات الباركود كانت تستهلك ساعات طويلة في البرامج السابقة. في MO7I-Cashier كل شيء بسيط وسريع، وتوافق الفاتورة الإلكترونية والـ QR Code معتمد ومريح جداً أمام التفتيش والضرائب.",
      author: "محمد عبدالحميد",
      role: "مؤسس المتجر",
      business: "متاجر مودرن ستايل للملابس (القاهرة)",
      rating: 5,
    },
  ];

  return (
    <section className="py-20 bg-slate-50/80 dark:bg-slate-950/80 transition-colors border-t border-slate-200/60 dark:border-slate-800">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
            <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
            <span>قصص نجاح واقعية</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            ماذا يقول التجار الذين يعتمدون على MO7I-Cashier يومياً؟
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 font-medium">
            تجار من مختلف القطاعات يشاركون تجاربهم في التحول من البرامج القديمة والبطيئة إلى منظومتنا السحابية الهجينة.
          </p>
        </div>

        {/* Testimonials Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {testimonials.map((t, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition-all flex flex-col justify-between relative"
            >
              <div>
                {/* 5 Stars */}
                <div className="flex gap-1 text-amber-400 mb-5">
                  {[...Array(t.rating)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>

                <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed mb-6 font-medium">
                  "{t.quote}"
                </p>
              </div>

              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-sm shrink-0">
                  {t.author.charAt(0)}
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    {t.author}
                  </h4>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.role} • <span className="text-emerald-600 dark:text-emerald-400 font-medium">{t.business}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
