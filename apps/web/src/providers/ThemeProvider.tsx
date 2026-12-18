"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

/**
 * Fixed MUQTAREN chrome tokens for Admin / POS / SuperAdmin.
 * Storefront Theme Packages (Marketplace) own customer-facing visuals — see ADR 0024.
 * Do NOT load GET /api/theme/active into document chrome.
 */
export type ThemeProperties = {
  primaryColor?: string;
  secondaryColor?: string;
  successColor?: string;
  warningColor?: string;
  dangerColor?: string;
  infoColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  borderColor?: string;
  fontFamily?: string;
  borderRadius?: string;
  buttonStyle?: string;
  cardStyle?: string;
  alertStyle?: string;
  sidebarWidth?: string;
  [key: string]: string | undefined;
};

/** Canonical fixed chrome — mirrors --mq-* in globals.css */
export const FIXED_CHROME_THEME: ThemeProperties = {
  primaryColor: "#0F4C3A",
  secondaryColor: "#DCFCE7",
  successColor: "#10b981",
  warningColor: "#f59e0b",
  dangerColor: "#ef4444",
  infoColor: "#3b82f6",
  backgroundColor: "#F8FAFC",
  surfaceColor: "#FFFFFF",
  textColor: "#1F2937",
  borderColor: "rgba(15, 76, 58, 0.12)",
  fontFamily: "Tajawal",
  borderRadius: "8px",
  alertStyle: "Soft Bordered",
  sidebarWidth: "260px",
};

type ThemeContextType = {
  theme: ThemeProperties;
  updateTheme: (newProps: Partial<ThemeProperties>) => void;
};

const ThemeContext = createContext<ThemeContextType>({
  theme: FIXED_CHROME_THEME,
  updateTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeProperties>(FIXED_CHROME_THEME);

  const updateTheme = (newProps: Partial<ThemeProperties>) => {
    // Local-only overrides (e.g. component demos). Never persist to /api/theme/active.
    setTheme((prev) => ({ ...prev, ...newProps }));
  };

  // Keep legacy CSS aliases in sync with fixed MUQTAREN tokens for leftover consumers
  // (--color-primary → --primary-color). Values never come from ThemeEngine.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--primary-color", theme.primaryColor ?? FIXED_CHROME_THEME.primaryColor!);
    root.style.setProperty("--secondary-color", theme.secondaryColor ?? FIXED_CHROME_THEME.secondaryColor!);
    if (theme.successColor) root.style.setProperty("--success-color", theme.successColor);
    if (theme.warningColor) root.style.setProperty("--warning-color", theme.warningColor);
    if (theme.dangerColor) root.style.setProperty("--danger-color", theme.dangerColor);
    root.style.setProperty("--bg-color", theme.backgroundColor ?? FIXED_CHROME_THEME.backgroundColor!);
    if (theme.surfaceColor) root.style.setProperty("--surface-color", theme.surfaceColor);
    root.style.setProperty("--text-color", theme.textColor ?? FIXED_CHROME_THEME.textColor!);
    if (theme.borderColor) root.style.setProperty("--border-color", theme.borderColor);
    root.style.setProperty(
      "--font-family",
      "var(--font-tajawal), Tajawal, sans-serif",
    );
    root.style.setProperty("--border-radius", theme.borderRadius ?? FIXED_CHROME_THEME.borderRadius!);
    if (theme.sidebarWidth) root.style.setProperty("--sidebar-width", theme.sidebarWidth);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, updateTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
