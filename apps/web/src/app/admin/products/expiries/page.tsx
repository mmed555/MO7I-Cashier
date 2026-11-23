"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  AlertTriangle,
  ArrowRight,
  Search,
  Filter,
  Package,
  Layers,
  Sparkles,
  CheckCircle2,
  Clock,
  Download
} from "lucide-react";

export default function ExpiriesPage() {
  const [filterState, setFilterState] = useState("all");

  const batches = [
    {
      id: "BATCH-2026-08",
      productName: "حليب جهينة كامل الدسم 1 لتر",
      barcode: "622114400789",
      productionDate: "2026-08-15",
      expiryDate: "2026-10-15",
      daysLeft: 27,
      stock: 8,
      unit: "علبة",
      status: "critical", // Less than 30 days
    },
    {
      id: "BATCH-2026-05",
      productName: "جبنة دومتي فيتا 500 جم",
      barcode: "622114400654",
      productionDate: "2026-06-01",
      expiryDate: "2026-11-20",
      daysLeft: 63,
      stock: 28,
      unit: "علبة",
      status: "warning", // Less than 90 days
    },
    {
      id: "BATCH-2026-01",
      productName: "صلصة هاينز 360 جم",
      barcode: "622114400222",
      productionDate: "2026-03-01",
      expiryDate: "2027-03-01",
      daysLeft: 164,
      stock: 40,
      unit: "برطمان",
      status: "good",
    },
    {
      id: "BATCH-2026-09",
      productName: "زبادي جهينة طبيعي 105 جم",
      barcode: "622114400551",
      productionDate: "2026-09-10",
      expiryDate: "2026-09-24",
      daysLeft: 6,
      stock: 14,
      unit: "علبة",
      status: "urgent", // Less than 10 days
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              متابعة تواريخ الصلاحية والتشغيلات (FIFO)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              تتبع أرقام التشغيلات (Batches)، تنبيهات قرب الانتهاء، وسياسة صرف الأقدم أولاً
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all">
            <Download className="w-4 h-4" />
            <span>تصدير تقرير الصلاحيات</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-red-50 border border-red-200 p-5 rounded-2xl text-red-900">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">أصناف حرجة (أقل من 15 يوم)</span>
            <AlertTriangle className="w-5 h-5 text-danger" />
          </div>
          <span className="text-2xl font-black text-danger block mt-1">1 صنف (14 قطعة)</span>
          <p className="text-[11px] text-red-700 mt-1">يلزم عمل عروض ترويجية فورية للتصريف</p>
        </div>

        <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl text-amber-900">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">تنبيه قرب انتهاء (أقل من 30 يوم)</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <span className="text-2xl font-black text-amber-700 block mt-1">1 صنف (8 قطع)</span>
          <p className="text-[11px] text-amber-800 mt-1">متابعة سريعة مع الكاشير</p>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl text-emerald-900">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">صلاحية آمنة (أكثر من 90 يوم)</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <span className="text-2xl font-black text-emerald-700 block mt-1">94% من إجمالي المخزن</span>
          <p className="text-[11px] text-emerald-800 mt-1">المخزون في حالة ممتازة</p>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم التشغيلة (Batch)</th>
                <th className="py-3.5 px-4">اسم الصنف</th>
                <th className="py-3.5 px-4">الباركود</th>
                <th className="py-3.5 px-4">تاريخ الإنتاج</th>
                <th className="py-3.5 px-4">تاريخ الانتهاء</th>
                <th className="py-3.5 px-4">الأيام المتبقية</th>
                <th className="py-3.5 px-4">الكمية بالمخزن</th>
                <th className="py-3.5 px-4">حالة الصلاحية</th>
                <th className="py-3.5 px-4 text-center">إجراء مقترح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {batches.map((b, i) => (
                <tr key={i} className="hover:bg-gray-50/80">
                  <td className="py-3.5 px-4 font-mono font-bold">{b.id}</td>
                  <td className="py-3.5 px-4 font-bold text-foreground">{b.productName}</td>
                  <td className="py-3.5 px-4 font-mono text-text-muted">{b.barcode}</td>
                  <td className="py-3.5 px-4 text-text-muted">{b.productionDate}</td>
                  <td className="py-3.5 px-4 font-bold text-foreground">{b.expiryDate}</td>
                  <td className="py-3.5 px-4 font-black">
                    {b.daysLeft <= 10 ? (
                      <span className="text-danger">{b.daysLeft} أيام فقط</span>
                    ) : b.daysLeft <= 30 ? (
                      <span className="text-amber-600">{b.daysLeft} يوماً</span>
                    ) : (
                      <span className="text-emerald-600">{b.daysLeft} يوماً</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-bold">
                    {b.stock} {b.unit}
                  </td>
                  <td className="py-3.5 px-4">
                    {b.status === "urgent" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-danger border border-red-300 animate-pulse">
                        حرج جداً
                      </span>
                    )}
                    {b.status === "critical" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        قريب الانتهاء
                      </span>
                    )}
                    {b.status === "warning" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        متوسط الصلاحية
                      </span>
                    )}
                    {b.status === "good" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        صلاحية كافية
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {b.daysLeft <= 10 ? (
                      <button className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-[10px]">
                        تخفيض سعر / عرض
                      </button>
                    ) : (
                      <span className="text-text-muted text-[11px]">صرف عادي (FIFO)</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
