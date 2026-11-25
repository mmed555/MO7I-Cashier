import type { Metadata } from "next";
import { Tajawal } from "next/font/google";
import "./globals.css";
import ThemeProvider from "../providers/ThemeProvider";

const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "Casher | نظام كاشير السحابي",
  description: "نظام إدارة المتاجر المتقدم",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${tajawal.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-tajawal bg-[var(--bg-color,#ffffff)] text-[var(--text-color,#1f2937)]" style={{ fontFamily: "var(--font-family, Tajawal)" }} suppressHydrationWarning>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
