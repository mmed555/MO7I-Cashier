"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { AuthShell, FieldError, FieldLabel } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API_BASE } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentMessage(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setError("يرجى إدخال البريد الإلكتروني.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("يرجى إدخال بريد إلكتروني صالح.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email: trimmed }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const firstErr =
          data?.errors && typeof data.errors === "object"
            ? Object.values(data.errors as Record<string, string[]>).flat()[0]
            : null;
        throw new Error(firstErr || data?.message || "تعذر إرسال رابط إعادة التعيين.");
      }

      setSentMessage(
        data?.message ||
          "إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال تعليمات إعادة تعيين كلمة المرور."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء معالجة الطلب.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="استعادة الحساب"
      title="نسيت كلمة المرور؟"
      subtitle="أدخل البريد الإلكتروني المرتبط بحسابك وسنرسل لك تعليمات ورابط إعادة تعيين كلمة المرور."
      footer={
        <p>
          تذكرت كلمة المرور؟{" "}
          <Link href="/login" className="font-bold text-[#0A3A2C] hover:underline underline-offset-4">
            العودة لتسجيل الدخول
          </Link>
        </p>
      }
    >
      {sentMessage ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 text-sm text-[#0A3A2C] flex items-start gap-3">
            <CheckCircle2 className="size-5 shrink-0 mt-0.5 text-[#16A34A]" />
            <div className="space-y-1">
              <p className="font-bold">تم استلام الطلب بنجاح</p>
              <p className="text-xs leading-relaxed text-[#0F4C3A]/90">{sentMessage}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Link
              href={`/reset-password?email=${encodeURIComponent(email.trim())}`}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-4 text-sm font-black text-white hover:bg-[#0A3A2C] transition-colors"
            >
              <span>لدي رمز إعادة التعيين</span>
              <ArrowLeft className="size-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              العودة لتسجيل الدخول
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FieldError message={error} />

          <div>
            <FieldLabel htmlFor="reset-email">البريد الإلكتروني</FieldLabel>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                id="reset-email"
                type="email"
                inputMode="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@store.com"
                className="h-11 rounded-lg bg-white pl-10"
                autoComplete="email"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-lg text-sm font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            <span>{loading ? "جاري الإرسال..." : "إرسال رابط إعادة التعيين"}</span>
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
