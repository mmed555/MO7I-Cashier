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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirmation) {
      setError("تأكيد كلمة المرور غير متطابق.");
      return;
    }
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/signup-trial`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          owner_name: ownerName,
          email,
          phone: phone || null,
          store_name: storeName,
          password,
          password_confirmation: passwordConfirmation,
          plan_slug: planSlug,
          billing_cycle: cycle,
          currency,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token || !data?.user) {
        const firstError =
          data?.errors && typeof data.errors === "object"
            ? Object.values(data.errors as Record<string, string[]>).flat()[0]
            : null;
        throw new Error(firstError || data?.message || "تعذر إنشاء الحساب التجريبي.");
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
            onChange={(e) => setPlanSlug(e.target.value)}
            aria-label="اختر الباقة"
          >
            {plans.length === 0 && <option value={planSlug}>{planSlug}</option>}
            {plans.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name} · {p.trial_days ?? 14} يوم تجربة
              </option>
            ))}
          </AuthSelect>
        </div>

        <div>
          <FieldLabel htmlFor="storeName">اسم المتجر</FieldLabel>
          <Input
            id="storeName"
            required
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            placeholder="مثلاً: سوبر ماركت النور"
            className="h-11 rounded-lg bg-white"
            autoComplete="organization"
          />
        </div>

        <div>
          <FieldLabel htmlFor="ownerName">اسم المالك</FieldLabel>
          <Input
            id="ownerName"
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="الاسم الظاهر في الفواتير"
            className="h-11 rounded-lg bg-white"
            autoComplete="name"
          />
        </div>

        <div>
          <FieldLabel htmlFor="email">البريد الإلكتروني</FieldLabel>
          <Input
            id="email"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@store.com"
            className="h-11 rounded-lg bg-white"
            dir="ltr"
            autoComplete="email"
          />
        </div>

        <div>
          <FieldLabel htmlFor="phone" hint="اختياري">
            الجوال
          </FieldLabel>
          <Input
            id="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="05xxxxxxxx"
            className="h-11 rounded-lg bg-white"
            dir="ltr"
            autoComplete="tel"
          />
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
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-lg bg-white"
              autoComplete="new-password"
            />
          </div>
          <div>
            <FieldLabel htmlFor="passwordConfirmation">تأكيد كلمة المرور</FieldLabel>
            <Input
              id="passwordConfirmation"
              required
              type="password"
              minLength={8}
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              className="h-11 rounded-lg bg-white"
              autoComplete="new-password"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="currency">عملة المتجر</FieldLabel>
          <AuthSelect
            id="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </AuthSelect>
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
          بالتسجيل توافق على متابعة إعداد المتجر في الخطوة التالية. يمكنك الإلغاء قبل انتهاء التجربة.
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
