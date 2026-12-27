"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  Compass,
  Hand,
  MessageSquareText,
  Phone,
  Sparkles,
} from "lucide-react";
import { SaqrAvatar3D } from "./SaqrAvatar3D";
import { useTour } from "@/components/tours/TourProvider";
import { cn } from "@/lib/utils";

interface SaqrFloatingWidgetProps {
  onOpenAssistant: () => void;
  onStartLiveVoice?: () => void;
  isAssistantOpen: boolean;
}

type GreetingPhase = "pending" | "greeting" | "done";

function getTimeBasedGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "صباح الخير! أنا صقر";
  if (hour >= 12 && hour < 18) return "أهلاً بك! أنا صقر";
  return "مساء الخير! أنا صقر";
}

/**
 * Global floating "Saqr" (صقر) 2.5D companion mounted across admin screens.
 *
 * Lifecycle:
 * 1. Starts tucked cleanly on the left screen edge so dashboard cards remain unobstructed.
 * 2. On page open, glides out briefly to greet the user with a friendly wave & speech bubble,
 *    then gracefully tucks back into the side edge with his visor & golden beak peeking out.
 * 3. Hovering with the mouse OR clicking/tapping the peeking Saqr brings him smoothly out
 *    to stand normally in view with his quick action menu (chat, voice tour, tuck back).
 * 4. Steps aside automatically while an interactive tour or the assistant drawer is open.
 */
