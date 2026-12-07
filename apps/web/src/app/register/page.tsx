"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { AuthSelect, AuthShell, FieldError, FieldLabel } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API_BASE, setAuthSession } from "@/lib/api";
import { cn } from "@/lib/utils";

type PublicPlan = {
  id: number;
  slug: string;
  name: string;
  trial_days?: number;
};

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planFromQuery = (searchParams.get("plan") || "starter").toLowerCase();
  const cycle = searchParams.get("cycle") === "yearly" ? "yearly" : "monthly";

  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [planSlug, setPlanSlug] = useState(planFromQuery);
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [storeName, setStoreName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setPlanSlug(planFromQuery);
  }, [planFromQuery]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/public/plans`, { headers: { Accept: "application/json" } });
        const json = await res.json();
        const list: PublicPlan[] = Array.isArray(json?.data) ? json.data : [];
        if (!cancelled) {
          setPlans(list);
          if (!list.some((p) => p.slug === planFromQuery) && list[0]?.slug) {
            setPlanSlug(list[0].slug);
          }
        }
      } catch {
        if (!cancelled) setPlans([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [planFromQuery]);

  const selectedPlan = plans.find((p) => p.slug === planSlug) || plans[0];
  const trialDays = selectedPlan?.trial_days ?? 14;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (!storeName.trim() || storeName.trim().length < 2) {
      nextErrors.store_name = "اسم المتجر مطلوب (حرفان على الأقل).";
    }
    if (!ownerName.trim()) {
      nextErrors.owner_name = "اسم المالك مطلوب.";
    }
    if (!email.trim()) {
      nextErrors.email = "البريد الإلكتروني مطلوب.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "يرجى إدخال بريد إلكتروني صالح.";
    }
    if (!password) {
      nextErrors.password = "كلمة المرور مطلوبة.";
    } else if (password.length < 8) {
      nextErrors.password = "كلمة المرور يجب أن تكون 8 أحرف على الأقل.";
    }
    if (!passwordConfirmation) {
      nextErrors.password_confirmation = "تأكيد كلمة المرور مطلوب.";
    } else if (password !== passwordConfirmation) {
      nextErrors.password_confirmation = "تأكيد كلمة المرور غير متطابق.";
    }
    if (!agreedToTerms) {
      nextErrors.terms = "يجب الموافقة على شروط الاستخدام وسياسة الخصوصية للمتابعة.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("يرجى تصحيح الحقول المحددة أدناه.");
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/signup-trial`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          owner_name: ownerName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          store_name: storeName.trim(),
          password,
          password_confirmation: passwordConfirmation,
          plan_slug: planSlug,
          billing_cycle: cycle,
          currency,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token || !data?.user) {
        if (data?.errors && typeof data.errors === "object") {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(data.errors as Record<string, string[]>)) {
            if (Array.isArray(messages) && messages[0]) {
              mapped[key] = messages[0];
            }
          }
          setFieldErrors(mapped);
        }
        throw new Error(data?.message || "تعذر إنشاء الحساب التجريبي.");
      }

      setAuthSession(data.token, data.user, data.tenant?.id ?? data.user.tenant_id);
      router.replace("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء التسجيل");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow={`تجربة ${trialDays} يوماً · بدون بطاقة`}
      title="إنشاء حساب متجرك"
      subtitle={
        selectedPlan
          ? `باقة ${selectedPlan.name}. بعد التسجيل نرشدك لتجهيز الاسم والعملة والضريبة.`
          : "اختر الباقة وأكمل بيانات المالك لفتح تجربتك فوراً."
      }
      footer={
        <p>
          لديك حساب؟{" "}
          <Link href="/login" className="font-bold text-[#0A3A2C] hover:underline underline-offset-4">
            تسجيل الدخول
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FieldError message={error} />

        <div>
          <FieldLabel htmlFor="plan">الباقة</FieldLabel>
          <AuthSelect
            id="plan"
            value={planSlug}
            onChange={(e) => {
              setPlanSlug(e.target.value);
              clearFieldError("plan_slug");
            }}
            aria-label="اختر الباقة"
          >
            {plans.length === 0 && <option value={planSlug}>{planSlug}</option>}
            {plans.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name} · {p.trial_days ?? 14} يوم تجربة
              </option>
            ))}
          </AuthSelect>
          {fieldErrors.plan_slug && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.plan_slug}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="storeName">اسم المتجر</FieldLabel>
          <Input
            id="storeName"
            required
            value={storeName}
            onChange={(e) => {
              setStoreName(e.target.value);
              clearFieldError("store_name");
            }}
            placeholder="مثلاً: سوبر ماركت النور"
            className={cn("h-11 rounded-lg bg-white", fieldErrors.store_name && "border-rose-400")}
            autoComplete="organization"
          />
          {fieldErrors.store_name && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.store_name}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="ownerName">اسم المالك</FieldLabel>
          <Input
            id="ownerName"
            required
            value={ownerName}
            onChange={(e) => {
              setOwnerName(e.target.value);
              clearFieldError("owner_name");
            }}
            placeholder="الاسم الظاهر في الفواتير"
            className={cn("h-11 rounded-lg bg-white", fieldErrors.owner_name && "border-rose-400")}
            autoComplete="name"
          />
          {fieldErrors.owner_name && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.owner_name}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="email">البريد الإلكتروني</FieldLabel>
          <Input
            id="email"
            required
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError("email");
            }}
            placeholder="owner@store.com"
            className={cn("h-11 rounded-lg bg-white", fieldErrors.email && "border-rose-400")}
            dir="ltr"
            autoComplete="email"
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="phone" hint="اختياري">
            الجوال
          </FieldLabel>
          <Input
            id="phone"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              clearFieldError("phone");
            }}
            placeholder="05xxxxxxxx"
            className={cn("h-11 rounded-lg bg-white", fieldErrors.phone && "border-rose-400")}
            dir="ltr"
            autoComplete="tel"
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.phone}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel htmlFor="password">كلمة المرور</FieldLabel>
            <Input
              id="password"
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
              className={cn("h-11 rounded-lg bg-white", fieldErrors.password && "border-rose-400")}
              autoComplete="new-password"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.password}</p>
            )}
          </div>
          <div>
            <FieldLabel htmlFor="passwordConfirmation">تأكيد كلمة المرور</FieldLabel>
            <Input
              id="passwordConfirmation"
              required
              type="password"
              minLength={8}
              value={passwordConfirmation}
              onChange={(e) => {
                setPasswordConfirmation(e.target.value);
                clearFieldError("password_confirmation");
              }}
              className={cn("h-11 rounded-lg bg-white", fieldErrors.password_confirmation && "border-rose-400")}
              autoComplete="new-password"
            />
            {fieldErrors.password_confirmation && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.password_confirmation}</p>
            )}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="currency">عملة المتجر</FieldLabel>
          <AuthSelect
            id="currency"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              clearFieldError("currency");
            }}
          >
            {["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </AuthSelect>
          {fieldErrors.currency && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.currency}</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => {
                setAgreedToTerms(e.target.checked);
                clearFieldError("terms");
              }}
              className="mt-0.5 size-4 rounded border-slate-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
            />
            <span className="leading-relaxed">
              أوافق على{" "}
              <Link href="/terms" className="font-bold text-[#0A3A2C] underline underline-offset-2">
                شروط الاستخدام
              </Link>{" "}
              و{" "}
              <Link href="/privacy" className="font-bold text-[#0A3A2C] underline underline-offset-2">
                سياسة الخصوصية
              </Link>
              .
            </span>
          </label>
          {fieldErrors.terms && (
            <p className="mt-1.5 text-xs font-semibold text-rose-600">{fieldErrors.terms}</p>
          )}
        </div>

        <Button
          type="submit"
          disabled={loading}
          className={cn(
            "w-full h-12 rounded-lg text-sm font-black shadow-md shadow-[#0F4C3A]/20",
            "bg-[#0F4C3A] hover:bg-[#0A3A2C]"
          )}
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : null}
          <span>{loading ? "جاري إنشاء الحساب..." : `بدء التجربة · ${trialDays} يوماً`}</span>
        </Button>

        <p className="text-[11px] text-slate-500 text-center leading-relaxed">
          يمكنك إلغاء التجربة أو تعديل الباقة في أي وقت من إعدادات المتجر.
        </p>
      </form>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <PageGuard pageKey="auth_register">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]" dir="rtl">
            <Loader2 className="size-8 animate-spin text-[#0F4C3A]" />
          </div>
        }
      >
        <RegisterForm />
      </Suspense>
    </PageGuard>
  );
}
