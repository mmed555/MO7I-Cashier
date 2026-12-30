import { useEffect, useState } from "react";

export function getLocalToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getLocalDateTimeInput(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function getYearOptions(centerYear = new Date().getFullYear()): number[] {
  const years: number[] = [];
  for (let y = centerYear - 3; y <= centerYear + 1; y++) {
    years.push(y);
  }
  return years;
}

export const ARABIC_MONTHS: Array<{ value: number; label: string }> = [
  { value: 1, label: "يناير" },
  { value: 2, label: "فبراير" },
  { value: 3, label: "مارس" },
  { value: 4, label: "أبريل" },
  { value: 5, label: "مايو" },
  { value: 6, label: "يونيو" },
  { value: 7, label: "يوليو" },
  { value: 8, label: "أغسطس" },
  { value: 9, label: "سبتمبر" },
  { value: 10, label: "أكتوبر" },
  { value: 11, label: "نوفمبر" },
  { value: 12, label: "ديسمبر" },
];

export function formatSafeLabel(
  safe?: { name_ar?: string | null; name_en?: string | null; name?: string | null; code?: string | null } | null
): string {
  if (!safe) return "—";
  return safe.name_ar || safe.name || safe.name_en || safe.code || "—";
}

export function formatDateYmd(value?: string | null): string {
  if (!value) return "—";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : value;
}

export function formatTimeAr(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
}

export function extractApiError(json: any, fallback = "حدث خطأ غير متوقع"): string {
  if (json?.errors && typeof json.errors === "object") {
    const firstKey = Object.keys(json.errors)[0];
    const firstVal = json.errors[firstKey];
    if (Array.isArray(firstVal) && firstVal[0]) {
      return String(firstVal[0]);
    }
  }
  if (typeof json?.message === "string" && json.message.trim()) {
    return json.message;
  }
  return fallback;
}

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
