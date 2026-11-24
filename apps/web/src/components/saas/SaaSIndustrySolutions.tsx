"use client";

import { 
  Coffee, 
  ShoppingCart, 
  Shirt, 
  Wrench, 
  CheckCircle2, 
  ArrowLeft
} from "lucide-react";

export default function SaaSIndustrySolutions() {
  const industries = [
    {
      icon: Coffee,
      title: "المطاعم، الكافيهات، والوجبات السريعة",
      tag: "F&B",
      desc: "تنظيم كامل لحركة الصالة والمطبخ مع دعم شاشات الطهاة وسرعة لا تضاهى في أوقات الذروة.",
      features: [
        "إدارة بصرية للطاولات وحجوزات الصالة",
        "شاشة مطبخ KDS فورية لتقليل أخطاء التحضير",
        "إضافات ومكونات الأصناف (Modifiers)",
        "تقسيم ودفع الفواتير وحساب رسوم الخدمة",
      ],
      color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    },
    {
      icon: ShoppingCart,
      title: "السوبرماركت، التموينات، ومحلات البقالة",
      tag: "سوبرماركت",
      desc: "سرعة قصوى في مسح الباركود، توافق كامل مع موازين الخضار واللحوم، ومراقبة دقيقة للصلاحيات.",
      features: [
        "دعم كامل لباركود الموازين الإلكترونية والأوزان",
        "تحويل الوحدات التلقائي (كرتونة / علبة / حبة)",
        "تنبيهات الأصناف قرب انتهاء تاريخ الصلاحية",
        "جرد سريع للمستودعات عبر قارئ الباركود اللاسلكي",
      ],
      color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    },
    {
      icon: Shirt,
      title: "متاجر التجزئة، الملابس، والإلكترونيات",
      tag: "Retail",
      desc: "إدارة متطورة للموديلات والمقاسات والألوان، مع ملصقات باركود مخصصة وبرامج ولاء تعيد العميل.",
      features: [
        "مصفوفة المقاسات والألوان والمتغيرات (Variants)",
        "طباعة ملصقات الباركود والأسعار بتنسيقات متعددة",
        "برامج ولاء العملاء وجمع واستبدال النقاط",
        "كوبونات وخصومات موسمية وبطاقات هدايا",
      ],
      color: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    },
    {
      icon: Wrench,
      title: "مراكز الصيانة، الورش، والخدمات",
      tag: "خدمات وصيانة",
      desc: "نظام شامل لاستلام الأجهزة وإصدار سندات الاستلام وتتبع مراحل الصيانة بضمان كامل.",
      features: [
        "إصدار تذكرة صيانة برقم تتبع ورمز QR للعميل",
        "ربط قطع الغيار المستهلكة مع أجور الفنيين",
        "إشعارات WhatsApp تلقائية بجاهزية الجهاز للتسليم",
        "إدارة فترات وسندات الضمان وشروط الصيانة",
      ],
      color: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
    },
  ];

  return (
    <section id="solutions" className="py-20 lg:py-28 bg-slate-50/70 dark:bg-slate-950/70 transition-colors">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
            <span>حلول قطاعية مفصلة</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            مصمم خصيصاً ليناسب طبيعة نشاطك التجاري
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium">
            سواء كنت تدير مقهى يقدم مئات الطلبات بالساعة أو متجراً متعدد الفروع أو مركز صيانة، يوفر لك النظام إعدادات مخصصة تلائم سير عملك دون أي تعقيد.
          </p>
        </div>

        {/* 4 Industries Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {industries.map((ind, idx) => {
            const Icon = ind.icon;
            return (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className={`w-12 h-12 rounded-2xl ${ind.color} border flex items-center justify-center`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {ind.tag}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                    {ind.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6 font-medium">
                    {ind.desc}
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  {ind.features.map((feat, fIdx) => (
                    <div key={fIdx} className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
