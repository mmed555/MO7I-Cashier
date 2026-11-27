import type { Metadata } from "next";
import { Inter, Tajawal } from "next/font/google";
import "./globals.css";
import ThemeProvider from "../providers/ThemeProvider";

const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "700", "800", "900"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "MUQTARIN-Cashier | مقترن كاشير — نقاط البيع والـ ERP السحابي",
  description: "منظومة مقترن كاشير السحابية لإدارة نقاط البيع، المخازن، والفوترة الإلكترونية عبر الويب وسطح المكتب والموبايل.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${tajawal.variable} ${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body
        className="min-h-full flex flex-col font-tajawal bg-[var(--bg-color,#F8FAFC)] text-[var(--text-color,#1F2937)]"
        style={{ fontFamily: "var(--font-family, var(--font-tajawal), Tajawal, sans-serif)" }}
        suppressHydrationWarning
      >
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
