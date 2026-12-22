"use client";

import { useEffect, useState } from "react";

interface DecimalInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  id?: string;
}

const ARABIC_DIGITS: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

export function normalizeDecimalRaw(input: string): string {
  let out = "";
  let seenDot = false;
  for (const ch of input) {
    if (ARABIC_DIGITS[ch] !== undefined) {
      out += ARABIC_DIGITS[ch];
    } else if (ch === "." || ch === "," || ch === "٫" || ch === "،") {
      if (!seenDot) {
        out += ".";
        seenDot = true;
      }
    } else if (ch >= "0" && ch <= "9") {
      out += ch;
    }
  }
  return out;
}

function formatNumericValue(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "";
  return String(value);
}

/**
 * String-backed decimal input that preserves trailing decimal points/zeros while typing,
 * accepts Arabic-Indic digits and comma/dot decimal separators, and avoids leading-zero trapping.
 */
export default function DecimalInput({
  value,
  onChange,
  min = 0,
  placeholder = "0",
  className = "",
  disabled = false,
  id,
  "aria-label": ariaLabel,
}: DecimalInputProps) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState<string>(() => formatNumericValue(value));

  useEffect(() => {
    if (!focused) {
      setRaw(formatNumericValue(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeDecimalRaw(e.target.value);
    setRaw(normalized);

    if (normalized === "" || normalized === ".") {
      onChange(min > 0 ? min : 0);
      return;
    }

    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      onChange(Math.max(min, parsed));
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    if (raw === "" && value > 0) {
      setRaw(String(value));
    }
    e.currentTarget.select();
  };

  const handleBlur = () => {
    setFocused(false);
    if (raw === "" || raw === ".") {
      const fallback = min > 0 ? min : 0;
      setRaw(formatNumericValue(fallback));
      onChange(fallback);
      return;
    }
    const parsed = Number.parseFloat(raw);
    const safe = Number.isFinite(parsed) ? Math.max(min, parsed) : min;
    setRaw(formatNumericValue(safe));
    onChange(safe);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      dir="ltr"
      aria-label={ariaLabel}
      disabled={disabled}
      placeholder={placeholder}
      value={raw}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      className={`placeholder:text-slate-400 dark:placeholder:text-slate-500 ${className}`}
    />
  );
}
