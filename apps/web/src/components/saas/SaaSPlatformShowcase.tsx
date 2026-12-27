"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Cloud,
  Cpu,
  Laptop,
  Plus,
  Minus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import {
  BackgroundBeams,
  BorderBeam,
  FloatingParticles,
  MotionReveal,
  NumberTicker,
  ShimmerButton,
  SpotlightCard,
  TiltCard3D,
  UiverseLiveDot,
} from "./motion-primitives";
import SaaSAppDownloads from "./SaaSAppDownloads";

interface CartItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export default function SaaSPlatformShowcase() {
  const [activeTab, setActiveTab] = useState<"desktop" | "cloud" | "mobile">("desktop");
  const [cart, setCart] = useState<CartItem[]>([
    { id: "1", name: "قهوة مختصة كولومبي 250g", price: 45, qty: 1 },
    { id: "2", name: "كرواسون زبدة فرنسي", price: 18, qty: 2 },
  ]);

  const catalog = [
    { id: "1", name: "قهوة مختصة كولومبي 250g", price: 45, category: "مشروبات" },
    { id: "2", name: "كرواسون زبدة فرنسي", price: 18, category: "مخبوزات" },
    { id: "3", name: "فلات وايت مزدوج", price: 22, category: "مشروبات" },
    { id: "4", name: "كوكيز شوكولاتة", price: 12, category: "حلويات" },
    { id: "5", name: "مياه معدنية 500ml", price: 4, category: "مشروبات" },
    { id: "6", name: "ساندوتش تونة حار", price: 28, category: "وجبات" },
  ];

