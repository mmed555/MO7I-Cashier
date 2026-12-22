"use client";

import { useCallback, useEffect, useState } from "react";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";

export type VatMode = "inclusive" | "exclusive";

const CURRENCY_SYMBOLS: Record<string, string> = {
  SAR: "ر.س",
  EGP: "ج.م",
  USD: "$",
  AED: "د.إ",
  KWD: "د.ك",
  BHD: "د.ب",
  OMR: "ر.ع",
  QAR: "ر.ق",
};

const STORAGE_KEY = "casher_store_currency";
const VAT_RATE_KEY = "casher_store_vat_rate";
const VAT_MODE_KEY = "casher_store_vat_mode";

export function currencySymbol(code: string): string {
  const upper = (code || "SAR").toUpperCase();
  return CURRENCY_SYMBOLS[upper] ?? upper;
}

export function formatMoney(amount: number, code?: string | null): string {
  const symbol = currencySymbol(code ?? readCachedCurrency());
  return `${Number(amount).toFixed(2)} ${symbol}`;
}

export function defaultsForCurrency(currency: string): { vatRate: number; vatMode: VatMode } {
  const upper = (currency || "SAR").toUpperCase();
  if (upper === "EGP") {
    return { vatRate: 14, vatMode: "exclusive" };
  }
  return { vatRate: 15, vatMode: "inclusive" };
}

/** Split tax from a cart/line amount using store VAT settings. */
export function calcTax(
  amount: number,
  vatRatePercent: number,
  vatMode: VatMode
): { tax: number; net: number; gross: number } {
  const rate = Math.max(0, Number(vatRatePercent) || 0) / 100;
  if (rate <= 0) {
    return { tax: 0, net: amount, gross: amount };
  }
  if (vatMode === "exclusive") {
    const tax = Math.round(amount * rate * 100) / 100;
    return { tax, net: Math.round(amount * 100) / 100, gross: Math.round((amount + tax) * 100) / 100 };
  }
  const net = Math.round((amount / (1 + rate)) * 100) / 100;
  const tax = Math.round((amount - net) * 100) / 100;
  return { tax, net, gross: Math.round(amount * 100) / 100 };
}

function readCachedCurrency(): string {
  if (typeof window === "undefined") return "SAR";
  try {
    return localStorage.getItem(STORAGE_KEY) || "SAR";
  } catch {
    return "SAR";
  }
}

function readCachedVatRate(): number {
  if (typeof window === "undefined") return defaultsForCurrency(readCachedCurrency()).vatRate;
  try {
    const raw = localStorage.getItem(VAT_RATE_KEY);
    if (raw == null) return defaultsForCurrency(readCachedCurrency()).vatRate;
    const n = Number(raw);
    return Number.isFinite(n) ? n : defaultsForCurrency(readCachedCurrency()).vatRate;
  } catch {
    return defaultsForCurrency(readCachedCurrency()).vatRate;
  }
}

function readCachedVatMode(): VatMode {
  if (typeof window === "undefined") return defaultsForCurrency(readCachedCurrency()).vatMode;
  try {
    const raw = localStorage.getItem(VAT_MODE_KEY);
    return raw === "exclusive" || raw === "inclusive"
      ? raw
      : defaultsForCurrency(readCachedCurrency()).vatMode;
  } catch {
    return defaultsForCurrency(readCachedCurrency()).vatMode;
  }
}

export function getStoredCurrencyCode(): string {
  return readCachedCurrency();
}

export function getStoredCurrencySymbol(): string {
  return currencySymbol(readCachedCurrency());
}

export function formatCurrency(amount: number | string | null | undefined, code?: string | null): string {
  const numeric = Number(amount ?? 0);
  const safe = Number.isFinite(numeric) ? (Object.is(numeric, -0) || Math.abs(numeric) < 0.005 ? 0 : numeric) : 0;
  const symbol = currencySymbol(code ?? readCachedCurrency());
  return `${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`;
}

