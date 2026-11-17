"use client";

import { useState } from "react";
import {
  Boxes,
  ArrowRightLeft,
  PlusCircle,
  MinusCircle,
  FileCheck2,
  AlertTriangle,
  Search,
  Filter,
  Warehouse,
  History
} from "lucide-react";

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<"overview" | "audit" | "transfers" | "adjustments">("overview");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            إدارة المخازن والجرد الفعلي
          </h2>
          <p className="text-xs text-text-muted mt-1">
            متابعة حركة المخزون بين الفروع، تسوية الفروقات، وأذونات الصرف والإضافة
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all">
            <FileCheck2 className="w-4 h-4" />
            <span>بدء جرد مخزني جديد</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        {[
          { id: "overview", name: "نظرة عامة على المخازن", icon: Warehouse },
          { id: "audit", name: "سجل الجرد والمطابقة", icon: FileCheck2 },
          { id: "transfers", name: "التحويلات بين الفروع", icon: ArrowRightLeft },
          { id: "adjustments", name: "أذونات الإضافة والصرف", icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-primary text-white shadow-sm"
                  : "bg-white text-text-muted hover:bg-gray-100 hover:text-foreground border border-border"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.name}</span>
            </button>
          );
        })}
      </div>

      {/* Warehouses Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">مخزن الفرع الرئيسي</h4>
              <p className="text-[11px] text-text-muted">النرجس - القاهرة الجديدة</p>
            </div>
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Boxes className="w-5 h-5" />
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-xl font-black text-foreground">1,420 صنف مسجل</p>
            <p className="text-xs text-text-muted">إجمالي قيمة المخزون: 340,500 ج.م</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">مخزن فرع التجمع</h4>
              <p className="text-[11px] text-text-muted">شارع التسعين الشمالي</p>
            </div>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Boxes className="w-5 h-5" />
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-xl font-black text-foreground">890 صنف مسجل</p>
            <p className="text-xs text-text-muted">إجمالي قيمة المخزون: 195,000 ج.م</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">المستودع المركزي</h4>
              <p className="text-[11px] text-text-muted">المنطقة الصناعية</p>
            </div>
            <span className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Boxes className="w-5 h-5" />
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-xl font-black text-foreground">3,850 صنف بالجملة</p>
            <p className="text-xs text-text-muted">إجمالي قيمة المخزون: 1,280,000 ج.م</p>
          </div>
        </div>
      </div>

      {/* Inventory Movements Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-5">
        <h3 className="text-base font-bold text-foreground mb-4">آخر حركات الصرف والإضافة بالمخزن</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-y border-border">
              <tr>
                <th className="py-3 px-4">رقم الإذن</th>
                <th className="py-3 px-4">التاريخ</th>
                <th className="py-3 px-4">النوع</th>
                <th className="py-3 px-4">المخزن</th>
                <th className="py-3 px-4">الصنف</th>
                <th className="py-3 px-4">الكمية</th>
                <th className="py-3 px-4">المسؤول</th>
                <th className="py-3 px-4">ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              <tr className="hover:bg-gray-50/80">
                <td className="py-3 px-4 font-mono font-bold text-foreground">ADJ-0089</td>
                <td className="py-3 px-4 text-text-muted">اليوم 14:30</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                    إضافة توريد
                  </span>
                </td>
                <td className="py-3 px-4">مخزن الفرع الرئيسي</td>
                <td className="py-3 px-4 font-bold">أرز الضحى 1 كجم</td>
                <td className="py-3 px-4 text-emerald-600 font-bold">+50 كيس</td>
                <td className="py-3 px-4">محمد أحمد</td>
                <td className="py-3 px-4 text-text-muted">استلام من شركة الضحى</td>
              </tr>
              <tr className="hover:bg-gray-50/80">
                <td className="py-3 px-4 font-mono font-bold text-foreground">TRF-0042</td>
                <td className="py-3 px-4 text-text-muted">اليوم 11:15</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px]">
                    تحويل فروع
                  </span>
                </td>
                <td className="py-3 px-4">من المركزي إلى فرع التجمع</td>
                <td className="py-3 px-4 font-bold">زيت عافية 800 مل</td>
                <td className="py-3 px-4 text-blue-600 font-bold">24 زجاجة</td>
                <td className="py-3 px-4">أحمد إبراهيم</td>
                <td className="py-3 px-4 text-text-muted">تغطية نواقص الفرع</td>
              </tr>
              <tr className="hover:bg-gray-50/80">
                <td className="py-3 px-4 font-mono font-bold text-foreground">ADJ-0088</td>
                <td className="py-3 px-4 text-text-muted">أمس 18:00</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 font-bold text-[10px]">
                    صرف تالف
                  </span>
                </td>
                <td className="py-3 px-4">مخزن الفرع الرئيسي</td>
                <td className="py-3 px-4 font-bold">حليب جهينة 1 لتر</td>
                <td className="py-3 px-4 text-danger font-bold">-3 علب</td>
                <td className="py-3 px-4">محمد أحمد</td>
                <td className="py-3 px-4 text-text-muted">تلف أثناء التنزيل</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
