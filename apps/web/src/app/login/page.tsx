"use client";

import { useState } from "react";
import Link from "next/link";
import PageGuard from "@/components/PageGuard";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { AlertCircle, ArrowLeft, ArrowRight } from "lucide-react";

const DEMO_LOGIN_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        localStorage.setItem("casher_token", data.token);
        localStorage.setItem("casher_user", JSON.stringify(data.user));
        document.cookie = `casher_token=${data.token}; path=/; max-age=86400; SameSite=Lax`;
        document.cookie = `casher_role=${data.user.user_type}; path=/; max-age=86400; SameSite=Lax`;
      }

      // Redirect by role; incomplete merchant onboarding goes to wizard first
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
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageGuard pageKey="auth_login">
      <div className="bg-[#f9fafb] min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8" dir="rtl">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-[#0A3A2C] bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm transition-all hover:shadow"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للصفحة الرئيسية</span>
          </Link>
        </div>

        <div className="max-w-md w-full mx-auto bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
          <div className="px-8 pt-8 pb-6 text-center">
            <div className="flex justify-center mb-4">
              <MuqtarinLogo size={56} wordmarkVariant="dark" layout="stacked" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">تسجيل الدخول</h2>
            <p className="text-sm text-gray-500">مرحباً بك في منظومة MUQTARIN-Cashier / مقترن كاشير</p>
          </div>

          <div className="px-8 pb-8">
            {error && (
              <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label htmlFor="email" className="block text-sm font-bold text-gray-700 mb-2">
                  البريد الإلكتروني
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm font-bold text-gray-700">
                    كلمة المرور
                  </label>
                  <Link href="/forgot-password" className="text-sm font-bold text-primary hover:underline">
                    نسيت كلمة المرور؟
                  </Link>
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                  placeholder="••••••••"
                />
              </div>

              {DEMO_LOGIN_ENABLED && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                  <p className="font-bold text-amber-800">بيئة تطوير فقط — حسابات تجريبية:</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("manager@casher.app");
                        setPassword("manager123456");
                      }}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-amber-100 cursor-pointer shadow-xs"
                    >
                      مدير المتجر (ERP)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("cashier@casher.app");
                        setPassword("cashier123456");
                      }}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-amber-100 cursor-pointer shadow-xs"
                    >
                      كاشير (POS)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("admin@casher.app");
                        setPassword("admin123456");
                      }}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-amber-100 cursor-pointer shadow-xs"
                    >
                      سوبر أدمن
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center gap-2 py-3.5 px-4 rounded-xl shadow-md text-base font-bold text-white bg-primary hover:bg-[#0A3A2C] focus:outline-none transition-all duration-200 cursor-pointer"
              >
                {loading ? (
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <>
                    <span>تسجيل الدخول</span>
                    <ArrowLeft className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="bg-gray-50 px-8 py-5 text-center border-t border-gray-100">
            <p className="text-sm text-gray-600">
              ليس لديك حساب؟{" "}
              <Link href="/register" className="font-bold text-primary hover:underline">
                سجل الآن مجاناً
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
