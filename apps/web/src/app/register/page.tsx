"use client";

import Link from "next/link";
import { useState } from "react";
import PageGuard from "@/components/PageGuard";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { ArrowRight } from "lucide-react";

export default function RegisterPage() {
  const [registerMethod, setRegisterMethod] = useState<"phone" | "email">("phone");

  return (
    <PageGuard pageKey="auth_register">
      <div className="bg-[#f9fafb] min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8" dir="rtl">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-emerald-700 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm transition-all hover:shadow"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للصفحة الرئيسية</span>
          </Link>
        </div>

        <div className="max-w-md w-full mx-auto bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
          <div className="px-8 pt-8 pb-4 text-center">
            <div className="flex justify-center mb-4">
              <MuqtarinLogo size={56} wordmarkVariant="dark" layout="stacked" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">إنشاء حساب جديد</h2>
            <p className="text-sm text-gray-500">انضم إلى منظومة MUQTARIN-Cashier / مقترن كاشير</p>
          </div>

          <div className="px-8 pb-8">
            {/* Method Tabs */}
            <div className="flex bg-gray-100 p-1 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => setRegisterMethod("phone")}
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
                  registerMethod === "phone"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                عبر رقم الهاتف
              </button>
              <button
                type="button"
                onClick={() => setRegisterMethod("email")}
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
                  registerMethod === "email"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                عبر الإيميل
              </button>
            </div>

            <form className="space-y-5">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                  الاسم الكامل
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-colors"
                  placeholder="أحمد محمد"
                />
              </div>

              {registerMethod === "phone" ? (
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-2">
                    رقم الهاتف (لإرسال كود OTP)
                  </label>
                  <div className="flex" dir="ltr">
                    <span className="inline-flex items-center px-4 rounded-l-xl border border-r-0 border-gray-200 bg-gray-50 text-gray-500 sm:text-sm font-mono">
                      +966
                    </span>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      required
                      className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-r-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-colors"
                      placeholder="5xxxxxxxx"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                    البريد الإلكتروني
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-colors"
                    placeholder="name@example.com"
                  />
                </div>
              )}

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  كلمة المرور
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-colors"
                  placeholder="••••••••"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="terms"
                  type="checkbox"
                  required
                  className="w-4 h-4 text-emerald-600 border-gray-300 rounded focus:ring-emerald-500"
                />
                <label htmlFor="terms" className="text-xs text-gray-500">
                  أوافق على{" "}
                  <Link href="/terms" className="text-emerald-700 font-bold hover:underline">
                    شروط الاستخدام
                  </Link>{" "}
                  و{" "}
                  <Link href="/privacy" className="text-emerald-700 font-bold hover:underline">
                    سياسة الخصوصية
                  </Link>
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 px-4 rounded-xl shadow-md text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none transition-all duration-200 cursor-pointer"
              >
                إنشاء الحساب
              </button>
            </form>
          </div>

          <div className="bg-gray-50 px-8 py-5 text-center border-t border-gray-100">
            <p className="text-sm text-gray-600">
              لديك حساب بالفعل؟{" "}
              <Link href="/login" className="font-bold text-emerald-700 hover:underline">
                تسجيل الدخول
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
