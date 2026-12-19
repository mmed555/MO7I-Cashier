"use client";

import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import type { SaqrAudioSample, SaqrMood } from "@/lib/saqr-voice";
import { Saqr25DMascot } from "./Saqr25DMascot";

const SaqrRiveAvatar = dynamic(
  () => import("./SaqrRiveAvatar").then((m) => m.SaqrRiveAvatar),
  { ssr: false },
);

export interface SaqrAvatar3DProps {
  mood?: SaqrMood;
  getAudioSample?: () => SaqrAudioSample;
  audioLevel?: number;
  pointDirection?: "left" | "right" | "none";
  lookAt?: { x: number; y: number };
  size?: number;
  /** Optional custom Rive `.riv` URL (authored in https://rive.app/). Defaults to `NEXT_PUBLIC_SAQR_RIVE_URL` if configured. */
  riveUrl?: string;
  /** Rive State Machine name (default: `"State Machine 1"`). */
  riveStateMachine?: string;
  /** Reserved for future glTF/GLB 3D mesh loading (kept for prop compatibility). */
  modelUrl?: string;
  className?: string;
}

const ENV_RIVE_URL = (process.env.NEXT_PUBLIC_SAQR_RIVE_URL || "").trim();

/**
 * Saqr (صقر) Interactive 2.5D / Rive Companion Avatar:
 * - Tier 1 (Native Rive): When a `.riv` file URL is supplied via `riveUrl` or `NEXT_PUBLIC_SAQR_RIVE_URL`,
 *   renders via `@rive-app/react-canvas` wired to live mood, audioLevel, gaze, and pointing State Machine inputs.
 * - Tier 2 (Default Active — Studio Pixar 2.5D Rig): Renders `Saqr25DMascot` using our transparent
 *   Pixar Cyber-Falcon artwork with 60fps animated glowing emerald visor eyes, autonomous blinking,
 *   cursor 3D perspective tilt, live voice equalizer, audio-synced beak lip-sync, and hover thrusters.
 */
export function SaqrAvatar3D({
  mood = "idle",
  getAudioSample,
  audioLevel = 0,
  pointDirection = "none",
  lookAt,
  size = 118,
  riveUrl,
  riveStateMachine = "State Machine 1",
  className,
}: SaqrAvatar3DProps) {
  const reduceMotion = useReducedMotion();
  const [riveFailed, setRiveFailed] = useState(false);

  const handleRiveError = useCallback(() => {
    setRiveFailed(true);
  }, []);

  const resolvedRiveUrl = (riveUrl ?? ENV_RIVE_URL).trim();
  const useRiveRuntime = Boolean(resolvedRiveUrl) && !riveFailed && !reduceMotion;

  if (useRiveRuntime) {
    return (
      <SaqrRiveAvatar
        src={resolvedRiveUrl}
        stateMachineName={riveStateMachine}
        mood={mood}
        getAudioSample={getAudioSample}
        audioLevel={audioLevel}
        pointDirection={pointDirection}
        lookAt={lookAt}
        size={size}
        onLoadError={handleRiveError}
        className={className}
      />
    );
  }

  return (
    <Saqr25DMascot
      mood={mood}
      getAudioSample={getAudioSample}
      audioLevel={audioLevel}
      pointDirection={pointDirection}
      lookAt={lookAt}
      size={size}
      className={className}
    />
  );
}
