"use client";

import { useState } from "react";
import Link from "next/link";
import { 
  Sparkles, 
  PlayCircle, 
  ArrowLeft, 
  CheckCircle2, 
  Laptop, 
  BarChart3, 
  Smartphone, 
  WifiOff, 
  Printer, 
  Layers, 
  Zap, 
  TrendingUp, 
  ShieldCheck, 
  Cpu
} from "lucide-react";

export default function SaaSHero() {
  const [activeTab, setActiveTab] = useState<"desktop" | "cloud" | "mobile">("desktop");

  return (
    <section className="relative overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-32 bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Decorative ambient gradients */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-emerald-500/10 dark:bg-emerald-500/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/3 left-1/4 w-[350px] h-[350px] bg-teal-400/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto px-4 lg:px-8">
        {/* Top Announcement Pill */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm font-bold shadow-sm">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>الجيل الجديد من أنظمة الكاشير والـ ERP السحابي الهجين</span>
            <span className="text-slate-400">|</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-extrabold">إصدار 2026</span>
          </div>
        </div>

        {/* Main Title & Subtitle */}
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.25]">
            أدِر متجرك، مبيعاتك، ومخازنك من مكان واحد —{" "}
            <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent">
              سحابياً ويعمل حتى دون إنترنت
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 dark:text-slate-300 font-medium leading-relaxed max-w-3xl mx-auto">
            منظومة SaaS متكاملة تجمع بين مرونة السحابة وسرعة سطح المكتب الأصلية (Tauri & Rust) مع تحكم مباشر بطابعات الفواتير، درج النقدية، الفاتورة الإلكترونية المعتمدة، ومساعد الذكاء الاصطناعي Nova.
          </p>

          {/* Primary CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <a
              href="#pricing"
              className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow-lg shadow-emerald-600/25 hover:shadow-emerald-600/35 hover:-translate-y-0.5 transition-all"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ تجربتك المجانية (14 يوماً)</span>
              <ArrowLeft className="w-4 h-4" />
            </a>

            <a
              href="#platforms"
              className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold text-base hover:bg-slate-50 dark:hover:bg-slate-700/80 shadow-sm transition-all"
            >
              <PlayCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>شاهد كيف يعمل النظام</span>
            </a>
          </div>

          {/* Key Assurance Indicators */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-semibold">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>بدون بطاقة ائتمانية للبدء</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>جاهز للفاتورة الإلكترونية (ZATCA / ETA)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>إعداد وتفعيل فوري في 60 ثانية</span>
            </div>
          </div>
        </div>

        {/* Interactive Device / Screen Showcase */}
        <div className="mt-14 max-w-5xl mx-auto">
          {/* Platform Tab Switchers */}
          <div className="flex justify-center mb-6">
            <div className="bg-slate-200/80 dark:bg-slate-800 p-1.5 rounded-2xl flex gap-1 shadow-inner max-w-full overflow-x-auto">
              <button
                onClick={() => setActiveTab("desktop")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "desktop"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Laptop className="w-4 h-4" />
                <span>برنامج الكاشير السريع (سطح المكتب - أوفلاين)</span>
              </button>
              <button
                onClick={() => setActiveTab("cloud")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "cloud"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>لوحة التحكم السحابية والـ ERP</span>
              </button>
              <button
                onClick={() => setActiveTab("mobile")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "mobile"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>تطبيق الموبايل (الكاشير والمندوب)</span>
              </button>
            </div>
          </div>

          {/* Interactive Mockup Container */}
          <div className="relative rounded-3xl bg-slate-900 p-3 sm:p-5 shadow-2xl border border-slate-800 ring-1 ring-white/10">
            {/* Top Bar Decoration */}
            <div className="flex items-center justify-between pb-3 px-2 border-b border-slate-800 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-500/80 inline-block" />
                <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block" />
                <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
                <span className="font-mono text-[11px] text-slate-500 mr-2">https://app.mo7i-cashier.com</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded text-[11px] font-semibold border border-emerald-800/40">
                  <Zap className="w-3 h-3" /> مزامنة حية نشطة
                </span>
              </div>
            </div>

            {/* TAB 1: DESKTOP POS INTERFACE */}
            {activeTab === "desktop" && (
              <div className="bg-slate-950 rounded-2xl p-4 sm:p-6 mt-3 text-slate-100 font-sans grid grid-cols-1 lg:grid-cols-12 gap-5 animate-in fade-in duration-300">
                {/* Left (or Right in RTL): POS Cart & Checkout */}
                <div className="lg:col-span-5 bg-slate-900/90 rounded-xl p-4 border border-slate-800 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                      <div>
                        <h4 className="font-bold text-white text-base">فاتورة رقم #1084</h4>
                        <span className="text-xs text-slate-400">العميل: نقدي (عميل افتراضي)</span>
                      </div>
                      <span className="px-2 py-1 bg-emerald-500/20 text-emerald-300 text-xs font-bold rounded-md flex items-center gap-1">
                        <WifiOff className="w-3 h-3" /> يعمل بدون إنترنت
                      </span>
                    </div>

                    {/* Cart Items */}
                    <div className="space-y-2.5 my-4">
                      <div className="flex justify-between items-center bg-slate-800/60 p-2.5 rounded-lg text-sm">
                        <div>
                          <div className="font-bold text-slate-200">قهوة مختصة كولومبي 250g</div>
                          <div className="text-xs text-slate-400">1 × 45.00 ر.س</div>
                        </div>
                        <span className="font-bold text-emerald-400">45.00 ر.س</span>
                      </div>
                      <div className="flex justify-between items-center bg-slate-800/60 p-2.5 rounded-lg text-sm">
                        <div>
                          <div className="font-bold text-slate-200">كرواسون فرنسي زبدة</div>
                          <div className="text-xs text-slate-400">2 × 18.00 ر.س</div>
                        </div>
                        <span className="font-bold text-emerald-400">36.00 ر.س</span>
                      </div>
                      <div className="flex justify-between items-center bg-slate-800/60 p-2.5 rounded-lg text-sm">
                        <div>
                          <div className="font-bold text-slate-200">عصير برتقال طبيعي 330ml</div>
                          <div className="text-xs text-slate-400">1 × 15.00 ر.س</div>
                        </div>
                        <span className="font-bold text-emerald-400">15.00 ر.س</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary & Hardware Trigger */}
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div className="space-y-1 text-xs text-slate-400">
                      <div className="flex justify-between">
                        <span>المجموع الفرعي:</span>
                        <span className="text-slate-200 font-semibold">96.00 ر.س</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ضريبة القيمة المضافة (15%):</span>
                        <span className="text-slate-200 font-semibold">14.40 ر.س</span>
                      </div>
                      <div className="flex justify-between text-base font-extrabold text-white pt-1 border-t border-slate-800">
                        <span>الإجمالي المستحق:</span>
                        <span className="text-emerald-400 text-lg">110.40 ر.س</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-3 rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors shadow">
                        <Printer className="w-4 h-4" />
                        <span>دفع + طباعة فورية</span>
                      </button>
                      <button className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 px-3 rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors">
                        <span>بطاقة / مدى (POS)</span>
                      </button>
                    </div>
                    <div className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>متصل بالطابعة الحرارية 80mm ودرج النقدية مباشرة</span>
                    </div>
                  </div>
                </div>

                {/* Right: Product Grid & Categories */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Category Pills */}
                  <div className="flex gap-2 overflow-x-auto pb-1 text-xs font-bold">
                    <span className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg whitespace-nowrap">الكل (24)</span>
                    <span className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg whitespace-nowrap">المشروبات الساخنة</span>
                    <span className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg whitespace-nowrap">المخبوزات</span>
                    <span className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg whitespace-nowrap">الحلويات</span>
                    <span className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg whitespace-nowrap">العصائر</span>
                  </div>

                  {/* Grid of Products */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { name: "اسبريسو دبل", price: "14.00", category: "مشروبات" },
                      { name: "فلات وايت", price: "22.00", category: "مشروبات" },
                      { name: "كرواسون شوكولاتة", price: "20.00", category: "مخبوزات" },
                      { name: "كوكيز كلاسيك", price: "12.00", category: "حلويات" },
                      { name: "مياه معدنية 500ml", price: "4.00", category: "مشروبات" },
                      { name: "ساندوتش تونة حار", price: "28.00", category: "وجبات" },
                    ].map((item, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800/80 rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all hover:scale-[1.02]"
                      >
                        <div className="space-y-1">
                          <span className="text-[10px] text-emerald-400 font-semibold">{item.category}</span>
                          <h5 className="font-bold text-sm text-slate-200">{item.name}</h5>
                        </div>
                        <div className="mt-3 flex justify-between items-center">
                          <span className="text-emerald-400 font-bold text-sm">{item.price} ر.س</span>
                          <span className="w-6 h-6 rounded-md bg-emerald-600/30 text-emerald-300 flex items-center justify-center text-xs font-bold">+</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Action Status Bar */}
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                      <span>زمن الاستجابة: <strong>1.8ms</strong> (محرك Rust فائق السرعة)</span>
                    </span>
                    <span className="text-slate-300 font-mono">طابور المزامنة: 0 معلق</span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CLOUD ERP & ANALYTICS */}
            {activeTab === "cloud" && (
              <div className="bg-slate-950 rounded-2xl p-4 sm:p-6 mt-3 text-slate-100 font-sans space-y-5 animate-in fade-in duration-300">
                {/* Stats Row */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">مبيعات اليوم</span>
                    <div className="text-xl sm:text-2xl font-black text-white mt-1">18,450 ر.س</div>
                    <div className="flex items-center gap-1 text-[11px] text-emerald-400 mt-1 font-bold">
                      <TrendingUp className="w-3 h-3" />
                      <span>+14.8% مقارنة بالأمس</span>
                    </div>
                  </div>
                  <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">عدد الفواتير</span>
                    <div className="text-xl sm:text-2xl font-black text-white mt-1">342 فاتورة</div>
                    <div className="text-[11px] text-slate-400 mt-1">متوسط الفاتورة: 53.9 ر.س</div>
                  </div>
                  <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">الفروع المتصلة</span>
                    <div className="text-xl sm:text-2xl font-black text-white mt-1">4 فروع</div>
                    <div className="text-[11px] text-emerald-400 mt-1">جميع نقاط البيع متصلة</div>
                  </div>
                  <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">نواقص المخزون</span>
                    <div className="text-xl sm:text-2xl font-black text-amber-400 mt-1">3 أصناف</div>
                    <div className="text-[11px] text-amber-300 mt-1">بحاجة لأمر شراء فوري</div>
                  </div>
                </div>

                {/* Nova AI Alert Banner */}
                <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-900 border border-emerald-700/40 p-4 rounded-xl flex items-start gap-3">
                  <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>توصية المساعد الذكي Nova AI</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300">تحليل فوري</span>
                    </h5>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      لوحظ زيادة الطلب على فئة "المخبوزات الطازجة" في فرع التحلية بنسبة 35% في الفترة المسائية. نوصي بزيادة كمية التوريد الصباحي لتجنب نفاد المخزون قبل الساعة 6:00 مساءً.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: MOBILE INTERFACE */}
            {activeTab === "mobile" && (
              <div className="bg-slate-950 rounded-2xl p-6 mt-3 text-slate-100 flex flex-col items-center justify-center py-10 animate-in fade-in duration-300">
                <div className="max-w-xs w-full bg-slate-900 border-2 border-slate-800 rounded-[2.5rem] p-4 shadow-2xl relative">
                  <div className="w-20 h-4 bg-slate-800 rounded-full mx-auto mb-4" />
                  <div className="space-y-4">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-white">كاشير الموبايل المتنقل</span>
                      <span className="text-emerald-400 text-[10px] bg-emerald-950 px-2 py-0.5 rounded-full">جاهز للطلب</span>
                    </div>
                    <div className="bg-slate-800/80 p-3 rounded-xl text-center space-y-1">
                      <span className="text-[11px] text-slate-400">إجمالي طلب الطاولة #4</span>
                      <div className="text-2xl font-black text-emerald-400">142.50 ر.س</div>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between p-2 bg-slate-800/40 rounded-lg">
                        <span>2 × برجر كلاسيك لحم</span>
                        <span className="font-bold">84.00</span>
                      </div>
                      <div className="flex justify-between p-2 bg-slate-800/40 rounded-lg">
                        <span>1 × بطاطس مقلية بالجبن</span>
                        <span className="font-bold">22.00</span>
                      </div>
                      <div className="flex justify-between p-2 bg-slate-800/40 rounded-lg">
                        <span>2 × كولا زجاج</span>
                        <span className="font-bold">16.00</span>
                      </div>
                    </div>
                    <button className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-2">
                      <span>إرسال للمطبخ وطباعة الشيك</span>
                    </button>
                  </div>
                </div>
                <span className="text-xs text-slate-400 mt-4">
                  تطبيق موحد يعمل على هواتف Android و iOS لدعم المندوبين وخدمة الطاولات
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