  const addToCart = (item: { id: string; name: string; price: number }) => {
    setCart((prev) => {
      const exists = prev.find((i) => i.id === item.id);
      if (exists) {
        return prev.map((i) => (i.id === item.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.qty, 0);
  // Inclusive 15% VAT (Saudi default): tax is extracted from shelf price, not added.
  const vat = Math.round((subtotal - subtotal / 1.15) * 100) / 100;
  const net = Math.round((subtotal - vat) * 100) / 100;
  const total = subtotal;

  const tabs = [
    { id: "desktop" as const, label: "كاشير سطح المكتب", icon: Laptop },
    { id: "cloud" as const, label: "لوحة السحابة والإدارة", icon: BarChart3 },
    { id: "mobile" as const, label: "تطبيق الموبايل", icon: Smartphone },
  ];

  return (
    <>
      {/* 1. Interactive Workspace Window Showcase */}
      <section id="platforms" className="py-20 lg:py-28 bg-white text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="text-center max-w-3xl mx-auto space-y-4 mb-10">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-full">
                <UiverseLiveDot colorClass="bg-[#22C55E]" />
                <span>منصات النظام التفاعلية</span>
              </span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950">
                برنامج واحد يربط أجهزتك السحابية والمحلية
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                جرّب تصفح شاشات النظام بنفسك: كاشير سطح المكتب السريع، لوحة التحكم السحابية، وتطبيق الموبايل للمندوبين والعملاء.
              </p>

              <div className="flex flex-wrap justify-center gap-2 pt-2 text-xs font-bold text-slate-600">
                <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">
                  تطبيق سطح مكتب فائق السرعة
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">
                  لوحة إدارة ومخازن سحابية
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">
                  تطبيق جوال للمناديب والصالة
                </span>
              </div>
            </div>
          </MotionReveal>

          {/* Framed Interactive Platform Container */}
          <MotionReveal delay={0.1}>
            <div className="relative rounded-3xl bg-[#F8FAFB] border border-slate-200/90 p-3 sm:p-6 shadow-[0_24px_64px_rgba(15,23,42,0.07)] overflow-hidden">
              <BorderBeam
                color="rgba(16, 185, 129, 0.45)"
                secondaryColor="rgba(16, 185, 129, 0.05)"
                durationSec={8}
              />

              {/* Top Toolbar + Origin UI Spring Platform Switcher */}
              <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-200/80">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                  <UiverseLiveDot colorClass="bg-[#22C55E]" />
                  <span dir="ltr">yourstore.muqtaren.com</span>
                  <span className="text-[11px] font-sans font-bold text-[#0A3A2C] bg-[#ECFDF5] px-2 py-0.5 rounded-full">
                    مزامنة نشطة
                  </span>
                </div>

                {/* Segmented Tabs with Framer layoutId pill */}
                <div className="bg-white border border-slate-200 p-1 rounded-2xl flex flex-wrap justify-center gap-1">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                          active
                            ? "text-white"
                            : "text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="platform-tab-pill"
                            transition={{ type: "spring", stiffness: 380, damping: 30 }}
                            className="absolute inset-0 rounded-xl bg-slate-950 shadow-sm"
                          />
                        )}
                        <Icon
                          className={`relative z-10 w-4 h-4 ${
                            active ? "text-[#22C55E]" : ""
                          }`}
                        />
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Animated Tab Views */}
              <AnimatePresence mode="wait">
                {activeTab === "desktop" && (
                  <motion.div
                    key="tab-desktop"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5"
                  >
                    {/* Product Catalog */}
                    <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                          اضغط على أي صنف لإضافته للفاتورة التجريبية
                        </h3>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0A3A2C] bg-[#ECFDF5] px-2.5 py-1 rounded-full">
                          <WifiOff className="w-3 h-3" />
                          <span>بدون إنترنت 100%</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {catalog.map((item) => (
                          <motion.button
                            key={item.id}
                            type="button"
                            whileHover={{ y: -3, scale: 1.015 }}
                            whileTap={{ scale: 0.96 }}
                            transition={{ type: "spring", stiffness: 380, damping: 24 }}
                            onClick={() => addToCart(item)}
                            className="text-right bg-[#F8FAFB] hover:bg-[#ECFDF5]/70 border border-slate-200/80 hover:border-[#4ADE80] rounded-xl p-3.5 transition-colors flex flex-col justify-between gap-3 group shadow-2xs hover:shadow-md"
                          >
                            <div>
                              <span className="text-[10px] font-bold text-[#0A3A2C]">
                                {item.category}
                              </span>
                              <div className="font-bold text-xs sm:text-sm text-slate-900 mt-0.5">
                                {item.name}
                              </div>
                            </div>
                            <div className="flex items-center justify-between w-full">
                              <span className="font-extrabold text-sm text-slate-950">
                                {item.price} ر.س
                              </span>
                              <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 group-hover:bg-primary group-hover:text-white group-hover:border-primary flex items-center justify-center transition-colors">
                                <Plus className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </motion.button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 border-t border-slate-100">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Cpu className="w-3.5 h-3.5 text-primary" />
                          <span>استهلاك خفيف للذاكرة وسرعة استجابة فورية</span>
                        </span>
                        <span className="text-[#0A3A2C] font-bold">
                          طابعات حرارية + درج النقدية
                        </span>
                      </div>
                    </div>

                    {/* Live Cart & Animated Invoice */}
                    <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                          <div>
                            <h4 className="font-extrabold text-slate-950 text-base">فاتورة #1084</h4>
                            <span className="text-xs text-slate-500">عميل نقدي · كاشير 1</span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                            فاتورة ضريبية معتمدة ✓
                          </span>
                        </div>

                        <div className="space-y-2.5 my-4 max-h-52 overflow-y-auto">
                          <AnimatePresence initial={false}>
                            {cart.length === 0 ? (
                              <motion.div
                                key="empty"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="text-center py-8 text-xs text-slate-400"
                              >
                                السلة فارغة. اضغط على أي صنف للإضافة.
                              </motion.div>
                            ) : (
                              cart.map((item) => (
                                <motion.div
                                  key={item.id}
                                  layout
                                  initial={{ opacity: 0, x: 16 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: -16 }}
                                  transition={{ duration: 0.22 }}
                                  className="flex items-center justify-between gap-2 bg-[#F8FAFB] border border-slate-200/60 rounded-xl p-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">
                                      {item.name}
                                    </div>
                                    <div className="text-slate-500">
                                      {item.price.toFixed(2)} ر.س
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => updateQty(item.id, -1)}
                                      className="size-9 sm:size-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 active:scale-90 transition-transform"
                                      aria-label="تقليل الكمية"
                                    >
                                      <Minus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                    <span className="font-bold min-w-5 text-center tabular-nums">
                                      {item.qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateQty(item.id, 1)}
                                      className="size-9 sm:size-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 active:scale-90 transition-transform"
                                      aria-label="زيادة الكمية"
                                    >
                                      <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                  </div>
                                </motion.div>
                              ))
                            )}
                          </AnimatePresence>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 space-y-3">
                        <div className="space-y-1 text-xs text-slate-600">
                          <div className="flex justify-between">
                            <span>قبل الضريبة (شامل 15%)</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {net.toFixed(2)} ر.س
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>ضريبة القيمة المضافة (15% شاملة)</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {vat.toFixed(2)} ر.س
                            </span>
                          </div>
                          <div className="flex justify-between text-base font-black text-slate-950 pt-1.5 border-t border-slate-100">
                            <span>الإجمالي المستحق</span>
                            <motion.span
                              key={total.toFixed(2)}
                              initial={{ scale: 1.12, color: "#059669" }}
                              animate={{ scale: 1, color: "#059669" }}
                              className="tabular-nums"
                            >
                              {total.toFixed(2)} ر.س
                            </motion.span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <ShimmerButton
                            href="#pricing"
                            variant="dark"
                            className="py-3 text-xs rounded-xl"
                          >
                            <Printer className="w-4 h-4 text-[#22C55E]" />
                            <span>دفع وطباعة فورية</span>
                          </ShimmerButton>
                          <a
                            href="#pricing"
                            className="bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] border border-[#BBF7D0] font-bold text-xs py-3 rounded-xl flex items-center justify-center transition-colors"
                          >
                            <span>بطاقة / مدى</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === "cloud" && (
                  <motion.div
                    key="tab-cloud"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="relative z-10 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                        <span className="text-xs text-slate-500 font-semibold">
                          مبيعات اليوم (كل الفروع)
                        </span>
                        <div className="text-2xl font-black text-slate-950 mt-1">
                          <NumberTicker value={42890} /> ر.س
                        </div>
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-primary mt-1">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>+18.4% عن أمس</span>
                        </div>
                      </div>
                      <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                        <span className="text-xs text-slate-500 font-semibold">
                          الفواتير المصدرة
                        </span>
                        <div className="text-2xl font-black text-slate-950 mt-1">
                          <NumberTicker value={614} /> فاتورة
                        </div>
                        <div className="text-xs text-slate-500 mt-1">متوسط السلة 69.8 ر.س</div>
                      </div>
                      <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                        <span className="text-xs text-slate-500 font-semibold">
                          المستودعات المتصلة
                        </span>
                        <div className="text-2xl font-black text-slate-950 mt-1">5 مستودعات</div>
                        <div className="text-xs text-primary font-semibold mt-1 inline-flex items-center gap-1.5">
                          <UiverseLiveDot colorClass="bg-[#22C55E]" />
                          <span>تزامن لحظي نشط</span>
                        </div>
                      </div>
                      <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4">
                        <span className="text-xs text-amber-800 font-semibold">
                          تنبيهات المخزون
                        </span>
                        <div className="text-2xl font-black text-amber-900 mt-1">4 أصناف</div>
                        <div className="text-xs text-amber-700 font-semibold mt-1">
                          أقل من حد إعادة الطلب
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-slate-200/80 p-4 space-y-2.5">
                        <div className="font-extrabold text-sm text-slate-900">
                          شجرة حسابات وتقارير أرباح وخسائر تلقائية
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          كل فاتورة بيع أو مرتجع أو مصروف تُرحّل آلياً لدفتر الأستاذ مع تقارير ضريبة القيمة المضافة وصافي الربح.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5]/50 p-4 space-y-2.5">
                        <div className="font-extrabold text-sm text-[#052E1C]">
                          تحويلات المخزون بين الفروع
                        </div>
                        <p className="text-xs text-[#052E1C]/80 leading-relaxed">
                          انقل البضاعة بين المستودعات مع تتبع التكلفة المرجحة وتاريخ الصلاحية وصلاحيات اعتماد لكل مدير فرع.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === "mobile" && (
                  <motion.div
                    key="tab-mobile"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="relative z-10 bg-white rounded-2xl border border-slate-200/80 p-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-7 space-y-4">
                      <span className="inline-block text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-full">
                        تطبيق سريع لأجهزة أندرويد وآيفون
                      </span>
                      <h3 className="text-2xl font-black text-slate-950">
                        كاشير متنقل للمندوبين وخدمة الطاولات ومتجر لعملائك
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        مكّن مناديب التوصيل والنادلين في الصالة من تسجيل الطلبات والطباعة عبر طابعات البلوتوث، مع تسوية عهدة السائقين بضغطة واحدة.
                      </p>
                      <div className="space-y-2 text-xs sm:text-sm font-semibold text-slate-700">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-primary" />
                          <span>إرسال فوري من طاولة العميل إلى شاشة تحضير المطبخ</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-primary" />
                          <span>متجر إلكتروني جاهز لعملائك لطلب التوصيل ومتابعة نقاط الولاء</span>
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-5 flex justify-center">
                      <TiltCard3D>
                        <div className="w-64 rounded-[2rem] bg-slate-950 text-white p-4 border-4 border-slate-800 shadow-2xl space-y-3 relative overflow-hidden">
                          <BorderBeam durationSec={5} />
                          <div className="w-16 h-1.5 bg-slate-700 rounded-full mx-auto" />
                          <div className="flex items-center justify-between text-xs pt-1">
                            <span className="font-bold">طلب طاولة #04</span>
                            <span className="text-[#22C55E] font-bold inline-flex items-center gap-1">
                              <UiverseLiveDot />
                              <span>جاهز للمطبخ</span>
                            </span>
                          </div>
                          <div className="bg-white/[0.06] rounded-xl p-3 text-center">
                            <div className="text-[11px] text-zinc-400">الإجمالي</div>
                            <div className="text-2xl font-black text-[#22C55E]">142.50 ر.س</div>
                          </div>
                          <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between bg-white/[0.04] px-3 py-2 rounded-lg">
                              <span>2 × برجر كلاسيك</span>
                              <span className="font-bold">84.00</span>
                            </div>
                            <div className="flex justify-between bg-white/[0.04] px-3 py-2 rounded-lg">
                              <span>1 × بطاطس مقرمشة</span>
                              <span className="font-bold">22.00</span>
                            </div>
                          </div>
                          <div className="w-full py-2.5 rounded-xl bg-[#22C55E] text-slate-950 font-extrabold text-xs text-center">
                            إرسال إلى شاشة المطبخ
                          </div>
                        </div>
                      </TiltCard3D>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Showcase Bottom CTA */}
              <div className="relative z-10 mt-6 text-center">
                <ShimmerButton href="#pricing" variant="dark" className="px-6 py-3 text-xs sm:text-sm">
                  <span>ابدأ تجربة المنصة مجاناً لمدة 14 يوماً</span>
                  <ArrowLeft className="w-4 h-4" />
                </ShimmerButton>
              </div>
            </div>
          </MotionReveal>
        </div>
      </section>

      <SaaSAppDownloads />

      {/* 2. Two-Card Deep Sync & Animated Data Flow Beam */}
      <section className="py-16 lg:py-24 bg-[#F8FAFC] border-t border-slate-200/70 text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
              <span className="inline-block text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-full">
                ثبات كامل ورؤية لحظية
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
                رقابة مالية دقيقة مع{" "}
                <span className="text-primary inline-block ms-1">مزامنة لا تفقد فاتورة</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                راقب كل وردية كاشير وعجز الدرج ومبيعات الفروع من هاتفك، بينما يعمل الحفظ المحلي بلا انقطاع في المتجر.
              </p>
            </div>
          </MotionReveal>

          {/* Magic UI Animated Beam Pipeline Bar */}
          <MotionReveal delay={0.08}>
            <div className="mb-8 rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3 bg-[#F8FAFB] border border-slate-200/80 rounded-2xl px-4 py-3 w-full md:w-auto justify-center">
                  <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#0A3A2C] flex items-center justify-center">
                    <Laptop className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900">كاشير سطح المكتب</div>
                    <div className="text-[11px] text-slate-500">حفظ محلي فوري وآمن</div>
                  </div>
                </div>

                {/* Animated Flowing Data Beam */}
                <div className="relative flex-1 md:h-8 w-full md:w-auto flex items-center justify-center">
                  <svg viewBox="0 0 240 24" className="hidden md:block w-full h-6 overflow-visible" aria-hidden="true">
                    <line
                      x1="0"
                      y1="12"
                      x2="240"
                      y2="12"
                      stroke="#e2e8f0"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <motion.path
                      d="M 240 12 L 0 12"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0.25, pathOffset: 0 }}
                      animate={{ pathOffset: [0, 1] }}
                      transition={{ duration: 2.1, repeat: Infinity, ease: "linear" }}
                    />
                  </svg>
                  <span className="md:absolute bg-[#ECFDF5] border border-[#BBF7D0] text-[#0A3A2C] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    مزامنة تلقائية ذكية
                  </span>
                </div>

                <div className="flex items-center gap-3 bg-[#052E1C] text-white border border-[#22C55E]/40 rounded-2xl px-4 py-3 shadow-md w-full md:w-auto justify-center">
                  <div className="w-9 h-9 rounded-xl bg-[#22C55E]/20 text-[#22C55E] flex items-center justify-center">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black">سحابة مقترن</div>
                    <div className="text-[11px] text-[#86EFAC]">تحديث لحظي مشفر</div>
                  </div>
                </div>

                <div className="relative flex-1 md:h-8 w-full md:w-auto flex items-center justify-center">
                  <svg viewBox="0 0 240 24" className="hidden md:block w-full h-6 overflow-visible" aria-hidden="true">
                    <line
                      x1="0"
                      y1="12"
                      x2="240"
                      y2="12"
                      stroke="#e2e8f0"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <motion.path
                      d="M 240 12 L 0 12"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0.25, pathOffset: 0 }}
                      animate={{ pathOffset: [0, 1] }}
                      transition={{ duration: 2.1, repeat: Infinity, ease: "linear", delay: 0.7 }}
                    />
                  </svg>
                  <span className="md:absolute bg-[#ECFDF5] border border-[#BBF7D0] text-[#0A3A2C] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    فوترة وتقارير حية
                  </span>
                </div>

                <div className="flex items-center gap-3 bg-[#F8FAFB] border border-slate-200/80 rounded-2xl px-4 py-3 w-full md:w-auto justify-center">
                  <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#0A3A2C] flex items-center justify-center">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900">الموبايل والربط الضريبي</div>
                    <div className="text-[11px] text-slate-500">متابعة ومراجعة فورية</div>
                  </div>
                </div>
              </div>
            </div>
          </MotionReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MotionReveal delay={0.1}>
              <SpotlightCard className="h-full bg-white rounded-3xl border border-slate-200/80 hover:border-[#86EFAC]/80 p-7 shadow-xs hover:shadow-xl transition-all">
                <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 space-y-3 mb-6">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 text-primary animate-spin" style={{ animationDuration: "7s" }} />
                      <span>طابور المزامنة التلقائية</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#0A3A2C] font-bold bg-[#DCFCE7] px-2.5 py-0.5 rounded-full">
                      <UiverseLiveDot colorClass="bg-[#22C55E]" />
                      <span>متطابق 100%</span>
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between">
                      <span className="font-semibold text-slate-700">حفظ محلي عند انقطاع الإنترنت</span>
                      <span className="text-primary font-bold">قاعدة بيانات مشفرة ✓</span>
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between">
                      <span className="font-semibold text-slate-700">رفع تلقائي عند عودة الشبكة</span>
                      <span className="text-slate-600 font-bold">
                        لا توجد فواتير معلقة
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-extrabold text-slate-950">عمل متواصل بلا إنترنت 100%</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    انقطاع الإنترنت في أوقات الذروة لن يوقف المحاسبة أو الطباعة. تُحفظ الفواتير محلياً وتُرفع تلقائياً فور عودة الاتصال.
                  </p>
                </div>
              </SpotlightCard>
            </MotionReveal>

            <MotionReveal delay={0.18}>
              <SpotlightCard className="h-full bg-white rounded-3xl border border-slate-200/80 hover:border-[#86EFAC]/80 p-7 shadow-xs hover:shadow-xl transition-all">
                <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 space-y-3 mb-6">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                      <span>إغلاق وردية الكاشير #14</span>
                    </span>
                    <span className="text-slate-500 font-bold">تقرير إقفال الوردية</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                      <div className="text-slate-500 text-[11px]">نقدي الدرج</div>
                      <div className="font-black text-slate-950 mt-0.5">
                        <NumberTicker value={4280} />
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                      <div className="text-slate-500 text-[11px]">شبكة / مدى</div>
                      <div className="font-black text-slate-950 mt-0.5">
                        <NumberTicker value={9640} />
                      </div>
                    </div>
                    <div className="bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl p-2.5">
                      <div className="text-[#0F4C3A] text-[11px]">العجز / الزيادة</div>
                      <div className="font-black text-[#0A3A2C] mt-0.5">0.00 ✓</div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-extrabold text-slate-950">رقابة الورديات وكشف العجز</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    صلاحيات دقيقة لكل كاشير، تتبع كل عملية فتح لدرج النقدية أو مرتجع، وتقارير إقفال وردية فورية.
                  </p>
                </div>
              </SpotlightCard>
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* 3. Dark Emerald Spotlight Band for Nova AI (Aceternity Beams + Magic UI Orbit) */}
      <section className="relative overflow-hidden py-20 lg:py-24 bg-[#0A2E23] text-white">
        <BackgroundBeams className="opacity-40" />
        <FloatingParticles />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 60% at 50% 55%, rgba(16, 185, 129, 0.24) 0%, rgba(6, 78, 59, 0.06) 55%, transparent 80%)",
          }}
        />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <MotionReveal>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86EFAC] bg-[#22C55E]/10 border border-[#22C55E]/25 px-3 py-1 rounded-full mb-4">
              <UiverseLiveDot />
              <span>مدمج في صلب المنظومة</span>
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white">
              المساعد الذكي <span className="text-[#22C55E]">نوفا</span> لإدارة أذكى وأرباح أعلى
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 max-w-2xl mx-auto mt-3 leading-relaxed">
              لا تكتفِ بتسجيل الفواتير. دع المساعد الذكي يقرأ حركة مبيعاتك ومخزونك ليخبرك بما سيباع غداً وأين تتسرب أرباحك.
            </p>
          </MotionReveal>

          {/* Center Orbiting Orb + 4 Surrounding 21st.dev Spotlight Glass Cards */}
          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
            <div className="space-y-4">
              <SpotlightCard
                spotlightColor="rgba(52, 211, 153, 0.22)"
                className="rounded-2xl bg-white/[0.05] border border-white/10 hover:border-[#4ADE80]/40 p-4 text-right backdrop-blur-sm transition-colors"
              >
                <div className="text-sm font-bold text-white">تنبؤ النواقص قبل نفادها</div>
                <p className="text-xs text-zinc-400 mt-1">
                  يقترح كميات إعادة الطلب بناءً على سرعة دوران الصنف.
                </p>
              </SpotlightCard>
              <SpotlightCard
                spotlightColor="rgba(52, 211, 153, 0.22)"
                className="rounded-2xl bg-white/[0.05] border border-white/10 hover:border-[#4ADE80]/40 p-4 text-right backdrop-blur-sm transition-colors"
              >
                <div className="text-sm font-bold text-white">تحليل الأصناف الأعلى ربحية</div>
                <p className="text-xs text-zinc-400 mt-1">
                  يميز المنتجات الأكثر مبيعاً والأكثر هامش ربح في كل فرع.
                </p>
              </SpotlightCard>
            </div>

            {/* Orbiting AI Core */}
            <div className="py-12 sm:py-10 flex flex-col items-center justify-center relative">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 16, repeat: Infinity, ease: "linear" }}
                className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-dashed border-[#4ADE80]/30"
              >
                <span className="absolute -top-1.5 left-1/2 w-3 h-3 rounded-full bg-[#4ADE80] shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
              </motion.div>
              <motion.div
                animate={{ rotate: -360 }}
                transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
                className="absolute w-48 h-48 sm:w-56 sm:h-56 rounded-full border border-[#22C55E]/15"
              >
                <span className="absolute bottom-2 right-6 w-2 h-2 rounded-full bg-[#5EEAD4] shadow-[0_0_10px_rgba(94,234,212,0.8)]" />
              </motion.div>

              <motion.div
                animate={{ y: [0, -6, 0], scale: [1, 1.04, 1] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                className="relative w-28 h-28 rounded-3xl bg-gradient-to-br from-[#22C55E] to-[#16A34A] flex flex-col items-center justify-center text-slate-950 shadow-[0_0_65px_rgba(16,185,129,0.55)] border border-[#BBF7D0]/50"
              >
                <BorderBeam color="#ffffff" secondaryColor="rgba(255,255,255,0.2)" durationSec={4} />
                <Sparkles className="w-8 h-8 mb-1" />
                <span className="font-black text-sm tracking-tight">نوفا الذكي</span>
              </motion.div>
            </div>

            <div className="space-y-4">
              <SpotlightCard
                spotlightColor="rgba(52, 211, 153, 0.22)"
                className="rounded-2xl bg-white/[0.05] border border-white/10 hover:border-[#4ADE80]/40 p-4 text-right backdrop-blur-sm transition-colors"
              >
                <div className="text-sm font-bold text-white">كشف شذوذ المرتجعات والخصم</div>
                <p className="text-xs text-zinc-400 mt-1">
                  تنبيهات فورية لأي خصومات غير معتادة أو عجز وردية.
                </p>
              </SpotlightCard>
              <SpotlightCard
                spotlightColor="rgba(52, 211, 153, 0.22)"
                className="rounded-2xl bg-white/[0.05] border border-white/10 hover:border-[#4ADE80]/40 p-4 text-right backdrop-blur-sm transition-colors"
              >
                <div className="text-sm font-bold text-white">تقارير الأرباح والخسائر بالعربية</div>
                <p className="text-xs text-zinc-400 mt-1">
                  اسأل عن صافي ربح الأسبوع أو مبيعات فرع معين في ثوانٍ.
                </p>
              </SpotlightCard>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
