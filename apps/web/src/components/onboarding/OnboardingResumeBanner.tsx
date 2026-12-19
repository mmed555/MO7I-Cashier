"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Rocket, X } from "lucide-react";
import { useOptionalTour } from "@/components/tours/TourProvider";

/**
 * Non-intrusive reminder banner shown inside AdminLayout when the store owner deferred /onboarding.
 */
export function OnboardingResumeBanner() {
  const tourCtx = useOptionalTour();
  const [hiddenThisSession, setHiddenThisSession] = useState(false);

  const summary = tourCtx?.onboardingSummary;
  if (!summary || summary.completed || !summary.deferred || hiddenThisSession) {
    return null;
  }

  const completedSteps = Math.max(0, Math.min(4, summary.current_step));
  const percent = Math.min(95, Math.round((completedSteps / 4) * 100));

  return (
    <div
      dir="rtl"
      className="bg-gradient-to-l from-[#ECFDF5] via-[#F8FAFC] to-[#FFFBEB] dark:from-emerald-950/60 dark:via-slate-900 dark:to-amber-950/40 border-b border-[#BBF7D0] dark:border-emerald-800/70 px-4 py-2.5 lg:px-6 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-8 rounded-lg bg-[#0F4C3A] text-[#F6C667] flex items-center justify-center shrink-0">
            <Rocket className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F4C3A] dark:text-emerald-200 truncate">
              إعداد متجرك مكتمل بنسبة {percent}% — يمكنك استكماله من حيث توقفت
            </p>
            <p className="text-[11px] text-[#334155] dark:text-slate-300 truncate">
              أكمل هوية المتجر والضريبة والمخزن لضمان دقة فواتيرك وتقاريرك.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-black transition-colors"
          >
            <span>استكمال الإعداد</span>
            <ArrowLeft className="size-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setHiddenThisSession(true)}
            className="size-8 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
            aria-label="إخفاء التذكير مؤقتاً"
            title="إخفاء مؤقتاً"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
