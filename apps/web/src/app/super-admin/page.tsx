"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { 
  Users, 
  CreditCard, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle2, 
  Activity, 
  ArrowUpRight, 
  RefreshCw,
  Clock,
  ShieldAlert,
  Server
} from "lucide-react";
import { 
  superAdminApi, 
  type SaaSAnalyticsResponse, 
  type SystemHealthResponse 
} from "@/lib/super-admin-api";
import { formatSubscriptionEnd } from "@/lib/format-subscription-end";

export default function SuperAdminDashboard() {
  const [analytics, setAnalytics] = useState<SaaSAnalyticsResponse | null>(null);
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [analyticsRes, healthRes] = await Promise.allSettled([
        superAdminApi.getAnalytics(),
        superAdminApi.getSystemHealth(),
      ]);

      if (analyticsRes.status === "fulfilled") {
        setAnalytics(analyticsRes.value);
      }
      if (healthRes.status === "fulfilled") {
        setHealth(healthRes.value);
      }
    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-8" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-black text-[var(--mq-text,#1F2937)]">
            ماذا يحتاج انتباهك الآن؟
          </h2>
          <p className="text-[var(--mq-text-muted,#4B5563)] text-sm mt-1">
            مؤشرات النمو، صحة الخوادم، وتنبيهات تجديد الاشتراكات.
          </p>
        </div>

        <button
          onClick={fetchDashboardData}
          className="inline-flex items-center gap-2 min-h-11 px-4 py-2.5 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/15 bg-white hover:bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text,#1F2937)] font-bold text-sm transition-colors self-start md:self-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          تحديث المؤشرات
        </button>
      </div>

      {/* Main SaaS Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        {/* ARR */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs hover:border-primary/40 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">الإيرادات السنوية (ARR)</span>
            <span className="p-2 bg-[#ECFDF5] text-primary rounded-xl">
              <TrendingUp className="w-5 h-5" />
            </span>
          </div>
          <div className="text-3xl font-black text-gray-900">
            ${analytics?.arr?.toLocaleString() || "0"}
          </div>
          <div className="text-xs text-primary mt-2 font-bold flex items-center gap-1">
            <span>معدل نمو مستقر</span>
          </div>
        </div>

        {/* MRR */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs hover:border-amber-300 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">الإيرادات الشهرية (MRR)</span>
            <span className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <CreditCard className="w-5 h-5" />
            </span>
          </div>
          <div className="text-3xl font-black text-gray-900">
            ${analytics?.mrr?.toLocaleString() || "0"}
          </div>
          <div className="text-xs text-gray-400 mt-2">
            مجموع الاشتراكات النشطة شهرياً
          </div>
        </div>

        {/* Active Tenants */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs hover:border-blue-300 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">الشركات المشتركة</span>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Users className="w-5 h-5" />
            </span>
          </div>
          <div className="text-3xl font-black text-gray-900">
            {analytics?.active_tenants || 0}{" "}
            <span className="text-sm font-normal text-gray-500">نشطة</span>
          </div>
          <div className="text-xs text-gray-400 mt-2">
            من إجمالي {analytics?.total_tenants || analytics?.active_tenants || 0} حساب مسجل
          </div>
        </div>

        {/* Churn Rate */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs hover:border-rose-300 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">معدل الإلغاء (Churn)</span>
            <span className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <ShieldAlert className="w-5 h-5" />
            </span>
          </div>
          <div className="text-3xl font-black text-gray-900">
            {analytics?.churn_rate || 0}%
          </div>
          <div className="text-xs text-gray-400 mt-2">
            ضمن المعدل الصحي للسوق
          </div>
        </div>
      </div>

      {/* Renewal Alerts / Grace Period */}
      {((analytics?.expiring_renewals && analytics.expiring_renewals.length > 0) ||
        (analytics?.grace_period_tenants && analytics.grace_period_tenants.length > 0)) && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              تنبيهات تجديد الاشتراكات وفترات السماح القريبة
            </h3>
            <Link
              href="/super-admin/billing"
              className="text-xs font-bold text-amber-800 hover:underline flex items-center gap-1"
            >
              عرض سجل الفواتير <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analytics.expiring_renewals?.map((item, idx) => (
              <div
                key={idx}
                className="bg-white p-4 rounded-xl border border-amber-200/60 flex items-center justify-between text-sm"
              >
                <div>
                  <div className="font-bold text-gray-900">{item.tenant_name}</div>
                  <div className="text-xs text-gray-400 font-mono">
                    ينتهي: {formatSubscriptionEnd(item.subscription_expires_at)}
                  </div>
                </div>
                <span className="px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-bold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> متبقي {item.days_remaining} يوم
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two Column Grid: Top Plans & Live Health Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Top Plans */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-primary" />
                الباقات الأكثر اشتراكاً
              </h3>
              <Link
                href="/super-admin/plans"
                className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
              >
                إدارة الباقات <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {analytics?.top_plans?.map((plan, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/70 hover:bg-gray-100/70 transition-colors"
                >
                  <span className="font-bold text-gray-800">{plan.name}</span>
                  <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold">
                    {plan.subscribers} مشترك
                  </span>
                </div>
              ))}

              {(!analytics?.top_plans || analytics.top_plans.length === 0) && (
                <div className="text-center text-gray-400 py-6 text-sm">
                  لا توجد إحصائيات باقات مسجلة حالياً.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Real System Health Summary */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-500" />
                مراقبة صحة الخوادم (System Health)
              </h3>
              <Link
                href="/super-admin/health"
                className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
              >
                شاشة الخوادم والنسخ <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-5">
              {/* CPU */}
              <div>
                <div className="flex justify-between mb-1.5 text-xs font-bold">
                  <span className="text-gray-600">استهلاك المعالج (CPU)</span>
                  <span className="text-gray-900 font-mono">{health?.cpu || "0%"}</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-indigo-500 h-2.5 transition-all duration-700"
                    style={{ width: health?.cpu || "0%" }}
                  />
                </div>
              </div>

              {/* RAM */}
              <div>
                <div className="flex justify-between mb-1.5 text-xs font-bold">
                  <span className="text-gray-600">استهلاك الذاكرة (RAM)</span>
                  <span className="text-gray-900 font-mono">{health?.ram || "0%"}</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-purple-500 h-2.5 transition-all duration-700"
                    style={{ width: health?.ram || "0%" }}
                  />
                </div>
              </div>

              {/* Status Row */}
              <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-gray-500 block mb-1">قاعدة البيانات:</span>
                  <span
                    className={`font-bold flex items-center gap-1.5 ${
                      health?.database === "connected" ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        health?.database === "connected" ? "bg-green-500 animate-pulse" : "bg-red-500"
                      }`}
                    />
                    {health?.database === "connected" ? "متصلة ومستقرة" : "غير متصلة"}
                  </span>
                </div>

                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-gray-500 block mb-1">آخر نسخة احتياطية:</span>
                  <span className="font-bold text-gray-800 font-mono">
                    {health?.last_backup ? health.last_backup.split(" ")[0] : "مجدولة يومياً"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
