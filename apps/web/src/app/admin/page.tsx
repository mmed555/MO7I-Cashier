"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArNumber } from "@/lib/store-currency";
import {
  Coins,
  ShoppingCart,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  ReceiptText,
  Boxes,
  Wallet,
  Clock,
  Eye,
  Loader2,
  BookOpen,
  Compass,
  X,
} from "lucide-react";
import { triggerPageGuide } from "@/components/PageGuideModal";

type DashboardRecentInvoice = {
  id: number;
  invoice_number: string;
  total_amount: number;
  created_at: string;
  cashier_name?: string;
};

type DashboardLowStockItem = {
  id: number;
  name: string;
  stock_quantity: number;
  min_stock_level: number;
};

type DashboardSummary = {
  today_sales_total: number;
  today_invoices_count: number;
  treasury_balance: number;
  low_stock_count: number;
  recent_invoices: DashboardRecentInvoice[];
  low_stock_items: DashboardLowStockItem[];
};

const DASHBOARD_TITLES: Record<string, { title: string; subtitle: string }> = {
  supermarket: {
    title: "لوحة قيادة السوبر ماركت",
    subtitle: "متابعة فورية للمبيعات، النقدية، حركة الكاشيرية والمخزون الحي",
  },
  restaurant: {
    title: "لوحة قيادة المطعم والكافيه",
    subtitle: "متابعة فورية للطلبات، المطبخ، المبيعات اليومية والنقدية",
  },
  electronics: {
    title: "لوحة قيادة الإلكترونيات والصيانة",
    subtitle: "متابعة فورية للمبيعات، تذاكر الصيانة، الضمانات والنقدية",
  },
  clothing: {
    title: "لوحة قيادة متجر الملابس",
    subtitle: "متابعة فورية للمبيعات، المخزون، المقاسات وحركة النقدية",
  },
  pharmacy: {
    title: "لوحة قيادة الصيدلية",
    subtitle: "متابعة فورية للمبيعات، الصلاحيات، النواقص وحركة الخزينة",
  },
  general: {
    title: "لوحة قيادة المتجر",
    subtitle: "متابعة فورية للمبيعات، النقدية، حركة الكاشيرية والمخزون الحي",
  },
};

