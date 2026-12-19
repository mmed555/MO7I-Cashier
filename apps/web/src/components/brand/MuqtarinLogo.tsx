import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Official MUQTAREN lockup / symbol only.
 * Never redraw the mark — assets come from /public/brand/.
 */
export type MuqtarinLogoProps = {
  /** Symbol box size, or height hint for the horizontal lockup */
  size?: number;
  className?: string;
  showWordmark?: boolean;
  /**
   * dark  = lockup for light / canvas backgrounds (official horizontal PNG)
   * light = reversed mark for pine / obsidian backgrounds (official white symbol)
   */
  wordmarkVariant?: "light" | "dark";
  layout?: "horizontal" | "stacked";
  /** Optional product line under / beside the house mark (e.g. MUQTAREN Cashier) */
  productName?: string | null;
};

const HORIZONTAL_SRC = "/brand/logo-horizontal.png";
const SYMBOL_SRC = "/brand/muqtaren-symbol.svg";
const SYMBOL_WHITE_SRC = "/brand/muqtaren-symbol-white.svg";

export function MuqtarinMark({
  size = 40,
  className,
  variant = "color",
}: {
  size?: number;
  className?: string;
  variant?: "color" | "white";
}) {
  const src = variant === "white" ? SYMBOL_WHITE_SRC : SYMBOL_SRC;
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
      style={{ width: size, height: "auto" }}
      aria-hidden
      priority={size >= 40}
    />
  );
}

export function MuqtarinLogo({
  size = 40,
  className,
  showWordmark = true,
  wordmarkVariant = "dark",
  layout = "horizontal",
  productName = "MUQTAREN Cashier",
}: MuqtarinLogoProps) {
  const onDark = wordmarkVariant === "light";

  if (!showWordmark) {
    return (
      <MuqtarinMark
        size={size}
        variant={onDark ? "white" : "color"}
        className={className}
      />
    );
  }

  // Official horizontal lockup on light surfaces
  if (!onDark && layout === "horizontal") {
    const height = Math.max(size, 28);
    const width = Math.round(height * (694 / 218));
    return (
      <div className={cn("inline-flex flex-col items-start gap-1", className)}>
        <Image
          src={HORIZONTAL_SRC}
          alt="MUQTAREN"
          width={width}
          height={height}
          className="h-auto w-auto max-w-full object-contain object-right"
          style={{ height, width: "auto" }}
          priority
        />
        {productName ? (
          <span className="text-[11px] font-semibold tracking-wide text-[var(--mq-pine,#0F4C3A)]/80">
            {productName}
          </span>
        ) : null}
      </div>
    );
  }

  // Stacked / dark surfaces: official symbol + typeset house name (no redraw of the mark)
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5",
        layout === "stacked" && "flex-col gap-2 text-center",
        className
      )}
    >
      <MuqtarinMark size={size} variant={onDark ? "white" : "color"} />
      <div
        className={cn(
          "leading-tight",
          layout === "stacked" ? "text-center" : "text-start"
        )}
      >
        <p
          className={cn(
            "text-sm sm:text-base font-extrabold tracking-tight",
            onDark ? "text-white" : "text-[var(--mq-pine,#0F4C3A)]"
          )}
        >
          مُقْتَرِن
        </p>
        <p
          className={cn(
            "text-xs sm:text-sm font-bold tracking-[0.08em] uppercase",
            onDark ? "text-white/90" : "text-[var(--mq-pine,#0F4C3A)]"
          )}
        >
          MUQTAREN
        </p>
        {productName ? (
          <p
            className={cn(
              "mt-0.5 text-[11px] font-semibold",
              onDark ? "text-[var(--mq-emerald,#22C55E)]" : "text-[var(--mq-text-muted,#4B5563)]"
            )}
          >
            {productName}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Preferred alias — correct Latin spelling */
export const MuqtarenLogo = MuqtarinLogo;
export const MuqtarenMark = MuqtarinMark;
