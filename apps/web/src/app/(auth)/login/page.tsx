"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import PageGuard from "@/components/PageGuard";
import { clearAuthSession, setAuthSession } from "@/lib/api";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Laptop,
  Printer,
  WifiOff,
} from "lucide-react";

const DEMO_LOGIN_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

export default function MerchantLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const contentType = res.headers.get("content-type") || "";
      const isJson = contentType.includes("application/json");
      const data = isJson ? await res.json() : null;

      if (!res.ok || !data) {
        if (data?.message) {
          throw new Error(data.message);
        }
        if (res.status >= 500) {
          throw new Error("خطأ في خادم النظام أو تعذر الاتصال، يرجى المحاولة لاحقاً");
        }
        if (res.ok && !data) {
          throw new Error("استجابة غير صالحة من خادم المصادقة");
        }
        throw new Error("بيانات الدخول غير صحيحة");
      }

      if (!data.token || !data.user) {
        throw new Error("استجابة غير صالحة من خادم المصادقة");
      }

      if (typeof window !== "undefined") {
        clearAuthSession();
        const resolvedTenantId =
          data.user.user_type === "super_admin"
            ? null
            : (data.tenant?.id ?? data.user.tenant_id ?? null);
        setAuthSession(data.token, data.user, resolvedTenantId);
      }

      const needsOnboarding =
        data.user.user_type !== "super_admin" &&
        data.user.user_type !== "cashier" &&
        data.tenant &&
        !data.tenant.onboarding_completed_at;

      if (data.user.user_type === "super_admin") {
        window.location.href = "/super-admin";
      } else if (needsOnboarding) {
        window.location.href = "/onboarding";
      } else if (data.user.user_type === "admin" || data.user.user_type === "manager") {
        window.location.href = "/admin";
      } else if (data.user.user_type === "cashier") {
        window.location.href = "/admin/pos";
      } else {
        window.location.href = "/account";
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "حدث خطأ أثناء تسجيل الدخول";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageGuard pageKey="auth_login">
      <div
        className="min-h-dvh grid lg:grid-cols-2 bg-[var(--mq-canvas)] text-[var(--mq-text)] dark:bg-[var(--mq-obsidian)] dark:text-[var(--mq-canvas)]"
        dir="rtl"
      >
        <aside
          className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--mq-pine)] text-white px-8 py-10 lg:px-14 lg:py-16 mq-login-brand mq-login-shell"
          aria-label="هوية مُقْتَرِن"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              background:
                "radial-gradient(ellipse 80% 60% at 70% 20%, color-mix(in srgb, var(--mq-emerald) 35%, transparent), transparent 70%), radial-gradient(ellipse 50% 40% at 10% 90%, color-mix(in srgb, var(--mq-gold) 18%, transparent), transparent 65%)",
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(to left, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />

          <div className="relative z-10 space-y-8">
            <Link
              href="/"
              className="inline-flex items-center gap-3 rounded-[var(--mq-radius)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--mq-emerald)]"
            >
              <Image
                src="/brand/muqtaren-symbol-white.svg"
                alt="MUQTAREN"
                width={48}
                height={48}
                className="h-12 w-12"
                priority
              />
              <div className="text-start leading-tight">
                <p className="text-lg font-extrabold tracking-tight">MUQTAREN</p>
                <p className="text-sm font-semibold text-white/80">MUQTAREN Cashier</p>
              </div>
            </Link>

            <div className="max-w-md space-y-4">
              <div className="h-1 w-16 rounded-full bg-[var(--mq-gold)] mq-login-gold" />
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black leading-[1.25] tracking-tight">
                لوحة التاجر جاهزة عندما تكون أنت جاهزاً
              </h1>
              <p className="hidden sm:block text-base sm:text-lg text-white/85 leading-relaxed font-medium">
                ادخل لإدارة المبيعات والمخزون ونقطة البيع — سحابياً، ويعمل حتى دون إنترنت.
              </p>
            </div>
          </div>

          <ul className="relative z-10 mt-10 hidden gap-4 text-sm font-semibold text-white/90 lg:grid">
            <li className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[var(--mq-radius)] bg-white/10">
                <WifiOff className="h-5 w-5 text-[var(--mq-emerald)]" strokeWidth={1.75} aria-hidden />
              </span>
              <span>بيع دون اتصال ثم مزامنة</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[var(--mq-radius)] bg-white/10">
                <Printer className="h-5 w-5 text-[var(--mq-emerald)]" strokeWidth={1.75} aria-hidden />
              </span>
              <span>طباعة ESC/POS مباشرة</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[var(--mq-radius)] bg-white/10">
                <Laptop className="h-5 w-5 text-[var(--mq-emerald)]" strokeWidth={1.75} aria-hidden />
              </span>
              <span>سطح مكتب ومتجر وهاتف</span>
            </li>
          </ul>
        </aside>

        <main className="relative flex items-center justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-16 mq-login-form">
          <div className="w-full max-w-md space-y-7 sm:space-y-8">
            <div className="flex items-center justify-between lg:hidden pb-2 border-b border-[var(--mq-pine)]/10 dark:border-white/10">
              <Link
                href="/"
                className="inline-flex items-center gap-2.5 rounded-[var(--mq-radius)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald)]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mq-pine)]">
                  <Image
                    src="/brand/muqtaren-symbol-white.svg"
                    alt="MUQTAREN"
                    width={28}
                    height={28}
                    className="h-7 w-7"
                    priority
                  />
                </span>
                <div className="text-start leading-tight">
                  <p className="text-sm font-extrabold tracking-tight text-[var(--mq-pine)] dark:text-white">
                    MUQTAREN
                  </p>
                  <p className="text-[11px] font-semibold text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    مُقْتَرِن كاشير
                  </p>
                </div>
              </Link>
              <Link
                href="/"
                className="text-xs font-bold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)] hover:underline"
              >
                الرئيسية
              </Link>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-bold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]">
                حساب التاجر
              </p>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                تسجيل الدخول
              </h2>
              <p className="text-sm sm:text-base text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)] leading-relaxed">
                استخدم بريد المتجر وكلمة المرور للوصول إلى لوحة التحكم.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-[var(--mq-radius)] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5 sm:space-y-6">
              <div className="space-y-2">
                <label htmlFor="email" className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  البريد الإلكتروني
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  dir="ltr"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@store.com"
                  className="h-11 w-full rounded-[var(--mq-radius)] border border-[var(--mq-pine)]/30 bg-white px-4 text-base text-[var(--mq-text)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--mq-muted)] focus-visible:border-[var(--mq-emerald)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald)]/35 dark:border-[var(--mq-slate)] dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="password" className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    كلمة المرور
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-sm font-bold text-[var(--mq-pine)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-emerald)]"
                  >
                    نسيت كلمة المرور؟
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-[var(--mq-radius)] border border-[var(--mq-pine)]/30 bg-white px-4 pe-12 text-base text-[var(--mq-text)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--mq-muted)] focus-visible:border-[var(--mq-emerald)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald)]/35 dark:border-[var(--mq-slate)] dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 end-0 flex w-11 items-center justify-center text-[var(--mq-text-muted)] hover:text-[var(--mq-pine)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-steel)] dark:hover:text-[var(--mq-emerald)]"
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-5 w-5" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              {DEMO_LOGIN_ENABLED && (
                <div className="space-y-2 rounded-[var(--mq-radius)] border border-[var(--mq-gold)]/50 bg-[var(--mq-gold)]/15 p-3 text-xs dark:bg-[var(--mq-elevated)]">
                  <p className="font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    بيئة تطوير فقط — حسابات تجريبية
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("manager@casher.app");
                        setPassword("manager123456");
                      }}
                      className="h-8 rounded-[var(--mq-radius)] border border-[var(--mq-pine)]/20 bg-white px-2.5 text-[11px] font-bold text-[var(--mq-text)] hover:bg-[var(--mq-canvas)] dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-canvas)]"
                    >
                      مدير المتجر
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("cashier@casher.app");
                        setPassword("cashier123456");
                      }}
                      className="h-8 rounded-[var(--mq-radius)] border border-[var(--mq-pine)]/20 bg-white px-2.5 text-[11px] font-bold text-[var(--mq-text)] hover:bg-[var(--mq-canvas)] dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-canvas)]"
                    >
                      كاشير
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("admin@casher.app");
                        setPassword("admin123456");
                      }}
                      className="h-8 rounded-[var(--mq-radius)] border border-[var(--mq-pine)]/20 bg-white px-2.5 text-[11px] font-bold text-[var(--mq-text)] hover:bg-[var(--mq-canvas)] dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-canvas)]"
                    >
                      سوبر أدمن
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mq-login-cta flex h-11 w-full items-center justify-center gap-2 rounded-[var(--mq-radius)] px-4 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald)]"
              >
                {loading ? (
                  <span
                    className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--mq-obsidian)] border-t-transparent"
                    aria-hidden
                  />
                ) : (
                  <>
                    <span>دخول إلى لوحة التحكم</span>
                    <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                  </>
                )}
              </button>
            </form>

            <p className="text-sm text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
              ليس لديك حساب متجر؟{" "}
              <Link
                href="/register"
                className="font-bold text-[var(--mq-pine)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-emerald)]"
              >
                سجّل متجرك
              </Link>
            </p>

            <p className="pt-2 text-xs text-[var(--mq-muted)]">
              منتج من{" "}
              <span className="font-semibold text-[var(--mq-pine)] dark:text-[var(--mq-steel)]">
                مُقْتَرِن للحلول الرقمية
              </span>
            </p>
          </div>
        </main>
      </div>
    </PageGuard>
  );
}
