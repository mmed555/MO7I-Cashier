"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { cn } from "@/lib/utils";

const BENEFITS = [
  "تجربة مجانية كاملة بدون بطاقة",
  "نقطة بيع ومخزون وتقارير من يومك الأول",
  "إعداد المتجر والضريبة بخطوات واضحة",
];

export function AuthShell({
  children,
  eyebrow,
  title,
  subtitle,
  footer,
  className,
}: {
  children: ReactNode;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
      <div
        className={cn(
          "min-h-dvh grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] bg-[#F8FAFC]",
          className
        )}
        dir="rtl"
      >
      {/* Brand panel — pine committed surface */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0F4C3A] text-white p-10 xl:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 80% 60% at 20% 10%, rgba(34,197,94,0.35), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 80%, rgba(246,198,103,0.18), transparent 50%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 group">
            <MuqtarinLogo size={48} wordmarkVariant="light" layout="stacked" productName="MUQTAREN Cashier" />
          </Link>
          <p className="mt-3 text-sm text-white/70 font-medium">مقترن كاشير · POS + ERP سحابي</p>
        </div>

        <motion.div
          className="relative z-10 space-y-6 max-w-md"
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-[#86EFAC]">
            <Sparkles className="size-3.5" />
            <span>تجهيز المتجر في دقائق</span>
          </div>
          <h1 className="text-3xl xl:text-4xl font-black leading-tight text-balance">
            ابدأ متجرك على منظومة تثق بها فرق الكاشير يومياً
          </h1>
          <ul className="space-y-3">
            {BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-white/85">
                <span className="mt-0.5 rounded-full bg-[#22C55E]/20 p-0.5 text-[#86EFAC]">
                  <CheckCircle2 className="size-4" />
                </span>
                <span className="font-medium leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-white/60">
          <ShieldCheck className="size-4 text-[#86EFAC]" />
          <span>عزل بيانات لكل تاجر · صلاحيات واضحة · RTL أصلي</span>
        </div>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col min-h-dvh">
        <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-slate-200/80 bg-white/80 backdrop-blur-sm lg:border-0 lg:bg-transparent lg:absolute lg:inset-x-0 lg:top-0 lg:z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-[#0A3A2C] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 px-2 py-1.5"
          >
            <ArrowRight className="size-4" />
            <span>الرئيسية</span>
          </Link>
          <div className="lg:hidden">
            <MuqtarinLogo size={36} wordmarkVariant="dark" layout="horizontal" productName={null} />
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center px-4 sm:px-8 py-8 lg:py-16">
          <div className="w-full max-w-[440px]">
            <header className="mb-8 space-y-2">
              {eyebrow ? (
                <p className="text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] inline-flex px-2.5 py-1 rounded-full">
                  {eyebrow}
                </p>
              ) : null}
              <h2 className="text-2xl sm:text-[1.75rem] font-black text-[#1F2937] text-balance tracking-tight">
                {title}
              </h2>
              {subtitle ? (
                <p className="text-sm text-[#334155] leading-relaxed max-w-prose">{subtitle}</p>
              ) : null}
            </header>

            <div
              className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-7"
              style={{
                boxShadow:
                  "rgba(15, 76, 58, 0.04) 0px 1px 2px, rgba(15, 23, 42, 0.06) 0px 8px 24px -4px",
              }}
            >
              {children}
            </div>

            {footer ? <div className="mt-6 text-center text-sm text-slate-600">{footer}</div> : null}
          </div>
        </div>
      </main>
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 mb-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-bold text-[#1F2937]">
        {children}
      </label>
      {hint ? <span className="text-[11px] font-medium text-slate-500">{hint}</span> : null}
    </div>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-4 text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
      {message}
    </p>
  );
}

export function AuthSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "flex h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base sm:text-sm font-semibold text-[#1F2937] shadow-xs transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 focus-visible:border-[#0F4C3A]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        props.className
      )}
    />
  );
}
