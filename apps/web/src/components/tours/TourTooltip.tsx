"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Hand,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { GuidedTourStep } from "@/lib/tours";
import { SaqrAvatar3D } from "@/components/saqr/SaqrAvatar3D";
import { SaqrAudioReactor, type SaqrMood } from "@/lib/saqr-voice";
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
const AUDIO_MUTED_STORAGE_KEY = "mo7i_tours_audio_muted";

function readInitialAudioMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [coords, setCoords] = useState<ComputedCoords>({
    top: 80,
    left: 24,
    isMobileSheet: false,
    sheetPosition: "bottom",
  });

  const [isMuted, setIsMuted] = useState<boolean>(readInitialAudioMuted);
  const isMutedRef = useRef<boolean>(isMuted);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState(false);
  const reactorRef = useRef<SaqrAudioReactor | null>(null);

  const audioUrl = step.audio_url?.trim() || null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= totalSteps - 1;

  const getAudioSample = useCallback(() => {
    const reactor = reactorRef.current;
    if (!reactor) {
      return { level: 0, bands: [0, 0, 0, 0, 0, 0, 0] as [number, number, number, number, number, number, number] };
    }
    return reactor.sample(isPlayingRef.current);
  }, []);

  // Focus tooltip container for accessibility when step changes
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [stepIndex, step.step_key]);

  // Step voiceover narration lifecycle (ElevenLabs pre-generated MP3 -> SaqrAudioReactor -> Saqr 3D)
  useEffect(() => {
    if (!audioUrl || typeof window === "undefined") return;

    let cancelled = false;
    const audio = new Audio(audioUrl);
    audio.preload = "auto";
    audio.muted = isMutedRef.current;
    audioRef.current = audio;

    const reactor = new SaqrAudioReactor();
    reactor.attachAudioElement(audio);
    reactorRef.current = reactor;

    const handleLoadedMetadata = () => {
      if (!cancelled && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => {
      if (!cancelled) {
        setCurrentTime(audio.currentTime || 0);
      }
    };
    const handlePlay = () => {
      if (!cancelled) {
        reactor.resumeIfSuspended();
        isPlayingRef.current = true;
        setIsPlaying(true);
        setHasEnded(false);
        setAutoplayBlocked(false);
      }
    };
    const handlePause = () => {
      if (!cancelled) {
        isPlayingRef.current = false;
        setIsPlaying(false);
      }
    };
    const handleEnded = () => {
      if (!cancelled) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        setHasEnded(true);
        setCurrentTime(Number.isFinite(audio.duration) ? audio.duration : 0);
      }
    };
    const handleError = () => {
      if (!cancelled) {
        isPlayingRef.current = false;
        setAudioError(true);
        setIsPlaying(false);
      }
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    if (!isMutedRef.current) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (!cancelled) {
            isPlayingRef.current = false;
            setAutoplayBlocked(true);
            setIsPlaying(false);
          }
        });
      }
    }

    return () => {
      cancelled = true;
      isPlayingRef.current = false;
      audio.pause();
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.src = "";
      reactor.detach();
      if (reactorRef.current === reactor) {
        reactorRef.current = null;
      }
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };
  }, [audioUrl]);

  const toggleMute = () => {
    const nextMuted = !isMuted;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    try {
      window.localStorage.setItem(AUDIO_MUTED_STORAGE_KEY, nextMuted ? "1" : "0");
    } catch {
      // ignore storage errors
    }

    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = nextMuted;
    reactorRef.current?.resumeIfSuspended();

    if (nextMuted) {
      audio.pause();
      setAutoplayBlocked(false);
    } else {
      if (audio.ended || (duration > 0 && audio.currentTime >= duration - 0.1)) {
        audio.currentTime = 0;
      }
      void audio.play().catch(() => {
        setAutoplayBlocked(true);
      });
    }
  };

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;
    reactorRef.current?.resumeIfSuspended();

    if (isMuted) {
      isMutedRef.current = false;
      setIsMuted(false);
      audio.muted = false;
      try {
        window.localStorage.setItem(AUDIO_MUTED_STORAGE_KEY, "0");
      } catch {
        // ignore
      }
    }

    if (isPlaying) {
      audio.pause();
    } else {
      if (audio.ended || (duration > 0 && audio.currentTime >= duration - 0.1)) {
        audio.currentTime = 0;
      }
      void audio.play().catch(() => {
        setAutoplayBlocked(true);
      });
    }
  };

  const replayAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    reactorRef.current?.resumeIfSuspended();

    if (isMuted) {
      isMutedRef.current = false;
      setIsMuted(false);
      audio.muted = false;
      try {
        window.localStorage.setItem(AUDIO_MUTED_STORAGE_KEY, "0");
      } catch {
        // ignore
      }
    }

    audio.currentTime = 0;
    setCurrentTime(0);
    void audio.play().catch(() => {
      setAutoplayBlocked(true);
    });
  };

  const audioProgressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  // Compute Saqr 3D gaze direction & wing pointing relative to highlighted UI element
  let saqrLookAt: { x: number; y: number } = { x: 0, y: 0 };
  let saqrPointDirection: "left" | "right" | "none" = "none";

  if (targetRect && !coords.isMobileSheet) {
    const cardCenterX = coords.left + 192;
    const cardCenterY = coords.top + 140;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const targetCenterY = targetRect.top + targetRect.height / 2;
    const dx = targetCenterX - cardCenterX;
    const dy = targetCenterY - cardCenterY;

    saqrLookAt = {
      x: Math.max(-1, Math.min(1, dx / 360)),
      y: Math.max(-1, Math.min(1, -dy / 360)),
    };
    if (Math.abs(dx) > 65) {
      saqrPointDirection = dx < 0 ? "left" : "right";
    }
  }

  const saqrMood: SaqrMood = isPlaying
    ? "talking"
    : isLast && hasEnded
      ? "celebrate"
      : targetRect
        ? "pointing"
        : "idle";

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
        <div className="flex items-center gap-1 shrink-0">
          {audioUrl && !audioError && (
            <button
              type="button"
              onClick={toggleMute}
              className={cn(
                "inline-flex items-center justify-center size-7 rounded-lg transition-colors cursor-pointer",
                isMuted
                  ? "text-white/60 hover:text-white hover:bg-white/15"
                  : "text-[#F6C667] hover:text-white hover:bg-white/15",
              )}
              aria-label={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
              title={isMuted ? "تشغيل الشرح الصوتي" : "كتم الشرح الصوتي"}
            >
              {isMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center justify-center size-7 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="إغلاق الجولة"
            title="إغلاق (Esc)"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {/* Live 3D Saqr Narrator + Step Title */}
        <div className="flex items-center gap-3">
          <div className="relative shrink-0 rounded-2xl bg-gradient-to-br from-[#ECFDF5] via-white to-[#FEF9C3]/50 dark:from-emerald-950/60 dark:via-slate-900 dark:to-amber-950/30 border border-[#0F4C3A]/15 dark:border-emerald-500/25 p-1 shadow-inner">
            <SaqrAvatar3D
              mood={saqrMood}
              getAudioSample={getAudioSample}
              pointDirection={saqrPointDirection}
              lookAt={saqrLookAt}
              size={84}
            />
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-[#0F4C3A] text-[#F6C667] px-2 py-0.5 text-[9px] font-black tracking-wide shadow-xs whitespace-nowrap">
              صقر 3D
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F4C3A]/8 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isPlaying ? "bg-[#22C55E] animate-ping" : "bg-[#22C55E]",
                  )}
                />
                {isPlaying ? "صقر يشرح لك الآن" : "دليلك الذكي صقر"}
              </span>
              {step.is_interactive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#22C55E]/40 px-2 py-0.5 text-[10px] font-extrabold text-[#16A34A] dark:text-emerald-300 shrink-0">
                  <Hand className="size-3" />
                  خطوة تفاعلية
                </span>
              )}
            </div>
            <h3 className="text-base font-black text-[#0F4C3A] dark:text-emerald-300 leading-snug">
              {step.title}
            </h3>
          </div>
        </div>

        {/* Voiceover Narration Bar */}
        {audioUrl && !audioError && (
          <div
            className={cn(
              "rounded-xl border px-2.5 py-2 flex items-center gap-2.5 transition-colors",
              autoplayBlocked && !isMuted
                ? "bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#22C55E]/50"
                : "bg-[#F8FAFC] dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700",
            )}
          >
            <button
              type="button"
              onClick={togglePlayPause}
              className={cn(
                "inline-flex items-center justify-center size-8 rounded-full shrink-0 transition-colors cursor-pointer shadow-xs",
                isPlaying
                  ? "bg-[#0F4C3A] text-white hover:bg-[#0A3A2C]"
                  : autoplayBlocked && !isMuted
                    ? "bg-[#16A34A] text-white hover:bg-[#15803D] animate-pulse"
                    : "bg-[#0F4C3A]/10 dark:bg-emerald-500/20 text-[#0F4C3A] dark:text-emerald-300 hover:bg-[#0F4C3A] hover:text-white",
              )}
              aria-label={isPlaying ? "إيقاف مؤقت للشرح الصوتي" : "تشغيل الشرح الصوتي"}
              title={isPlaying ? "إيقاف مؤقت" : "تشغيل الشرح الصوتي"}
            >
              {isPlaying ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5 ms-0.5" />
              )}
            </button>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-[#0F4C3A] dark:text-emerald-300 truncate flex items-center gap-1.5">
                  {isPlaying ? (
                    <>
                      <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                        <span className="w-0.5 h-2 bg-[#22C55E] rounded-full animate-pulse" />
                        <span className="w-0.5 h-3 bg-[#16A34A] rounded-full animate-pulse [animation-delay:150ms]" />
                        <span className="w-0.5 h-1.5 bg-[#22C55E] rounded-full animate-pulse [animation-delay:300ms]" />
                      </span>
                      <span>جاري الشرح الصوتي...</span>
                    </>
                  ) : isMuted ? (
                    <span className="text-slate-500 dark:text-slate-400">الشرح الصوتي مكتوم</span>
                  ) : autoplayBlocked ? (
                    <span>اضغط للاستماع للشرح الصوتي</span>
                  ) : (
                    <span>الشرح الصوتي للخطوة</span>
                  )}
                </span>
                {duration > 0 && (
                  <span dir="ltr" className="text-[10px] font-mono text-slate-400 shrink-0">
                    {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
                  </span>
                )}
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#0F4C3A] to-[#22C55E] transition-[width] duration-150"
                  style={{ width: `${audioProgressPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={replayAudio}
              className="inline-flex items-center justify-center size-7 rounded-lg text-slate-500 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:text-emerald-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label="إعادة تشغيل الشرح الصوتي"
              title="إعادة الشرح الصوتي"
            >
              <RotateCcw className="size-3.5" />
            </button>
          </div>
        )}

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
