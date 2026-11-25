"use client";

import { Sparkles, WifiOff, Cpu, ShieldCheck } from "lucide-react";

export default function SaaSCorePillars() {
  return (
    <section id="features" className="py-20 lg:py-24 bg-white text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Section Header (Asymmetric editorial split like EasyOrders) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end mb-12">
          <div className="lg:col-span-6 space-y-2">
            <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              المعايير الهندسية
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950 leading-tight">
              أبنِ مبيعاتك على{" "}
              <span className="text-emerald-600">النظام الأسرع والأكثر ثباتاً</span>
            </h2>
          </div>
          <p className="lg:col-span-6 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl lg:mr-auto">
            صُمم MO7I-Cashier ليمنح متجرك استجابة لحظية عند المحاسبة، وحماية كاملة لفواتيرك عند انقطاع الإنترنت، مع رقابة سحابية حية على المخزون والأرباح.
          </p>
        </div>

        {/* Light Asymmetric Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Card 1: Tall #1 Hybrid POS Feature Card */}
          <div className="md:col-span-5 md:row-span-2 rounded-3xl bg-[#F7F9F8] border border-slate-200/80 p-7 flex flex-col justify-between">
            <div className="py-6 flex items-center justify-center">
              <div
                dir="ltr"
                className="text-7xl sm:text-8xl font-black tracking-tighter bg-gradient-to-b from-emerald-500 to-emerald-700 bg-clip-text text-transparent select-none"
              >
                #1
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-950">
                  المنظومة الهجينة الأولى للكاشير والـ ERP
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  يجمع بين خفة تطبيقات سطح المكتب الأصلية (Tauri 2 &amp; Rust) ومرونة السحابة دون بطء المتصفحات التقليدية.
                </p>
              </div>

              {/* Mini Tech Proof Pills */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 grid grid-cols-2 gap-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-700">
                  <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span dir="ltr">&lt; 50MB RAM</span>
                </div>
                <div className="flex items-center gap-2 font-semibold text-slate-700">
                  <WifiOff className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>عمل أوفلاين كامل</span>
                </div>
                <div className="flex items-center gap-2 font-semibold text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>ZATCA &amp; ETA</span>
                </div>
                <div className="flex items-center gap-2 font-semibold text-slate-700">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Nova AI مدمج</span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Speed Growth Line Chart */}
          <div className="md:col-span-7 rounded-3xl bg-[#F7F9F8] border border-slate-200/80 p-6 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-3xl font-black text-slate-950" dir="ltr">+35%</div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  سرعة إتمام الطابور عند الكاشير
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  دعم مباشر لقارئ الباركود، الموازين، وفتح الدرج دون نوافذ طباعة معطِّلة.
                </p>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full shrink-0">
                ESC/POS مباشر
              </span>
            </div>

            {/* Clean SVG Sparkline */}
            <div className="mt-4 bg-white rounded-2xl border border-slate-200/70 p-3">
              <svg viewBox="0 0 360 64" className="w-full h-14 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="mo7iSparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 54 C55 52, 95 42, 150 38 C205 34, 245 18, 300 14 L360 6 L360 64 L0 64 Z"
                  fill="url(#mo7iSparkFill)"
                />
                <path
                  d="M0 54 C55 52, 95 42, 150 38 C205 34, 245 18, 300 14 L360 6"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="360" cy="6" r="4.5" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
              </svg>
            </div>
          </div>

          {/* Card 3: Bar Metric (Local SQLite Response) */}
          <div className="md:col-span-3 rounded-3xl bg-[#F7F9F8] border border-slate-200/80 p-6 flex flex-col justify-between">
            <div className="flex items-end gap-1.5 h-16 mb-4" dir="ltr">
              <div className="flex-1 bg-emerald-100 rounded-t-lg h-5" />
              <div className="flex-1 bg-emerald-200 rounded-t-lg h-8" />
              <div className="flex-1 bg-emerald-300 rounded-t-lg h-11" />
              <div className="flex-1 bg-emerald-500 rounded-t-lg h-14" />
              <div className="flex-1 bg-emerald-600 rounded-t-lg h-16" />
            </div>
            <div>
              <div className="text-2xl font-black text-slate-950" dir="ltr">1.8ms</div>
              <h3 className="text-sm font-bold text-slate-900 mt-1">حفظ محلي فوري</h3>
              <p className="text-xs text-slate-600 mt-1">
                تخزين SQLite مشفر يضمن عدم ضياع أي فاتورة مهما انقطعت الشبكة.
              </p>
            </div>
          </div>

          {/* Card 4: Nova AI Mini Assistant Bubble */}
          <div className="md:col-span-4 rounded-3xl bg-[#F7F9F8] border border-slate-200/80 p-6 flex flex-col justify-between">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 space-y-2 mb-4">
              <div className="text-[11px] bg-slate-100 text-slate-700 rounded-xl px-3 py-1.5 w-fit font-medium">
                ما هي الأصناف الأقل رصيداً الآن؟
              </div>
              <div className="text-[11px] bg-emerald-600 text-white rounded-xl px-3 py-2 mr-auto w-fit font-medium flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>3 منتجات تكفي ليومين فقط، جهّزت لك أمر الشراء.</span>
              </div>
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-950">مساعد Nova AI مدمج</h3>
              <p className="text-xs text-slate-600 mt-1">
                يحلل المبيعات يومياً ويكشف عجز الدرج والنواقص قبل حدوثها.
              </p>
            </div>
          </div>

          {/* Card 5: Bottom Full-Width Offline Continuity Bar */}
          <div className="md:col-span-12 rounded-3xl bg-[#F7F9F8] border border-slate-200/80 p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-950">
                أعلى استمرارية تشغيل حتى في ساعات الذروة
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">
                طابور المزامنة الذكي SyncQueue يرسل الفواتير للسحابة في الخلفية فور عودة الإنترنت دون أي تدخل بشري.
              </p>
            </div>
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>ثبات البيع أوفلاين وأونلاين</span>
                <span className="text-emerald-600" dir="ltr">99.98% Uptime</span>
              </div>
              <div className="h-7 w-full rounded-xl bg-white border border-slate-200 p-1 overflow-hidden">
                <div className="h-full w-[94%] rounded-lg bg-gradient-to-l from-emerald-600 via-emerald-500 to-emerald-200" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
