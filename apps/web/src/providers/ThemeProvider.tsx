"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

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
    primaryColor: "#008e5c",
    secondaryColor: "#e8f5e9",
    fontFamily: "Cairo",
    borderRadius: "12px",
    backgroundColor: "#ffffff",
    textColor: "#1f2937",
    sidebarWidth: "260px"
  });

  useEffect(() => {
    fetch("http://localhost:8001/api/theme/active")
      .then((res) => res.json())
      .then((data) => {
        if (data && data.properties) {
          setTheme((prev) => ({ ...prev, ...data.properties }));
        }
      })
      .catch((err) => console.error("Failed to fetch theme", err));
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
    if (theme.fontFamily) root.style.setProperty("--font-family", theme.fontFamily);
    if (theme.borderRadius) root.style.setProperty("--border-radius", theme.borderRadius);
    if (theme.sidebarWidth) root.style.setProperty("--sidebar-width", theme.sidebarWidth);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, updateTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
