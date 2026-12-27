import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import ThemeProvider from "../providers/ThemeProvider";

const tajawal = localFont({
  src: [
    { path: "./fonts/tajawal/Tajawal-Light.ttf", weight: "300", style: "normal" },
    { path: "./fonts/tajawal/Tajawal-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/tajawal/Tajawal-Medium.ttf", weight: "500", style: "normal" },
    { path: "./fonts/tajawal/Tajawal-Bold.ttf", weight: "700", style: "normal" },
    { path: "./fonts/tajawal/Tajawal-ExtraBold.ttf", weight: "800", style: "normal" },
    { path: "./fonts/tajawal/Tajawal-Black.ttf", weight: "900", style: "normal" },
  ],
  variable: "--font-tajawal",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const inter = localFont({
  src: "./fonts/inter/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "400 800",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "MUQTAREN Cashier | مُقْتَرِن كاشير — نقاط البيع والـ ERP السحابي",
  description: "منظومة مقترن كاشير السحابية لإدارة نقاط البيع، المخازن، والفوترة الإلكترونية عبر الويب وسطح المكتب والموبايل.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F4C3A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${tajawal.variable} ${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body
        className="min-h-full flex flex-col font-tajawal bg-[var(--mq-bg,var(--mq-canvas,#F8FAFC))] text-[var(--mq-fg,var(--mq-text,#1F2937))]"
        style={{ fontFamily: "var(--font-tajawal), Tajawal, sans-serif" }}
        suppressHydrationWarning
      >
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
