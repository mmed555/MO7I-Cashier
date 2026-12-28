"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { AuthShell, FieldError, FieldLabel } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API_BASE } from "@/lib/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const initialEmail = searchParams.get("email") || "";

  const [email, setEmail] = useState(initialEmail);
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
    if (initialToken) setToken(initialToken);
  }, [initialEmail, initialToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("يرجى إدخال بريد إلكتروني صالح.");
      return;
    }
    if (!token.trim()) {
      setError("رمز إعادة تعيين كلمة المرور مطلوب. تأكد من فتح الرابط المرسل إلى بريدك.");
      return;
    }
    if (password.length < 8) {
      setError("كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.");
      return;
    }
    if (password !== passwordConfirmation) {
      setError("تأكيد كلمة المرور غير متطابق.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          token: token.trim(),
          password,
          password_confirmation: passwordConfirmation,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const firstErr =
          data?.errors && typeof data.errors === "object"
            ? Object.values(data.errors as Record<string, string[]>).flat()[0]
            : null;
        throw new Error(firstErr || data?.message || "تعذر تحديث كلمة المرور.");
      }

      setSuccessMessage(data?.message || "تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء إعادة تعيين كلمة المرور.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="إعادة تعيين كلمة المرور"
      title="تعيين كلمة مرور جديدة"
      subtitle="أدخل كلمة المرور الجديدة لحسابك ثم سجّل الدخول مباشرة."
      footer={
        <p>
          تحتاج إلى رابط جديد؟{" "}
          <Link href="/forgot-password" className="font-bold text-[#0A3A2C] hover:underline underline-offset-4">
            طلب رابط استعادة
          </Link>
        </p>
      }
    >
      {successMessage ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 text-sm text-[#0A3A2C] flex items-start gap-3">
            <CheckCircle2 className="size-5 shrink-0 mt-0.5 text-[#16A34A]" />
            <div className="space-y-1">
              <p className="font-bold">تم تغيير كلمة المرور</p>
              <p className="text-xs leading-relaxed text-[#0F4C3A]/90">{successMessage}</p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-4 text-sm font-black text-white hover:bg-[#0A3A2C] transition-colors"
          >
            <span>الانتقال لتسجيل الدخول</span>
            <ArrowLeft className="size-4" />
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FieldError message={error} />

          <div>
            <FieldLabel htmlFor="reset-email">البريد الإلكتروني</FieldLabel>
            <Input
              id="reset-email"
              type="email"
              inputMode="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@store.com"
              className="h-11 rounded-lg bg-white"
              autoComplete="email"
            />
          </div>

          <div>
            <FieldLabel htmlFor="reset-token">رمز الاستعادة</FieldLabel>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                id="reset-token"
                type="text"
                required
                dir="ltr"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="الرمز المرسل إلى بريدك الإلكتروني"
                className="h-11 rounded-lg bg-white pl-10 font-mono text-base sm:text-xs"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="new-password">كلمة المرور الجديدة</FieldLabel>
            <Input
              id="new-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8 أحرف على الأقل"
              className="h-11 rounded-lg bg-white"
              autoComplete="new-password"
            />
          </div>

          <div>
            <FieldLabel htmlFor="confirm-password">تأكيد كلمة المرور الجديدة</FieldLabel>
            <Input
              id="confirm-password"
              type="password"
              required
              minLength={8}
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              placeholder="أعد كتابة كلمة المرور"
              className="h-11 rounded-lg bg-white"
              autoComplete="new-password"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-lg text-sm font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            <span>{loading ? "جاري التحديث..." : "حفظ كلمة المرور الجديدة"}</span>
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]" dir="rtl">
          <Loader2 className="size-8 animate-spin text-[#0F4C3A]" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
