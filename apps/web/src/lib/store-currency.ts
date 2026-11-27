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

export function cacheStoreCurrency(code: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, code.toUpperCase());
}

export function cacheStoreVat(vatRate: number, vatMode: VatMode): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(VAT_RATE_KEY, String(vatRate));
  localStorage.setItem(VAT_MODE_KEY, vatMode);
}

export function useStoreCurrency() {
  const [currencyCode, setCurrencyCode] = useState<string>(() => readCachedCurrency());
  const [vatRate, setVatRate] = useState<number>(() => readCachedVatRate());
  const [vatMode, setVatMode] = useState<VatMode>(() => readCachedVatMode());
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
      const json = await res.json();
      const code =
        json?.data?.currency ||
        (getStoredUser() as { tenant?: { currency?: string } } | null)?.tenant?.currency ||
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

      cacheStoreCurrency(normalized);
      cacheStoreVat(nextRate, nextMode);
      setCurrencyCode(normalized);
      setVatRate(nextRate);
      setVatMode(nextMode);
    } catch {
      setCurrencyCode(readCachedCurrency());
      setVatRate(readCachedVatRate());
      setVatMode(readCachedVatMode());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const symbol = currencySymbol(currencyCode);

  return {
    currencyCode,
    symbol,
    vatRate,
    vatMode,
    loading,
    refresh,
    format: (amount: number) => formatMoney(amount, currencyCode),
    calcTax: (amount: number) => calcTax(amount, vatRate, vatMode),
  };
}
