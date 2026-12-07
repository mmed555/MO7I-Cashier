"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, CreditCard, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";
import { currencySymbol, formatArDate, formatArNumber } from "@/lib/store-currency";

type AvailablePlan = {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  monthly_price?: number | string | null;
  yearly_price?: number | string | null;
  currency?: string;
  trial_days?: number | null;
  features?: string[];
  limits?: {
    max_employees?: number | null;
    max_branches?: number | null;
    max_products?: number | null;
    max_warehouses?: number | null;
    max_invoices?: number | null;
    max_devices?: number | null;
  };
};

type SubscriptionInfo = {
  store_name: string;
  plan_id: number | null;
  plan_slug: string | null;
  plan_label: string;
  status_label: string;
  expires_label: string;
  is_demo: boolean;
  available_plans: AvailablePlan[];
};

const PLAN_LABELS: Record<string, string> = {
  starter: "الباقة الأساسية",
  basic: "الباقة الأساسية",
  growth: "باقة النمو",
  pro: "الباقة الاحترافية",
  enterprise: "باقة المؤسسات",
  demo: "تجربة مجانية",
};

function localizePlanName(slug?: string | null, name?: string | null, isDemo = false): string {
  const normalizedSlug = String(slug || "").trim().toLowerCase();
  const normalizedName = String(name || "").trim().toLowerCase();
  if (normalizedSlug && PLAN_LABELS[normalizedSlug]) return PLAN_LABELS[normalizedSlug];
  if (normalizedName && PLAN_LABELS[normalizedName]) return PLAN_LABELS[normalizedName];
  if (name && name.trim().length > 0) return name.trim();
  return isDemo ? "تجربة مجانية" : "الباقة الأساسية";
}

function buildSubscriptionInfo(data: Record<string, any> | null | undefined): SubscriptionInfo {
  const stored = getStoredUser() as
    | {
        tenant?: {
          is_demo?: boolean;
          subscription_expires_at?: string | null;
          plan_name?: string | null;
          subscription_plan?: string | null;
        };
      }
    | null;

  const tenant = stored?.tenant;
  const expiresRaw =
    data?.subscription_expires_at ||
    data?.demo_expires_at ||
    tenant?.subscription_expires_at ||
    null;
  const isDemo = Boolean(data?.is_demo ?? tenant?.is_demo);
  const planSlug = data?.plan_slug || tenant?.subscription_plan || null;
  const rawPlanName = data?.plan_name || tenant?.plan_name || null;

  return {
    store_name: data?.store_name || "متجرك",
    plan_id: data?.plan_id ?? null,
    plan_slug: planSlug,
    plan_label: localizePlanName(planSlug, rawPlanName, isDemo),
    status_label: isDemo ? "تجريبي" : "نشط",
    expires_label: expiresRaw ? formatArDate(expiresRaw) : "غير محدد — تواصل مع الدعم للترقية",
    is_demo: isDemo,
    available_plans: Array.isArray(data?.available_plans) ? data.available_plans : [],
  };
}

