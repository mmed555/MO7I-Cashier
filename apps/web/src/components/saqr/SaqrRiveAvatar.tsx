"use client";

import React, { useEffect, useRef } from "react";
import { Alignment, Fit, Layout, useRive } from "@rive-app/react-canvas";
import type { Rive } from "@rive-app/react-canvas";
import type { SaqrAudioSample, SaqrMood } from "@/lib/saqr-voice";
import { cn } from "@/lib/utils";

const MOOD_TO_INDEX: Record<SaqrMood, number> = {
  idle: 0,
  talking: 1,
  pointing: 2,
  listening: 3,
  thinking: 4,
  celebrate: 5,
};

function setRiveInput(
  rive: Rive | null,
  stateMachineName: string,
  inputName: string,
  value: number | boolean,
): void {
  if (!rive) return;
  const inputs = rive.stateMachineInputs(stateMachineName);
  const input = inputs?.find((item) => item.name === inputName);
  if (input) {
    input.value = value;
  }
}

export interface SaqrRiveAvatarProps {
  src: string;
  stateMachineName?: string;
  mood?: SaqrMood;
  getAudioSample?: () => SaqrAudioSample;
  audioLevel?: number;
  pointDirection?: "left" | "right" | "none";
  lookAt?: { x: number; y: number };
  size?: number;
  onLoadError?: () => void;
  className?: string;
}

/**
 * Native Rive 2.5D Avatar Renderer (@rive-app/react-canvas).
 *
 * Drop any custom Saqr `.riv` file at `public/brand/saqr.riv` (or pass `riveUrl`)
 * authored in https://rive.app/ with State Machine `"State Machine 1"` and optional inputs:
 * - `isTalking` (Boolean)
 * - `isListening` (Boolean)
 * - `audioLevel` (Number 0..100)
 * - `lookX` / `lookY` (Number -100..100)
 * - `mood` (Number 0=idle, 1=talking, 2=pointing, 3=listening, 4=thinking, 5=celebrate)
 * - `pointDirection` (Number -1=left, 0=none, 1=right)
 *
 * Any missing inputs are safely ignored; load errors automatically fall back to Saqr25DMascot.
 */
export function SaqrRiveAvatar({
  src,
  stateMachineName = "State Machine 1",
  mood = "idle",
  getAudioSample,
  audioLevel = 0,
  pointDirection = "none",
  lookAt,
  size = 118,
  onLoadError,
  className,
}: SaqrRiveAvatarProps) {
  const onLoadErrorRef = useRef(onLoadError);

  useEffect(() => {
    onLoadErrorRef.current = onLoadError;
  }, [onLoadError]);

  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachineName,
    autoplay: true,
    layout: new Layout({
      fit: Fit.Contain,
      alignment: Alignment.Center,
    }),
    onLoadError: () => {
      onLoadErrorRef.current?.();
    },
  });

  // Sync discrete state machine inputs
  useEffect(() => {
    setRiveInput(rive, stateMachineName, "isTalking", mood === "talking");
    setRiveInput(rive, stateMachineName, "isListening", mood === "listening");
    setRiveInput(rive, stateMachineName, "mood", MOOD_TO_INDEX[mood] ?? 0);
  }, [rive, stateMachineName, mood]);

  useEffect(() => {
    const dir = pointDirection === "left" ? -1 : pointDirection === "right" ? 1 : 0;
    setRiveInput(rive, stateMachineName, "pointDirection", dir);
  }, [rive, stateMachineName, pointDirection]);

  useEffect(() => {
    setRiveInput(
      rive,
      stateMachineName,
      "lookX",
      Math.max(-100, Math.min(100, (lookAt?.x ?? 0) * 100)),
    );
    setRiveInput(
      rive,
      stateMachineName,
      "lookY",
      Math.max(-100, Math.min(100, (lookAt?.y ?? 0) * 100)),
    );
  }, [rive, stateMachineName, lookAt?.x, lookAt?.y]);

  // 60fps audio-reactive loop driving Rive `audioLevel` input during speech/listening
  useEffect(() => {
    if (!rive) return;

    if (!getAudioSample && mood !== "talking" && mood !== "listening") {
      setRiveInput(
        rive,
        stateMachineName,
        "audioLevel",
        Math.round(Math.max(0, Math.min(1, audioLevel)) * 100),
      );
      return;
    }

    let rafId = 0;
    let smoothed = 0;

    const tick = () => {
      const sample = getAudioSample ? getAudioSample() : null;
      const target = sample ? sample.level : audioLevel;
      smoothed += (target - smoothed) * 0.28;
      setRiveInput(
        rive,
        stateMachineName,
        "audioLevel",
        Math.round(Math.max(0, Math.min(1, smoothed)) * 100),
      );
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [rive, stateMachineName, getAudioSample, audioLevel, mood]);

  return (
    <div
      style={{ width: size, height: size }}
      className={cn("relative inline-flex items-center justify-center select-none", className)}
      aria-hidden="true"
    >
      <RiveComponent className="w-full h-full" />
    </div>
  );
}
