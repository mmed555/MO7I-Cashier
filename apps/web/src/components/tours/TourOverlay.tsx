"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import type { GuidedTour, GuidedTourStep } from "@/lib/tours";
import { TourTooltip } from "./TourTooltip";

interface TourOverlayProps {
  tour: GuidedTour;
  step: GuidedTourStep;
  stepIndex: number;
  totalSteps: number;
  targetElement: HTMLElement | null;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onComplete: () => void;
}

const CUTOUT_PADDING = 8;

export function TourOverlay({
  tour,
  step,
  stepIndex,
  totalSteps,
  targetElement,
  onNext,
  onPrev,
  onSkip,
  onComplete,
}: TourOverlayProps) {
  const reduceMotion = useReducedMotion();
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!targetElement) {
      return;
    }

    // Smoothly bring target into view before measuring
    try {
      targetElement.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
        inline: "nearest",
      });
    } catch {
      // Ignore if element cannot scroll
    }

    const updateRect = () => {
      const next = targetElement.getBoundingClientRect();
      setRect(next);
    };

    const raf = window.requestAnimationFrame(updateRect);
    const t1 = window.setTimeout(updateRect, 120);
    const t2 = window.setTimeout(updateRect, 320);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateRect);
      observer.observe(targetElement);
    }

    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [targetElement, reduceMotion, step.step_key]);

  if (typeof document === "undefined") return null;

  const activeRect = targetElement ? rect : null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;

  const box = activeRect
    ? {
        top: Math.max(0, activeRect.top - CUTOUT_PADDING),
        left: Math.max(0, activeRect.left - CUTOUT_PADDING),
        right: Math.min(vw, activeRect.right + CUTOUT_PADDING),
        bottom: Math.min(vh, activeRect.bottom + CUTOUT_PADDING),
      }
    : null;

  const boxWidth = box ? Math.max(0, box.right - box.left) : 0;
  const boxHeight = box ? Math.max(0, box.bottom - box.top) : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] pointer-events-none"
      data-tour-overlay="active"
      aria-live="polite"
    >
      {/* 4-panel backdrop cutout: allows direct clicks on target in interactive mode while blocking stray clicks outside */}
      {box ? (
        <>
          {/* Top panel */}
          <div
            className="fixed left-0 right-0 top-0 bg-slate-950/60 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ height: `${box.top}px` }}
            onClick={(e) => e.stopPropagation()}
          />
          {/* Bottom panel */}
          <div
            className="fixed left-0 right-0 bottom-0 bg-slate-950/60 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ top: `${box.bottom}px` }}
            onClick={(e) => e.stopPropagation()}
          />
          {/* Left panel */}
          <div
            className="fixed left-0 bg-slate-950/60 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{
              top: `${box.top}px`,
              height: `${boxHeight}px`,
              width: `${box.left}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          />
          {/* Right panel */}
          <div
            className="fixed right-0 bg-slate-950/60 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{
              top: `${box.top}px`,
              height: `${boxHeight}px`,
              left: `${box.right}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          />

          {/* Informational click shield over cutout when NOT interactive */}
          {!step.is_interactive && (
            <div
              className="fixed pointer-events-auto cursor-default"
              style={{
                top: `${box.top}px`,
                left: `${box.left}px`,
                width: `${boxWidth}px`,
                height: `${boxHeight}px`,
              }}
              onClick={(e) => e.stopPropagation()}
            />
          )}

          {/* Pine + Emerald spotlight ring */}
          <div
            className="fixed pointer-events-none rounded-xl border-2 border-[#22C55E] ring-4 ring-[#0F4C3A]/35 shadow-[0_0_0_2px_rgba(255,255,255,0.85)] transition-all duration-200"
            style={{
              top: `${box.top}px`,
              left: `${box.left}px`,
              width: `${boxWidth}px`,
              height: `${boxHeight}px`,
            }}
          />
        </>
      ) : (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      <AnimatePresence mode="wait">
        <TourTooltip
          key={`${tour.tour_key}-${step.step_key}-${stepIndex}`}
          tourTitle={tour.title}
          tourVersion={tour.version}
          step={step}
          stepIndex={stepIndex}
          totalSteps={totalSteps}
          targetRect={activeRect}
          onNext={onNext}
          onPrev={onPrev}
          onSkip={onSkip}
          onComplete={onComplete}
        />
      </AnimatePresence>
    </div>,
    document.body,
  );
}