function formatInvoiceTime(iso: string | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export default function SupermarketDashboardPage() {
  const { currencyCode } = useStoreCurrency();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [businessType, setBusinessType] = useState<string>("general");
  const [storeName, setStoreName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showQuickStartBanner, setShowQuickStartBanner] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return !localStorage.getItem("casher_dashboard_quickstart_dismissed");
    } catch {
      return true;
    }
  });

  const dismissQuickStartBanner = () => {
    setShowQuickStartBanner(false);
    try {
      localStorage.setItem("casher_dashboard_quickstart_dismissed", "1");
    } catch {
      // ignore storage errors
    }
  };

  const fetchSummary = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [summaryRes, settingsRes] = await Promise.all([
        fetch(`${API_BASE}/reports/dashboard-summary`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() }),
      ]);
      const json = await summaryRes.json();
      if (json.status === "success" && json.data) {
        setSummary(json.data as DashboardSummary);
      } else {
        setSummary(null);
        setLoadError("تعذّر تحميل ملخص لوحة القيادة");
      }
      if (settingsRes.ok) {
        const sJson = await settingsRes.json().catch(() => null);
        if (sJson?.data?.business_type) {
          setBusinessType(String(sJson.data.business_type));
        }
        if (sJson?.data?.store_name) {
          setStoreName(String(sJson.data.store_name));
        }
      }
    } catch {
      setSummary(null);
      setLoadError("تعذّر الاتصال بالخادم لتحميل بيانات اليوم");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const averageInvoice =
    summary && summary.today_invoices_count > 0
      ? summary.today_sales_total / summary.today_invoices_count
      : 0;

  const headingCopy = DASHBOARD_TITLES[businessType] || DASHBOARD_TITLES.general;

  const stats = [
    {
      title: "إجمالي مبيعات اليوم",
      value: isLoading ? "..." : formatCurrency(summary?.today_sales_total ?? 0, currencyCode),
      subtext: "إجمالي صافي المبيعات لليوم الحالي",
      icon: Coins,
      lightColor: "bg-[#ECFDF5] text-[#0A3A2C] border-[#BBF7D0]",
    },
    {
      title: "عدد الفواتير الصادرة",
      value: isLoading ? "..." : `${formatArNumber(summary?.today_invoices_count ?? 0)} فاتورة`,
      subtext: isLoading
        ? "جاري التحميل..."
        : summary && summary.today_invoices_count > 0
          ? `متوسط الفاتورة: ${formatCurrency(averageInvoice, currencyCode)}`
          : "لا توجد فواتير مبيعات اليوم حتى الآن",
      icon: ShoppingCart,
      lightColor: "bg-blue-50 text-blue-700 border-blue-200",
    },
    {
      title: "نقدية الخزينة الحالية",
      value: isLoading ? "..." : formatCurrency(summary?.treasury_balance ?? 0, currencyCode),
      subtext: "مجموع أرصدة الخزائن النشطة",
      icon: Wallet,
      lightColor: "bg-purple-50 text-purple-700 border-purple-200",
    },
    {
      title: "تنبيهات النواقص",
      value: isLoading ? "..." : `${formatArNumber(summary?.low_stock_count ?? 0)} صنف`,
      subtext:
        summary && summary.low_stock_count > 0
          ? "أصناف تحت الحد الأدنى أو نافدة"
          : "لا توجد تنبيهات مخزون عاجلة",
      icon: AlertTriangle,
      lightColor: "bg-amber-50 text-amber-700 border-amber-200",
    },
  ];

  const recentInvoices = summary?.recent_invoices ?? [];
  const lowStockItems = summary?.low_stock_items ?? [];

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {loadError}
        </div>
      )}

      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2 flex-wrap">
            {headingCopy.title}
            {storeName && (
              <span className="text-sm font-bold text-slate-500">— {storeName}</span>
            )}
            <span className="text-xs bg-primary/10 text-primary font-bold px-2.5 py-1 rounded-lg">
              اليوم
            </span>
          </h2>
          <p className="text-xs text-text-muted mt-1">{headingCopy.subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => triggerPageGuide({ tab: "quickstart" })}
            className="flex items-center gap-2 bg-[#FFFBEB] text-[#0F4C3A] border border-[#F6C667] px-3.5 py-2.5 rounded-xl text-xs font-extrabold shadow-2xs hover:bg-[#FEF3C7] transition-all cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#0F4C3A]" />
            <span>من أين أبدأ؟</span>
          </button>

          <Link
            href="/admin/pos"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>نقطة البيع (الكاشير)</span>
          </Link>
        </div>
      </div>

      {/* Dismissible Quick-Start Orientation Strip */}
      {showQuickStartBanner && (
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl bg-gradient-to-l from-[#0F4C3A] via-[#0B3A2C] to-[#081B14] text-white p-4 sm:p-5 shadow-md border border-[#F6C667]/25">
          <div className="flex items-start gap-3">
            <div className="shrink-0 flex items-center justify-center size-10 rounded-xl bg-[#F6C667]/15 border border-[#F6C667]/35 text-[#F6C667]">
              <BookOpen className="size-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                جديد على النظام ومش عارف تبدأ منين؟
              </h3>
              <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                ابدأ بخريطة التشغيل في 5 خطوات، وفي أي صفحة تدخلها ستجد زر{" "}
                <span className="font-extrabold text-[#F6C667]">«دليل الصفحة»</span> بالأعلى يعرض لك صورة مشروحة بالخطوات المرقمة.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => triggerPageGuide({ tab: "quickstart" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6C667] hover:bg-[#f5bc49] text-[#081B14] px-3.5 py-2 text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <Compass className="size-4" />
              <span>خريطة البداية (5 خطوات)</span>
            </button>
            <button
              type="button"
              onClick={() => triggerPageGuide({ tab: "current" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <BookOpen className="size-4 text-[#22C55E]" />
              <span>شرح هذه الصفحة بالصور</span>
            </button>
            <button
              type="button"
              onClick={dismissQuickStartBanner}
              aria-label="إخفاء رسالة الترحيب"
              title="إخفاء"
              className="flex items-center justify-center size-8 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-100 transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Launch Buttons */}
      <div data-tour="dashboard-quick-actions" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Link
          href="/admin/pos"
          className="flex items-center gap-3 p-3.5 bg-gradient-to-r from-[#0F4C3A] to-[#22C55E] text-white rounded-2xl shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          <div className="p-2 bg-white/20 rounded-xl">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs font-bold">فتح الكاشير</p>
            <p className="text-[10px] text-[#DCFCE7]">فاتورة سريعة</p>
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
            <ReceiptText className="w-5 h-5" />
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
      <div data-tour="dashboard-kpis" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin opacity-60" /> : <Icon className="w-5 h-5" />}
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-foreground">{stat.value}</span>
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
              <h3 className="text-base font-bold text-foreground">آخر فواتير المبيعات</h3>
              <p className="text-xs text-text-muted">أحدث الفواتير المسجلة في النظام</p>
            </div>
            <Link
              href="/admin/sales"
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              عرض كل الفواتير <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex flex-1 items-center justify-center py-16 text-text-muted gap-2 text-sm font-semibold">
              <Loader2 className="w-5 h-5 animate-spin" />
              جاري تحميل الفواتير...
            </div>
          ) : recentInvoices.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-16 text-center text-text-muted text-sm">
              <p className="font-bold">لا توجد فواتير مبيعات مسجلة لعرضها</p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 text-text-muted font-bold border-y border-border">
                  <tr>
                    <th className="py-3 px-3">رقم الفاتورة</th>
                    <th className="py-3 px-3">الوقت</th>
                    <th className="py-3 px-3">الكاشير</th>
                    <th className="py-3 px-3">الإجمالي</th>
                    <th className="py-3 px-3 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-gray-50/80 transition-colors font-medium">
                      <td className="py-3 px-3 font-bold text-foreground font-mono">{inv.invoice_number}</td>
                      <td className="py-3 px-3 text-text-muted">{formatInvoiceTime(inv.created_at)}</td>
                      <td className="py-3 px-3">{inv.cashier_name ?? "—"}</td>
                      <td className="py-3 px-3 font-bold text-foreground">
                        {formatCurrency(inv.total_amount, currencyCode)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Link
                          href="/admin/sales"
                          className="inline-flex p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-gray-100"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="space-y-6">
          <div data-tour="dashboard-low-stock" className="bg-white rounded-2xl border border-border shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">نواقص المخزن العاجلة</h3>
                  <p className="text-[11px] text-text-muted">أصناف وصلت للحد الأدنى أو نافدة</p>
                </div>
              </div>
              <Link href="/admin/inventory" className="text-xs text-primary font-bold hover:underline">
                إدارة
              </Link>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-text-muted gap-2 text-xs font-semibold">
                <Loader2 className="w-4 h-4 animate-spin" />
                جاري تحميل المخزون...
              </div>
            ) : lowStockItems.length === 0 ? (
              <div className="py-10 text-center text-text-muted text-xs font-bold">
                لا توجد أصناف ناقصة أو تحت الحد الأدنى
              </div>
            ) : (
              <div className="space-y-3">
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 border border-border"
                  >
                    <div>
                      <p className="text-xs font-bold text-foreground">{item.name}</p>
                    </div>
                    <div className="text-left">
                      <span
                        className={`text-xs font-black px-2 py-0.5 rounded-md ${
                          item.stock_quantity <= 0
                            ? "text-danger bg-red-50"
                            : "text-amber-800 bg-amber-50"
                        }`}
                      >
                        متبقي: {formatArNumber(item.stock_quantity)}
                      </span>
                      <p className="text-[10px] text-text-muted mt-0.5">حد الطلب: {formatArNumber(item.min_stock_level)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}