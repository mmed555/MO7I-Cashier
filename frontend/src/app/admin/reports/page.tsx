"use client";

import { useState } from "react";
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Package,
  Calendar,
  Download,
  Filter,
  Users,
  Award
} from "lucide-react";

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            التقارير المالية والتحليلات الشاملة
          </h2>
          <p className="text-xs text-text-muted mt-1">
            تقارير الأرباح والخسائر، الأصناف الأكثر مبيعاً، وتحليل كفاءة الكاشيرية
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all">
            <Download className="w-4 h-4" />
            <span>تصدير تقرير شامل (PDF / Excel)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" /> الأصناف الأكثر مبيعاً هذا الشهر
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { name: "سكر الأسرة 1 كجم", sold: "450 كيس", revenue: "12,150 ج.م" },
              { name: "حليب جهينة 1 لتر", sold: "320 علبة", revenue: "13,440 ج.م" },
              { name: "أرز الضحى 1 كجم", sold: "280 كيس", revenue: "9,660 ج.م" },
              { name: "زيت عافية 800 مل", sold: "190 زجاجة", revenue: "14,820 ج.م" },
            ].map((item, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-gray-50">
                <span className="font-bold">{item.name}</span>
                <span className="text-text-muted">{item.sold} ({item.revenue})</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-500" /> تقرير إنتاجية الكاشيرية
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { name: "أحمد علي", invoices: "1,240 فاتورة", total: "105,400 ج.م" },
              { name: "سارة محمود", invoices: "980 فاتورة", total: "78,200 ج.م" },
            ].map((cashier, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-gray-50">
                <span className="font-bold">{cashier.name}</span>
                <span className="text-emerald-600 font-bold">{cashier.total}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-500" /> ملخص قائمة الدخل (الشهر الحالي)
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between p-2 rounded-lg bg-gray-50 font-semibold">
              <span>إجمالي المبيعات</span>
              <span className="font-bold">183,600 ج.م</span>
            </div>
            <div className="flex justify-between p-2 rounded-lg bg-gray-50 font-semibold text-text-muted">
              <span>تكلفة البضاعة المباعة (COGS)</span>
              <span>-138,000 ج.م</span>
            </div>
            <div className="flex justify-between p-2 rounded-lg bg-gray-50 font-semibold text-danger">
              <span>المصروفات التشغيلية والنثرية</span>
              <span>-8,400 ج.م</span>
            </div>
            <div className="flex justify-between p-2 rounded-lg bg-emerald-50 text-emerald-800 font-black border border-emerald-200">
              <span>صافي الأرباح المحققة</span>
              <span className="text-sm">37,200 ج.م</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
