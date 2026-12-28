"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* 1. Aceternity UI / Origin UI: Top Scroll Progress Bar                      */
/* -------------------------------------------------------------------------- */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-l from-[#22C55E] via-[#86EFAC] to-[#22C55E] origin-right z-[60] pointer-events-none shadow-[0_0_12px_rgba(16,185,129,0.75)]"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Magic UI: Border Beam (Conic rotating perimeter light)                  */
/* -------------------------------------------------------------------------- */
export function BorderBeam({
  className,
  color = "rgba(16, 185, 129, 0.85)",
  secondaryColor = "rgba(52, 211, 153, 0.15)",
  durationSec = 6,
  borderWidth = 1.5,
}: {
  className?: string;
  color?: string;
  secondaryColor?: string;
  durationSec?: number;
  borderWidth?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden",
        className
      )}
      style={{
        padding: `${borderWidth}px`,
        WebkitMask:
          "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }}
    >
      <div
        className="absolute inset-[-120%] animate-border-spin"
        style={{
          animationDuration: `${durationSec}s`,
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 250deg, ${secondaryColor} 290deg, ${color} 330deg, transparent 360deg)`,
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Magic UI + Uiverse.io: Shimmer Specular Sweep Button                    */
/* -------------------------------------------------------------------------- */
interface ShimmerButtonProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: "light" | "dark" | "emerald";
  children: React.ReactNode;
}

export function ShimmerButton({
  variant = "light",
  className,
  children,
  ...props
}: ShimmerButtonProps) {
  const variantStyles = {
    light:
      "bg-white hover:bg-[#ECFDF5] text-zinc-950 shadow-[0_0_32px_rgba(16,185,129,0.32)]",
    dark:
      "bg-slate-950 hover:bg-slate-900 text-white shadow-[0_12px_30px_rgba(15,23,42,0.22)] border border-[#22C55E]/25",
    emerald:
      "bg-gradient-to-l from-[#166534] to-[#16A34A] hover:from-[#22C55E] hover:to-[#22C55E] text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.4)]",
  };

  return (
    <motion.a
      whileHover={{ y: -2, scale: 1.015 }}
      whileTap={{ scale: 0.975 }}
      transition={{ type: "spring", stiffness: 420, damping: 26 }}
      className={cn(
        "group relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-xl font-extrabold transition-colors",
        variantStyles[variant],
        className
      )}
      {...(props as React.ComponentProps<typeof motion.a>)}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-sweep"
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </motion.a>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Magic UI: Animated Shiny Pill Badge                                     */
/* -------------------------------------------------------------------------- */
export function AnimatedShinyBadge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className={cn(
        "relative inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#22C55E]/10 border border-[#4ADE80]/30 text-xs font-bold overflow-hidden backdrop-blur-md",
        className
      )}
    >
      <UiverseLiveDot />
      <span className="bg-gradient-to-r from-[#86EFAC] via-white to-[#86EFAC] bg-clip-text text-transparent animate-shiny-text">
        {children}
      </span>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Uiverse.io: Sonar Live Pulse Dot                                        */
/* -------------------------------------------------------------------------- */
export function UiverseLiveDot({
  colorClass = "bg-[#4ADE80]",
}: {
  colorClass?: string;
}) {
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0">
      <span
        className={cn(
          "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
          colorClass
        )}
      />
      <span
        className={cn(
          "relative inline-flex rounded-full h-2.5 w-2.5",
          colorClass
        )}
      />
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Magic UI: Number Ticker (Zero-rerender DOM update via Framer animate)   */
/* -------------------------------------------------------------------------- */
export function NumberTicker({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });

  useEffect(() => {
    if (!inView || !ref.current) return;
    const node = ref.current;
    const startValue = value > 10 ? value * 0.85 : value;
    const controls = animate(startValue, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate(latest) {
        const formatted =
          decimals > 0
            ? latest.toFixed(decimals)
            : Math.round(latest).toLocaleString("en-US");
        node.textContent = `${prefix}${formatted}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, value, decimals, prefix, suffix]);

  const initialFormatted =
    decimals > 0
      ? value.toFixed(decimals)
      : Math.round(value).toLocaleString("en-US");

  return (
    <span ref={ref} dir="ltr" className={cn("tabular-nums", className)}>
      {prefix}
      {initialFormatted}
      {suffix}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Aceternity UI: Flip Words (Dynamic Rotating Hero Word)                  */
/* -------------------------------------------------------------------------- */
export function FlipWords({
  words,
  intervalMs = 2600,
  className,
}: {
  words: string[];
  intervalMs?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => clearInterval(id);
  }, [words.length, intervalMs]);

  return (
    <span className={cn("inline-grid relative overflow-hidden align-bottom", className)}>
      <AnimatePresence mode="wait">
        <motion.span
          key={words[index]}
          initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -18, filter: "blur(6px)" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block text-[#22C55E]"
        >
          {words[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Aceternity UI: 3D Tilt & Floating Card Container                        */
/* -------------------------------------------------------------------------- */
export function TiltCard3D({
  children,
  className,
  float = true,
}: {
  children: React.ReactNode;
  className?: string;
  float?: boolean;
}) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [7, -7]), {
    stiffness: 240,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-7, 7]), {
    stiffness: 240,
    damping: 22,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div style={{ perspective: "1200px" }} className={className}>
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        animate={float ? { y: [0, -7, 0] } : undefined}
        transition={
          float
            ? { duration: 5.5, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
        className="w-full h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. 21st.dev: Mouse-Tracking Spotlight Card                                 */
/* -------------------------------------------------------------------------- */
export function SpotlightCard({
  children,
  className,
  spotlightColor = "rgba(16, 185, 129, 0.14)",
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}) {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const background = useMotionTemplate`radial-gradient(380px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 80%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-300);
    mouseY.set(-300);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 320, damping: 25 }}
      className={cn("group relative overflow-hidden", className)}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background }}
      />
      <div className="relative z-10 h-full flex flex-col justify-between">
        {children}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. Aceternity UI: Animated SVG Background Beams                           */
/* -------------------------------------------------------------------------- */
const BEAM_PATHS = [
  "M -100 80 C 180 140, 420 20, 740 160 C 980 260, 1180 120, 1480 40",
  "M -80 260 C 220 190, 480 340, 780 220 C 1020 120, 1260 280, 1500 190",
  "M -120 420 C 200 350, 500 470, 820 340 C 1080 230, 1290 400, 1520 310",
  "M 180 -40 C 320 160, 260 360, 440 580",
  "M 960 -40 C 840 180, 1020 380, 880 600",
];

export function BackgroundBeams({ className }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 1400 560"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 w-full h-full opacity-55",
        className
      )}
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
          <stop offset="45%" stopColor="#10b981" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#34d399" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
      </defs>

      {BEAM_PATHS.map((d, idx) => (
        <g key={idx}>
          <path d={d} stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1.2" />
          <motion.path
            d={d}
            stroke={`url(#${gradientId})`}
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ pathLength: 0.18, pathOffset: 0 }}
            animate={{ pathOffset: [0, 1] }}
            transition={{
              duration: 5.5 + idx * 1.1,
              repeat: Infinity,
              ease: "linear",
              delay: idx * 0.6,
            }}
          />
        </g>
      ))}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. Magic UI: Deterministic Floating Ambient Particles                     */
/* -------------------------------------------------------------------------- */
const PARTICLES = [
  { x: "8%", y: "18%", size: 3, dur: 6.5, delay: 0 },
  { x: "19%", y: "72%", size: 2, dur: 8.2, delay: 1.1 },
  { x: "27%", y: "34%", size: 4, dur: 7.4, delay: 0.5 },
  { x: "41%", y: "14%", size: 2.5, dur: 9.0, delay: 2.0 },
  { x: "53%", y: "64%", size: 3, dur: 6.8, delay: 0.8 },
  { x: "66%", y: "26%", size: 3.5, dur: 7.9, delay: 1.6 },
  { x: "78%", y: "78%", size: 2, dur: 8.5, delay: 0.3 },
  { x: "88%", y: "42%", size: 3, dur: 7.2, delay: 1.4 },
  { x: "92%", y: "16%", size: 2.5, dur: 6.4, delay: 2.4 },
  { x: "34%", y: "84%", size: 3, dur: 7.6, delay: 1.9 },
];

export function FloatingParticles({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {PARTICLES.map((p, idx) => (
        <motion.span
          key={idx}
          style={{
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
          }}
          animate={{
            y: [0, -24, 0],
            opacity: [0.15, 0.75, 0.15],
            scale: [1, 1.35, 1],
          }}
          transition={{
            duration: p.dur,
            repeat: Infinity,
            ease: "easeInOut",
            delay: p.delay,
          }}
          className="absolute rounded-full bg-[#4ADE80] shadow-[0_0_8px_rgba(52,211,153,0.8)]"
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. Scroll-Reveal Wrapper & Stagger Primitives                             */
/* -------------------------------------------------------------------------- */
export function MotionReveal({
  children,
  delay = 0,
  y = 24,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.08,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 22 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
