"use client";

import React from "react";
import { CheckCircle2, Coins, Package, Store, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";

export const ONBOARDING_SETUP_STEPS = [
  { id: 1, title: "هوية المتجر", icon: Store },
  { id: 2, title: "العملة والضريبة", icon: Coins },
  { id: 3, title: "المخزن الرئيسي", icon: Warehouse },
  { id: 4, title: "أول صنف", icon: Package },
] as const;

interface OnboardingProgressProps {
  currentStep: number; // 0 = welcome, 1..4 = setup, 5 = complete
  completionPercent: number;
  onSelectStep?: (stepId: number) => void;
}

export function OnboardingProgress({
  currentStep,
  completionPercent,
  onSelectStep,
}: OnboardingProgressProps) {
  const clampedPercent = Math.max(0, Math.min(100, completionPercent));

  return (
    <div className="mb-5 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-extrabold text-[#0F4C3A] dark:text-emerald-300">
          {currentStep === 0
            ? "الترحيب وبداية الإعداد"
            : currentStep >= 5
              ? "اكتمل إعداد المتجر"
              : `الخطوة ${currentStep} من ${ONBOARDING_SETUP_STEPS.length}`}
        </span>
        <span className="font-black text-[#16A34A] dark:text-emerald-400">
          {clampedPercent}% مكتمل
        </span>
      </div>

      <div
        className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={clampedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="نسبة إكمال الإعداد"
      >
        <div
          className="h-full rounded-full bg-gradient-to-l from-[#22C55E] to-[#0F4C3A] transition-all duration-300"
          style={{ width: `${clampedPercent}%` }}
        />
      </div>

      {currentStep >= 1 && currentStep <= 4 && (
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="خطوات إعداد المتجر">
          {ONBOARDING_SETUP_STEPS.map((s) => {
            const Icon = s.icon;
            const active = currentStep === s.id;
            const done = currentStep > s.id;
            const canClick = done && Boolean(onSelectStep);

            return (
              <li key={s.id} className="min-w-0">
                <button
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && onSelectStep?.(s.id)}
                  className={cn(
                    "w-full min-h-11 flex sm:flex-col items-center justify-center gap-1.5 rounded-xl border px-2 sm:px-1 py-2 sm:py-2.5 text-center transition-all",
                    active &&
                      "border-[#0F4C3A] bg-[#0F4C3A] text-white shadow-sm",
                    done &&
                      !active &&
                      "border-[#BBF7D0] bg-[#ECFDF5] text-[#0A3A2C] hover:border-[#22C55E] cursor-pointer",
                    !active &&
                      !done &&
                      "border-slate-200 bg-slate-50 text-slate-400 cursor-default",
                  )}
                >
                  {done ? <CheckCircle2 className="size-4 shrink-0 text-[#16A34A]" /> : <Icon className="size-4 shrink-0" />}
                  <span className="text-[11px] sm:text-[10px] font-bold truncate">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
