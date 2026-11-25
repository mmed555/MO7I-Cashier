"use client";

import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Printer,
  ShieldCheck,
  Sparkles,
  WifiOff,
  Zap,
  Play,
} from "lucide-react";

export default function SaaSHero() {
  const tickerItems = [
    "يعمل أوفلاين 100%",
    "طابعات حرارية 80mm و 58mm",
    "فتح درج النقدية آلياً",
    "فاتورة إلكترونية ZATCA و ETA",
    "شاشة المطبخ KDS",
    "مساعد Nova AI الذكي",
    "تخزين SQLite مشفر",
    "تطبيق المناديب والمتجر",
    "قراءة باركود الموازين",
    "إدارة الفروع والمخازن",
  ];

  const kpis = [
    { value: "+2,500", label: "متجر ونقطة بيع نشطة" },
    { value: "99.98%", label: "توافر الخوادم السحابية" },
    { value: "1.8ms", label: "سرعة معالجة الفاتورة محلياً" },
    { value: "#1", label: "منظومة كاشير هجينة في المنطقة" },
  ];

  return (
    <section className="relative overflow-hidden bg-[#050A08] text-white">
      {/* Controlled emerald spotlight behind visual stage (no bloated blobs) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 55% at 22% 40%, rgba(16, 185, 129, 0.20) 0%, rgba(6, 78, 59, 0.08) 45%, transparent 75%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Right Side (RTL): Editorial Headline & Conversion CTAs */}
          <div className="lg:col-span-6 space-y-7 text-right">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-xs font-semibold">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>الجيل الجديد من أنظمة الكاشير والـ ERP · إصدار 2026</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-black tracking-tight leading-[1.2] text-white">
              أدِر متجرك ومبيعاتك،{" "}
              <span className="text-emerald-400">
                وابدأ البيع خلال دقائق
              </span>
            </h1>

            <p className="text-base sm:text-lg text-zinc-300/90 leading-relaxed max-w-xl font-normal">
              منظومة MO7I-Cashier تجمع كاشير سطح المكتب فائق السرعة (Tauri &amp; Rust) مع لوحة الويب السحابية، الفاتورة الإلكترونية المعتمدة، ومساعد الذكاء الاصطناعي Nova، وتعمل بكفاءة كاملة حتى عند انقطاع الإنترنت.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <a
                href="#pricing"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-xl bg-white hover:bg-emerald-50 text-zinc-950 font-extrabold text-sm sm:text-base shadow-[0_0_32px_rgba(16,185,129,0.3)] transition-all hover:-translate-y-0.5"
              >
                <span>ابدأ تجربتك المجانية (14 يوماً)</span>
                <ArrowLeft className="w-4 h-4" />
              </a>

              <a
                href="#platforms"
                className="inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-white font-bold text-sm sm:text-base transition-all"
              >
                <Play className="w-4 h-4 text-emerald-400 fill-emerald-400" />
                <span>تصفّح شاشات النظام</span>
              </a>
            </div>

            {/* Trust Micro-Checks */}
            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-zinc-400 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>بدون بطاقة ائتمانية</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>معتمد لـ ZATCA و ETA</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>إعداد فوري في 60 ثانية</span>
              </span>
            </div>
          </div>

          {/* Left Side (RTL): Layered 3D/Glass POS Visual Stage */}
          <div className="lg:col-span-6 relative">
            {/* Floating #1 Badge */}
            <div className="hidden sm:flex absolute -top-5 -right-3 z-20 items-center gap-2.5 rounded-2xl bg-[#0C1813]/95 border border-emerald-500/35 px-4 py-2.5 shadow-2xl backdrop-blur-md">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 font-black text-base">
                #1
              </div>
              <div>
                <div className="text-xs font-bold text-white">أسرع كاشير هجين</div>
                <div className="text-[11px] text-emerald-300/90" dir="ltr">&lt; 50MB RAM · Rust Core</div>
              </div>
            </div>

            {/* Main Dark Glass Terminal Card */}
            <div className="relative z-10 rounded-3xl bg-gradient-to-b from-[#0E1A15] to-[#080F0C] border border-white/12 p-4 sm:p-5 shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
              {/* Terminal Chrome Header */}
              <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="text-xs font-bold text-zinc-200">محطة البيع الرئيسية · فرع الرياض</span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                  <WifiOff className="w-3 h-3" />
                  <span>جاهز أوفلاين</span>
                </span>
              </div>

              {/* Split Mini POS Screen */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                {/* Active Receipt */}
                <div className="sm:col-span-7 rounded-2xl bg-black/45 border border-white/[0.08] p-3.5 flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">فاتورة #1084</span>
                    <span className="text-zinc-400 font-mono" dir="ltr">ZATCA TLV ✓</span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between bg-white/[0.04] rounded-xl px-3 py-2">
                      <div>
                        <div className="font-semibold text-zinc-100">قهوة مختصة كولومبي</div>
                        <div className="text-[11px] text-zinc-400">1 × 45.00 ر.س</div>
                      </div>
                      <span className="font-bold text-emerald-400">45.00</span>
                    </div>
                    <div className="flex items-center justify-between bg-white/[0.04] rounded-xl px-3 py-2">
                      <div>
                        <div className="font-semibold text-zinc-100">كرواسون زبدة فرنسي</div>
                        <div className="text-[11px] text-zinc-400">2 × 18.00 ر.س</div>
                      </div>
                      <span className="font-bold text-emerald-400">36.00</span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                    <div className="flex items-center justify-between text-sm font-extrabold">
                      <span className="text-zinc-300">الإجمالي شامل الضريبة</span>
                      <span className="text-emerald-400 text-base">93.15 ر.س</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs py-2 text-center flex items-center justify-center gap-1.5">
                        <Printer className="w-3.5 h-3.5" />
                        <span>دفع + طباعة</span>
                      </div>
                      <div className="rounded-lg bg-white/[0.08] text-zinc-200 font-semibold text-xs py-2 text-center">
                        مدى / بطاقة
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Branch & AI Cards */}
                <div className="sm:col-span-5 flex flex-col gap-3">
                  <div className="rounded-2xl bg-emerald-950/50 border border-emerald-500/25 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold">
                      <span>مبيعات اليوم</span>
                      <Zap className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xl font-black text-white">18,450 ر.س</div>
                    <div className="text-[11px] text-emerald-300/90">+14.8% مقارنة بالأمس</div>
                  </div>

                  <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>تنبيه Nova AI</span>
                    </div>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      ارتفاع الطلب المسائي على المخبوزات بنسبة 35%. يُنصح برفع توريد الغد.
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-white/[0.06]">
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="w-3 h-3 text-emerald-400" />
                        <span>درج النقدية متصل</span>
                      </span>
                      <span className="text-emerald-400 font-mono">0ms</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom-left Floating Compliance Chip */}
            <div className="hidden sm:flex absolute -bottom-4 -left-2 z-20 items-center gap-2 rounded-xl bg-[#0D1612]/95 border border-white/15 px-3.5 py-2 shadow-xl backdrop-blur-md text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-zinc-200 font-semibold">طابور المزامنة: <strong className="text-emerald-400">0 معلق</strong></span>
            </div>
          </div>
        </div>

        {/* Bottom 4-Stat KPI Strip inside Dark Hero */}
        <div className="mt-16 pt-10 border-t border-white/[0.08] grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
          {kpis.map((item, idx) => (
            <div key={idx} className="space-y-1">
              <div className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {item.value}
              </div>
              <div className="text-xs sm:text-sm text-zinc-400 font-medium">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Marquee Feature Ticker Strip */}
      <div className="bg-[#030705] border-y border-white/[0.07] py-3.5 overflow-hidden select-none">
        <div className="animate-saas-marquee gap-4 items-center" dir="ltr">
          {[...tickerItems, ...tickerItems].map((label, idx) => (
            <span
              key={idx}
              dir="rtl"
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-semibold text-zinc-300 whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
