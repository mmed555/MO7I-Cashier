"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, MessageCircle, ArrowLeft } from "lucide-react";
import { MotionReveal, ShimmerButton } from "./motion-primitives";

export default function SaaSFaq() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const faqs = [
    {
      q: "هل يعمل البرنامج فعلاً عند انقطاع الإنترنت بالكامل؟",
      a: "نعم 100%. تطبيق سطح المكتب (Tauri & Rust) يضم قاعدة بيانات SQLite محلية وطابور مزامنة SyncQueue. تستمر في إصدار الفواتير والطباعة وفتح درج النقدية بلا نت، وعند عودة الشبكة تُرفع كافة العمليات تلقائياً.",
    },
    {
      q: "ما هي طابعات الفواتير والأجهزة المتوافقة؟",
      a: "يعمل على Windows و macOS و Android و iOS، ويتصل مباشرة بجميع الطابعات الحرارية 80mm و 58mm الداعمة لبروتوكول ESC/POS (USB أو شبكة LAN منفذ 9100) وأدراج النقدية وقوارئ الباركود والموازين.",
    },
    {
      q: "هل النظام معتمد للفاتورة الإلكترونية ZATCA والضرائب المصرية ETA؟",
      a: "نعم، يولّد النظام رمز QR مشفر بمعيار TLV للمرحلتين الأولى والثانية في السعودية ومتطلبات الفوترة الإلكترونية في مصر، مع احتساب الضريبة وتصدير التقارير الضريبية.",
    },
    {
      q: "هل أستطيع نقل منتجاتي من ملف Excel؟",
      a: "بالتأكيد. يتوفر قالب Excel لاستيراد آلاف الأصناف بالأسعار والمخزون والباركود بضغطة واحدة، كما يمكنك تصدير بياناتك في أي وقت.",
    },
    {
      q: "كيف أحصل على نطاق فرعي خاص بمتجري؟",
      a: "فور تسجيل حسابك ينشئ النظام لك نطاقاً فرعياً جاهزاً (مثل yourstore.casher.app) يربط متجرك الإلكتروني ولوحة إدارتك، ويمكنك ربط نطاقك المخصص لاحقاً.",
    },
    {
      q: "هل يتطلب بدء التجربة المجانية إدخال بطاقة بنكية؟",
      a: "لا على الإطلاق. تبدأ تجربة 14 يوماً مجاناً برقم هاتفك أو بريدك الإلكتروني فقط دون أي بيانات بنكية.",
    },
  ];

  const toggle = (idx: number) => {
    setOpenIdx(openIdx === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-20 lg:py-24 bg-white text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Right Side (RTL): Sticky Support Card */}
          <MotionReveal className="lg:col-span-4 space-y-4">
            <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              الأسئلة الشائعة
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950 leading-snug">
              هل لا زلت <span className="text-emerald-600">متردداً؟</span>
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              تصفح إجابات الأسئلة المتكررة حول العمل أوفلاين والأجهزة المدعومة، أو تحدث مباشرة مع فريقنا لنساعدك في اختيار الباقة الأنسب.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row lg:flex-col gap-3">
              <ShimmerButton
                href="https://wa.me/201000000000"
                target="_blank"
                rel="noopener noreferrer"
                variant="dark"
                className="px-5 py-3 text-xs sm:text-sm"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>تواصل عبر الواتساب</span>
              </ShimmerButton>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F8FAFB] hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs sm:text-sm font-bold transition-colors"
              >
                <span>مركز المساعدة</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          </MotionReveal>

          {/* Left Side (RTL): Smooth Animated Accordion (shadcn / Origin UI) */}
          <MotionReveal delay={0.08} className="lg:col-span-8 space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div
                  key={idx}
                  className={`border rounded-2xl overflow-hidden transition-colors ${
                    isOpen
                      ? "border-emerald-300 bg-white shadow-xs"
                      : "border-slate-200/80 bg-[#F8FAFB] hover:border-slate-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggle(idx)}
                    aria-expanded={isOpen}
                    className="w-full text-right px-6 py-5 flex justify-between items-center gap-4 text-slate-950 font-bold text-sm sm:text-base hover:text-emerald-700 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      className="shrink-0"
                    >
                      <ChevronDown
                        className={`w-5 h-5 ${
                          isOpen ? "text-emerald-600" : "text-slate-500"
                        }`}
                      />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 pt-2 text-slate-600 text-xs sm:text-sm leading-relaxed border-t border-slate-200/60 bg-white">
                          {faq.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </MotionReveal>
        </div>
      </div>
    </section>
  );
}
