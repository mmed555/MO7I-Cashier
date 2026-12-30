"use client";

import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function BackButton({
  fallbackHref = "/",
  label = "رجوع للصفحة السابقة",
  className,
}: {
  fallbackHref?: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          router.back();
        } else {
          router.push(fallbackHref);
        }
      }}
      className={cn(
        "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg border border-gray-200 dark:border-white/15 bg-white dark:bg-[#133327] text-gray-700 dark:text-gray-100 text-sm font-bold hover:bg-gray-50 dark:hover:bg-[#164233] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#081b14]",
        className
      )}
    >
      <ArrowRight size={16} />
      <span>{label}</span>
    </button>
  );
}
