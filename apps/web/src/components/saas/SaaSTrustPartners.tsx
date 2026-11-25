"use client";

import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, Printer } from "lucide-react";

export default function SaaSTrustPartners() {
  const partners = [
    "ZATCA الفوترة الإلكترونية",
    "مصلحة الضرائب المصرية ETA",
    "مدى Mada",
    "ميزة Meeza",
    "Paymob",
    "Apple Pay",
    "Stripe",
  ];

  return (
    <section id="steps" className="py-16 lg:py-24 bg-[#F8FAFC] border-y border-slate-200/70 text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            3 خطوات فقط
          </span>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
            كيف تبدأ متجرك ونظام الكاشير في 3 خطوات؟
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            لا تحتاج إعداد خوادم ولا فريق برمجة. من التسجيل إلى طباعة أول فاتورة في أقل من دقيقتين.
          </p>
        </div>

        {/* 3 Step Cards with Mini UI Mockups */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Step 1 */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 mb-6 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">الخطوة 1</span>
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-xs">
                  1
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 font-mono text-left" dir="ltr">
                yourstore.casher.app
              </div>
              <div className="w-full rounded-xl bg-emerald-600 text-white text-center py-2 text-xs font-bold">
                تفعيل الحساب الفوري
              </div>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-950">سجّل حسابك مجاناً</h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                أدخل اسم متجرك ورقم هاتفك لتجهيز لوحة التحكم السحابية ونطاقك الفرعي فوراً دون بطاقة ائتمان.
              </p>
            </div>
          </div>

          {/* Step 2 */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 mb-6 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">الخطوة 2</span>
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-xs">
                  2
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white border border-emerald-300 rounded-xl p-2 text-center">
                  <div className="text-[11px] font-bold text-emerald-700">Excel</div>
                  <div className="text-[10px] text-slate-500">استيراد</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
                  <div className="text-[11px] font-bold text-slate-800">فروع</div>
                  <div className="text-[10px] text-slate-500">توزيع</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
                  <div className="text-[11px] font-bold text-slate-800">باركود</div>
                  <div className="text-[10px] text-slate-500">توليد</div>
                </div>
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold text-center bg-emerald-50 rounded-lg py-1.5">
                ✓ تم تجهيز 1,240 صنف والمخازن
              </div>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-950">ارفع منتجاتك واضبط الفروع</h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                استورد منتجاتك من Excel بنقرة واحدة مع المقاسات والألوان، وأنشئ مستودعاتك وصلاحيات الموظفين.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-[#F7F9F8] rounded-2xl border border-slate-200/70 p-4 mb-6 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">الخطوة 3</span>
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-xs">
                  3
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  <span>طابعة 80mm</span>
                </span>
                <span className="text-emerald-600 font-bold">متصلة ✓</span>
              </div>
              <div className="bg-emerald-950 text-emerald-300 rounded-xl p-2 text-center text-[11px] font-bold">
                تمت الطباعة + فتح درج النقدية
              </div>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-950">صل الطابعة وابدأ البيع</h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                شغّل كاشير سطح المكتب أو الويب أو الموبايل وأصدر فواتير إلكترونية معتمدة بـ QR حتى بلا إنترنت.
              </p>
            </div>
          </div>
        </div>

        {/* Center Dark Pill CTA */}
        <div className="mt-10 text-center space-y-4">
          <a
            href="#pricing"
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-sm shadow-lg transition-all hover:-translate-y-0.5"
          >
            <span>ابدأ تجربتك المجانية الآن</span>
            <ArrowLeft className="w-4 h-4" />
          </a>
          <div className="text-xs text-slate-500 font-medium">
            تجربة مجانية 14 يوماً · بدون بطاقة ائتمانية · إلغاء في أي وقت
          </div>
        </div>

        {/* Compact Partners & Tax Compliance Strip */}
        <div className="mt-12 pt-8 border-t border-slate-200/80 flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {partners.map((partner, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 text-xs font-bold text-slate-700 shadow-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{partner}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-5 text-[11px] text-slate-500 font-medium">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>تشفير 256-bit SSL</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>نسخ احتياطي سحابي كل ساعة</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
