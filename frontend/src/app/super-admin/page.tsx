"use client";

import { useEffect, useState } from "react";

export default function SuperAdminDashboard() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);

  useEffect(() => {
    fetch("http://localhost:8001/api/analytics")
      .then(res => res.json())
      .then(data => setAnalytics(data));

    fetch("http://localhost:8001/api/system-health")
      .then(res => res.json())
      .then(data => setHealth(data));
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <h2 className="text-3xl font-bold text-foreground">اللوحة الرئيسية للمدير الخارق</h2>
      
      {/* Analytics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border transition-transform hover:-translate-y-1">
          <p className="text-text-muted text-sm font-bold mb-2">الإيرادات السنوية (ARR)</p>
          <h3 className="text-3xl font-bold text-primary">${analytics?.arr?.toLocaleString() || 0}</h3>
        </div>
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border transition-transform hover:-translate-y-1">
          <p className="text-text-muted text-sm font-bold mb-2">الإيرادات الشهرية (MRR)</p>
          <h3 className="text-3xl font-bold text-[var(--secondary-color,#ff8c00)]">${analytics?.mrr?.toLocaleString() || 0}</h3>
        </div>
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border transition-transform hover:-translate-y-1">
          <p className="text-text-muted text-sm font-bold mb-2">الشركات النشطة</p>
          <h3 className="text-3xl font-bold text-[var(--success-color,#10b981)]">{analytics?.active_tenants || 0} شركات</h3>
        </div>
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border transition-transform hover:-translate-y-1">
          <p className="text-text-muted text-sm font-bold mb-2">معدل الإلغاء (Churn)</p>
          <h3 className="text-3xl font-bold text-[var(--danger-color,#ef4444)]">{analytics?.churn_rate || 0}%</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Top Plans */}
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border">
          <h3 className="text-xl font-bold mb-6 text-foreground border-b border-border pb-3">الباقات الأكثر مبيعاً</h3>
          <div className="space-y-4">
            {analytics?.top_plans?.map((plan: any, i: number) => (
              <div key={i} className="flex justify-between items-center p-3 rounded-[var(--radius)] hover:bg-gray-50 transition-colors">
                <span className="font-bold text-gray-700">{plan.name}</span>
                <span className="bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-bold">{plan.subscribers} مشترك</span>
              </div>
            ))}
            {!analytics && <div className="text-center text-gray-400 py-4 animate-pulse">جاري التحميل...</div>}
          </div>
        </div>

        {/* System Health */}
        <div className="bg-surface p-6 rounded-2xl shadow-sm border border-border">
          <h3 className="text-xl font-bold mb-6 text-foreground border-b border-border pb-3 flex items-center justify-between">
            مراقبة الخوادم (System Health)
            {health?.database === 'connected' ? (
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-[var(--success-color,#10b981)]"></span>
              </span>
            ) : (
              <span className="h-3 w-3 rounded-full bg-[var(--danger-color,#ef4444)]"></span>
            )}
          </h3>
          <div className="space-y-6">
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-bold text-gray-600">استهلاك المعالج (CPU)</span>
                <span className="text-sm font-bold text-gray-900">{health?.cpu || '0%'}</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                <div className="bg-blue-500 h-3 transition-all duration-1000" style={{ width: health?.cpu || '0%' }}></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-bold text-gray-600">استهلاك الذاكرة (RAM)</span>
                <span className="text-sm font-bold text-gray-900">{health?.ram || '0%'}</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                <div className="bg-purple-500 h-3 transition-all duration-1000" style={{ width: health?.ram || '0%' }}></div>
              </div>
            </div>
            <div className="pt-4 mt-4 border-t border-border flex justify-between text-sm text-text-muted bg-gray-50 p-3 rounded-[var(--radius)]">
              <span>قاعدة البيانات: <strong className={health?.database === 'connected' ? 'text-[var(--success-color,#10b981)]' : 'text-[var(--danger-color,#ef4444)]'}>{health?.database}</strong></span>
              <span>آخر نسخة: {health?.last_backup?.split(' ')[1] || '--:--'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
