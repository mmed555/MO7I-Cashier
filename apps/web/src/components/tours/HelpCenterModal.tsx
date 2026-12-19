"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import {
  PageGuideModal,
  type PageGuideTab,
} from "@/components/PageGuideModal";
import { useOptionalTour } from "./TourProvider";
import type { GuidedTour } from "@/lib/tours";
import { cn } from "@/lib/utils";

export type HelpCenterMode = "hub" | "guide";

interface HelpCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: HelpCenterMode;
  initialGuideTab?: PageGuideTab;
  initialGuideId?: string;
  initialImageIndex?: number;
  isCashier?: boolean;
}

function TourStatusBadge({ tour }: { tour: GuidedTour }) {
  if (tour.needs_update) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-700 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
        <Sparkles className="size-3" />
        تحديث v{tour.version}
      </span>
    );
  }
  if (tour.progress?.status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#BBF7D0] dark:border-emerald-800 px-2 py-0.5 text-[10px] font-extrabold text-[#16A34A] dark:text-emerald-300">
        <CheckCircle2 className="size-3" />
        مكتملة
      </span>
    );
  }
  if (tour.progress?.status === "skipped" || tour.progress?.status === "dismissed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
        <SkipForward className="size-3" />
        متخطاة
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#0F4C3A]/10 dark:bg-emerald-900/50 border border-[#0F4C3A]/20 dark:border-emerald-700 px-2 py-0.5 text-[10px] font-extrabold text-[#0F4C3A] dark:text-emerald-200">
      جديدة
    </span>
  );
}

/**
 * Unified Help Center consolidating live Spotlight Tours and the existing illustrated PageGuideModal.
 */
