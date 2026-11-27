"use client";

import { Star } from "lucide-react";
import {
  MotionReveal,
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
} from "./motion-primitives";

export default function SaaSTestimonials() {
  const testimonials = [
    {
      quote:
        "انقطاع الإنترنت كان يعطّل طابور المحاسبة في المتجر. مع كاشير MUQTARIN لسطح المكتب، الفاتورة تُطبع والدرج يفتح في جزء من الثانية دون شبكة، ثم تتم المزامنة آلياً.",
      author: "عبدالله الشمري",
      role: "المدير التنفيذي",
      business: "أسواق البركة · الرياض",
    },
    {
      quote:
        "ندير 3 فروع كافيه ومخبوزات من لوحة واحدة. شاشة المطبخ KDS أنهت أخطاء التحضير تماماً وتنبيهات Nova AI أوقفت نفاد البن في عطلة نهاية الأسبوع.",
      author: "سارة المهندس",
      role: "مديرة العمليات",
      business: "سلسلة روستري 9 · جدة",
    },
    {
      quote:
        "مصفوفة المقاسات والألوان وملصقات الباركود كانت تأخذ ساعات في البرامج القديمة. الآن كل شيء جاهز ومعتمد للفاتورة الإلكترونية ورمز QR الضريبي.",
      author: "محمد عبدالحميد",
      role: "مؤسس المتجر",
      business: "مودرن ستايل · القاهرة",
    },
  ];

  return (
    <section className="py-20 bg-[#F8FAFC] border-t border-slate-200/70 text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <MotionReveal>
          <div className="max-w-3xl mx-auto text-center space-y-3 mb-12">
            <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              تجارب التجار
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
              ماذا يقول التجار عن العمل على <span className="text-[#16A34A]">MUQTARIN-Cashier</span>؟
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              آراء أصحاب متاجر ومطاعم انتقلوا من البرامج التقليدية إلى المنظومة الهجينة.
            </p>
          </div>
        </MotionReveal>

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((t, idx) => (
            <StaggerItem key={idx}>
              <SpotlightCard className="h-full bg-white rounded-3xl p-7 border border-slate-200/80 hover:border-emerald-300/80 shadow-xs hover:shadow-xl transition-all">
                <div>
                  <div className="flex gap-1 text-amber-400 mb-4">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed mb-6">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center font-black text-sm shrink-0">
                    {t.author.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-950">{t.author}</h3>
                    <div className="text-xs text-slate-500">
                      {t.role} · <span className="text-emerald-700 font-semibold">{t.business}</span>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
