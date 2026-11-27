"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import PageGuard from "@/components/PageGuard";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import { API_BASE, setAuthSession } from "@/lib/api";
import { ArrowRight, Loader2 } from "lucide-react";

type PublicPlan = {
  id: number;
  slug: string;
  name: string;
  trial_days?: number;
  monthly_price?: number;
  currency?: string;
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

      <div className="max-w-lg w-full mx-auto bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
        <div className="px-8 pt-8 pb-4 text-center">
          <div className="flex justify-center mb-4">
            <MuqtarinLogo size={56} wordmarkVariant="dark" layout="stacked" />
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">ابدأ تجربتك المجانية</h2>
          <p className="text-sm text-gray-500">
            {selectedPlan
              ? `باقة ${selectedPlan.name} — ${trialDays} يوماً بدون بطاقة`
              : "اختر باقة وابدأ تجهيز متجرك"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="px-8 pb-8 space-y-4">
          {error && (
            <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2">
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">الباقة</label>
            <select
              value={planSlug}
              onChange={(e) => setPlanSlug(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary text-sm font-semibold"
            >
              {plans.length === 0 && <option value={planSlug}>{planSlug}</option>}
              {plans.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name} ({p.trial_days ?? 14} يوم تجربة)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">اسم المتجر</label>
            <input
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              placeholder="سوبر ماركت النور"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">اسم المالك</label>
            <input
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              placeholder="أحمد محمد"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">البريد الإلكتروني</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              placeholder="owner@store.com"
              dir="ltr"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">الجوال (اختياري)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              placeholder="05xxxxxxxx"
              dir="ltr"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">كلمة المرور</label>
              <input
                required
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">تأكيد كلمة المرور</label>
              <input
                required
                type="password"
                minLength={8}
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">عملة المتجر الافتراضية</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-primary text-sm font-semibold"
            >
              {["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-60 text-white py-3.5 rounded-xl text-sm font-black shadow-md flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{loading ? "جاري إنشاء الحساب..." : `بدء التجربة (${trialDays} يوماً)`}</span>
          </button>

          <p className="text-center text-xs text-gray-500">
            لديك حساب؟{" "}
            <Link href="/login" className="font-bold text-[#0A3A2C] hover:underline">
              تسجيل الدخول
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <PageGuard pageKey="auth_register">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#f9fafb]" dir="rtl">
            <Loader2 className="w-8 h-8 animate-spin text-[#0F4C3A]" />
          </div>
        }
      >
        <RegisterForm />
      </Suspense>
    </PageGuard>
  );
}
