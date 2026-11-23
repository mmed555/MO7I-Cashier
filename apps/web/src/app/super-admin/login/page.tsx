"use client";

import { useState } from "react";
import { Lock, Mail, ArrowLeft } from "lucide-react";

export default function SuperAdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      window.location.href = "/super-admin";
    }, 1500);
  };

  return (
    <div className="fixed inset-0 min-h-screen flex items-center justify-center bg-[var(--bg-color,#f9fafb)] p-4 z-[100]" dir="rtl">
      <div className="bg-surface p-10 rounded-3xl shadow-2xl border border-border w-full max-w-md animate-in fade-in zoom-in-95 duration-500">
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-primary text-white rounded-3xl flex items-center justify-center text-3xl font-black mx-auto mb-6 shadow-xl shadow-primary/30 transform rotate-3 hover:rotate-0 transition-transform duration-300">
            CA
          </div>
          <h1 className="text-3xl font-black text-foreground">المدير الخارق</h1>
          <p className="text-sm text-text-muted mt-3">الرجاء إدخال بيانات الدخول للصلاحيات المركزية</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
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

          <button 
            type="submit" 
            disabled={loading}
            className="group w-full bg-primary text-white py-4 rounded-[var(--radius)] font-bold hover:bg-primary/90 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex justify-center items-center h-14 mt-8"
          >
            {loading ? (
              <span className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <div className="flex items-center gap-2">
                <span>دخول آمن</span>
                <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              </div>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
