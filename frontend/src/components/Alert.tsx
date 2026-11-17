"use client";

import { useTheme } from "../providers/ThemeProvider";
import { 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle, 
  Info, 
  X 
} from "lucide-react";
import React from "react";

export type AlertType = "success" | "danger" | "warning" | "info";
export type AlertStyleType = "Glassmorphism" | "Solid Flat" | "Soft Bordered";

interface AlertProps {
  type: AlertType;
  title: string;
  description?: string;
  styleType?: AlertStyleType; // Optional: falls back to active global theme setting
  onClose?: () => void;
  className?: string;
}

export default function Alert({
  type,
  title,
  description,
  styleType,
  onClose,
  className = "",
}: AlertProps) {
  const { theme } = useTheme();

  // Determine active alert style: prop overrides global theme setting, defaults to 'Soft Bordered'
  const activeStyle = styleType || (theme.alertStyle as AlertStyleType) || "Soft Bordered";

  // Active theme colors with fallback defaults
  const successColor = theme.successColor || "#10b981";
  const dangerColor = theme.dangerColor || "#ef4444";
  const warningColor = theme.warningColor || "#f59e0b";
  const infoColor = theme.infoColor || "#3b82f6";
  const textColor = theme.textColor || "#1f2937";
  const borderRadius = theme.borderRadius || "12px";

  // Select color based on alert type
  const typeColorMap = {
    success: successColor,
    danger: dangerColor,
    warning: warningColor,
    info: infoColor,
  };
  const activeColor = typeColorMap[type];

  // Pick icons
  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: activeStyle === "Solid Flat" ? "#ffffff" : activeColor }} />,
    danger: <AlertCircle className="w-5 h-5 shrink-0" style={{ color: activeStyle === "Solid Flat" ? "#ffffff" : activeColor }} />,
    warning: <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: activeStyle === "Solid Flat" ? "#ffffff" : activeColor }} />,
    info: <Info className="w-5 h-5 shrink-0" style={{ color: activeStyle === "Solid Flat" ? "#ffffff" : activeColor }} />,
  };
  const ActiveIcon = iconMap[type];

  // Dynamic styling object
  let alertStyle: React.CSSProperties = {
    borderRadius: borderRadius,
    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
  };

  let containerClass = "p-4 flex gap-3 items-start border text-right select-none animate-in fade-in slide-in-from-top-3 duration-300 relative overflow-hidden " + className;

  // Apply visual style rules
  if (activeStyle === "Glassmorphism") {
    alertStyle.background = "rgba(255, 255, 255, 0.4)";
    alertStyle.backdropFilter = "blur(12px)";
    alertStyle.borderColor = "rgba(0, 0, 0, 0.08)";
    alertStyle.color = textColor;
    alertStyle.boxShadow = "0 8px 32px 0 rgba(0, 0, 0, 0.05)";
  } else if (activeStyle === "Solid Flat") {
    alertStyle.backgroundColor = activeColor;
    alertStyle.borderColor = activeColor;
    alertStyle.color = "#ffffff";
    alertStyle.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.05)";
  } else if (activeStyle === "Soft Bordered") {
    alertStyle.backgroundColor = "#ffffff";
    alertStyle.borderColor = "rgba(0,0,0,0.06)";
    alertStyle.color = textColor;
    alertStyle.borderRight = `4px solid ${activeColor}`; // Right border accent for RTL layout
    alertStyle.boxShadow = "0 4px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px -1px rgba(0, 0, 0, 0.01)";
  }

  return (
    <div style={alertStyle} className={containerClass} role="alert">
      {/* Icon */}
      <div className="mt-0.5">
        {ActiveIcon}
      </div>

      {/* Content */}
      <div className="flex-1 space-y-1 pr-1">
        <h5 className="font-extrabold text-sm leading-tight">{title}</h5>
        {description && (
          <p className={`text-xs leading-relaxed ${activeStyle === "Solid Flat" ? "text-white/90" : "text-gray-500"}`}>
            {description}
          </p>
        )}
      </div>

      {/* Close Button */}
      {onClose && (
        <button
          onClick={onClose}
          type="button"
          className={`p-1 rounded-full transition-colors shrink-0 -mt-1 -ml-1 ${
            activeStyle === "Solid Flat" 
              ? "text-white/70 hover:bg-white/10 hover:text-white" 
              : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          }`}
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
