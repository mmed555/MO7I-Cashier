"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { ApiError, clearAuthSession, getDeviceFingerprint, setAuthSession } from "@/lib/api";
import { superAdminApi, type SuperAdminUser } from "@/lib/super-admin-api";

export default function SuperAdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpRequired, setOtpRequired] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const completeSuperAdminLogin = (token: string, user: SuperAdminUser) => {
    if (user.user_type !== "super_admin") {
      throw new Error("هذا الحساب لا يمتلك صلاحيات إدارة المنصة");
    }
    clearAuthSession();
    setAuthSession(token, user as unknown as Record<string, unknown>, null);
    window.location.href = "/super-admin";
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const fingerprint = getDeviceFingerprint();
      const data = await superAdminApi.login({
        email: email.trim(),
        password,
        device_name: "web_super_admin",
        ...(fingerprint ? { device_fingerprint: fingerprint } : {}),
      });

      if (data.requires_otp) {
        setOtpRequired(true);
        setOtp("");
        setOtpMessage(data.message || "تم إرسال رمز التحقق الثنائي إلى بريدك الإلكتروني");
        return;
      }

      if (!data.token || !data.user) {
        throw new Error("استجابة غير صالحة من خادم المصادقة");
      }

      completeSuperAdminLogin(data.token, data.user);
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message || "حدث خطأ أثناء تسجيل الدخول");
      } else {
        setError("حدث خطأ أثناء تسجيل الدخول");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const fingerprint = getDeviceFingerprint();
      const data = await superAdminApi.verifyOtp({
        email: email.trim(),
        otp: otp.trim(),
        device_name: "web_super_admin",
        ...(fingerprint ? { device_fingerprint: fingerprint } : {}),
      });

      if (!data.token || !data.user) {
        throw new Error("استجابة غير صالحة من خادم التحقق");
      }

      completeSuperAdminLogin(data.token, data.user);
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message || "رمز التحقق غير صحيح أو منتهي الصلاحية");
      } else {
        setError("رمز التحقق غير صحيح أو منتهي الصلاحية");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetToCredentials = () => {
    setOtpRequired(false);
    setOtp("");
    setOtpMessage(null);
    setError(null);
  };

  return (
    <div
      className="min-h-screen grid lg:grid-cols-2 bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text,#1F2937)]"
      dir="rtl"
    >
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--mq-pine,#0F4C3A)] text-white px-10 py-12 mq-login-brand mq-login-shell">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 70% 20%, color-mix(in srgb, var(--mq-emerald, #22C55E) 35%, transparent), transparent 70%)",
          }}
        />
        <div className="relative z-10 space-y-8">
          <MuqtarinLogo
            size={52}
            wordmarkVariant="light"
            layout="stacked"
            productName="MUQTAREN Cashier"
          />
          <div className="max-w-md space-y-4">
            <div className="h-1 w-16 rounded-full bg-[var(--mq-gold,#F6C667)] mq-login-gold" />
            <h1 className="text-3xl xl:text-4xl font-black leading-[1.25]">
              غرفة تحكم المنصة
            </h1>
            <p className="text-base text-white/85 leading-relaxed font-medium">
              إدارة المشتركين والباقات والصحة التشغيلية بهوية MUQTAREN — صلاحيات مفصولة وتتبع واضح.
            </p>
          </div>
        </div>
        <ul className="relative z-10 space-y-3 text-sm font-semibold text-white/90">
          <li className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--mq-emerald,#22C55E)]" strokeWidth={1.75} />
            تحقق ثنائي للمشغّلين الحساسين
          </li>
          <li className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--mq-emerald,#22C55E)]" strokeWidth={1.75} />
            عزل أدوار المالك / الدعم / الفوترة
          </li>
        </ul>
      </aside>

      <main className="relative flex items-center justify-center px-6 py-12 sm:px-10 mq-login-form">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden">
            <MuqtarinLogo
              size={40}
              wordmarkVariant="dark"
              layout="horizontal"
              productName="MUQTAREN Cashier"
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-bold text-[var(--mq-pine,#0F4C3A)]">حساب مشغّل المنصة</p>
            <h2 className="text-3xl font-black tracking-tight">
              {otpRequired ? "التحقق الثنائي" : "تسجيل الدخول"}
            </h2>
            <p className="text-[var(--mq-text-muted,#4B5563)] leading-relaxed">
              {otpRequired
                ? "أدخل رمز التحقق المكون من 6 أرقام لإتمام الدخول."
                : "استخدم بريد المنصة وكلمة المرور للوصول إلى لوحة الإدارة العليا."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[var(--mq-radius,8px)] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {otpRequired ? (
            <form onSubmit={handleVerifyOtp} className="space-y-6">
              {otpMessage && (
                <div className="flex items-start gap-2 rounded-[var(--mq-radius,8px)] border border-[var(--mq-emerald,#22C55E)]/30 bg-[var(--mq-emerald,#22C55E)]/10 px-4 py-3 text-sm text-[var(--mq-pine,#0F4C3A)]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{otpMessage}</span>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="otp" className="block text-sm font-bold">
                  رمز التحقق
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--mq-muted,#5D796F)]" />
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    dir="ltr"
                    autoFocus
                    autoComplete="one-time-code"
                    className="h-11 w-full rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/30 bg-white px-12 text-center font-mono text-xl tracking-[0.35em] font-bold outline-none focus-visible:border-[var(--mq-emerald,#22C55E)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald,#22C55E)]/35"
                    placeholder="000000"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="mq-login-cta flex h-11 w-full items-center justify-center gap-2 rounded-[var(--mq-radius,8px)] px-4 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
              >
                {loading ? (
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--mq-obsidian,#081B14)] border-t-transparent" />
                ) : (
                  <>
                    <span>تأكيد الرمز والدخول</span>
                    <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetToCredentials}
                disabled={loading}
                className="flex w-full items-center justify-center gap-1.5 py-2 text-sm font-bold text-[var(--mq-text-muted,#4B5563)] hover:text-[var(--mq-pine,#0F4C3A)]"
              >
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                العودة لتعديل بيانات الدخول
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="email" className="block text-sm font-bold">
                  البريد الإلكتروني
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--mq-muted,#5D796F)]" />
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    dir="ltr"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ops@muqtaren.com"
                    className="h-11 w-full rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/30 bg-white pl-12 pr-4 text-base outline-none focus-visible:border-[var(--mq-emerald,#22C55E)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald,#22C55E)]/35"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="block text-sm font-bold">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--mq-muted,#5D796F)]" />
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/30 bg-white pe-12 ps-4 text-base outline-none focus-visible:border-[var(--mq-emerald,#22C55E)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald,#22C55E)]/35"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mq-login-cta flex h-11 w-full items-center justify-center gap-2 rounded-[var(--mq-radius,8px)] px-4 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
              >
                {loading ? (
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--mq-obsidian,#081B14)] border-t-transparent" />
                ) : (
                  <>
                    <span>دخول إلى غرفة التحكم</span>
                    <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
                  </>
                )}
              </button>
            </form>
          )}

          <p className="text-sm text-[var(--mq-text-muted,#4B5563)]">
            لست مشغّل منصة؟{" "}
            <Link
              href="/login"
              className="font-bold text-[var(--mq-pine,#0F4C3A)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
            >
              دخول التاجر
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
