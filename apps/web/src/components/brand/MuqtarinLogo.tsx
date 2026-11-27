import { cn } from "@/lib/utils";

const PINE = "#0F4C3A";
const EMERALD = "#22C55E";

export type MuqtarinLogoProps = {
  /** Icon box size in pixels */
  size?: number;
  className?: string;
  showWordmark?: boolean;
  /** light = wordmark for dark backgrounds; dark = wordmark for light backgrounds */
  wordmarkVariant?: "light" | "dark";
  layout?: "horizontal" | "stacked";
};

function MuqtarinMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <rect width="48" height="48" rx="12" fill={PINE} />
      {/* Interlocking ribbon loops — Pine base stroke, Emerald accent loop */}
      <path
        d="M14 24C14 17.4 19.4 12 26 12c4.2 0 7.9 2.1 10.1 5.3"
        stroke={EMERALD}
        strokeWidth="3.25"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M34 24c0 6.6-5.4 12-12 12-4.2 0-7.9-2.1-10.1-5.3"
        stroke="#86EFAC"
        strokeWidth="3.25"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M26 12c6.6 0 12 5.4 12 12 0 3.2-1.3 6.1-3.3 8.2M22 36C15.4 36 10 30.6 10 24c0-3.2 1.3-6.1 3.3-8.2"
        stroke={EMERALD}
        strokeWidth="3.25"
        strokeLinecap="round"
        fill="none"
      />
      <ellipse
        cx="26"
        cy="21"
        rx="5.5"
        ry="4"
        stroke="#DCFCE7"
        strokeWidth="2.5"
        fill="none"
        transform="rotate(-28 26 21)"
      />
      <ellipse
        cx="22"
        cy="27"
        rx="5.5"
        ry="4"
        stroke={EMERALD}
        strokeWidth="2.5"
        fill="none"
        transform="rotate(32 22 27)"
      />
    </svg>
  );
}

export function MuqtarinLogo({
  size = 40,
  className,
  showWordmark = true,
  wordmarkVariant = "dark",
  layout = "horizontal",
}: MuqtarinLogoProps) {
  const enColor = wordmarkVariant === "light" ? "text-white" : "text-[#1F2937]";
  const arColor = wordmarkVariant === "light" ? "text-emerald-200" : "text-[#16A34A]";
  const accentColor = wordmarkVariant === "light" ? "text-[#22C55E]" : "text-emerald-600";

  return (
    <div
      className={cn(
        "flex items-center gap-2.5",
        layout === "stacked" && "flex-col items-center text-center gap-1.5",
        className
      )}
    >
      <MuqtarinMark size={size} />
      {showWordmark && (
        <div className={cn("leading-tight", layout === "stacked" ? "text-center" : "text-right")}>
          <div
            className={cn(
              "font-extrabold tracking-tight text-sm sm:text-base",
              enColor,
              "font-[family-name:var(--font-inter)]"
            )}
          >
            MUQTARIN<span className={accentColor}>-Cashier</span>
          </div>
          <div className={cn("text-[10px] sm:text-[11px] font-bold mt-0.5", arColor)}>مقترن كاشير</div>
        </div>
      )}
    </div>
  );
}

export { MuqtarinMark };