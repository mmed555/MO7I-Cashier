"use client";

import { 
  Laptop, 
  Globe, 
  Smartphone, 
  Zap, 
  Database, 
  Layers, 
  ShieldCheck, 
  ArrowLeft
} from "lucide-react";

export default function SaaSPlatformShowcase() {
  const platforms = [
    {
      icon: Laptop,
      title: "تطبيق سطح المكتب الفائق (Desktop POS)",
      tech: "مبني بـ Tauri 2 & Rust",
      badge: "أوفلاين 100%",
      description: "صُمم لنقاط البيع السريعة التي لا تحتمل التأخير. يعمل مباشرة على نظام Windows و macOS باستهلاك ذاكرة ضئيل جداً (< 50MB RAM) مع دعم مباشر لكافة ملحقات الكاشير.",
      features: [
        "طباعة حرارية فورية وفتح درج النقدية التلقائي",
        "تخزين SQLite مشفر ومحلي",
        "استجابة فورية لقارئ الباركود والموازين",
      ],
      border: "hover:border-emerald-500",
      pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    },
    {
      icon: Globe,
      title: "لوحة التحكم السحابية (Cloud Web ERP)",
      tech: "مبنية بـ Next.js 16 & Tailwind",
      badge: "إدارة من أي مكان",
      description: "المركز العصبي لإدارة تجارتك. تابع مبيعات جميع الفروع لحظة بلحظة، أدِر المستودعات، أصدر أوامر الشراء، وتابع التقارير المالية والضريبية بدقة متناهية.",
      features: [
        "نطاق فرعي مخصص فوري (yourstore.casher.app)",
        "إدارة المخزون متعدد المستودعات والتحويلات",
        "شجرة حسابات وقيود يومية وتقارير P&L تلقائية",
      ],
      border: "hover:border-blue-500",
      pill: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
    },
    {
      icon: Smartphone,
      title: "تطبيق الموبايل الذكي (Mobile Client)",
      tech: "مبني بـ Expo React Native",
      badge: "للأجهزة المحمولة",
      description: "تطبيق ثنائي الاستخدام يخدم كاشير المندوبين وخدمة الطاولات، بالإضافة إلى تمكين زبائنك من تصفح منتجات متجرك والشراء أونلاين ومتابعة نقاط الولاء.",
      features: [
        "كاشير محمول للبيع في المعارض والميدان",
        "تطبيق متجر إلكتروني لعملائك لطلب الدليفري",
        "تسوية عهدة السائقين والمندوبين بنقرة واحدة",
      ],
      border: "hover:border-purple-500",
      pill: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
    },
  ];

  return (
    <section id="platforms" className="py-20 lg:py-28 bg-white dark:bg-slate-900 transition-colors">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-extrabold">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>منظومة متكاملة لجميع أجهزتك</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            برنامج واحد يربط أجهزتك السحابية والمحلية
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium">
            لا داعي لشراء برامج منفصلة لكل جهاز. مع MO7I-Cashier، بياناتك موحدة ومتزامنة آلياً بين نقطة البيع الثابتة، المتجر الإلكتروني، وهواتف فريق العمل.
          </p>
        </div>

        {/* 3 Platforms Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {platforms.map((p, idx) => {
            const Icon = p.icon;
            return (
              <div
                key={idx}
                className={`bg-slate-50 dark:bg-slate-800/60 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-700/60 shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${p.border} flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white">
                      <Icon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${p.pill}`}>
                      {p.badge}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                    {p.title}
                  </h3>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-4">
                    {p.tech}
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6 font-medium">
                    {p.description}
                  </p>
                </div>

                <div className="pt-6 border-t border-slate-200/60 dark:border-slate-700/60 space-y-2.5">
                  {p.features.map((feat, fIdx) => (
                    <div key={fIdx} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                      <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
