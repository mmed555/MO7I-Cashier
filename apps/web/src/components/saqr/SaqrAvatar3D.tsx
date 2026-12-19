"use client";

import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion } from "framer-motion";
import type { SaqrAudioSample, SaqrMood } from "@/lib/saqr-voice";
import { cn } from "@/lib/utils";

const SaqrCyberFalconCanvas = dynamic(
  () => import("./SaqrCyberFalconCanvas").then((m) => m.SaqrCyberFalconCanvas),
  { ssr: false },
);

export interface SaqrAvatar3DProps {
  mood?: SaqrMood;
  getAudioSample?: () => SaqrAudioSample;
  audioLevel?: number;
  pointDirection?: "left" | "right" | "none";
  lookAt?: { x: number; y: number };
  size?: number;
  modelUrl?: string;
  className?: string;
}

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

/**
 * Saqr (صقر) 3D Companion Avatar:
 * - Renders live Three.js WebGL Cyber-Falcon 3D when supported.
 * - Automatically falls back to crisp 2.5D animated Cyber-Falcon (/brand/saqr-avatar.jpg)
 *   on low-end POS devices without WebGL or when prefers-reduced-motion is enabled.
 */
export function SaqrAvatar3D({
  mood = "idle",
  getAudioSample,
  audioLevel = 0,
  pointDirection = "none",
  lookAt,
  size = 136,
  modelUrl,
  className,
}: SaqrAvatar3DProps) {
  const reduceMotion = useReducedMotion();
  const [webglSupported] = useState<boolean>(detectWebGLSupport);
  const [webglFailed, setWebglFailed] = useState(false);

  const handleWebGLError = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const use3D = webglSupported && !webglFailed && !reduceMotion;
  const isActiveVoice = mood === "talking" || mood === "listening";

  if (!use3D) {
    // Graceful 2.5D animated Cyber-Falcon fallback (zero WebGL required)
    return (
      <div
        style={{ width: size, height: size }}
        className={cn("relative inline-flex items-center justify-center select-none", className)}
        aria-hidden="true"
      >
        <motion.div
          animate={
            reduceMotion
              ? undefined
              : {
                  y: mood === "talking" ? [0, -5, 0] : [0, -3, 0],
                  scale: isActiveVoice ? [1, 1.04, 1] : 1,
                }
          }
          transition={{ duration: mood === "talking" ? 1.1 : 2.6, repeat: Infinity, ease: "easeInOut" }}
          className={cn(
            "relative rounded-full overflow-hidden border-2 shadow-lg bg-[#F8FAFC]",
            mood === "listening"
              ? "border-[#F6C667] ring-4 ring-[#F6C667]/30"
              : isActiveVoice
                ? "border-[#22C55E] ring-4 ring-[#22C55E]/30"
                : "border-[#0F4C3A]/35 ring-2 ring-[#0F4C3A]/15",
          )}
          style={{ width: size * 0.84, height: size * 0.84 }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/saqr-avatar.jpg"
            alt="صقر المساعد الذكي"
            className="w-full h-full object-cover"
          />
        </motion.div>
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={cn("relative inline-flex items-center justify-center select-none", className)}
    >
      {/* Ambient emerald/gold aura synced with mood */}
      <div
        className={cn(
          "pointer-events-none absolute inset-3 rounded-full blur-xl transition-opacity duration-300",
          mood === "listening"
            ? "bg-[#F6C667]/35 opacity-90"
            : mood === "talking" || mood === "celebrate"
              ? "bg-[#22C55E]/30 opacity-85"
              : "bg-[#0F4C3A]/20 opacity-50",
        )}
      />
      <SaqrCyberFalconCanvas
        mood={mood}
        getAudioSample={getAudioSample}
        audioLevel={audioLevel}
        pointDirection={pointDirection}
        lookAt={lookAt}
        size={size}
        modelUrl={modelUrl}
        onWebGLError={handleWebGLError}
        className="relative z-10 drop-shadow-[0_10px_18px_rgba(15,76,58,0.28)]"
      />
    </div>
  );
}
