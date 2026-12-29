"use client";

import React, { useEffect, useRef, useState } from "react";
import { BrowserQRCodeSvgWriter } from "@zxing/browser";
import { QrCode } from "lucide-react";

interface QrCodeDisplayProps {
  value: string | null;
  size?: number;
}

/**
 * Renders a real scannable QR code using either:
 * - <img> directly when the provider returns a data:image/* URI or HTTP image URL
 * - BrowserQRCodeSvgWriter (from already-installed @zxing/browser) for raw QR strings (e.g. "2@...")
 */
export function QrCodeDisplay({ value, size = 200 }: QrCodeDisplayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState(false);

  const isImageUrl =
    typeof value === "string" &&
    (value.startsWith("data:image/") ||
      value.startsWith("https://") ||
      value.startsWith("http://"));

  useEffect(() => {
    setRenderError(false);
    const el = containerRef.current;
    if (!el) return;

    el.innerHTML = "";
    if (!value || isImageUrl) return;

    try {
      const writer = new BrowserQRCodeSvgWriter();
      const svg = writer.write(value, size, size);
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "رمز QR لربط واتساب");
      svg.style.display = "block";
      svg.style.width = "100%";
      svg.style.height = "100%";
      el.appendChild(svg);
    } catch {
      setRenderError(true);
    }
  }, [value, size, isImageUrl]);

  if (!value) {
    return (
      <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-4">
        <QrCode className="w-16 h-16" />
        <span className="text-[11px] font-bold">جاري تجهيز رمز QR...</span>
      </div>
    );
  }

  if (isImageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={value}
        alt="رمز QR لربط واتساب"
        width={size}
        height={size}
        className="w-full h-full object-contain rounded-lg"
      />
    );
  }

  if (renderError) {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-2 p-3">
        <QrCode className="w-10 h-10 text-amber-500" />
        <span className="text-[10px] font-bold text-slate-600">
          تعذر رسم الرمز تلقائياً، انسخ القيمة:
        </span>
        <code className="text-[9px] break-all max-h-24 overflow-y-auto bg-slate-100 p-1.5 rounded text-slate-700">
          {value}
        </code>
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full flex items-center justify-center" />;
}
