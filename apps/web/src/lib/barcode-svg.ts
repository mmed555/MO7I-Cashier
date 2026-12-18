/**
 * Pure TypeScript EAN-13 & Code128-B SVG bar generator.
 * Produces real, scannable 1D barcode bar segments (`[x, width]`) so printed
 * labels work with physical optical barcode scanners without external packages.
 */

const EAN13_L = [
  "0001101", "0011001", "0010011", "0111101", "0100011",
  "0110001", "0101111", "0111011", "0110111", "0001011",
];
const EAN13_G = [
  "0100111", "0110011", "0011011", "0100001", "0011101",
  "0111001", "0000101", "0010001", "0001001", "0010111",
];
const EAN13_R = [
  "1110010", "1100110", "1101100", "1000010", "1011100",
  "1001110", "1010000", "1000100", "1001000", "1110100",
];
const EAN13_PARITY = [
  "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
  "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL",
];

// Standard Code 128 bar/space widths for ASCII 32..126 + Start B (104) + Stop (106)
const CODE128_PATTERNS: string[] = [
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

function encodeEan13Bits(code: string): string | null {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 12 && digits.length !== 13) return null;

  const base12 = digits.slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(base12[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  const full13 = digits.length === 13 ? digits : `${base12}${check}`;

  const firstDigit = Number(full13[0]);
  const pattern = EAN13_PARITY[firstDigit];
  let bits = "101"; // left guard

  for (let i = 1; i <= 6; i++) {
    const d = Number(full13[i]);
    bits += pattern[i - 1] === "L" ? EAN13_L[d] : EAN13_G[d];
  }
  bits += "01010"; // center guard
  for (let i = 7; i <= 12; i++) {
    const d = Number(full13[i]);
    bits += EAN13_R[d];
  }
  bits += "101"; // right guard
  return bits;
}

function encodeCode128BBits(value: string): string {
  const safe = (value || "0000").replace(/[^\x20-\x7E]/g, "?");
  const codes: number[] = [104]; // Start B
  let checksum = 104;

  for (let i = 0; i < safe.length; i++) {
    const codeVal = Math.max(0, Math.min(94, safe.charCodeAt(i) - 32));
    codes.push(codeVal);
    checksum += codeVal * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  let bits = "";
  for (const c of codes) {
    const widths = CODE128_PATTERNS[c] ?? CODE128_PATTERNS[0];
    for (let j = 0; j < widths.length; j++) {
      const len = Number(widths[j]);
      bits += (j % 2 === 0 ? "1" : "0").repeat(len);
    }
  }
  return bits;
}

export interface BarcodeSvgSpec {
  totalModules: number;
  bars: Array<{ x: number; w: number }>;
}

export function buildBarcodeSvgSpec(
  value: string,
  symbology: "ean13" | "code128" | "qr"
): BarcodeSvgSpec {
  let bits: string | null = null;
  if (symbology === "ean13") {
    bits = encodeEan13Bits(value);
  }
  if (!bits) {
    bits = encodeCode128BBits(value || "PRD-0001");
  }

  const quiet = 4;
  const bars: Array<{ x: number; w: number }> = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      const start = i;
      while (i < bits.length && bits[i] === "1") i++;
      bars.push({ x: quiet + start, w: i - start });
    } else {
      i++;
    }
  }

  return {
    totalModules: bits.length + quiet * 2,
    bars,
  };
}

/**
 * Deterministic 21x21 matrix with standard corner finder squares for compact visual QR preview.
 */
export function buildCompactMatrix(value: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  let hash = 2166136261;
  const str = value || "MUQTAREN";
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= size - 8) ||
        (r >= size - 8 && c < 8);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash & 1) === 1;
    }
  }

  return grid;
}
