"use client";

import { motion } from "framer-motion";
import { Sparkles, WifiOff, Cpu, ShieldCheck } from "lucide-react";
import {
  BorderBeam,
  MotionReveal,
  NumberTicker,
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
  UiverseLiveDot,
} from "./motion-primitives";

export default function SaaSCorePillars() {
  const barHeights = [
    { h: "h-5", color: "bg-emerald-100" },
    { h: "h-8", color: "bg-emerald-200" },
    { h: "h-11", color: "bg-emerald-300" },
    { h: "h-14", color: "bg-emerald-500" },
    { h: "h-16", color: "bg-emerald-600" },
  ];

  return (
    <section id="features" className="py-20 lg:py-24 bg-white text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Section Header */}
        <MotionReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end mb-12">
            <div className="lg:col-span-6 space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                <UiverseLiveDot colorClass="bg-emerald-500" />
                <span>المعايير الهندسية</span>
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950 leading-tight">
                أبنِ مبيعاتك على{" "}
                <span className="text-emerald-600">النظام الأسرع والأكثر ثباتاً</span>
              </h2>
            </div>
            <p className="lg:col-span-6 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl lg:mr-auto">
              صُمم MUQTARIN-Cashier / مقترن كاشير ليمنح متجرك استجابة لحظية عند المحاسبة، وحماية كاملة لفواتيرك عند انقطاع الإنترنت، مع رقابة سحابية حية على المخزون والأرباح.
            </p>
          </div>
        </MotionReveal>

        {/* Light Asymmetric Bento Grid with 21st.dev SpotlightCards */}
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Card 1: Tall #1 Hybrid POS Feature Card */}
          <StaggerItem className="md:col-span-5 md:row-span-2">
            <SpotlightCard className="h-full rounded-3xl bg-[#F7F9F8] border border-slate-200/80 hover:border-emerald-300/80 p-7 shadow-xs hover:shadow-xl transition-all">
              <div className="relative py-8 flex items-center justify-center">
                <motion.div
                  animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.6, 0.35] }}
                  transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl"
                />
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                  dir="ltr"
                  className="relative text-7xl sm:text-8xl font-black tracking-tighter bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 bg-clip-text text-transparent select-none"
                >
                  #1
                </motion.div>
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
                  <div className="flex items-center gap-2 font-semibold text-slate-700 group-hover:translate-x-[-2px] transition-transform">
                    <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span dir="ltr">&lt; 50MB RAM</span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-slate-700 group-hover:translate-x-[-2px] transition-transform">
                    <WifiOff className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>عمل أوفلاين كامل</span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-slate-700 group-hover:translate-x-[-2px] transition-transform">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>ZATCA &amp; ETA</span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-slate-700 group-hover:translate-x-[-2px] transition-transform">
                    <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Nova AI مدمج</span>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </StaggerItem>

          {/* Card 2: Speed Growth Line Chart with Self-Drawing SVG Path */}
          <StaggerItem className="md:col-span-7">
            <SpotlightCard className="h-full rounded-3xl bg-[#F7F9F8] border border-slate-200/80 hover:border-emerald-300/80 p-6 shadow-xs hover:shadow-xl transition-all">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-3xl font-black text-slate-950">
                    <NumberTicker value={35} prefix="+" suffix="%" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    سرعة إتمام الطابور عند الكاشير
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    دعم مباشر لقارئ الباركود، الموازين، وفتح الدرج دون نوافذ طباعة معطِّلة.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full shrink-0">
                  <UiverseLiveDot colorClass="bg-emerald-500" />
                  <span>ESC/POS مباشر</span>
                </span>
              </div>

              {/* Animated SVG Sparkline */}
              <div className="mt-4 bg-white rounded-2xl border border-slate-200/70 p-3 overflow-hidden">
                <svg viewBox="0 0 360 64" className="w-full h-14 overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="mo7iSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <motion.path
                    d="M0 54 C55 52, 95 42, 150 38 C205 34, 245 18, 300 14 L360 6 L360 64 L0 64 Z"
                    fill="url(#mo7iSparkFill)"
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.9, delay: 0.35 }}
                  />
                  <motion.path
                    d="M0 54 C55 52, 95 42, 150 38 C205 34, 245 18, 300 14 L360 6"
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.circle
                    cx="360"
                    cy="6"
                    r="8"
                    fill="rgba(16,185,129,0.28)"
                    animate={{ r: [5, 11, 5], opacity: [0.8, 0.15, 0.8] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <circle cx="360" cy="6" r="4.5" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                </svg>
              </div>
            </SpotlightCard>
          </StaggerItem>

          {/* Card 3: Bar Metric (Local SQLite Response) */}
          <StaggerItem className="md:col-span-3">
            <SpotlightCard className="h-full rounded-3xl bg-[#F7F9F8] border border-slate-200/80 hover:border-emerald-300/80 p-6 shadow-xs hover:shadow-xl transition-all">
              <div className="flex items-end gap-1.5 h-16 mb-4" dir="ltr">
                {barHeights.map((bar, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{
                      type: "spring",
                      stiffness: 260,
                      damping: 20,
                      delay: idx * 0.08,
                    }}
                    className={`flex-1 ${bar.color} rounded-t-lg ${bar.h} origin-bottom`}
                  />
                ))}
              </div>
              <div>
                <div className="text-2xl font-black text-slate-950">
                  <NumberTicker value={1.8} decimals={1} suffix="ms" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1">حفظ محلي فوري</h3>
                <p className="text-xs text-slate-600 mt-1">
                  تخزين SQLite مشفر يضمن عدم ضياع أي فاتورة مهما انقطعت الشبكة.
                </p>
              </div>
            </SpotlightCard>
          </StaggerItem>

          {/* Card 4: Nova AI Mini Assistant Bubble */}
          <StaggerItem className="md:col-span-4">
            <SpotlightCard className="h-full rounded-3xl bg-[#F7F9F8] border border-slate-200/80 hover:border-emerald-300/80 p-6 shadow-xs hover:shadow-xl transition-all">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 space-y-2.5 mb-4">
                <motion.div
                  initial={{ opacity: 0, x: 14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.45 }}
                  className="text-[11px] bg-slate-100 text-slate-700 rounded-xl px-3 py-1.5 w-fit font-medium"
                >
                  ما هي الأصناف الأقل رصيداً الآن؟
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: -14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                  className="text-[11px] bg-gradient-to-l from-emerald-600 to-emerald-500 text-white rounded-xl px-3 py-2 mr-auto w-fit font-medium flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles className="w-3 h-3 shrink-0 animate-pulse" />
                  <span>3 منتجات تكفي ليومين فقط، جهّزت لك أمر الشراء.</span>
                </motion.div>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-950">مساعد Nova AI مدمج</h3>
                <p className="text-xs text-slate-600 mt-1">
                  يحلل المبيعات يومياً ويكشف عجز الدرج والنواقص قبل حدوثها.
                </p>
              </div>
            </SpotlightCard>
          </StaggerItem>

          {/* Card 5: Bottom Full-Width Offline Continuity Bar with Animated Progress Fill */}
          <StaggerItem className="md:col-span-12">
            <SpotlightCard className="relative rounded-3xl bg-[#F7F9F8] border border-slate-200/80 hover:border-emerald-300/80 p-6 sm:p-7 shadow-xs hover:shadow-xl transition-all">
              <BorderBeam
                color="rgba(16, 185, 129, 0.4)"
                secondaryColor="rgba(16, 185, 129, 0.05)"
                durationSec={9}
              />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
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
                    <span className="text-emerald-600">
                      <NumberTicker value={99.98} decimals={2} suffix="% Uptime" />
                    </span>
                  </div>
                  <div className="h-7 w-full rounded-xl bg-white border border-slate-200 p-1 overflow-hidden">
                    <motion.div
                      initial={{ width: "0%" }}
                      whileInView={{ width: "94%" }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                      className="relative h-full rounded-lg bg-gradient-to-l from-emerald-600 via-emerald-500 to-emerald-300 overflow-hidden"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-shimmer-sweep"
                      />
                    </motion.div>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </StaggerItem>
        </StaggerContainer>
      </div>
    </section>
  );
}
