"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { authFetch } from "@/lib/api";

export type ThemeProperties = {
  primaryColor?: string;
  secondaryColor?: string;
  successColor?: string;
  warningColor?: string;
  dangerColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  borderColor?: string;
  fontFamily?: string;
  borderRadius?: string;
  buttonStyle?: string;
  cardStyle?: string;
  sidebarWidth?: string;
  [key: string]: string | undefined;
};

type ThemeContextType = {
  theme: ThemeProperties;
  updateTheme: (newProps: Partial<ThemeProperties>) => void;
};

const ThemeContext = createContext<ThemeContextType>({
  theme: {},
  updateTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeProperties>({
    primaryColor: "#0F4C3A",
    secondaryColor: "#DCFCE7",
    fontFamily: "Tajawal",
    borderRadius: "8px",
    backgroundColor: "#F8FAFC",
    textColor: "#1F2937",
    sidebarWidth: "260px"
  });

  useEffect(() => {
    authFetch("/api/theme/active")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.properties) {
          setTheme((prev) => ({ ...prev, ...data.properties }));
        }
      })
      .catch(() => {});
  }, []);

  // Update specific theme properties (useful for live preview)
  const updateTheme = (newProps: Partial<ThemeProperties>) => {
    setTheme((prev) => ({ ...prev, ...newProps }));
  };

  // Apply CSS Variables globally to :root
  useEffect(() => {
    const root = document.documentElement;
    if (theme.primaryColor) root.style.setProperty("--primary-color", theme.primaryColor);
    if (theme.secondaryColor) root.style.setProperty("--secondary-color", theme.secondaryColor);
    if (theme.successColor) root.style.setProperty("--success-color", theme.successColor);
    if (theme.warningColor) root.style.setProperty("--warning-color", theme.warningColor);
    if (theme.dangerColor) root.style.setProperty("--danger-color", theme.dangerColor);
    if (theme.backgroundColor) root.style.setProperty("--bg-color", theme.backgroundColor);
    if (theme.surfaceColor) root.style.setProperty("--surface-color", theme.surfaceColor);
    if (theme.textColor) root.style.setProperty("--text-color", theme.textColor);
    if (theme.borderColor) root.style.setProperty("--border-color", theme.borderColor);
    if (theme.fontFamily) {
      const family = theme.fontFamily.trim().toLowerCase();
      if (family === "inter") {
        root.style.setProperty(
          "--font-family",
          "var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif",
        );
      } else {
        // Tajawal default (and any Arabic UI font selection)
        root.style.setProperty(
          "--font-family",
          "var(--font-tajawal), Tajawal, sans-serif",
        );
      }
    }
    if (theme.borderRadius) root.style.setProperty("--border-radius", theme.borderRadius);
    if (theme.sidebarWidth) root.style.setProperty("--sidebar-width", theme.sidebarWidth);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, updateTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
