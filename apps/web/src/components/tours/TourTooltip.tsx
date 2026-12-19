"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Hand,
  Lightbulb,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type { GuidedTourStep } from "@/lib/tours";
import { cn } from "@/lib/utils";

interface TourTooltipProps {
  tourTitle: string;
  tourVersion: number;
  step: GuidedTourStep;
  stepIndex: number;
  totalSteps: number;
  targetRect: DOMRect | null;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onComplete: () => void;
}

type ComputedCoords = {
  top: number;
  left: number;
  isMobileSheet: boolean;
  sheetPosition: "bottom" | "top";
};

const VIEWPORT_PADDING = 14;
const GAP = 14;

export function TourTooltip({
  tourTitle,
  tourVersion,
  step,
  stepIndex,
  totalSteps,
  targetRect,
  onNext,
  onPrev,
  onSkip,
  onComplete,
}: TourTooltipProps) {
  const reduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<ComputedCoords>({
    top: 80,
    left: 24,
    isMobileSheet: false,
    sheetPosition: "bottom",
  });

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= totalSteps - 1;

  // Focus tooltip container for accessibility when step changes
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [stepIndex, step.step_key]);

  // Auto-flip & collision detection
  useLayoutEffect(() => {
    const computePosition = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isMobile = vw < 640;

      if (isMobile) {
        const targetInBottomHalf =
          targetRect !== null && targetRect.top + targetRect.height / 2 > vh * 0.56;
        setCoords({
          top: 0,
          left: 0,
          isMobileSheet: true,
          sheetPosition: targetInBottomHalf ? "top" : "bottom",
        });
        return;
      }

      const cardEl = cardRef.current;
      const cardWidth = cardEl ? cardEl.offsetWidth : 372;
      const cardHeight = cardEl ? cardEl.offsetHeight : 280;

      if (!targetRect) {
        setCoords({
          top: Math.max(VIEWPORT_PADDING, (vh - cardHeight) / 2),
          left: Math.max(VIEWPORT_PADDING, (vw - cardWidth) / 2),
          isMobileSheet: false,
          sheetPosition: "bottom",
        });
        return;
      }

      const isRtl =
        typeof document !== "undefined" &&
        (document.documentElement.dir === "rtl" ||
          getComputedStyle(document.documentElement).direction === "rtl");

      const resolveLogical = (p: string): "top" | "bottom" | "left" | "right" => {
        if (p === "start") return isRtl ? "right" : "left";
        if (p === "end") return isRtl ? "left" : "right";
        if (p === "top" || p === "bottom" || p === "left" || p === "right") return p;
        return "bottom";
      };

      const preferred = resolveLogical(step.placement || "auto");
      const order: Array<"bottom" | "top" | "left" | "right"> =
        step.placement === "auto"
          ? ["bottom", "top", "left", "right"]
          : [
              preferred,
              ...(preferred === "bottom"
                ? (["top", "left", "right"] as const)
                : preferred === "top"
                  ? (["bottom", "left", "right"] as const)
                  : preferred === "left"
                    ? (["right", "bottom", "top"] as const)
                    : (["left", "bottom", "top"] as const)),
            ];

      const tryPlacement = (side: "top" | "bottom" | "left" | "right") => {
        let top = 0;
        let left = 0;

        if (side === "bottom") {
          top = targetRect.bottom + GAP;
          left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
        } else if (side === "top") {
          top = targetRect.top - cardHeight - GAP;
          left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
        } else if (side === "left") {
          top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
          left = targetRect.left - cardWidth - GAP;
        } else {
          top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
          left = targetRect.right + GAP;
        }

        const fitsY = top >= VIEWPORT_PADDING && top + cardHeight <= vh - VIEWPORT_PADDING;
        const fitsX = left >= VIEWPORT_PADDING && left + cardWidth <= vw - VIEWPORT_PADDING;

        return { top, left, fits: fitsX && fitsY };
      };

      let chosen = tryPlacement(order[0]);
      for (const side of order) {
        const candidate = tryPlacement(side);
        if (candidate.fits) {
          chosen = candidate;
          break;
        }
      }

      const clampedTop = Math.min(
        Math.max(VIEWPORT_PADDING, chosen.top),
        Math.max(VIEWPORT_PADDING, vh - cardHeight - VIEWPORT_PADDING),
      );
      const clampedLeft = Math.min(
        Math.max(VIEWPORT_PADDING, chosen.left),
        Math.max(VIEWPORT_PADDING, vw - cardWidth - VIEWPORT_PADDING),
      );

      setCoords({
        top: clampedTop,
        left: clampedLeft,
        isMobileSheet: false,
        sheetPosition: "bottom",
      });
    };

    computePosition();
    window.addEventListener("resize", computePosition);
    window.addEventListener("scroll", computePosition, true);
    return () => {
      window.removeEventListener("resize", computePosition);
      window.removeEventListener("scroll", computePosition, true);
    };
  }, [targetRect, step.placement, step.step_key]);

  return (
    <motion.div
      ref={cardRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-label={`${tourTitle} — ${step.title}`}
      dir="rtl"
      initial={reduceMotion ? false : { opacity: 0, y: coords.isMobileSheet ? 16 : 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
      style={
        coords.isMobileSheet
          ? undefined
          : {
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: "min(384px, calc(100vw - 28px))",
            }
      }
      className={cn(
        "z-[80] outline-none pointer-events-auto",
        "bg-white dark:bg-slate-900 text-[#1F2937] dark:text-slate-100",
        "border border-[#0F4C3A]/20 dark:border-emerald-500/30 shadow-2xl shadow-slate-950/35",
        coords.isMobileSheet
          ? cn(
              "fixed inset-x-3 rounded-2xl max-h-[65vh] overflow-y-auto",
              coords.sheetPosition === "bottom" ? "bottom-3" : "top-3",
            )
          : "rounded-2xl",
      )}
    >
      {/* Top accent bar */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#0F4C3A] text-white rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-black text-[#F6C667] shrink-0">
            {stepIndex + 1} من {totalSteps}
          </span>
          <span className="text-xs font-bold text-white/90 truncate">{tourTitle}</span>
          {tourVersion > 1 && (
            <span className="rounded bg-[#22C55E]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#BBF7D0] shrink-0">
              v{tourVersion}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex items-center justify-center size-7 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
          aria-label="إغلاق الجولة"
          title="إغلاق (Esc)"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-black text-[#0F4C3A] dark:text-emerald-300 leading-snug">
            {step.title}
          </h3>
          {step.is_interactive && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#22C55E]/40 px-2 py-0.5 text-[10px] font-extrabold text-[#16A34A] dark:text-emerald-300 shrink-0">
              <Hand className="size-3" />
              خطوة تفاعلية
            </span>
          )}
        </div>

        <p className="text-sm text-[#334155] dark:text-slate-300 leading-relaxed">
          {step.description}
        </p>

        {step.why_it_matters && (
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 p-2.5 flex items-start gap-2">
            <Lightbulb className="size-4 text-[#D97706] dark:text-[#F6C667] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <span className="font-extrabold text-[#1F2937] dark:text-white">لماذا هذا مهم؟ </span>
              <span className="text-[#334155] dark:text-slate-300">{step.why_it_matters}</span>
            </div>
          </div>
        )}

        {step.action_hint && (
          <div className="rounded-xl bg-[#ECFDF5]/80 dark:bg-emerald-950/40 border border-[#22C55E]/30 p-2.5 flex items-start gap-2">
            <Target className="size-4 text-[#0F4C3A] dark:text-[#22C55E] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <span className="font-extrabold text-[#0F4C3A] dark:text-emerald-300">
                ماذا تفعل الآن؟{" "}
              </span>
              <span className="text-[#1F2937] dark:text-slate-200">{step.action_hint}</span>
            </div>
          </div>
        )}

        {/* Step dots */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-200",
                  idx === stepIndex
                    ? "w-5 bg-[#0F4C3A] dark:bg-[#22C55E]"
                    : idx < stepIndex
                      ? "w-2 bg-[#22C55E]/70"
                      : "w-1.5 bg-slate-200 dark:bg-slate-700",
                )}
              />
            ))}
          </div>
          <span className="text-[10px] text-slate-400 hidden sm:inline">
            Esc للإغلاق · الأسهم للتنقل
          </span>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-[#F8FAFC]/80 dark:bg-slate-900/80 rounded-b-2xl">
        <button
          type="button"
          onClick={onSkip}
          className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          تخطي الجولة
        </button>

        <div className="flex items-center gap-2">
          {!isFirst && (
            <button
              type="button"
              onClick={onPrev}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#1F2937] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <ChevronRight className="size-3.5" />
              <span>السابق</span>
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-black shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 className="size-4" />
              <span>إنهاء الجولة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-1 h-9 px-4 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-black shadow-sm transition-colors cursor-pointer"
            >
              <span>التالي</span>
              <ChevronLeft className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle spark indicator */}
      {step.is_interactive && (
        <div className="sr-only">
          <Sparkles className="size-3" /> يمكنك التفاعل مباشرة مع العنصر المحدد الآن
        </div>
      )}
    </motion.div>
  );
}
