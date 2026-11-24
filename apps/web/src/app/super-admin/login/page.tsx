"use client";

import { useState } from "react";
import { Lock, Mail, ArrowLeft, AlertCircle } from "lucide-react";

export default function SuperAdminLogin() {
  const [email, setEmail] = useState("admin@casher.app");
  const [password, setPassword] = useState("admin123456");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        throw new Error("فشل تسجيل الدخول");
      }

      if (!data.token || !data.user) {
        throw new Error("استجابة غير صالحة من خادم المصادقة");
      }

      // Check role
      if (data.user.user_type !== "super_admin") {
        throw new Error("هذا الحساب لا يمتلك صلاحيات المدير الخارق (Super Admin)");
      }

      // Store credentials
      if (typeof window !== "undefined") {
        localStorage.setItem("casher_token", data.token);
        localStorage.setItem("casher_user", JSON.stringify(data.user));
        document.cookie = `casher_token=${data.token}; path=/; max-age=86400`;
        document.cookie = `casher_role=${data.user.user_type}; path=/; max-age=86400`;
      }

      window.location.href = "/super-admin";
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 min-h-screen flex items-center justify-center bg-[var(--bg-color,#f9fafb)] p-4 z-[100]" dir="rtl">
      <div className="bg-surface p-10 rounded-3xl shadow-2xl border border-border w-full max-w-md animate-in fade-in zoom-in-95 duration-500">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-primary text-white rounded-3xl flex items-center justify-center text-3xl font-black mx-auto mb-6 shadow-xl shadow-primary/30 transform rotate-3 hover:rotate-0 transition-transform duration-300">
            CA
          </div>
          <h1 className="text-3xl font-black text-foreground">المدير الخارق</h1>
          <p className="text-sm text-text-muted mt-2">تسجيل الدخول للوحة التحكم المركزية (SaaS Control)</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="relative">
            <label className="block text-sm font-bold text-foreground mb-2">البريد الإلكتروني</label>
            <div className="relative">
              <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted w-5 h-5" />
              <input 
                type="email" 
                className="w-full pl-4 pr-12 py-3.5 rounded-[var(--radius)] border border-border bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all duration-300 font-medium text-foreground"
                placeholder="admin@casher.app"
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
                className="w-full pl-4 pr-12 py-3.5 rounded-[var(--radius)] border border-border bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all duration-300 font-medium text-foreground"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-xs text-blue-800 space-y-1">
            <p className="font-bold">🔑 بيانات الدخول الافتراضية:</p>
            <p>البريد: <span className="font-mono font-bold">admin@casher.app</span></p>
            <p>كلمة المرور: <span className="font-mono font-bold">admin123456</span></p>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="group w-full bg-primary text-white py-4 rounded-[var(--radius)] font-bold hover:bg-primary/90 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex justify-center items-center h-14 mt-6 cursor-pointer"
          >
            {loading ? (
              <span className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <div className="flex items-center gap-2">
                <span>تسجيل الدخول والتحقق</span>
                <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              </div>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