export function SaqrFloatingWidget({
  onOpenAssistant,
  onStartLiveVoice,
  isAssistantOpen,
}: SaqrFloatingWidgetProps) {
  const reduceMotion = useReducedMotion();
  const { activeTour, currentPageTour, startCurrentPageTour } = useTour();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mascotGazeRef = useRef<HTMLDivElement | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const hoverEnteredAtRef = useRef<number>(0);
  const hasGreetedRef = useRef<boolean>(false);

  const [greetingPhase, setGreetingPhase] = useState<GreetingPhase>("pending");
  const [greetingLine, setGreetingLine] = useState<string>("أهلاً بك! أنا صقر");
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);

  const isHiddenByOverlay = Boolean(activeTour || isAssistantOpen);
  const isStandingOpen = hovered || pinned;
  const isGreetingVisible = greetingPhase === "greeting" && !isStandingOpen;
  const isTucked = !isStandingOpen && !isGreetingVisible;

  // Automatic greeting peek once when the page opens (only when no tour/drawer covers screen)
  useEffect(() => {
    if (isHiddenByOverlay || hasGreetedRef.current) return;

    const enterTimer = window.setTimeout(() => {
      hasGreetedRef.current = true;
      setGreetingLine(getTimeBasedGreeting());
      setGreetingPhase("greeting");
    }, 550);

    const tuckTimer = window.setTimeout(() => {
      setGreetingPhase("done");
    }, 4350);

    return () => {
      window.clearTimeout(enterTimer);
      window.clearTimeout(tuckTimer);
    };
  }, [isHiddenByOverlay]);

  // Reset hover/pinned state whenever assistant drawer or tour opens
  useEffect(() => {
    if (!isHiddenByOverlay) return;
    const resetTimer = window.setTimeout(() => {
      setHovered(false);
      setPinned(false);
      if (hasGreetedRef.current) {
        setGreetingPhase("done");
      }
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [isHiddenByOverlay]);

  // Track mouse gaze with RAF-throttled DOM transform (zero React re-renders)
  useEffect(() => {
    if (isHiddenByOverlay || reduceMotion) return;

    let rafId = 0;
    let latestDx = 0.25;
    let latestDy = -0.1;

    const handleMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const anchorX = 76;
      const anchorY = vh - 84;
      latestDx = Math.max(-1, Math.min(1, (e.clientX - anchorX) / (vw * 0.45)));
      latestDy = Math.max(-1, Math.min(1, (e.clientY - anchorY) / (vh * 0.45)));

      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (mascotGazeRef.current) {
          const rotY = (latestDx * 8).toFixed(2);
          const rotX = (-latestDy * 6).toFixed(2);
          mascotGazeRef.current.style.transform = `perspective(680px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
        }
      });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [isHiddenByOverlay, reduceMotion]);

  // Click outside to gracefully tuck Saqr back into the side edge when pinned open
  useEffect(() => {
    if (!pinned || isHiddenByOverlay) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [pinned, isHiddenByOverlay]);

  // Cleanup any pending mouse-leave timer on unmount
  useEffect(() => {
    return () => {
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
      }
    };
  }, []);

  if (isHiddenByOverlay) {
    return null;
  }

  const handleMouseEnter = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (!hovered) {
      hoverEnteredAtRef.current = Date.now();
    }
    setHovered(true);
    if (greetingPhase === "greeting") {
      hasGreetedRef.current = true;
      setGreetingPhase("done");
    }
  };

  const handleMouseLeave = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
    }
    leaveTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      leaveTimerRef.current = null;
    }, 240);
  };

  const handleTuckBack = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setPinned(false);
    setHovered(false);
    hasGreetedRef.current = true;
    setGreetingPhase("done");
  };

  const handleOpenChat = () => {
    setPinned(false);
    setHovered(false);
    onOpenAssistant();
  };

  const handleStartLiveVoice = () => {
    setPinned(false);
    setHovered(false);
    if (onStartLiveVoice) {
      onStartLiveVoice();
    } else {
      onOpenAssistant();
    }
  };

  const handleStartTour = () => {
    setPinned(false);
    setHovered(false);
    startCurrentPageTour();
  };

  const handleSaqrClick = () => {
    const hoverAgeMs = Date.now() - hoverEnteredAtRef.current;

    // If tucked, greeting, or freshly touched/hovered, pop Saqr out and let him stand normally
    if (!pinned && (isTucked || isGreetingVisible || hoverAgeMs < 420)) {
      hasGreetedRef.current = true;
      setGreetingPhase("done");
      setPinned(true);
      return;
    }

    // Already standing out steadily -> open the assistant drawer
    handleOpenChat();
  };

  // Horizontal tuck position: hides left wing off-screen while glowing visor & golden beak peek out
  const targetX = isTucked ? -64 : 16;
  const targetRotate = isTucked ? 11 : 0;
  const targetScale = isTucked ? 0.92 : 1;

  return (
    <div
      ref={containerRef}
      className="hidden md:flex fixed bottom-5 left-0 z-40 print:hidden flex-col items-start pointer-events-none"
      dir="rtl"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 1) Automatic Greeting Speech Bubble on Page Open */}
      <AnimatePresence>
        {isGreetingVisible && (
          <motion.div
            key="saqr-greeting-bubble"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, x: 18, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -18, y: 6, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="pointer-events-auto pb-2"
          >
            <div className="relative max-w-[230px] rounded-2xl rounded-bl-sm bg-gradient-to-l from-[#0F4C3A] to-[#0A3A2C] text-white border border-[#F6C667]/60 shadow-xl shadow-[#052E1C]/25 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#F6C667]">
                <Hand className="size-3.5 shrink-0 animate-bounce" />
                <span>{greetingLine}</span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-50/95">
                جاهز أساعدك في أي وقت — قف بالماوس أو اضغط عليّ هنا في الجنب.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2) Quick Actions Popover when Standing Open (Hover or Click) */}
      <AnimatePresence>
        {isStandingOpen && (
          <motion.div
            key="saqr-actions-popover"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 6, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, x: 16, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 4, y: 6, scale: 0.95 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="pointer-events-auto pb-2"
          >
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F4C3A]/20 shadow-xl shadow-slate-950/15 p-2.5 w-60 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-[#D97706]" />
                  <span className="text-xs font-black text-[#0F4C3A] dark:text-emerald-300">
                    صقر — المساعد الذكي
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleTuckBack}
                  className="p-1 rounded-md text-slate-400 hover:text-[#0F4C3A] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="إخفاء صقر للجنب"
                  aria-label="إخفاء صقر للجنب"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartLiveVoice}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-gradient-to-l from-[#0F4C3A] to-[#0A3A2C] hover:from-[#0A3A2C] hover:to-[#052E1C] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm border border-[#F6C667]/35"
              >
                <span className="inline-flex items-center gap-2">
                  <Phone className="size-3.5 text-[#F6C667]" />
                  <span>مكالمة صوتية حية مع صقر</span>
                </span>
                <span className="size-2 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleOpenChat}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-[#0F4C3A] text-xs font-bold transition-colors cursor-pointer border border-slate-200/80"
              >
                <MessageSquareText className="size-3.5 text-[#0F4C3A]" />
                <span>دردشة نصية مع صقر</span>
              </button>

              {currentPageTour && (
                <button
                  type="button"
                  onClick={handleStartTour}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] text-[11px] font-bold transition-colors cursor-pointer border border-[#22C55E]/25"
                >
                  <Compass className="size-3.5 text-[#16A34A]" />
                  <span className="truncate">اشرح لي هذه الشاشة بالصوت</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3) Edge-Peeking / Standing Free-Floating 2.5D Pixar Saqr */}
      <motion.button
        type="button"
        onClick={handleSaqrClick}
        initial={{ x: -76, rotate: 12, scale: 0.9 }}
        animate={{
          x: targetX,
          rotate: targetRotate,
          scale: targetScale,
        }}
        transition={
          reduceMotion
            ? { duration: 0.15 }
            : {
                type: "spring",
                stiffness: 240,
                damping: 22,
                mass: 0.85,
              }
        }
        className={cn(
          "pointer-events-auto group relative flex flex-col items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-3xl",
          "active:scale-95",
        )}
        aria-label={isTucked ? "إظهار صقر المساعد الذكي" : "فتح صقر المساعد الذكي"}
        title={isTucked ? "اضغط أو قف بالماوس لإظهار صقر" : "صقر — المساعد الذكي"}
      >
        <div ref={mascotGazeRef} className="will-change-transform transition-transform duration-75">
          <SaqrAvatar3D
            mood={isGreetingVisible ? "celebrate" : "idle"}
            lookAt={isGreetingVisible ? { x: 0.35, y: -0.15 } : { x: 0.25, y: -0.1 }}
            size={118}
          />
        </div>

        {/* Sleek name badge fades in when Saqr glides out to greet or stand normally */}
        <motion.span
          animate={{
            opacity: isTucked ? 0 : 1,
            y: isTucked ? 4 : 0,
            scale: isTucked ? 0.85 : 1,
          }}
          transition={{ duration: 0.18 }}
          className="-mt-2 relative z-10 inline-flex items-center gap-1.5 rounded-full bg-[#0F4C3A]/95 backdrop-blur-xs text-white border border-[#F6C667]/70 px-2.5 py-0.5 text-[10px] font-black shadow-md shadow-[#052E1C]/25 whitespace-nowrap"
        >
          <span className="size-1.5 rounded-full bg-[#22C55E] animate-pulse" />
          <span>صقر</span>
        </motion.span>
      </motion.button>
    </div>
  );
}
