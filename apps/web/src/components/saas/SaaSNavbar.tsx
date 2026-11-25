"use client";

import { useState } from "react";
import Link from "next/link";
import { Store, Menu, X, LogIn, ArrowLeft } from "lucide-react";

export default function SaaSNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: "لماذا MO7I", href: "#features" },
    { label: "كيف يعمل", href: "#steps" },
    { label: "المنصات", href: "#platforms" },
    { label: "القطاعات", href: "#solutions" },
    { label: "الأسعار", href: "#pricing" },
    { label: "الأسئلة الشائعة", href: "#faq" },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#050A08]/90 backdrop-blur-xl border-b border-white/[0.08] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4">
        {/* Brand Mark */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] group-hover:scale-105 transition-transform">
            <Store className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">
                MO7I<span className="text-emerald-400">-Cashier</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                POS + ERP
              </span>
            </div>
            <span className="text-[11px] text-zinc-400 font-medium hidden sm:block">
              كاشير سحابي هجين يعمل بدون إنترنت
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-7">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-zinc-300 hover:text-white transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-sm font-semibold text-zinc-200 hover:text-white px-4 py-2 rounded-xl border border-white/10 hover:border-white/20 bg-white/[0.03] transition-colors"
          >
            <LogIn className="w-4 h-4 text-emerald-400" />
            <span>دخول التجار</span>
          </Link>
          <a
            href="#pricing"
            className="flex items-center gap-2 text-sm font-bold text-zinc-950 bg-white hover:bg-emerald-50 px-5 py-2.5 rounded-xl shadow-[0_0_25px_rgba(16,185,129,0.22)] transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>ابدأ مجاناً</span>
            <ArrowLeft className="w-4 h-4" />
          </a>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-2 rounded-xl text-zinc-200 hover:bg-white/10 transition-colors"
          aria-label="القائمة"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#070E0B] border-b border-white/10 px-6 py-6 space-y-4">
          <nav className="flex flex-col space-y-3">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-zinc-200 hover:text-emerald-400 py-1"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-white/15 text-white font-semibold bg-white/[0.04]"
            >
              <LogIn className="w-4 h-4 text-emerald-400" />
              <span>دخول التجار</span>
            </Link>
            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-white text-zinc-950 font-bold"
            >
              <span>ابدأ تجربتك مجاناً</span>
              <ArrowLeft className="w-4 h-4" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
