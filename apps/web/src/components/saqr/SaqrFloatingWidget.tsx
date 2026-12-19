"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Compass, MessageSquareText, Minimize2, Sparkles } from "lucide-react";
import { SaqrAvatar3D } from "./SaqrAvatar3D";
import { useTour } from "@/components/tours/TourProvider";
import { cn } from "@/lib/utils";

interface SaqrFloatingWidgetProps {
  onOpenAssistant: () => void;
  isAssistantOpen: boolean;
}

const MINIMIZED_STORAGE_KEY = "mo7i_saqr_widget_minimized";

function readInitialMinimized(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MINIMIZED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Global floating "Saqr" (صقر) 3D AI companion mounted across all admin screens.
 * - Automatically steps aside while an interactive spotlight tour is active (Saqr joins the tour card).
 * - Click Saqr to open the live intelligent assistant drawer (sales, inventory, treasury, voice commands).
 * - Supports 1-click minimize so cashiers on compact screens keep full workspace clearance.
 */
export function SaqrFloatingWidget({
  onOpenAssistant,
  isAssistantOpen,
}: SaqrFloatingWidgetProps) {
  const { activeTour, currentPageTour, startCurrentPageTour } = useTour();
  const [minimized, setMinimized] = useState<boolean>(readInitialMinimized);
  const [hovered, setHovered] = useState(false);
  const [lookAt, setLookAt] = useState<{ x: number; y: number }>({ x: 0.15, y: 0 });

  useEffect(() => {
    if (minimized || activeTour || isAssistantOpen) return;

    const handleMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      // Widget is anchored bottom-left (in RTL, opposite sidebar)
      const anchorX = 76;
      const anchorY = vh - 76;
      const dx = Math.max(-1, Math.min(1, (e.clientX - anchorX) / (vw * 0.45)));
      const dy = Math.max(-1, Math.min(1, (e.clientY - anchorY) / (vh * 0.45)));
      setLookAt({ x: dx, y: dy });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [minimized, activeTour, isAssistantOpen]);

  // Hide while spotlight tour is active (Saqr 3D flies into TourTooltip) or drawer is open
  if (activeTour || isAssistantOpen) {
    return null;
  }

  const toggleMinimize = (next: boolean) => {
    setMinimized(next);
    try {
      window.localStorage.setItem(MINIMIZED_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  if (minimized) {
    return (
      <div className="fixed bottom-4 left-4 z-40 print:hidden" dir="rtl">
        <button
          type="button"
          onClick={() => toggleMinimize(false)}
          className="group flex items-center gap-2 rounded-full bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white pl-3.5 pr-2 py-1.5 shadow-lg shadow-[#0F4C3A]/30 border border-[#F6C667]/40 transition-all cursor-pointer active:scale-95"
          title="إظهار صقر المساعد الذكي 3D"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/saqr-avatar.jpg"
            alt="صقر"
            className="size-7 rounded-full object-cover border border-[#F6C667]/70"
          />
          <span className="text-xs font-extrabold">صقر الذكي</span>
          <span className="size-2 rounded-full bg-[#22C55E] animate-pulse" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-4 left-4 z-40 print:hidden flex flex-col items-start gap-2"
      dir="rtl"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Quick hover popover actions */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F4C3A]/20 shadow-xl shadow-slate-950/15 p-2.5 w-52 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-[#D97706]" />
                <span className="text-xs font-black text-[#0F4C3A] dark:text-emerald-300">
                  صقر — المساعد الذكي
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleMinimize(true)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="تصغير صقر"
                aria-label="تصغير صقر"
              >
                <Minimize2 className="size-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenAssistant}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <MessageSquareText className="size-3.5 text-[#F6C667]" />
              <span>تحدث مع صقر الآن</span>
            </button>

            {currentPageTour && (
              <button
                type="button"
                onClick={() => startCurrentPageTour()}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] text-[11px] font-bold transition-colors cursor-pointer border border-[#22C55E]/25"
              >
                <Compass className="size-3.5 text-[#16A34A]" />
                <span className="truncate">اشرح لي هذه الشاشة بالصوت</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Floating 3D Saqr Orb */}
      <button
        type="button"
        onClick={onOpenAssistant}
        className={cn(
          "group relative rounded-full p-0.5 transition-transform duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]",
          "hover:scale-105 active:scale-95",
        )}
        aria-label="فتح صقر المساعد الذكي"
        title="صقر — المساعد الذكي"
      >
        <div className="relative rounded-full bg-gradient-to-br from-white via-[#F8FAFC] to-[#ECFDF5] dark:from-slate-900 dark:to-emerald-950/80 border-2 border-[#0F4C3A]/30 shadow-xl shadow-[#0F4C3A]/20">
          <SaqrAvatar3D
            mood={hovered ? "celebrate" : "idle"}
            lookAt={lookAt}
            size={92}
          />
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-[#0F4C3A] text-white border border-[#F6C667]/60 px-2 py-0.5 text-[10px] font-black shadow-sm whitespace-nowrap">
            <span className="size-1.5 rounded-full bg-[#22C55E] animate-pulse" />
            <span>صقر</span>
          </span>
        </div>
      </button>
    </div>
  );
}