export default function AdminSubscriptionPage() {
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingPlanId, setSwitchingPlanId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.message || "تعذر تحميل بيانات الاشتراك.");
        }

        if (!cancelled) {
          setInfo(buildSubscriptionInfo(json?.data));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "تعذر تحميل بيانات الاشتراك.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChangePlan = async (plan: AvailablePlan) => {
    setSwitchingPlanId(plan.id);
    setError("");
    setSuccessMsg("");
    try {
      const res = await fetch(`${API_BASE}/store/subscription/change-plan`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ plan_id: plan.id, plan_slug: plan.slug }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.message || "تعذر تغيير باقة الاشتراك.");
      }
      setInfo(buildSubscriptionInfo(json?.data));
      setSuccessMsg(json?.message || "تم تحديث باقة الاشتراك بنجاح.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تغيير باقة الاشتراك.");
    } finally {
      setSwitchingPlanId(null);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/settings"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-primary" />
              الاشتراك والفوترة
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              حالة باقة متجرك، مدة التجربة، ومسار الترقية
            </p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-text-muted">
          <Loader2 className="w-5 h-5 animate-spin" />
          جاري تحميل بيانات الاشتراك...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {successMsg}
        </div>
      )}

      {!loading && info && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <ShieldCheck className="w-4 h-4 text-primary" />
                ملخص الباقة
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3 border-b border-border pb-2">
                  <dt className="text-text-muted font-semibold">المتجر</dt>
                  <dd className="font-bold text-foreground">{info.store_name}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2">
                  <dt className="text-text-muted font-semibold">الباقة</dt>
                  <dd className="font-bold text-foreground">{info.plan_label}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2">
                  <dt className="text-text-muted font-semibold">الحالة</dt>
                  <dd className="font-bold text-foreground">{info.status_label}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-text-muted font-semibold">تاريخ الانتهاء</dt>
                  <dd className="font-bold text-foreground">{info.expires_label}</dd>
                </div>
              </dl>
            </div>

            <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-3">
              <h3 className="text-sm font-bold text-foreground">الترقية والدعم</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                {info.is_demo
                  ? "حسابك على باقة تجريبية. عند انتهاء التجربة يمكنك اختيار إحدى الباقات أدناه أو التواصل مع الدعم لمواصلة العمل دون انقطاع."
                  : "يمكنك التبديل بين الباقات المتاحة مباشرة أو التواصل مع فريق الدعم لترقية حدود متجرك."}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  href="/admin/settings"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-white shadow-md shadow-primary/20 hover:bg-primary/90"
                >
                  العودة لإعدادات المتجر
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-xs font-bold text-foreground hover:bg-gray-50"
                >
                  تواصل مع فريق المبيعات والدعم
                </Link>
              </div>
            </div>
          </div>

          {info.available_plans.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-black text-foreground">الباقات المتاحة للترقية</h3>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {info.available_plans.map((plan) => {
                  const isCurrent =
                    (info.plan_id !== null && info.plan_id === plan.id) ||
                    (info.plan_slug !== null &&
                      info.plan_slug.toLowerCase() === String(plan.slug || "").toLowerCase());
                  const planCurrency = currencySymbol(plan.currency || "SAR");
                  const monthlyPrice = Number(plan.monthly_price ?? 0);

                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl border p-5 bg-white shadow-sm flex flex-col justify-between gap-4 ${
                        isCurrent ? "border-primary ring-2 ring-primary/15" : "border-border"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-black text-sm text-foreground">
                            {localizePlanName(plan.slug, plan.name)}
                          </h4>
                          {isCurrent && (
                            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                              الباقة الحالية
                            </span>
                          )}
                        </div>
                        {plan.description && (
                          <p className="text-xs text-text-muted leading-relaxed">{plan.description}</p>
                        )}
                        <div className="pt-1 text-lg font-black text-foreground">
                          {monthlyPrice > 0
                            ? `${formatArNumber(monthlyPrice)} ${planCurrency} / شهرياً`
                            : "مجاناً"}
                        </div>
                        {plan.limits && (
                          <ul className="space-y-1 pt-2 text-[11px] text-text-muted border-t border-border">
                            {plan.limits.max_branches != null && (
                              <li>الفروع المسموحة: {formatArNumber(plan.limits.max_branches)}</li>
                            )}
                            {plan.limits.max_employees != null && (
                              <li>الموظفون المسموحون: {formatArNumber(plan.limits.max_employees)}</li>
                            )}
                            {plan.limits.max_products != null && (
                              <li>الأصناف المسموحة: {formatArNumber(plan.limits.max_products)}</li>
                            )}
                          </ul>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isCurrent || switchingPlanId === plan.id}
                        onClick={() => handleChangePlan(plan)}
                        className={`w-full rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                          isCurrent
                            ? "bg-gray-100 text-text-muted cursor-default"
                            : "bg-primary text-white hover:bg-primary/90 cursor-pointer disabled:opacity-50"
                        }`}
                      >
                        {switchingPlanId === plan.id
                          ? "جاري التحديث..."
                          : isCurrent
                          ? "باقتك النشطة حالياً"
                          : "اختيار هذه الباقة"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

