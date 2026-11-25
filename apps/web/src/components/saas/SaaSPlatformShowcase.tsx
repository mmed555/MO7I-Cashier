"use client";

import { useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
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
  const vat = subtotal * 0.15;
  const total = subtotal + vat;

  return (
    <>
      {/* 1. Interactive Workspace Window Showcase (Light Editorial EasyOrders-style) */}
      <section id="platforms" className="py-20 lg:py-28 bg-white text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-4 mb-10">
            <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              منصات النظام التفاعلية
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950">
              برنامج واحد يربط أجهزتك السحابية والمحلية
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              جرّب تصفح شاشات النظام بنفسك: كاشير سطح المكتب السريع، لوحة التحكم السحابية، وتطبيق الموبايل للمندوبين والعملاء.
            </p>

            {/* Quick Pills */}
            <div className="flex flex-wrap justify-center gap-2 pt-2 text-xs font-bold text-slate-600">
              <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">Tauri 2 &amp; Rust</span>
              <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">Next.js Cloud ERP</span>
              <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80">Expo Mobile App</span>
            </div>
          </div>

          {/* Framed Interactive Platform Container */}
          <div className="rounded-3xl bg-[#F8FAFB] border border-slate-200/90 p-3 sm:p-6 shadow-[0_24px_64px_rgba(15,23,42,0.07)]">
            {/* Top Toolbar + Platform Switcher */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span dir="ltr">yourstore.casher.app</span>
                <span className="text-[11px] font-sans font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  مزامنة نشطة
                </span>
              </div>

              {/* Tabs */}
              <div className="bg-white border border-slate-200 p-1 rounded-2xl flex flex-wrap justify-center gap-1">
                <button
                  onClick={() => setActiveTab("desktop")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activeTab === "desktop"
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <Laptop className="w-4 h-4" />
                  <span>كاشير سطح المكتب</span>
                </button>
                <button
                  onClick={() => setActiveTab("cloud")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activeTab === "cloud"
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>لوحة السحابة والـ ERP</span>
                </button>
                <button
                  onClick={() => setActiveTab("mobile")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activeTab === "mobile"
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>تطبيق الموبايل</span>
                </button>
              </div>
            </div>

            {/* TAB 1: Interactive Light POS Terminal */}
            {activeTab === "desktop" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Product Catalog (Clickable!) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                      اضغط على أي صنف لإضافته للفاتورة التجريبية
                    </h3>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                      <WifiOff className="w-3 h-3" />
                      <span>أوفلاين 100%</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {catalog.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addToCart(item)}
                        className="text-right bg-[#F8FAFB] hover:bg-emerald-50/70 border border-slate-200/80 hover:border-emerald-300 rounded-xl p-3.5 transition-all flex flex-col justify-between gap-3 group"
                      >
                        <div>
                          <span className="text-[10px] font-bold text-emerald-700">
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
                          <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 flex items-center justify-center transition-colors">
                            <Plus className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                      <span>استهلاك الذاكرة أقل من 50MB RAM · محرك Rust</span>
                    </span>
                    <span className="font-mono text-emerald-700 font-bold">ESC/POS + Drawer Ready</span>
                  </div>
                </div>

                {/* Live Cart & Invoice */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h4 className="font-extrabold text-slate-950 text-base">فاتورة #1084</h4>
                        <span className="text-xs text-slate-500">عميل نقدي · كاشير 1</span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                        ZATCA QR ✓
                      </span>
                    </div>

                    <div className="space-y-2.5 my-4 max-h-52 overflow-y-auto">
                      {cart.length === 0 ? (
                        <div className="text-center py-8 text-xs text-slate-400">
                          السلة فارغة. اضغط على أي صنف للإضافة.
                        </div>
                      ) : (
                        cart.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 bg-[#F8FAFB] border border-slate-200/60 rounded-xl p-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{item.name}</div>
                              <div className="text-slate-500">{item.price.toFixed(2)} ر.س</div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, -1)}
                                className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                aria-label="تقليل الكمية"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-bold w-4 text-center">{item.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, 1)}
                                className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                aria-label="زيادة الكمية"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/80 space-y-3">
                    <div className="space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>المجموع الفرعي</span>
                        <span className="font-bold text-slate-900">{subtotal.toFixed(2)} ر.س</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ضريبة القيمة المضافة (15%)</span>
                        <span className="font-bold text-slate-900">{vat.toFixed(2)} ر.س</span>
                      </div>
                      <div className="flex justify-between text-base font-black text-slate-950 pt-1.5 border-t border-slate-100">
                        <span>الإجمالي المستحق</span>
                        <span className="text-emerald-600">{total.toFixed(2)} ر.س</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href="#pricing"
                        className="bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Printer className="w-4 h-4 text-emerald-400" />
                        <span>دفع وطباعة فورية</span>
                      </a>
                      <a
                        href="#pricing"
                        className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs py-3 rounded-xl flex items-center justify-center transition-colors"
                      >
                        <span>بطاقة / مدى</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Cloud ERP & Multi-Branch */}
            {activeTab === "cloud" && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                    <span className="text-xs text-slate-500 font-semibold">مبيعات اليوم (كل الفروع)</span>
                    <div className="text-2xl font-black text-slate-950 mt-1">42,890 ر.س</div>
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 mt-1">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>+18.4% عن أمس</span>
                    </div>
                  </div>
                  <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                    <span className="text-xs text-slate-500 font-semibold">الفواتير المصدرة</span>
                    <div className="text-2xl font-black text-slate-950 mt-1">614 فاتورة</div>
                    <div className="text-xs text-slate-500 mt-1">متوسط السلة 69.8 ر.س</div>
                  </div>
                  <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-2xl p-4">
                    <span className="text-xs text-slate-500 font-semibold">المستودعات المتصلة</span>
                    <div className="text-2xl font-black text-slate-950 mt-1">5 مستودعات</div>
                    <div className="text-xs text-emerald-600 font-semibold mt-1">تزامن لحظي نشط</div>
                  </div>
                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4">
                    <span className="text-xs text-amber-800 font-semibold">تنبيهات المخزون</span>
                    <div className="text-2xl font-black text-amber-900 mt-1">4 أصناف</div>
                    <div className="text-xs text-amber-700 font-semibold mt-1">أقل من حد إعادة الطلب</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-200/80 p-4 space-y-2.5">
                    <div className="font-extrabold text-sm text-slate-900">شجرة حسابات وقيود P&amp;L تلقائية</div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      كل فاتورة بيع أو مرتجع أو مصروف تُرحّل آلياً لدفتر الأستاذ مع تقارير ضريبة القيمة المضافة وصافي الربح.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
                    <div className="font-extrabold text-sm text-emerald-950">تحويلات المخزون بين الفروع</div>
                    <p className="text-xs text-emerald-900/80 leading-relaxed">
                      انقل البضاعة بين المستودعات مع تتبع التكلفة المرجحة وتاريخ الصلاحية وصلاحيات اعتماد لكل مدير فرع.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Mobile Client */}
            {activeTab === "mobile" && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                <div className="md:col-span-7 space-y-4">
                  <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                    Android &amp; iOS · Expo Native
                  </span>
                  <h3 className="text-2xl font-black text-slate-950">
                    كاشير متنقل للمندوبين وخدمة الطاولات ومتجر لعملائك
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    مكّن مناديب التوصيل والنادلين في الصالة من تسجيل الطلبات والطباعة عبر طابعات البلوتوث، مع تسوية عهدة السائقين بضغطة واحدة.
                  </p>
                  <div className="space-y-2 text-xs sm:text-sm font-semibold text-slate-700">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>إرسال فوري من طاولة العميل إلى شاشة المطبخ KDS</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>متجر إلكتروني جاهز لعملائك لطلب التوصيل ومتابعة نقاط الولاء</span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-5 flex justify-center">
                  <div className="w-64 rounded-[2rem] bg-slate-950 text-white p-4 border-4 border-slate-800 shadow-2xl space-y-3">
                    <div className="w-16 h-1.5 bg-slate-700 rounded-full mx-auto" />
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="font-bold">طلب طاولة #04</span>
                      <span className="text-emerald-400 font-bold">جاهز للمطبخ</span>
                    </div>
                    <div className="bg-white/[0.06] rounded-xl p-3 text-center">
                      <div className="text-[11px] text-zinc-400">الإجمالي</div>
                      <div className="text-2xl font-black text-emerald-400">142.50 ر.س</div>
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
                    <div className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs text-center">
                      إرسال للمطبخ KDS
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Showcase Bottom CTA */}
            <div className="mt-6 text-center">
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <span>ابدأ تجربة المنصة مجاناً لمدة 14 يوماً</span>
                <ArrowLeft className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Two-Card Deep Sync & Support Split (Mirrors EasyOrders 2-card row) */}
      <section className="py-16 lg:py-24 bg-[#F8FAFC] border-t border-slate-200/70 text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
            <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              ثبات كامل ورؤية لحظية
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
              رقابة مالية دقيقة مع{" "}
              <span className="text-emerald-600">مزامنة لا تفقد فاتورة</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              راقب كل وردية كاشير وعجز الدرج ومبيعات الفروع من هاتفك، بينما يعمل محرك SQLite المحلي بلا انقطاع في المتجر.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Split Card: Offline Sync Queue */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-7 flex flex-col justify-between shadow-xs">
              <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 space-y-3 mb-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                    <span>طابور المزامنة SyncQueue</span>
                  </span>
                  <span className="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-full">
                    متطابق 100%
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">حفظ محلي عند انقطاع الإنترنت</span>
                    <span className="text-emerald-600 font-bold">SQLite المشفر ✓</span>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">رفع تلقائي عند عودة الشبكة</span>
                    <span className="text-slate-600 font-mono" dir="ltr">0 pending</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-950">عمل متواصل بلا إنترنت 100%</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  انقطاع الإنترنت في أوقات الذروة لن يوقف المحاسبة أو الطباعة. تُحفظ الفواتير محلياً وتُرفع تلقائياً فور عودة الاتصال.
                </p>
              </div>
            </div>

            {/* Right Split Card: Shift & Drawer Security */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-7 flex flex-col justify-between shadow-xs">
              <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 space-y-3 mb-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>إغلاق وردية الكاشير #14</span>
                  </span>
                  <span className="text-slate-500 font-mono">Shift Z-Report</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                    <div className="text-slate-500 text-[11px]">نقدي الدرج</div>
                    <div className="font-black text-slate-950 mt-0.5">4,280</div>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                    <div className="text-slate-500 text-[11px]">شبكة / مدى</div>
                    <div className="font-black text-slate-950 mt-0.5">9,640</div>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                    <div className="text-emerald-800 text-[11px]">العجز / الزيادة</div>
                    <div className="font-black text-emerald-700 mt-0.5">0.00 ✓</div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-950">رقابة الورديات وكشف العجز</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  صلاحيات دقيقة لكل كاشير، تتبع كل عملية فتح لدرج النقدية أو مرتجع، وتقارير إقفال وردية Z-Report فورية.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Dark Emerald Spotlight Band for Nova AI (Mirrors EasyOrders Dark Easy AI Band) */}
      <section className="relative overflow-hidden py-20 lg:py-24 bg-[#050A08] text-white">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 60% at 50% 55%, rgba(16, 185, 129, 0.22) 0%, rgba(6, 78, 59, 0.06) 55%, transparent 80%)",
          }}
        />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full mb-4">
            مدمج في صلب المنظومة
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white">
            مساعد <span className="text-emerald-400">Nova AI</span> لإدارة أذكى وأرباح أعلى
          </h2>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl mx-auto mt-3 leading-relaxed">
            لا تكتفِ بتسجيل الفواتير. دع Nova AI يقرأ حركة مبيعاتك ومخزونك ليخبرك بما سيباع غداً وأين تتسرب أرباحك.
          </p>

          {/* Center Orb + 4 Surrounding Glass Pills */}
          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div className="space-y-4">
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 text-right backdrop-blur-sm">
                <div className="text-sm font-bold text-white">تنبؤ النواقص قبل نفادها</div>
                <p className="text-xs text-zinc-400 mt-1">يقترح كميات إعادة الطلب بناءً على سرعة دوران الصنف.</p>
              </div>
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 text-right backdrop-blur-sm">
                <div className="text-sm font-bold text-white">تحليل الأصناف الأعلى ربحية</div>
                <p className="text-xs text-zinc-400 mt-1">يميز المنتجات الأكثر مبيعاً والأكثر هامش ربح في كل فرع.</p>
              </div>
            </div>

            <div className="py-6 flex flex-col items-center justify-center">
              <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex flex-col items-center justify-center text-slate-950 shadow-[0_0_55px_rgba(16,185,129,0.45)] border border-emerald-200/40">
                <Sparkles className="w-8 h-8 mb-1" />
                <span className="font-black text-sm tracking-tight">Nova AI</span>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 text-right backdrop-blur-sm">
                <div className="text-sm font-bold text-white">كشف شذوذ المرتجعات والخصم</div>
                <p className="text-xs text-zinc-400 mt-1">تنبيهات فورية لأي خصومات غير معتادة أو عجز وردية.</p>
              </div>
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 text-right backdrop-blur-sm">
                <div className="text-sm font-bold text-white">تقارير P&amp;L باللغة العربية</div>
                <p className="text-xs text-zinc-400 mt-1">اسأل عن صافي ربح الأسبوع أو مبيعات فرع معين في ثوانٍ.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
