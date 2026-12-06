"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";

type SubscriptionInfo = {
  store_name: string;
  plan_label: string;
  status_label: string;
  expires_label: string;
  is_demo: boolean;
};

export default function AdminSubscriptionPage() {
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.message || "تعذر تحميل بيانات الاشتراك.");
        }

        const stored = getStoredUser() as
          | {
              tenant?: {
                is_demo?: boolean;
                subscription_expires_at?: string | null;
                plan_name?: string | null;
              };
            }
          | null;

        const tenant = stored?.tenant;
        const expiresRaw =
          json?.data?.subscription_expires_at ||
          json?.data?.demo_expires_at ||
          tenant?.subscription_expires_at ||
          null;
        const expiresAt = expiresRaw ? new Date(expiresRaw) : null;
        const isDemo = Boolean(json?.data?.is_demo || tenant?.is_demo);

        if (!cancelled) {
          setInfo({
            store_name: json?.data?.store_name || "متجرك",
            plan_label: tenant?.plan_name || (isDemo ? "تجربة مجانية" : "باقة أساسية"),
            status_label: isDemo ? "تجريبي" : "نشط",
            expires_label:
              expiresAt && !Number.isNaN(expiresAt.getTime())
                ? expiresAt.toLocaleDateString("ar-SA")
                : "غير محدد — تواصل مع الدعم للترقية",
            is_demo: isDemo,
          });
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

      {!loading && !error && info && (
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
                ? "حسابك على باقة تجريبية. عند انتهاء التجربة ستحتاج لترقية الباقة لمواصلة العمل دون انقطاع."
                : "إدارة الفوترة الذاتية قيد التفعيل. يمكنك مراجعة إعدادات المتجر أو التواصل مع الدعم لترقية الباقة."}
            </p>
            <Link
              href="/admin/settings"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-white shadow-md shadow-primary/20 hover:bg-primary/90"
            >
              العودة لإعدادات المتجر
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
