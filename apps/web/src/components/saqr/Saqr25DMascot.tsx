"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { SaqrAudioSample, SaqrMood } from "@/lib/saqr-voice";
import { cn } from "@/lib/utils";

export interface Saqr25DMascotProps {
  mood?: SaqrMood;
  getAudioSample?: () => SaqrAudioSample;
  audioLevel?: number;
  pointDirection?: "left" | "right" | "none";
  lookAt?: { x: number; y: number };
  size?: number;
  className?: string;
}

/**
 * Calibrated facial rig anchors on the 512x512 transparent Pixar Saqr cutout
 * (`saqr-cutout-visor-clean.png`), expressed in SVG 0..100 viewBox units.
 */
const RIG = {
  leftEye: { x: 68.3, y: 28.4 },
  rightEye: { x: 81.4, y: 28.9 },
  beakLeft: { x: 72.7, y: 36.2 },
  beakMid: { x: 76.2, y: 37.8 },
  beakRight: { x: 79.4, y: 38.9 },
  clawL: { x: 54.1, y: 89.2 },
  clawR: { x: 65.5, y: 88.2 },
} as const;

/**
 * Studio Pixar 2.5D Interactive Rig for «صقر (Saqr)».
 *
 * Uses the transparent Pixar Cyber-Falcon artwork (`saqr-cutout-visor-clean.png`) paired with:
 * - True 2.5D CSS perspective tilt (`rotateX`/`rotateY`) following cursor & tour targets.
 * - Buoyant flight bob + subtle wing/body energy scale synced to voice activity.
 * - 60fps animated glowing emerald LED eyes inside the dark glass visor (autonomous natural
 *   blinking, gaze tracking, happy `^ ^` Pixar arcs, listening pulse, thinking scanner,
 *   and live 5-band audio equalizer during Egyptian voice tours & Live Voice AI).
 * - Audio-reactive hinged golden lower beak lip-sync driven by `SaqrAudioReactor`.
 * - Translucent emerald hover-thruster jets under Saqr's golden claws.
 */
