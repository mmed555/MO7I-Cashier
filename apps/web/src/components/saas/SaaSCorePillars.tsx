"use client";

import { 
  WifiOff, 
  Printer, 
  FileCheck2, 
  Sparkles, 
  ArrowUpRight, 
  RefreshCw, 
  HardDrive, 
  CheckCircle2
} from "lucide-react";

export default function SaaSCorePillars() {
  const pillars = [
    {
      icon: WifiOff,
      title: "بيع مستمر دون انقطاع (100% Offline-First)",
      tag: "محرك المزامنة الذكي",
      description: "انقطاع الإنترنت لن يعطل عملك ثانية واحدة. يستمر الكاشير في البيع والطباعة، ويتم حفظ الفواتير في قاعدة بيانات محلية فائقة الأمان مع مزامنة سحابية تلقائية فور عودة الاتصال دون أي فقدان للبيانات.",
      bullets: [
        "طابور أحداث SQLite محلي لا يسقط أي عملية",
        "مزامنة متوازية في الخلفية دون تجميد الشاشة",
        "حل ذكي للتعارضات وقبول مبيعات المحل فوراً",
      ],
      color: "from-blue-600 to-cyan-500",
      bgLight: "bg-blue-50 dark:bg-blue-950/40",
      textColor: "text-blue-600 dark:text-blue-400",
      borderColor: "border-blue-200 dark:border-blue-800",
    },
    {
      icon: Printer,
      title: "تحكم مباشر بالطابعات والعتاد (Direct Hardware)",
      tag: "سرعة استجابة 0 ثانية",
      description: "تخلص من نوافذ الطباعة البطيئة في المتصفحات العادية. يتصل النظام مباشرة بطابعات الإيصالات الحرارية (ESC/POS) ودرج النقدية وقوارئ الباركود وموازين التجزئة الرقمية عبر بروتوكولات مدمجة.",
      bullets: [
        "طباعة فورية عبر منافذ USB و LAN شبكي منفذ 9100",
        "فتح آلي لدرج النقدية فور تأكيد عملية الدفع",
        "دعم باركود الموازين وقراءة الأوزان اللحظية",
      ],
      color: "from-emerald-600 to-teal-500",
      bgLight: "bg-emerald-50 dark:bg-emerald-950/40",
      textColor: "text-emerald-600 dark:text-emerald-400",
      borderColor: "border-emerald-200 dark:border-emerald-800",
    },
    {
      icon: FileCheck2,
      title: "فوترة إلكترونية معتمدة (ZATCA & ETA Ready)",
      tag: "امتثال ضريبي كامل",
      description: "نظام جاهز بنسبة 100% لمتطلبات الفوترة الإلكترونية للمرحلة الأولى والثانية في المملكة العربية السعودية ومصلحة الضرائب المصرية، مع توليد رمز الاستجابة السريع (QR Code) المشفر تلقائياً.",
      bullets: [
        "رمز QR مشفر وفق معايير هيئة الزكاة والجمارك (TLV)",
        "فواتير ضريبية مبسطة وفواتير الشركات B2B",
        "أرشفة سحابية مشفرة للفواتير وتوليد الإقرارات",
      ],
      color: "from-amber-600 to-orange-500",
      bgLight: "bg-amber-50 dark:bg-amber-950/40",
      textColor: "text-amber-600 dark:text-amber-400",
      borderColor: "border-amber-200 dark:border-amber-800",
    },
    {
      icon: Sparkles,
      title: "مساعد الذكاء الاصطناعي Nova AI مدمج",
      tag: "قرارات عمل أذكى",
      description: "لا تحتاج لمحاسب بدوام كامل لتحليل أرقامك. يراقب Nova AI عملياتك اليومية، ينبهك بالأصناف بطيئة الحركة والنواقص قبل نفادها، ويقترح عليك خطط تسعير وحملات ترويجية ترفع أرباحك.",
      bullets: [
        "تنبؤات دقيقة بالطلب بناءً على سجلات البيع",
        "كشف فوري للشذوذ في المبيعات وعجز الدرج",
        "مساعد محادثة ذكي يجيب عن أي رقم في متجرك فوراً",
      ],
      color: "from-purple-600 to-indigo-500",
      bgLight: "bg-purple-50 dark:bg-purple-950/40",
      textColor: "text-purple-600 dark:text-purple-400",
      borderColor: "border-purple-200 dark:border-purple-800",
    },
  ];

  return (
    <section id="features" className="py-20 lg:py-28 bg-slate-50/60 dark:bg-slate-950/60 transition-colors">
      <div className="container mx-auto px-4 lg:px-8">
        {/* Section Heading */}
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
            <HardDrive className="w-3.5 h-3.5" />
            <span>المعايير الهندسية الأقوى</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            لماذا تختار منصة <span className="text-emerald-600 dark:text-emerald-400">MO7I-Cashier</span>؟
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium">
            بنينا النظام لمعالجة المشاكل الحقيقية التي تعاني منها المتاجر يومياً: بطء المتصفحات، انقطاع الإنترنت، وتعقيد البرامج المحاسبية القديمة.
          </p>
        </div>

        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 rounded-3xl p-7 sm:p-9 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-300 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className={`w-14 h-14 rounded-2xl ${pillar.bgLight} border ${pillar.borderColor} flex items-center justify-center ${pillar.textColor} group-hover:scale-110 transition-transform shadow-inner`}>
                      <Icon className="w-7 h-7" />
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {pillar.tag}
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mb-3">
                    {pillar.title}
                  </h3>

                  <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed mb-6 font-medium">
                    {pillar.description}
                  </p>
                </div>

                <div className="pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                  {pillar.bullets.map((bullet, bIdx) => (
                    <div key={bIdx} className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{bullet}</span>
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
