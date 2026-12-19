"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Compass, Play, Sparkles, X } from "lucide-react";
import { useOptionalTour } from "./TourProvider";
import { cn } from "@/lib/utils";

interface TourLauncherButtonProps {
  onOpenHelpCenter: () => void;
  hasUnreadBadge?: boolean;
  className?: string;
}

/**
 * Single unified Help Center & Guided Tours button in the top bar.
 */
export function TourLauncherButton({
  onOpenHelpCenter,
  hasUnreadBadge = false,
  className,
}: TourLauncherButtonProps) {
  const tourCtx = useOptionalTour();
  const currentTour = tourCtx?.currentPageTour ?? null;
  const showDot =
    hasUnreadBadge || Boolean(currentTour?.is_new) || Boolean(currentTour?.needs_update);

  return (
    <button
      type="button"
      data-tour="header-help-trigger"
      onClick={onOpenHelpCenter}
      className={cn(
        "group relative inline-flex items-center gap-1.5 bg-[#FFFBEB] hover:bg-[#FEF3C7] dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-[#0F4C3A] dark:text-emerald-200 px-3 py-2 rounded-xl text-xs font-extrabold border border-[#F6C667] dark:border-emerald-700/70 shadow-2xs hover:shadow-sm transition-all duration-200 active:scale-95 cursor-pointer",
        className,
      )}
      title="مركز المساعدة والجولات التفاعلية"
    >
      <Compass className="size-4 text-[#0F4C3A] dark:text-[#22C55E] transition-transform group-hover:rotate-12" />
      <span className="hidden sm:inline">المساعدة والجولات</span>
      <span className="sm:hidden">مساعدة</span>
      {showDot && (
        <span className="absolute -top-1 -start-1 flex size-2.5" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E] opacity-75" />
          <span className="relative inline-flex rounded-full size-2.5 bg-[#16A34A] ring-2 ring-white dark:ring-slate-900" />
        </span>
      )}
    </button>
  );
}

/**
 * Gentle non-blocking floating invitation banner for secondary pages & tour version updates (v2+).
 */
export function TourPromptBanner() {
  const tourCtx = useOptionalTour();
  const reduceMotion = useReducedMotion();

  if (!tourCtx?.promptTour || tourCtx.activeTour) {
    return null;
  }

  const tour = tourCtx.promptTour;
  const isUpdate = tour.needs_update;

  return (
    <AnimatePresence>
      <motion.div
        key={`${tour.tour_key}-${tour.version}`}
        dir="rtl"
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduceMotion ? undefined : { opacity: 0, y: 12 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="fixed bottom-4 start-4 z-[60] max-w-sm w-[calc(100vw-2rem)] rounded-2xl border border-[#0F4C3A]/20 dark:border-emerald-500/30 bg-white dark:bg-slate-900 shadow-xl shadow-slate-950/15 p-3.5 print:hidden"
      >
        <div className="flex items-start gap-3">
          <div className="size-9 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950 text-[#0F4C3A] dark:text-[#22C55E] flex items-center justify-center shrink-0 border border-[#BBF7D0]/80 dark:border-emerald-800">
            {isUpdate ? <Sparkles className="size-4" /> : <Compass className="size-4" />}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-[#16A34A] dark:text-emerald-400">
                {isUpdate ? `تحديث جديد في هذه الشاشة (v${tour.version})` : "جولة سريعة متاحة"}
              </span>
              <button
                type="button"
                onClick={() => tourCtx.dismissPromptTour(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                aria-label="إخفاء التنبيه"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <p className="text-xs font-black text-[#1F2937] dark:text-white mt-0.5 truncate">
              {tour.title}
            </p>
            <p className="text-[11px] text-[#334155] dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
              {tour.description || "تعرّف على أهم أدوات هذه الصفحة في أقل من دقيقة."}
            </p>

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => tourCtx.startTour(tour.tour_key, { replay: isUpdate })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-black transition-colors cursor-pointer"
              >
                <Play className="size-3 fill-current" />
                <span>ابدأ الجولة</span>
              </button>
              <button
                type="button"
                onClick={() => tourCtx.dismissPromptTour(true)}
                className="inline-flex items-center h-8 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                لاحقاً
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
