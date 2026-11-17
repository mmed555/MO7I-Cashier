"use client";

import { useState } from "react";
import {
  Truck,
  Plus,
  Search,
  Receipt,
  Building2,
  Phone,
  DollarSign,
  Calendar,
  CheckCircle2
} from "lucide-react";

export default function PurchasesPage() {
  const [activeTab, setActiveTab] = useState<"invoices" | "suppliers">("invoices");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            إدارة المشتريات والموردين
          </h2>
          <p className="text-xs text-text-muted mt-1">
            تسجيل فواتير الشراء الواردة، متابعة مديونيات الموردين، وإصدار أوامر الشراء
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all">
            <Plus className="w-4 h-4" />
            <span>تسجيل فاتورة شراء واردة</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab("invoices")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "invoices" ? "bg-primary text-white shadow-sm" : "bg-white text-text-muted border border-border"
          }`}
        >
          فواتير المشتريات الواردة
        </button>
        <button
          onClick={() => setActiveTab("suppliers")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "suppliers" ? "bg-primary text-white shadow-sm" : "bg-white text-text-muted border border-border"
          }`}
        >
          سجل الموردين والشركات
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-y border-border">
              <tr>
                <th className="py-3.5 px-4">رقم الفاتورة</th>
                <th className="py-3.5 px-4">المورد / الشركة</th>
                <th className="py-3.5 px-4">تاريخ التوريد</th>
                <th className="py-3.5 px-4">المخزن المستلم</th>
                <th className="py-3.5 px-4">إجمالي الفاتورة</th>
                <th className="py-3.5 px-4">المدفوع</th>
                <th className="py-3.5 px-4">المتبقي (آجل)</th>
                <th className="py-3.5 px-4">حالة السداد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              <tr className="hover:bg-gray-50/80">
                <td className="py-3.5 px-4 font-mono font-bold">PUR-2026-012</td>
                <td className="py-3.5 px-4 font-bold text-foreground">شركة جهينة للصناعات الغذائية</td>
                <td className="py-3.5 px-4 text-text-muted">17 سبتمبر 2026</td>
                <td className="py-3.5 px-4">مخزن الفرع الرئيسي</td>
                <td className="py-3.5 px-4 font-bold">18,500.00 ج.م</td>
                <td className="py-3.5 px-4 text-emerald-600 font-bold">10,000.00 ج.م</td>
                <td className="py-3.5 px-4 text-danger font-bold">8,500.00 ج.م</td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    سداد جزئي
                  </span>
                </td>
              </tr>
              <tr className="hover:bg-gray-50/80">
                <td className="py-3.5 px-4 font-mono font-bold">PUR-2026-011</td>
                <td className="py-3.5 px-4 font-bold text-foreground">شركة الضحى للأرز والحبوب</td>
                <td className="py-3.5 px-4 text-text-muted">15 سبتمبر 2026</td>
                <td className="py-3.5 px-4">المستودع المركزي</td>
                <td className="py-3.5 px-4 font-bold">42,000.00 ج.م</td>
                <td className="py-3.5 px-4 text-emerald-600 font-bold">42,000.00 ج.م</td>
                <td className="py-3.5 px-4 text-text-muted">0.00 ج.م</td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    مدفوعة بالكامل
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
