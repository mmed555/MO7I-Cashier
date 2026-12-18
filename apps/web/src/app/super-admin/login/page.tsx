"use client";

import { useState } from "react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { Lock, Mail, ArrowLeft, AlertCircle, ShieldCheck, KeyRound, ArrowRight } from "lucide-react";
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
      throw new Error("هذا الحساب لا يمتلك صلاحيات المدير الخارق (Super Admin)");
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
      className="fixed inset-0 min-h-screen flex items-center justify-center bg-[var(--bg-color,#f9fafb)] p-4 z-[100]"
      dir="rtl"
    >
      <div className="bg-surface p-10 rounded-3xl shadow-2xl border border-border w-full max-w-md animate-in fade-in zoom-in-95 duration-500">
        <div className="text-center mb-8">
          <div className="flex justify-center mx-auto mb-6">
            {otpRequired ? (
              <div className="w-20 h-20 bg-[#0F4C3A] text-white rounded-3xl flex items-center justify-center shadow-xl shadow-[#0F4C3A]/30">
                <ShieldCheck className="w-10 h-10" />
              </div>
            ) : (
              <MuqtarinLogo size={72} wordmarkVariant="dark" layout="horizontal" productName="MO7I-Cashier" />
            )}
          </div>
          <h1 className="text-3xl font-black text-foreground">
            {otpRequired ? "التحقق الثنائي (2FA)" : "المدير الخارق"}
          </h1>
          <p className="text-sm text-text-muted mt-2">
            {otpRequired
              ? "أدخل رمز التحقق المكون من 6 أرقام لإتمام تسجيل الدخول"
              : "تسجيل الدخول للوحة التحكم المركزية (SaaS Control)"}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {otpRequired ? (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            {otpMessage && (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-xs font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 text-primary" />
                <span>{otpMessage}</span>
              </div>
            )}

            <div className="relative">
              <label className="block text-sm font-bold text-foreground mb-2">
                رمز التحقق (OTP)
              </label>
              <div className="relative">
                <KeyRound className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted w-5 h-5" />
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  dir="ltr"
                  autoFocus
                  autoComplete="one-time-code"
                  className="w-full pl-4 pr-12 py-3.5 rounded-[var(--radius)] border border-border bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all duration-300 font-mono text-center text-xl tracking-[0.4em] font-bold text-foreground"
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
              className="group w-full bg-primary text-white py-4 rounded-[var(--radius)] font-bold hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 flex justify-center items-center h-14 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <span className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <div className="flex items-center gap-2">
                  <span>تأكيد الرمز والدخول</span>
                  <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetToCredentials}
              disabled={loading}
              className="w-full py-2.5 text-sm font-bold text-text-muted hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة لتعديل البريد الإلكتروني أو كلمة المرور</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-5">
            <div className="relative">
              <label className="block text-sm font-bold text-foreground mb-2">
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted w-5 h-5" />
                <input
                  type="email"
                  autoComplete="email"
                  className="w-full pl-4 pr-12 py-3.5 rounded-[var(--radius)] border border-border bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all duration-300 font-medium text-foreground"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="relative">
              <label className="block text-sm font-bold text-foreground mb-2">كلمة المرور</label>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted w-5 h-5" />
                <input
                  type="password"
                  autoComplete="current-password"
                  className="w-full pl-4 pr-12 py-3.5 rounded-[var(--radius)] border border-border bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all duration-300 font-medium text-foreground"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="group w-full bg-primary text-white py-4 rounded-[var(--radius)] font-bold hover:bg-primary/90 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex justify-center items-center h-14 mt-6 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <span className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <div className="flex items-center gap-2">
                  <span>تسجيل الدخول والتحقق</span>
                  <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                </div>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
