"use client";

import { useMemo } from "react";

/**
 * Standard Code-128 bar/space width patterns (indices 0..106).
 * Each symbol 0..105 has 6 elements summing to 11 modules; STOP (106) has 7 elements summing to 13.
 */
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_CODE_B = 104;
const STOP_CODE = 106;
const QUIET_ZONE = 10;

function sanitizeCode128B(raw: string): string {
  const cleaned = raw
    .trim()
    .split("")
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join("");
  return cleaned.length > 0 ? cleaned : "000000";
}

function encodeCode128B(value: string): { bars: Array<{ x: number; width: number }>; totalWidth: number; text: string } {
  const text = sanitizeCode128B(value);
  const codes: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const bars: Array<{ x: number; width: number }> = [];
  let cursor = QUIET_ZONE;

  for (const symbol of codes) {
    const pattern = CODE128_PATTERNS[symbol];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, width });
      }
      cursor += width;
    }
  }

  return {
    bars,
    totalWidth: cursor + QUIET_ZONE,
    text,
  };
}

export type BarcodeSvgProps = {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
};

/**
 * Zero-dependency, print-crisp SVG Code-128B barcode renderer.
 */
export function BarcodeSvg({
  value,
  height = 46,
  showText = true,
  className = "",
}: BarcodeSvgProps) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  const textHeight = showText ? 16 : 0;
  const viewHeight = height + textHeight;

  return (
    <div className={`inline-flex flex-col items-center ${className}`} dir="ltr">
      <svg
        role="img"
        aria-label={`Barcode ${encoded.text}`}
        viewBox={`0 0 ${encoded.totalWidth} ${viewHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full max-w-full bg-white"
        style={{ height: viewHeight }}
      >
        <rect x={0} y={0} width={encoded.totalWidth} height={viewHeight} fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={0}
            width={bar.width}
            height={height}
            fill="#000000"
          />
        ))}
        {showText && (
          <text
            x={encoded.totalWidth / 2}
            y={height + 12}
            textAnchor="middle"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
            fontSize={11}
            fontWeight={600}
            fill="#0F172A"
            letterSpacing="0.06em"
          >
            {encoded.text}
          </text>
        )}
      </svg>
    </div>
  );
}
