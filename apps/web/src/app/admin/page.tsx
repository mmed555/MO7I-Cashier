"use client";

import { useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Package,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Receipt,
  Boxes,
  Users,
  Wallet,
  Clock,
  CheckCircle2,
  Calendar,
  Filter,
  Eye,
  Printer,
  Sparkles
} from "lucide-react";

export default function SupermarketDashboardPage() {
  const [dateRange, setDateRange] = useState("اليوم");

  // Sample Live Data for Supermarket KPIs
  const stats = [
    {
      title: "إجمالي مبيعات اليوم",
      value: "14,850 ج.م",
      change: "+18.2%",
      isPositive: true,
      subtext: "مقارنة بالأمس (12,560 ج.م)",
      icon: DollarSign,
      color: "bg-emerald-500",
      lightColor: "bg-emerald-50 text-emerald-700 border-emerald-200"
    },
    {
      title: "عدد الفواتير الصادرة",
      value: "184 فاتورة",
      change: "+12",
      isPositive: true,
      subtext: "متوسط الفاتورة: 80.70 ج.م",
      icon: ShoppingCart,
      color: "bg-blue-500",
      lightColor: "bg-blue-50 text-blue-700 border-blue-200"
    },
    {
      title: "نقدية الخزينة الحالية",
      value: "9,640 ج.م",
      change: "مطابقة",
      isPositive: true,
      subtext: "العهدة الافتتاحية: 1,000 ج.م",
      icon: Wallet,
      color: "bg-purple-500",
      lightColor: "bg-purple-50 text-purple-700 border-purple-200"
    },
    {
      title: "تنبيهات النواقص والصلاحية",
      value: "14 صنف",
      change: "تتطلب إجراء",
      isPositive: false,
      subtext: "8 نواقص مخزن - 6 قريبة انتهاء",
      icon: AlertTriangle,
      color: "bg-amber-500",
      lightColor: "bg-amber-50 text-amber-700 border-amber-200"
    },
  ];

  // Recent Invoices
  const recentInvoices = [
    { id: "INV-2026-0842", time: "16:42", cashier: "أحمد علي", total: 345.50, itemsCount: 6, payment: "نقدي", status: "مكتملة" },
    { id: "INV-2026-0841", time: "16:38", cashier: "أحمد علي", total: 120.00, itemsCount: 2, payment: "فيزا / شبكة", status: "مكتملة" },
    { id: "INV-2026-0840", time: "16:25", cashier: "سارة محمود", total: 890.00, itemsCount: 14, payment: "نقدي", status: "مكتملة" },
    { id: "INV-2026-0839", time: "16:10", cashier: "سارة محمود", total: 55.00, itemsCount: 1, payment: "آجل (عميل مميز)", status: "مكتملة" },
    { id: "INV-2026-0838", time: "15:55", cashier: "أحمد علي", total: -75.00, itemsCount: 1, payment: "مرتجع نقدي", status: "مرتجع" },
  ];

  // Low Stock Items
  const lowStockItems = [
    { name: "أرز الضحى 1 كجم", barcode: "622114400123", currentStock: 3, minLimit: 20, unit: "كيس" },
    { name: "زيت عافية ذرة 800 مل", barcode: "622114400456", currentStock: 5, minLimit: 24, unit: "زجاجة" },
    { name: "حليب جهينة كامل الدسم 1 لتر", barcode: "622114400789", currentStock: 8, minLimit: 30, unit: "علبة" },
    { name: "سكر الأسرة 1 كجم", barcode: "622114400999", currentStock: 2, minLimit: 25, unit: "كيس" },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            لوحة قيادة السوبر ماركت
            <span className="text-xs bg-primary/10 text-primary font-bold px-2.5 py-1 rounded-lg">
              الفرع الرئيسي
            </span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            متابعة فورية للمبيعات، النقدية، حركة الكاشيرية والمخزون الحي
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-semibold">
            {["اليوم", "أمس", "هذا الأسبوع", "هذا الشهر"].map((range) => (
              <button
                key={range}
                onClick={() => setDateRange(range)}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  dateRange === range
                    ? "bg-white text-foreground shadow-sm font-bold"
                    : "text-text-muted hover:text-foreground"
                }`}
              >
                {range}
              </button>
            ))}
          </div>

          <Link
            href="/admin/pos"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>نقطة البيع (الكاشير)</span>
          </Link>
        </div>
      </div>

      {/* Quick Launch Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Link
          href="/admin/pos"
          className="flex items-center gap-3 p-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white rounded-2xl shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-white/20 rounded-xl">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">فتح الكاشير</p>
            <p className="text-[10px] text-emerald-100">فاتورة سريعة</p>
          </div>
        </Link>

        <Link
          href="/admin/products"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-primary/10 text-primary rounded-xl">
            <Plus className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">إضافة صنف</p>
            <p className="text-[10px] text-text-muted">باركود / تسعير</p>
          </div>
        </Link>

        <Link
          href="/admin/inventory"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
            <Boxes className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">جرد المخزن</p>
            <p className="text-[10px] text-text-muted">مراجعة الكميات</p>
          </div>
        </Link>

        <Link
          href="/admin/purchases"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">فاتورة شراء</p>
            <p className="text-[10px] text-text-muted">وارد موردين</p>
          </div>
        </Link>

        <Link
          href="/admin/treasury"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">مصروفات الخزينة</p>
            <p className="text-[10px] text-text-muted">نثريات وسحب</p>
          </div>
        </Link>

        <Link
          href="/admin/treasury/shifts"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-red-50 text-red-600 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">إغلاق الوردية</p>
            <p className="text-[10px] text-text-muted">Z-Report تقفيل</p>
          </div>
        </Link>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <div
              key={i}
              className="bg-white p-5 rounded-2xl border border-border shadow-sm hover:shadow-md transition-shadow relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-text-muted">{stat.title}</span>
                <div className={`p-2.5 rounded-xl ${stat.lightColor}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-foreground">{stat.value}</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5 ${
                    stat.isPositive
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {stat.isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {stat.change}
                </span>
              </div>
              <p className="text-[11px] text-text-muted mt-2">{stat.subtext}</p>
            </div>
          );
        })}
      </div>

      {/* Main Grid: Recent Sales & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Invoices Table (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border shadow-sm p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-foreground">آخر فواتير المبيعات الحية</h3>
              <p className="text-xs text-text-muted">محدث تلقائياً لحظة بلحظة من شاشات الكاشير</p>
            </div>
            <Link
              href="/admin/sales"
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              عرض كل الفواتير <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50 text-text-muted font-bold border-y border-border">
                <tr>
                  <th className="py-3 px-3">رقم الفاتورة</th>
                  <th className="py-3 px-3">الوقت</th>
                  <th className="py-3 px-3">الكاشير</th>
                  <th className="py-3 px-3">الأصناف</th>
                  <th className="py-3 px-3">طريقة الدفع</th>
                  <th className="py-3 px-3">الإجمالي</th>
                  <th className="py-3 px-3 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50/80 transition-colors font-medium">
                    <td className="py-3 px-3 font-bold text-foreground font-mono">{inv.id}</td>
                    <td className="py-3 px-3 text-text-muted">{inv.time}</td>
                    <td className="py-3 px-3">{inv.cashier}</td>
                    <td className="py-3 px-3">{inv.itemsCount} صنف</td>
                    <td className="py-3 px-3">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-semibold">
                        {inv.payment}
                      </span>
                    </td>
                    <td className={`py-3 px-3 font-bold ${inv.total < 0 ? "text-danger" : "text-foreground"}`}>
                      {inv.total.toFixed(2)} ج.م
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button className="p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-gray-100">
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock Alerts & Payment Breakdown (1 Col) */}
        <div className="space-y-6">
          {/* Low Stock Box */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">نواقص المخزن العاجلة</h3>
                  <p className="text-[11px] text-text-muted">أصناف وصلت للحد الأدنى</p>
                </div>
              </div>
              <Link href="/admin/inventory" className="text-xs text-primary font-bold hover:underline">
                إدارة
              </Link>
            </div>

            <div className="space-y-3">
              {lowStockItems.map((item, i) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 border border-border">
                  <div>
                    <p className="text-xs font-bold text-foreground">{item.name}</p>
                    <p className="text-[10px] text-text-muted font-mono">{item.barcode}</p>
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-black text-danger bg-red-50 px-2 py-0.5 rounded-md">
                      متبقي: {item.currentStock} {item.unit}
                    </span>
                    <p className="text-[10px] text-text-muted mt-0.5">حد الطلب: {item.minLimit}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Payment Methods Breakdown */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-5">
            <h3 className="text-sm font-bold text-foreground mb-3">توزيع طرق الدفع اليوم</h3>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>نقدي (Cash)</span>
                  <span className="font-bold text-foreground">9,640 ج.م (65%)</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-emerald-500 h-2 rounded-full" style={{ width: "65%" }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>بطاقات وبنك (Visa / POS)</span>
                  <span className="font-bold text-foreground">3,710 ج.م (25%)</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-blue-500 h-2 rounded-full" style={{ width: "25%" }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>آجل ومحافظ إلكترونية</span>
                  <span className="font-bold text-foreground">1,500 ج.م (10%)</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-purple-500 h-2 rounded-full" style={{ width: "10%" }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