export function formatArNumber(value: number | string | null | undefined, options?: Intl.NumberFormatOptions): string {
  const numeric = Number(value ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return safe.toLocaleString("en-US", options);
}

export function formatArDate(input?: string | Date | null, withTime = false): string {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
  return formatted.replace(/[\u200e\u200f]/g, "");
}

export interface CurrencyDenomination {
  label: string;
  val: string;
  color: string;
}

export function getCurrencyDenominations(code?: string | null): CurrencyDenomination[] {
  const upper = (code || readCachedCurrency() || "SAR").toUpperCase();
  if (upper === "EGP") {
    return [
      { label: "200 جنيه", val: "200", color: "from-[#166534]/10 to-[#22C55E]/10 border-[#BBF7D0]" },
      { label: "100 جنيه", val: "100", color: "from-blue-500/10 to-[#22C55E]/10 border-blue-200" },
      { label: "50 جنيه", val: "50", color: "from-purple-500/10 to-indigo-500/10 border-purple-200" },
      { label: "20 جنيه", val: "20", color: "from-amber-500/10 to-orange-500/10 border-amber-200" },
      { label: "10 جنيه", val: "10", color: "from-rose-500/10 to-pink-500/10 border-rose-200" },
      { label: "5 جنيه", val: "5", color: "from-slate-500/10 to-gray-500/10 border-slate-200" },
      { label: "1 جنيه", val: "1", color: "from-[#166534]/10 to-green-500/10 border-[#BBF7D0]" },
      { label: "0.50 قرش", val: "0.50", color: "from-[#22C55E]/10 to-[#22C55E]/10 border-[#BBF7D0]" },
    ];
  }
  const unitName = upper === "AED" ? "درهم" : upper === "KWD" ? "دينار" : upper === "USD" ? "دولار" : "ريال";
  const subUnit = upper === "USD" ? "سنت" : upper === "AED" ? "فلس" : "هللة";
  return [
    { label: `500 ${unitName}`, val: "500", color: "from-emerald-500/10 to-green-500/10 border-emerald-200" },
    { label: `200 ${unitName}`, val: "200", color: "from-[#166534]/10 to-[#22C55E]/10 border-[#BBF7D0]" },
    { label: `100 ${unitName}`, val: "100", color: "from-blue-500/10 to-[#22C55E]/10 border-blue-200" },
    { label: `50 ${unitName}`, val: "50", color: "from-purple-500/10 to-indigo-500/10 border-purple-200" },
    { label: `20 ${unitName}`, val: "20", color: "from-amber-500/10 to-orange-500/10 border-amber-200" },
    { label: `10 ${unitName}`, val: "10", color: "from-rose-500/10 to-pink-500/10 border-rose-200" },
    { label: `5 ${unitName}`, val: "5", color: "from-slate-500/10 to-gray-500/10 border-slate-200" },
    { label: `1 ${unitName}`, val: "1", color: "from-[#166534]/10 to-green-500/10 border-[#BBF7D0]" },
    { label: `0.50 ${subUnit}`, val: "0.50", color: "from-[#22C55E]/10 to-[#22C55E]/10 border-[#BBF7D0]" },
  ];
}

export function cacheStoreCurrency(code: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, code.toUpperCase());
}

export function cacheStoreVat(vatRate: number, vatMode: VatMode): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(VAT_RATE_KEY, String(vatRate));
  localStorage.setItem(VAT_MODE_KEY, vatMode);
}

const STORE_NAME_KEY = "casher_store_name";
const TAX_NUMBER_KEY = "casher_store_tax_number";

function readCachedStoreName(): string {
  if (typeof window === "undefined") return "متجر مقترن";
  try {
    return localStorage.getItem(STORE_NAME_KEY) || "متجر مقترن";
  } catch {
    return "متجر مقترن";
  }
}

function readCachedTaxNumber(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TAX_NUMBER_KEY) || null;
  } catch {
    return null;
  }
}

export function useStoreCurrency() {
  const [currencyCode, setCurrencyCode] = useState<string>(() => readCachedCurrency());
  const [vatRate, setVatRate] = useState<number>(() => readCachedVatRate());
  const [vatMode, setVatMode] = useState<VatMode>(() => readCachedVatMode());
  const [storeName, setStoreName] = useState<string>(() => readCachedStoreName());
  const [taxNumber, setTaxNumber] = useState<string | null>(() => readCachedTaxNumber());
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
      const json = await res.json();
      const storedUser = getStoredUser() as { tenant?: { currency?: string; name?: string } } | null;
      const code =
        json?.data?.currency ||
        storedUser?.tenant?.currency ||
        "SAR";
      const normalized = String(code).toUpperCase();
      const defaults = defaultsForCurrency(normalized);
      const nextRate =
        json?.data?.vat_rate != null && Number.isFinite(Number(json.data.vat_rate))
          ? Number(json.data.vat_rate)
          : defaults.vatRate;
      const nextMode: VatMode =
        json?.data?.vat_mode === "exclusive" || json?.data?.vat_mode === "inclusive"
          ? json.data.vat_mode
          : defaults.vatMode;
      const nextStoreName = String(
        json?.data?.store_name ||
          json?.data?.name ||
          storedUser?.tenant?.name ||
          readCachedStoreName() ||
          "متجر مقترن",
      ).trim();
      const rawTax = json?.data?.tax_number ?? json?.data?.vat_number ?? null;
      const nextTaxNumber = rawTax ? String(rawTax).trim() : null;

      cacheStoreCurrency(normalized);
      cacheStoreVat(nextRate, nextMode);
      if (typeof window !== "undefined") {
        try {
          if (nextStoreName) localStorage.setItem(STORE_NAME_KEY, nextStoreName);
          if (nextTaxNumber) localStorage.setItem(TAX_NUMBER_KEY, nextTaxNumber);
          else localStorage.removeItem(TAX_NUMBER_KEY);
        } catch {
          // ignore storage quota errors
        }
      }
      setCurrencyCode(normalized);
      setVatRate(nextRate);
      setVatMode(nextMode);
      setStoreName(nextStoreName);
      setTaxNumber(nextTaxNumber);
    } catch {
      setCurrencyCode(readCachedCurrency());
      setVatRate(readCachedVatRate());
      setVatMode(readCachedVatMode());
      setStoreName(readCachedStoreName());
      setTaxNumber(readCachedTaxNumber());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refresh());
  }, [refresh]);

  const symbol = currencySymbol(currencyCode);

  return {
    currencyCode,
    symbol,
    vatRate,
    vatMode,
    storeName,
    taxNumber,
    loading,
    refresh,
    format: (amount: number) => formatMoney(amount, currencyCode),
    calcTax: (amount: number) => calcTax(amount, vatRate, vatMode),
  };
}