export function HelpCenterModal({
  isOpen,
  onClose,
  initialMode = "hub",
  initialGuideTab = "current",
  initialGuideId,
  initialImageIndex,
  isCashier = false,
}: HelpCenterModalProps) {
  const tourCtx = useOptionalTour();
  const [mode, setMode] = useState<HelpCenterMode>(initialMode);
  const [guideTab, setGuideTab] = useState<PageGuideTab>(initialGuideTab);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setMode(initialMode);
      setGuideTab(initialGuideTab);
    }
  }

  useEffect(() => {
    if (!isOpen || mode !== "hub") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, mode, onClose]);

  const tours = useMemo(() => tourCtx?.tours ?? [], [tourCtx?.tours]);
  const currentTour = tourCtx?.currentPageTour ?? null;

  const stats = useMemo(() => {
    const total = tours.length;
    const completed = tours.filter(
      (t) => t.progress?.status === "completed" && !t.needs_update,
    ).length;
    return {
      total,
      completed,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }, [tours]);

  if (!isOpen) return null;

  if (mode === "guide") {
    return (
      <PageGuideModal
        isOpen={true}
        onClose={onClose}
        initialTab={guideTab}
        initialGuideId={initialGuideId}
        initialImageIndex={initialImageIndex}
        isCashier={isCashier}
      />
    );
  }

  const handleLaunchCurrentTour = () => {
    if (!currentTour || !tourCtx) return;
    onClose();
    window.setTimeout(() => {
      tourCtx.startCurrentPageTour(Boolean(currentTour.progress));
    }, 80);
  };

  const handleLaunchSpecificTour = (tour: GuidedTour) => {
    if (!tourCtx) return;
    onClose();
    window.setTimeout(() => {
      tourCtx.startTour(tour.tour_key, { replay: Boolean(tour.progress), navigateIfNeeded: true });
    }, 80);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مركز المساعدة والجولات التفاعلية"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#0F4C3A] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Compass className="size-5 text-[#F6C667]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black truncate">مركز المساعدة والجولات التفاعلية</h2>
              <p className="text-xs text-white/80 truncate">
                جولات حية داخل الشاشات + الدليل المصور وخريطة البداية السريعة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            aria-label="إغلاق مركز المساعدة"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Primary Spotlight CTA for current page */}
          {currentTour ? (
            <div className="rounded-2xl border-2 border-[#0F4C3A]/20 dark:border-emerald-700/60 bg-gradient-to-l from-[#ECFDF5] via-white to-[#F8FAFC] dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-900 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-black text-[#16A34A] dark:text-emerald-400">
                      الجولة التفاعلية لهذه الصفحة
                    </span>
                    <TourStatusBadge tour={currentTour} />
                  </div>
                  <h3 className="text-sm font-black text-[#1F2937] dark:text-white">
                    {currentTour.title}
                  </h3>
                  <p className="text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
                    {currentTour.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLaunchCurrentTour}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-black shadow-sm transition-colors cursor-pointer shrink-0"
                >
                  {currentTour.progress ? (
                    <RotateCcw className="size-4" />
                  ) : (
                    <Play className="size-4 fill-current" />
                  )}
                  <span>
                    {currentTour.progress ? "إعادة تشغيل الجولة" : "ابدأ الجولة التفاعلية"}
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Quick switches to Illustrated Guide & Quick Start */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setGuideTab("current");
                setMode("guide");
              }}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/60 hover:border-[#0F4C3A]/40 hover:bg-white dark:hover:bg-slate-800 transition-all text-start cursor-pointer"
            >
              <div className="size-10 rounded-xl bg-[#FFFBEB] dark:bg-amber-950/60 border border-[#F6C667]/60 flex items-center justify-center text-[#0F4C3A] dark:text-[#F6C667] shrink-0">
                <BookOpen className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#1F2937] dark:text-white">
                  الدليل المصور لهذه الصفحة
                </div>
                <div className="text-[11px] text-[#334155] dark:text-slate-400">
                  لقطات مشروحة بالتفصيل لأقسام الشاشة
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setGuideTab("quickstart");
                setMode("guide");
              }}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/60 hover:border-[#0F4C3A]/40 hover:bg-white dark:hover:bg-slate-800 transition-all text-start cursor-pointer"
            >
              <div className="size-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#BBF7D0] dark:border-emerald-800 flex items-center justify-center text-[#16A34A] dark:text-[#22C55E] shrink-0">
                <Sparkles className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#1F2937] dark:text-white">
                  من أين أبدأ؟
                </div>
                <div className="text-[11px] text-[#334155] dark:text-slate-400">
                  خريطة التشغيل اليومي خطوة بخطوة
                </div>
              </div>
            </button>
          </div>

          {/* All role-permitted interactive tours directory */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#1F2937] dark:text-white">
                  فهرس الجولات التفاعلية المتاحة لصلاحياتك
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  أتممت {stats.completed} من {stats.total} جولة ({stats.percent}%)
                </p>
              </div>
              <div className="w-28 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#22C55E] rounded-full transition-all duration-300"
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
            </div>

            {tours.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                لا توجد جولات تفاعلية متاحة حالياً لدورك.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {tours.map((tour) => {
                  const isCurrent = currentTour?.tour_key === tour.tour_key;
                  return (
                    <div
                      key={tour.tour_key}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
                        isCurrent
                          ? "border-[#0F4C3A]/35 bg-[#ECFDF5]/40 dark:border-emerald-700/60 dark:bg-emerald-950/30"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/70",
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-[#1F2937] dark:text-white truncate">
                            {tour.title}
                          </span>
                          <TourStatusBadge tour={tour} />
                          <span className="text-[10px] font-semibold text-slate-400">
                            {tour.steps.length} خطوات
                          </span>
                        </div>
                        {tour.description && (
                          <p className="text-[11px] text-[#334155] dark:text-slate-400 line-clamp-1">
                            {tour.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLaunchSpecificTour(tour)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#0F4C3A]/25 dark:border-emerald-700 bg-white dark:bg-slate-800 hover:bg-[#0F4C3A] hover:text-white dark:hover:bg-emerald-700 text-[#0F4C3A] dark:text-emerald-300 text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
                      >
                        {tour.progress ? (
                          <RotateCcw className="size-3" />
                        ) : (
                          <Play className="size-3 fill-current" />
                        )}
                        <span>{isCurrent ? "ابدأ هنا" : "انتقل وابدأ"}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
