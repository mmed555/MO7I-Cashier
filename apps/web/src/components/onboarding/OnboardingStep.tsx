"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

interface OnboardingStepProps {
  stepKey: string | number;
  title?: string;
  description?: string;
  children: React.ReactNode;
}

export function OnboardingStep({
  stepKey,
  title,
  description,
  children,
}: OnboardingStepProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      key={stepKey}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
      transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4"
    >
      {(title || description) && (
        <div className="space-y-1">
          {title && (
            <h2 className="text-base font-black text-[#1F2937]">{title}</h2>
          )}
          {description && (
            <p className="text-xs text-[#334155] leading-relaxed">{description}</p>
          )}
        </div>
      )}
      {children}
    </motion.div>
  );
}
