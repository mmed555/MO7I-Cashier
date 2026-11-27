"use client";

import { useCallback, useEffect, useState } from "react";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";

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

export function currencySymbol(code: string): string {
  const upper = (code || "SAR").toUpperCase();
  return CURRENCY_SYMBOLS[upper] ?? upper;
}

export function formatMoney(amount: number, code?: string | null): string {
  const symbol = currencySymbol(code ?? readCachedCurrency());
  return `${Number(amount).toFixed(2)} ${symbol}`;
}

function readCachedCurrency(): string {
  if (typeof window === "undefined") return "SAR";
  try {
    return localStorage.getItem(STORAGE_KEY) || "SAR";
  } catch {
    return "SAR";
  }
}

export function cacheStoreCurrency(code: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, code.toUpperCase());
}

export function useStoreCurrency() {
  const [currencyCode, setCurrencyCode] = useState<string>(() => readCachedCurrency());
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
      cacheStoreCurrency(normalized);
      setCurrencyCode(normalized);
    } catch {
      setCurrencyCode(readCachedCurrency());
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
    loading,
    refresh,
    format: (amount: number) => formatMoney(amount, currencyCode),
  };
}