"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import { Menu, X, LogIn, ArrowLeft } from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { ShimmerButton, UiverseLiveDot } from "./motion-primitives";

export default function SaaSNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 24);
  });

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    { label: "لماذا مقترن", href: "#features" },
    { label: "كيف يعمل", href: "#steps" },
    { label: "المنصات", href: "#platforms" },
    { label: "التحميل", href: "#downloads" },
    { label: "القطاعات", href: "#solutions" },
    { label: "الأسعار", href: "#pricing" },
    { label: "الأسئلة الشائعة", href: "#faq" },
  ];

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 text-white ${
        scrolled
          ? "bg-[#0F4C3A]/95 backdrop-blur-2xl border-b border-[#22C55E]/25 shadow-[0_10px_40px_rgba(15,76,58,0.45)]"
          : "bg-[#0F4C3A]/90 backdrop-blur-xl border-b border-white/[0.08]"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 sm:min-h-18 py-2 flex items-center justify-between gap-3">
        {/* Brand Mark */}
        <Link href="/" className="flex items-center gap-2.5 group shrink-0 min-w-0">
          <motion.div
            whileHover={{ rotate: -6, scale: 1.04 }}
            transition={{ type: "spring", stiffness: 360, damping: 20 }}
            className="flex flex-col gap-0.5 min-w-0"
          >
            <div className="flex items-center gap-2">
              <MuqtarinLogo size={32} wordmarkVariant="light" layout="horizontal" productName="MUQTAREN Cashier" />
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#22C55E]/15 text-[#86EFAC] border border-[#22C55E]/30 whitespace-nowrap">
                <UiverseLiveDot />
                <span>نقاط بيع + إدارة</span>
              </span>
            </div>
            <span className="text-[11px] text-zinc-400 font-medium hidden xl:block">
              كاشير سحابي هجين يعمل بدون إنترنت
            </span>
          </motion.div>
        </Link>

        {/* Desktop Nav with 21st.dev / Origin UI sliding hover pill */}
        <nav
          className="hidden lg:flex items-center gap-1"
          onMouseLeave={() => setHoveredHref(null)}
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onMouseEnter={() => setHoveredHref(link.href)}
              className="relative px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors rounded-xl whitespace-nowrap"
            >
              {hoveredHref === link.href && (
                <motion.span
                  layoutId="navbar-hover-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-white/[0.08] border border-[#4ADE80]/20"
                />
              )}
              <span className="relative z-10">{link.label}</span>
            </a>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-sm font-semibold text-zinc-200 hover:text-white px-4 py-2 rounded-xl border border-white/10 hover:border-[#4ADE80]/35 bg-white/[0.03] hover:bg-white/[0.08] transition-all whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 text-[#22C55E]" />
            <span>دخول التجار</span>
          </Link>
          <ShimmerButton href="/register" variant="light" className="px-5 py-2.5 text-sm whitespace-nowrap">
            <span>ابدأ مجاناً</span>
            <ArrowLeft className="w-4 h-4" />
          </ShimmerButton>
        </div>

        {/* Tablet/Mobile Quick CTA + Menu Trigger */}
        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <Link
            href="/register"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-bold text-xs hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
          >
            <span>ابدأ مجاناً</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="size-11 flex items-center justify-center rounded-xl text-zinc-200 hover:bg-white/10 transition-colors"
            aria-label={mobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden absolute inset-x-0 top-full h-dvh bg-black/50 backdrop-blur-xs z-40"
            />
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="lg:hidden absolute inset-x-0 top-full z-50 overflow-hidden bg-[#070E0B] border-b border-white/10 shadow-2xl"
            >
              <div className="px-5 py-5 space-y-4 max-h-[calc(100dvh-4.5rem)] overflow-y-auto">
                <nav className="flex flex-col space-y-1">
                  {navLinks.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-base font-medium text-zinc-200 hover:text-[#22C55E] hover:bg-white/[0.04] px-3 py-3 rounded-xl transition-colors"
                    >
                      {link.label}
                    </a>
                  ))}
                </nav>
                <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl border border-white/15 text-white font-semibold bg-white/[0.04]"
                  >
                    <LogIn className="w-4 h-4 text-[#22C55E]" />
                    <span>دخول التجار</span>
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-white text-zinc-950 font-bold"
                  >
                    <span>ابدأ تجربتك مجاناً</span>
                    <ArrowLeft className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