export function Saqr25DMascot({
  mood = "idle",
  getAudioSample,
  audioLevel = 0,
  pointDirection = "none",
  lookAt,
  size = 118,
  className,
}: Saqr25DMascotProps) {
  const uid = useId().replace(/:/g, "");
  const reduceMotion = useReducedMotion();

  // Natural autonomous blinking every ~3.2–5.4s
  const [isBlinking, setIsBlinking] = useState(false);

  // Direct DOM refs for zero-React-re-render 60fps audio lip-sync & equalizer bars
  const beakCavityRef = useRef<SVGPathElement | null>(null);
  const beakLowerRef = useRef<SVGPathElement | null>(null);
  const eqBarRefs = useRef<Array<SVGRectElement | null>>([]);
  const thrusterLRef = useRef<SVGEllipseElement | null>(null);
  const thrusterRRef = useRef<SVGEllipseElement | null>(null);
  const speechPulseRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reduceMotion) return;
    let blinkTimeout: number | undefined;
    let openTimeout: number | undefined;

    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2600;
      blinkTimeout = window.setTimeout(() => {
        setIsBlinking(true);
        openTimeout = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };

    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      if (openTimeout) window.clearTimeout(openTimeout);
    };
  }, [reduceMotion]);

  // 60fps audio-reactive loop: animates beak jaw, visor equalizer, and thruster intensity
  useEffect(() => {
    if (reduceMotion) return;

    let rafId = 0;
    let smoothedLevel = 0;
    const smoothedBands = [0, 0, 0, 0, 0];
    const startTs = performance.now();

    const updateFrame = (now: number) => {
      const elapsed = (now - startTs) * 0.001;
      const sample = getAudioSample ? getAudioSample() : null;

      let targetLevel = sample ? sample.level : audioLevel;
      // Gentle synthetic cadence when mood is talking even if no WebAudio node attached
      if (mood === "talking" && targetLevel < 0.04) {
        targetLevel = 0.22 + 0.18 * Math.abs(Math.sin(elapsed * 9.5)) * (0.65 + 0.35 * Math.sin(elapsed * 3.7));
      } else if (mood === "listening" && targetLevel < 0.02) {
        targetLevel = 0.08 + 0.06 * Math.sin(elapsed * 4.2);
      }

      smoothedLevel += (targetLevel - smoothedLevel) * 0.32;

      // 1) Golden lower beak lip-sync (only visible while opening during speech)
      const jawOpen = mood === "talking" ? Math.min(1, smoothedLevel * 1.45) : 0;
      const drop = jawOpen * 2.5; // SVG units (0..2.5)
      if (beakCavityRef.current && beakLowerRef.current) {
        if (drop > 0.12) {
          const opacity = Math.min(0.96, drop / 0.8);
          beakCavityRef.current.setAttribute(
            "d",
            `M ${RIG.beakLeft.x} ${RIG.beakLeft.y} Q ${RIG.beakMid.x} ${RIG.beakMid.y + drop * 0.35} ${RIG.beakRight.x} ${RIG.beakRight.y} Q ${RIG.beakMid.x - 0.3} ${RIG.beakMid.y + drop + 1.15} ${RIG.beakLeft.x + 0.4} ${RIG.beakLeft.y + 0.25} Z`,
          );
          beakCavityRef.current.style.opacity = String(opacity);

          beakLowerRef.current.setAttribute(
            "d",
            `M ${RIG.beakLeft.x + 0.5} ${RIG.beakLeft.y + 0.45 + drop * 0.35} Q ${RIG.beakMid.x - 0.1} ${RIG.beakMid.y + 1.05 + drop} ${RIG.beakRight.x - 0.3} ${RIG.beakRight.y + 0.3 + drop * 0.5} Q ${RIG.beakMid.x - 0.4} ${RIG.beakMid.y + 2.0 + drop * 1.15} ${RIG.beakLeft.x + 0.5} ${RIG.beakLeft.y + 0.45 + drop * 0.35} Z`,
          );
          beakLowerRef.current.style.opacity = String(opacity);
        } else {
          beakCavityRef.current.style.opacity = "0";
          beakLowerRef.current.style.opacity = "0";
        }
      }

      // 2) Live 5-band LED voice equalizer along bottom edge of visor
      const showEq = mood === "talking" || mood === "listening";
      for (let i = 0; i < 5; i++) {
        const bar = eqBarRefs.current[i];
        if (!bar) continue;
        if (!showEq) {
          bar.style.opacity = "0";
          continue;
        }
        const rawBand = sample?.bands?.[i + 1] ?? smoothedLevel * (0.65 + 0.35 * Math.sin(elapsed * 11 + i * 1.3));
        smoothedBands[i] += (rawBand - smoothedBands[i]) * 0.34;
        const h = Math.max(0.7, Math.min(3.3, 0.7 + smoothedBands[i] * 3.1));
        bar.setAttribute("height", h.toFixed(2));
        bar.setAttribute("y", (33.5 - h).toFixed(2));
        bar.style.opacity = (0.45 + Math.min(0.55, smoothedBands[i] * 0.9)).toFixed(2);
      }

      // 3) Hover thruster pulse under claws
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * (mood === "talking" ? 9 : 4.2)) + smoothedLevel * 0.45;
      const rx = (2.3 * (0.9 + pulse * 0.18)).toFixed(2);
      const ry = (3.4 * (0.85 + pulse * 0.25)).toFixed(2);
      const op = Math.min(0.75, 0.32 + pulse * 0.26).toFixed(2);
      if (thrusterLRef.current) {
        thrusterLRef.current.setAttribute("rx", rx);
        thrusterLRef.current.setAttribute("ry", ry);
        thrusterLRef.current.style.opacity = op;
      }
      if (thrusterRRef.current) {
        thrusterRRef.current.setAttribute("rx", rx);
        thrusterRRef.current.setAttribute("ry", ry);
        thrusterRRef.current.style.opacity = op;
      }

      // 4) Subtle live speaking kinetic micro-lift
      if (speechPulseRef.current) {
        const lift = mood === "talking" ? -smoothedLevel * 2.5 : 0;
        const scale = mood === "talking" ? 1 + smoothedLevel * 0.03 : 1;
        speechPulseRef.current.style.transform = `translate3d(0, ${lift.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      }

      rafId = window.requestAnimationFrame(updateFrame);
    };

    rafId = window.requestAnimationFrame(updateFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [getAudioSample, audioLevel, mood, reduceMotion]);

  // 2.5D gaze & pointing tilt math
  const clampedLookX = Math.max(-1, Math.min(1, lookAt?.x ?? 0));
  const clampedLookY = Math.max(-1, Math.min(1, lookAt?.y ?? 0));

  const pointYaw = pointDirection === "left" ? -14 : pointDirection === "right" ? 14 : 0;
  const pointRoll = pointDirection === "left" ? -7 : pointDirection === "right" ? 7 : 0;
  const rotateY = reduceMotion ? 0 : clampedLookX * 13 + pointYaw;
  const rotateX = reduceMotion ? 0 : -clampedLookY * 9;
  const rotateZ = reduceMotion ? 0 : pointRoll + clampedLookX * 2.5;

  // Eye gaze offset inside the dark glass visor (subtle so eyes stay firmly inside glass)
  const eyeDx = reduceMotion
    ? 0
    : clampedLookX * 1.35 + (pointDirection === "left" ? -1.1 : pointDirection === "right" ? 1.1 : 0);
  const eyeDy = reduceMotion ? 0 : clampedLookY * 1.15;

  // Color theme per mood
  const isListening = mood === "listening";
  const isCelebrate = mood === "celebrate";
  const isThinking = mood === "thinking";
  const isPointing = mood === "pointing";
  const isTalking = mood === "talking";

  const eyePrimary = isListening ? "#FDE047" : "#34FF9A";
  const eyeCore = isListening ? "#FEF9C3" : "#D1FAE5";
  const auraColor = isListening
    ? "rgba(246, 198, 103, 0.38)"
    : isTalking || isCelebrate
      ? "rgba(34, 197, 94, 0.34)"
      : "rgba(15, 76, 58, 0.22)";

  // Static reduced-motion crisp cutout
  if (reduceMotion) {
    return (
      <div
        style={{ width: size, height: size }}
        className={cn("relative inline-flex items-center justify-center select-none", className)}
        aria-hidden="true"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/saqr-cutout.png"
          alt="صقر المساعد الذكي"
          draggable={false}
          className="w-full h-full object-contain drop-shadow-[0_8px_14px_rgba(15,76,58,0.28)]"
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        perspective: "680px",
      }}
      className={cn("relative inline-flex items-center justify-center select-none overflow-visible", className)}
      aria-hidden="true"
    >
      {/* Ambient emerald/gold aura synced with mood */}
      <div
        className="pointer-events-none absolute inset-[14%] rounded-full blur-xl transition-all duration-300"
        style={{
          background: `radial-gradient(circle, ${auraColor} 0%, transparent 72%)`,
        }}
      />

      {/* Soft dynamic hover shadow beneath Saqr */}
      <motion.div
        animate={{
          scaleX: isCelebrate ? [0.75, 0.58, 0.75] : [0.78, 0.66, 0.78],
          opacity: [0.32, 0.18, 0.32],
        }}
        transition={{
          duration: isCelebrate ? 0.9 : isTalking ? 1.5 : 2.8,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="pointer-events-none absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-[54%] h-[10%] rounded-full bg-[#052E1C]/45 blur-[4px]"
      />

      {/* Buoyant hover float + subtle breathing squash-and-stretch */}
      <motion.div
        animate={
          isCelebrate
            ? {
                y: [0, -7, 0],
                scaleX: [1, 1.03, 1],
                scaleY: [1, 1.04, 1],
              }
            : isTalking
              ? {
                  y: [0, -4.5, 0],
                  scaleX: [1, 1.018, 1],
                  scaleY: [1, 1.022, 1],
                }
              : {
                  y: [0, -4, 0],
                  scaleX: [1, 1.012, 1],
                  scaleY: [1, 0.992, 1],
                }
        }
        transition={{
          duration: isCelebrate ? 0.9 : isTalking ? 1.5 : 2.8,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative w-full h-full"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* 2.5D Cursor / Target Tilt Layer */}
        <motion.div
          animate={{
            rotateY,
            rotateX,
            rotateZ,
          }}
          transition={{
            type: "spring",
            stiffness: 185,
            damping: 20,
            mass: 0.7,
          }}
          className="relative w-full h-full will-change-transform"
          style={{ transformStyle: "preserve-3d" }}
        >
          {/* Real-time speech kinetic pulse container */}
          <div ref={speechPulseRef} className="relative w-full h-full will-change-transform">
            {/* Base Pixar Cyber-Falcon transparent artwork (clean dark glass visor) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/saqr-cutout-visor-clean.png"
              alt="صقر المساعد الذكي"
              draggable={false}
              className="w-full h-full object-contain pointer-events-none drop-shadow-[0_10px_16px_rgba(5,46,28,0.28)]"
            />

            {/* 60fps Interactive Facial & Thruster Rig SVG Overlay (exact 0..100 coordinates) */}
            <svg
              viewBox="0 0 100 100"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            >
              <defs>
                {/* Emerald / Gold LED Eye Glow Filter */}
                <filter id={`saqr-glow-${uid}`} x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="1.45" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                {/* Hover Thruster Soft Gradient */}
                <radialGradient id={`saqr-jet-${uid}`} cx="50%" cy="25%" r="70%">
                  <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.95" />
                  <stop offset="45%" stopColor="#22C55E" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                </radialGradient>

                {/* Golden Lower Beak Shading */}
                <linearGradient id={`saqr-beak-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F5C754" />
                  <stop offset="55%" stopColor="#D99B26" />
                  <stop offset="100%" stopColor="#9A6712" />
                </linearGradient>

                {/* Clip path tightly matching Saqr's curved dark glass visor */}
                <clipPath id={`saqr-visor-${uid}`}>
                  <path d="M 60.5 23.0 Q 72.5 19.8 84.5 23.8 Q 86.2 30.2 83.6 34.4 Q 79.8 33.4 77.6 31.2 Q 73.2 31.0 70.6 34.0 Q 62.6 34.2 60.2 28.8 Z" />
                </clipPath>
              </defs>

              {/* 1) Emerald Hover Thruster Jets beneath golden claws */}
              <ellipse
                ref={thrusterLRef}
                cx={RIG.clawL.x}
                cy={RIG.clawL.y + 2.4}
                rx="2.3"
                ry="3.4"
                fill={`url(#saqr-jet-${uid})`}
                style={{ opacity: 0.45 }}
              />
              <ellipse
                ref={thrusterRRef}
                cx={RIG.clawR.x}
                cy={RIG.clawR.y + 2.3}
                rx="2.3"
                ry="3.4"
                fill={`url(#saqr-jet-${uid})`}
                style={{ opacity: 0.45 }}
              />

              {/* 2) Animated LED Eyes & Voice Equalizer clipped inside Visor Glass */}
              <g clipPath={`url(#saqr-visor-${uid})`} filter={`url(#saqr-glow-${uid})`}>
                {/* Eyes group with smooth gaze tracking */}
                <g transform={`translate(${eyeDx.toFixed(2)}, ${eyeDy.toFixed(2)})`}>
                  {isThinking ? (
                    /* Thinking: animated scanning emerald dots across visor */
                    <>
                      {[0, 1, 2].map((idx) => (
                        <circle
                          key={idx}
                          cx={66.5 + idx * 5.8}
                          cy={28.5}
                          r={1.65}
                          fill={eyePrimary}
                        >
                          <animate
                            attributeName="opacity"
                            values="0.25;1;0.25"
                            dur="0.95s"
                            begin={`${idx * 0.22}s`}
                            repeatCount="indefinite"
                          />
                          <animate
                            attributeName="r"
                            values="1.2;2.0;1.2"
                            dur="0.95s"
                            begin={`${idx * 0.22}s`}
                            repeatCount="indefinite"
                          />
                        </circle>
                      ))}
                    </>
                  ) : isBlinking && !isCelebrate && !isListening ? (
                    /* Natural Eyelid Blink: crisp thin glowing horizontal blink slits */
                    <>
                      <line
                        x1={RIG.leftEye.x - 3.6}
                        y1={RIG.leftEye.y + 0.8}
                        x2={RIG.leftEye.x + 3.6}
                        y2={RIG.leftEye.y + 0.8}
                        stroke={eyePrimary}
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1={RIG.rightEye.x - 2.1}
                        y1={RIG.rightEye.y + 0.8}
                        x2={RIG.rightEye.x + 2.1}
                        y2={RIG.rightEye.y + 0.8}
                        stroke={eyePrimary}
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </>
                  ) : isPointing || isListening ? (
                    /* Focused / Listening: bright expressive rounded glowing Pixar eyes */
                    <>
                      <ellipse
                        cx={RIG.leftEye.x}
                        cy={RIG.leftEye.y}
                        rx={3.2}
                        ry={3.8}
                        fill={eyePrimary}
                      />
                      <ellipse
                        cx={RIG.leftEye.x - 0.8}
                        cy={RIG.leftEye.y - 1.2}
                        rx={1.0}
                        ry={1.3}
                        fill={eyeCore}
                        opacity="0.88"
                      />
                      <ellipse
                        cx={RIG.rightEye.x}
                        cy={RIG.rightEye.y}
                        rx={1.9}
                        ry={3.4}
                        fill={eyePrimary}
                      />
                      <ellipse
                        cx={RIG.rightEye.x - 0.4}
                        cy={RIG.rightEye.y - 1.1}
                        rx={0.65}
                        ry={1.1}
                        fill={eyeCore}
                        opacity="0.88"
                      />
                    </>
                  ) : (
                    /* Iconic Happy Pixar Cyber-Falcon Curved Glowing Arcs (^ ^) for idle, talking & celebrate */
                    <>
                      {/* Left happy arc */}
                      <path
                        d={`M ${RIG.leftEye.x - 3.6} ${RIG.leftEye.y + 1.5} Q ${RIG.leftEye.x} ${RIG.leftEye.y - (isCelebrate ? 3.8 : 2.9)} ${RIG.leftEye.x + 3.6} ${RIG.leftEye.y + 1.5}`}
                        fill="none"
                        stroke={eyePrimary}
                        strokeWidth={isCelebrate ? "2.45" : "2.15"}
                        strokeLinecap="round"
                      />
                      <path
                        d={`M ${RIG.leftEye.x - 2.6} ${RIG.leftEye.y + 0.9} Q ${RIG.leftEye.x} ${RIG.leftEye.y - (isCelebrate ? 3.1 : 2.3)} ${RIG.leftEye.x + 2.6} ${RIG.leftEye.y + 0.9}`}
                        fill="none"
                        stroke={eyeCore}
                        strokeWidth="0.75"
                        strokeLinecap="round"
                        opacity="0.85"
                      />

                      {/* Right happy arc (foreshortened in 3/4 view to match Pixar visor perspective) */}
                      <path
                        d={`M ${RIG.rightEye.x - 2.0} ${RIG.rightEye.y + 1.5} Q ${RIG.rightEye.x + 0.2} ${RIG.rightEye.y - (isCelebrate ? 3.5 : 2.7)} ${RIG.rightEye.x + 2.1} ${RIG.rightEye.y + 1.4}`}
                        fill="none"
                        stroke={eyePrimary}
                        strokeWidth={isCelebrate ? "2.35" : "2.05"}
                        strokeLinecap="round"
                      />
                      <path
                        d={`M ${RIG.rightEye.x - 1.4} ${RIG.rightEye.y + 0.9} Q ${RIG.rightEye.x + 0.2} ${RIG.rightEye.y - (isCelebrate ? 2.8 : 2.1)} ${RIG.rightEye.x + 1.5} ${RIG.rightEye.y + 0.8}`}
                        fill="none"
                        stroke={eyeCore}
                        strokeWidth="0.7"
                        strokeLinecap="round"
                        opacity="0.85"
                      />
                    </>
                  )}
                </g>

                {/* Live 5-band LED Voice Equalizer along lower visor edge when talking/listening */}
                <g>
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <rect
                      key={idx}
                      ref={(el) => {
                        eqBarRefs.current[idx] = el;
                      }}
                      x={63.2 + idx * 2.15}
                      y={32.4}
                      width="1.25"
                      height="1.1"
                      rx="0.6"
                      fill={isListening ? "#FDE047" : "#34FF9A"}
                      style={{ opacity: 0 }}
                    />
                  ))}
                </g>
              </g>

              {/* 3) Audio-Synced Hinged Golden Lower Beak Lip-Sync */}
              <path
                ref={beakCavityRef}
                d={`M ${RIG.beakLeft.x} ${RIG.beakLeft.y} Z`}
                fill="#271408"
                style={{ opacity: 0 }}
              />
              <path
                ref={beakLowerRef}
                d={`M ${RIG.beakLeft.x} ${RIG.beakLeft.y} Z`}
                fill={`url(#saqr-beak-${uid})`}
                stroke="#6F4509"
                strokeWidth="0.35"
                style={{ opacity: 0 }}
              />

              {/* 4) Subtle Golden Sparkle on Celebrate / Hover */}
              {isCelebrate && (
                <g fill="#F6C667" filter={`url(#saqr-glow-${uid})`}>
                  <path d="M 88 15 L 89 17.5 L 91.5 18.5 L 89 19.5 L 88 22 L 87 19.5 L 84.5 18.5 L 87 17.5 Z">
                    <animate attributeName="opacity" values="0.3;1;0.3" dur="1.1s" repeatCount="indefinite" />
                  </path>
                  <path d="M 50 13 L 50.8 15 L 52.8 15.8 L 50.8 16.6 L 50 18.6 L 49.2 16.6 L 47.2 15.8 L 49.2 15 Z">
                    <animate attributeName="opacity" values="1;0.25;1" dur="1.3s" repeatCount="indefinite" />
                  </path>
                </g>
              )}
            </svg>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
