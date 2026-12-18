"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, MessageCircle, ShieldCheck } from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import {
  BackgroundBeams,
  BorderBeam,
  FloatingParticles,
  MotionReveal,
  ShimmerButton,
  UiverseLiveDot,
} from "./motion-primitives";

const SUPPORT_WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");

export default function SaaSFooter() {
  const hasWhatsapp = SUPPORT_WHATSAPP.length >= 8;
  const salesHref = hasWhatsapp ? `https://wa.me/${SUPPORT_WHATSAPP}` : "/contact";

  return (
    <div className="bg-white">
      {/* Pre-Footer Rounded Dark Spotlight CTA Card */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <MotionReveal>
          <div className="relative overflow-hidden rounded-3xl bg-[#0F4C3A] text-white px-6 py-14 sm:px-12 sm:py-16 border border-[#22C55E]/25 shadow-2xl text-center">
            <BorderBeam durationSec={7} />
            <BackgroundBeams className="opacity-45" />
            <FloatingParticles />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(55% 65% at 50% 0%, rgba(16, 185, 129, 0.24) 0%, transparent 75%)",
              }}
            />
            <div className="relative z-10 max-w-2xl mx-auto space-y-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86EFAC] bg-[#22C55E]/15 border border-[#22C55E]/30 px-3.5 py-1 rounded-full">
                <UiverseLiveDot />
                <span>تفعيل فوري خلال 60 ثانية</span>
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                متجرك وكاشيرك السحابي على بُعد دقائق
              </h2>
              <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                انضم إلى آلاف التجار الذين يديرون مبيعاتهم ومخازنهم وفروعهم بسرعة وثبات على مقترن كاشير.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <ShimmerButton
                  href="#pricing"
                  variant="light"
                  className="w-full sm:w-auto px-7 py-3.5 text-sm"
                >
                  <span>ابدأ تجربتك المجانية (14 يوماً)</span>
                  <ArrowLeft className="w-4 h-4" />
                </ShimmerButton>
                <motion.a
                  href={salesHref}
                  target={hasWhatsapp ? "_blank" : undefined}
                  rel={hasWhatsapp ? "noopener noreferrer" : undefined}
                  whileHover={{ y: -2, scale: 1.015 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/15 hover:border-[#4ADE80]/40 text-white font-bold text-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#22C55E]" />
                  <span>{hasWhatsapp ? "محادثة المبيعات عبر الواتساب" : "تواصل مع فريق المبيعات"}</span>
                </motion.a>
              </div>
            </div>
          </div>
        </MotionReveal>
      </div>

      {/* Minimal Dark Footer */}
      <footer className="bg-[#0A2218] text-zinc-400 border-t border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
            <div className="lg:col-span-2 space-y-4">
              <MuqtarinLogo size={40} wordmarkVariant="light" layout="stacked" productName="MO7I-Cashier" />
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-sm">
                منظومة سحابية متكاملة لإدارة نقاط البيع، المخازن، الفوترة الإلكترونية، والمحاسبة عبر سطح المكتب والويب والموبايل.
              </p>
              <div className="flex items-center gap-2 text-xs text-zinc-500 pt-1">
                <ShieldCheck className="w-4 h-4 text-[#22C55E] shrink-0" />
                <span>جاهز لمتطلبات الفاتورة الإلكترونية في السعودية ومصر</span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-white uppercase tracking-wider">المنصات</h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li><a href="#platforms" className="hover:text-[#22C55E] transition-colors">تطبيق سطح المكتب (Windows / Mac)</a></li>
                <li><a href="#platforms" className="hover:text-[#22C55E] transition-colors">لوحة التحكم السحابية</a></li>
                <li><a href="#platforms" className="hover:text-[#22C55E] transition-colors">تطبيق الموبايل والمناديب</a></li>
                <li><a href="#features" className="hover:text-[#22C55E] transition-colors">العمل بدون إنترنت والحفظ المحلي</a></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-white uppercase tracking-wider">القطاعات</h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li><a href="#solutions" className="hover:text-[#22C55E] transition-colors">المطاعم وشاشات المطبخ</a></li>
                <li><a href="#solutions" className="hover:text-[#22C55E] transition-colors">السوبرماركت والموازين</a></li>
                <li><a href="#solutions" className="hover:text-[#22C55E] transition-colors">الملابس والتجزئة</a></li>
                <li><a href="#solutions" className="hover:text-[#22C55E] transition-colors">مراكز الصيانة والخدمات</a></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-white uppercase tracking-wider">روابط سريعة</h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li><Link href="/admin" className="hover:text-[#22C55E] transition-colors">دخول التجار</Link></li>
                <li><a href="#pricing" className="hover:text-[#22C55E] transition-colors">الأسعار والباقات</a></li>
                <li><Link href="/about" className="hover:text-[#22C55E] transition-colors">من نحن</Link></li>
                <li><Link href="/terms" className="hover:text-[#22C55E] transition-colors">الشروط والأحكام</Link></li>
                <li><Link href="/privacy" className="hover:text-[#22C55E] transition-colors">سياسة الخصوصية</Link></li>
                <li><Link href="/returns" className="hover:text-[#22C55E] transition-colors">سياسة الإرجاع</Link></li>
                <li><Link href="/contact" className="hover:text-[#22C55E] transition-colors">مركز المساعدة</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
            <div>© {new Date().getFullYear()} منظومة مقترن كاشير. جميع الحقوق محفوظة.</div>
            <div>صُمم لسرعة وثبات المتاجر في الوطن العربي</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
