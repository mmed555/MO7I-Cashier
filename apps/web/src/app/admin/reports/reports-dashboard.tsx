"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { printReportPdf } from "@/lib/pdf-print";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Coins,
  Package,
  ShoppingCart,
  Calendar,
  Download,
  Printer,
  Filter,
  Users,
  Award,
  Truck,
  Wallet,
  RotateCcw,
  FileText,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  ShieldCheck,
  Zap,
  Search,
  Building2,
  Sparkles,
  Layers,
  ChevronRight,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import {
  ReportSuiteType,
  SalesReportData,
  PurchasesReportData,
  InventoryReportData,
  TreasuryReportData,
  CustomersReportData,
  SuppliersReportData,
  EmployeesReportData,
  CouriersReportData,
  PromotionsReportData,
  PnlStatementData,
} from "@mo7i/shared-types";

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ReportsDashboard({
  initialTab = "pnl",
}: {
  initialTab?: ReportSuiteType;
}) {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<ReportSuiteType>(initialTab);

  // Filters
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1); // 1st of current month
    return toLocalYmd(d);
  });
  const [toDate, setToDate] = useState(() => {
    return toLocalYmd(new Date());
  });
  const [branchFilter, setBranchFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Data states
  const [pnlData, setPnlData] = useState<PnlStatementData | null>(null);
  const [salesData, setSalesData] = useState<SalesReportData | null>(null);
  const [purchasesData, setPurchasesData] = useState<PurchasesReportData | null>(null);
  const [inventoryData, setInventoryData] = useState<InventoryReportData | null>(null);
  const [treasuryData, setTreasuryData] = useState<TreasuryReportData | null>(null);
  const [customersData, setCustomersData] = useState<CustomersReportData | null>(null);
  const [suppliersData, setSuppliersData] = useState<SuppliersReportData | null>(null);
  const [employeesData, setEmployeesData] = useState<EmployeesReportData | null>(null);
  const [couriersData, setCouriersData] = useState<CouriersReportData | null>(null);
  const [promotionsData, setPromotionsData] = useState<PromotionsReportData | null>(null);

  // Fetch Report Data based on activeTab
  const fetchReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams({
        from_date: fromDate,
        to_date: toDate,
      });
      if (branchFilter !== "all") queryParams.append("branch_name", branchFilter);

      const res = await fetch(`${API_BASE}/reports/${activeTab}?${queryParams.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("فشل تحميل التقرير");

      const result = await res.json();
      if (result.success && result.data) {
        switch (activeTab) {
          case "pnl":
            setPnlData(result.data);
            break;
          case "sales":
            setSalesData(result.data);
            break;
          case "purchases":
            setPurchasesData(result.data);
            break;
          case "inventory":
            setInventoryData(result.data);
            break;
          case "treasury":
            setTreasuryData(result.data);
            break;
          case "customers":
            setCustomersData(result.data);
            break;
          case "suppliers":
            setSuppliersData(result.data);
            break;
          case "employees":
            setEmployeesData(result.data);
            break;
          case "couriers":
            setCouriersData(result.data);
            break;
          case "promotions":
            setPromotionsData(result.data);
            break;
        }
      }
    } catch (err) {
      console.error("Error fetching report:", err);
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, fromDate, toDate, branchFilter]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Quick Date presets
  const applyPreset = (preset: "today" | "this_week" | "this_month" | "this_year") => {
    const today = new Date();
    const todayStr = toLocalYmd(today);

    if (preset === "today") {
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === "this_week") {
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      setFromDate(toLocalYmd(startOfWeek));
      setToDate(todayStr);
    } else if (preset === "this_month") {
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      setFromDate(toLocalYmd(startOfMonth));
      setToDate(todayStr);
    } else if (preset === "this_year") {
      const startOfYear = new Date(today.getFullYear(), 0, 1);
      setFromDate(toLocalYmd(startOfYear));
      setToDate(todayStr);
    }
  };

  // Universal Export Download
  const handleExport = () => {
    const queryParams = new URLSearchParams({
      suite: activeTab,
      format: "csv",
      from_date: fromDate,
      to_date: toDate,
    });
    window.open(`${API_BASE}/reports/export?${queryParams.toString()}`, "_blank");
  };

  const handlePrint = () => {
    const activeData = {
      pnl: pnlData,
      sales: salesData,
      purchases: purchasesData,
      inventory: inventoryData,
      treasury: treasuryData,
      customers: customersData,
      suppliers: suppliersData,
      employees: employeesData,
      couriers: couriersData,
      promotions: promotionsData,
    }[activeTab];

    const summaryEntries =
      activeData && typeof activeData === "object"
        ? Object.entries(activeData as unknown as Record<string, unknown>)
            .filter(([, v]) => typeof v === "number" || typeof v === "string")
            .slice(0, 12)
        : [];

    void printReportPdf({
      document_type: "financial_report",
      title: `تقرير ${activeTab.toUpperCase()} — التحليلات الشاملة`,
      period: `${fromDate} إلى ${toDate}`,
      branch: branchFilter === "all" ? "كل الفروع" : branchFilter,
      kpis: summaryEntries.slice(0, 6).map(([k, v]) => ({
        label: k,
        value: typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(v),
      })),
      columns: ["المؤشر", "القيمة"],
      rows: summaryEntries.map(([k, v]) => [
        k,
        typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(v),
      ]),
    }).catch((err) => {
      console.error("Report PDF print failed:", err);
    });
  };

  return (
    <div className="space-y-6 pb-12 print:p-0 print:space-y-4">
      {/* Top Header & Actions */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-primary" />
            <span>محرك التقارير والتحليلات الشاملة (Analytics Engine)</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تحليلات فورية متعددة الأبعاد للأرباح والمبيعات، تصنيف ABC للمخزون، وقوائم الدخل التراكمية
          </p>
        </div>

        {/* Global Export & Print Buttons */}
        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <button
            onClick={fetchReport}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-primary" : ""}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير Excel (.xlsx / CSV)</span>
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-xl text-xs font-bold shadow-sm transition-all"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة التقرير (PDF)</span>
          </button>
        </div>
      </div>

      {/* Filter Bar (Date range & Presets) */}
      <div data-tour="reports-date-filter" className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> الفترة الزمنية:
          </span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-slate-900 dark:text-white"
          />
          <span className="text-slate-400 font-bold">إلى</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-slate-900 dark:text-white"
          />

          <div className="flex items-center gap-1 border-r border-slate-200 dark:border-slate-800 pr-2 mr-2">
            <button
              onClick={() => applyPreset("today")}
              className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-primary hover:text-white rounded text-[11px] font-bold text-slate-600 dark:text-slate-400 transition-colors"
            >
              اليوم
            </button>
            <button
              onClick={() => applyPreset("this_week")}
              className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-primary hover:text-white rounded text-[11px] font-bold text-slate-600 dark:text-slate-400 transition-colors"
            >
              الأسبوع
            </button>
            <button
              onClick={() => applyPreset("this_month")}
              className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-primary hover:text-white rounded text-[11px] font-bold text-slate-600 dark:text-slate-400 transition-colors"
            >
              الشهر
            </button>
            <button
              onClick={() => applyPreset("this_year")}
              className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-primary hover:text-white rounded text-[11px] font-bold text-slate-600 dark:text-slate-400 transition-colors"
            >
              السنة
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white"
          >
            <option value="all">كافة الفروع والمستودعات</option>
            <option value="الفرع الرئيسي">الفرع الرئيسي</option>
            <option value="المخزن الرئيسي">المخزن الرئيسي</option>
          </select>
        </div>
      </div>

      {/* Report Suite Tabs (10 Domain Suites) */}
      <div data-tour="reports-tabs" className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin print:hidden">
        {[
          { key: "pnl", label: "الأرباح والخسائر (P&L)", icon: Coins },
          { key: "sales", label: "تقرير المبيعات", icon: ShoppingCart },
          { key: "purchases", label: "تقرير المشتريات", icon: FileText },
          { key: "inventory", label: "المخزون والـ ABC", icon: Package },
          { key: "treasury", label: "الخزينة والسيولة", icon: Wallet },
          { key: "customers", label: "العملاء والديون", icon: Users },
          { key: "suppliers", label: "الموردين والمدفوعات", icon: Building2 },
          { key: "employees", label: "الموظفين والرواتب", icon: Award },
          { key: "couriers", label: "المناديب والتوصيل", icon: Truck },
          { key: "promotions", label: "العروض والولاء", icon: Zap },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as ReportSuiteType)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                isActive
                  ? "bg-primary text-white shadow-md shadow-primary/25 scale-[1.02]"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================== */}
      {/* 1. PROFIT & LOSS (P&L) STATEMENT SUITE */}
      {/* ==================================================== */}
      {activeTab === "pnl" && (
        <div className="space-y-6">
          {/* Executive Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                صافي المبيعات قبل الضريبة (Net Sales)
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {pnlData ? formatArNumber(pnlData.revenues.net_sales, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold flex items-center gap-1 mt-2">
                <TrendingUp className="w-3.5 h-3.5" /> ضريبة مبيعات محصلة: {pnlData ? formatArNumber(pnlData.taxes_and_adjustments.sales_tax_collected, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                تكلفة البضاعة المباعة (COGS)
              </span>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono">
                {pnlData ? formatArNumber(pnlData.cogs.cogs_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 font-bold block mt-2">
                تكلفة الشراء والإنتاج المباشرة
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                مجمل الربح (Gross Profit)
              </span>
              <div className="text-2xl font-black text-blue-600 dark:text-blue-400 font-mono">
                {pnlData ? formatArNumber(pnlData.gross_profit.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} {currencySymbol}
              </div>
              <span className="text-[11px] text-blue-600 font-bold block mt-2">
                هامش مجمل ربح: {pnlData ? pnlData.gross_profit.margin_percent : 0}%
              </span>
            </div>

            <div className="bg-[#ECFDF5] dark:bg-[#052E1C]/30 p-5 rounded-2xl border border-[#BBF7D0] dark:border-[#166534]/50 shadow-sm">
              <span className="text-xs font-bold text-[#0F4C3A] dark:text-[#86EFAC] block mb-1">
                صافي الربح النهائي (Net Profit)
              </span>
              <div className="text-2xl font-black text-[#0A3A2C] dark:text-[#22C55E] font-mono">
                {pnlData ? formatArNumber(pnlData.net_profit.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary dark:text-[#22C55E] font-bold block mt-2">
                هامش صافي ربح: {pnlData ? pnlData.net_profit.margin_percent : 0}%
              </span>
            </div>
          </div>

          {/* Detailed Financial Statement Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* P&L Statement breakdown */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" /> قائمة الأرباح والخسائر الرسمية (P&L)
                </span>
                <span className="text-xs text-slate-400 font-normal">
                  الفترة: {fromDate} إلى {toDate}
                </span>
              </h2>

              <div className="space-y-3 text-xs">
                {/* Revenues */}
                <div className="font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg flex justify-between">
                  <span>1. الإيرادات التشغيلية (Operating Revenues)</span>
                  <span className="font-mono text-primary">
                    {formatArNumber(pnlData?.revenues.total_revenues ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                  </span>
                </div>
                <div className="pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                    <span>إجمالي المبيعات (بدون ضريبة)</span>
                    <span className="font-mono">{formatArNumber(pnlData?.revenues.gross_sales ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50 text-rose-500">
                    <span>- مردودات ومسترجعات المبيعات (Sales Returns)</span>
                    <span className="font-mono">-{formatArNumber(pnlData?.revenues.sales_returns ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                    <span>+ رسوم وإيرادات التوصيل</span>
                    <span className="font-mono">{formatArNumber(pnlData?.revenues.delivery_revenue ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50 text-slate-500">
                    <span>ضريبة القيمة المضافة المحصلة (أمانات ضريبية)</span>
                    <span className="font-mono">{formatArNumber(pnlData?.taxes_and_adjustments.sales_tax_collected ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                </div>

                {/* COGS */}
                <div className="font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg flex justify-between">
                  <span>2. تكلفة البضاعة المباعة (COGS)</span>
                  <span className="font-mono text-amber-600">
                    -{formatArNumber(pnlData?.cogs.cogs_amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                  </span>
                </div>

                {/* Gross Profit */}
                <div className="font-black text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 p-2.5 rounded-lg flex justify-between border border-blue-200 dark:border-blue-900">
                  <span>مجمل الربح التجاري (Gross Profit)</span>
                  <span className="font-mono text-sm">
                    {formatArNumber(pnlData?.gross_profit.amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol} ({pnlData?.gross_profit.margin_percent ?? 0}%)
                  </span>
                </div>

                {/* Operating Expenses */}
                <div className="font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg flex justify-between">
                  <span>3. المصروفات التشغيلية (Operating Expenses)</span>
                  <span className="font-mono text-rose-600">
                    -{formatArNumber(pnlData?.operating_expenses.total_operating_expenses ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                  </span>
                </div>
                <div className="pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                  {(pnlData?.operating_expenses.expense_categories ?? []).length > 0 ? (
                    (pnlData?.operating_expenses.expense_categories ?? []).map((category) => (
                      <div
                        key={category.category_id ?? category.name}
                        className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50"
                      >
                        <span>{category.name}</span>
                        <span className="font-mono">
                          {`${formatArNumber(category.amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                      <span>مصروفات عامة مسجلة</span>
                      <span className="font-mono">
                        {`${formatArNumber(pnlData?.operating_expenses.general_expenses_total ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                    <span>الرواتب والأجور الشهرية</span>
                    <span className="font-mono">
                      {formatArNumber(pnlData?.operating_expenses.salaries_and_payroll ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                    <span>تكاليف مناديب التوصيل</span>
                    <span className="font-mono">
                      {formatArNumber(pnlData?.operating_expenses.courier_delivery_costs ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </span>
                  </div>
                </div>

                {/* Final Net Profit */}
                <div className="font-black text-[#0F4C3A] dark:text-[#86EFAC] bg-[#DCFCE7] dark:bg-[#052E1C] p-3 rounded-xl flex justify-between border-2 border-[#22C55E] shadow-sm text-sm">
                  <span>صافي الربح الصافي بعد المصروفات (Net Profit)</span>
                  <span className="font-mono">
                    {formatArNumber(pnlData?.net_profit.amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                  </span>
                </div>
              </div>
            </div>

            {/* Monthly Trend & Performance */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#16A34A]" /> تطور الأرباح والإيرادات (Monthly Trend)
                </span>
                <span className="text-xs text-slate-400">آخر 6 شهور</span>
              </h2>

              <div className="space-y-4 pt-2">
                {pnlData?.monthly_trend.map((m, idx) => {
                  const maxVal = Math.max(...pnlData.monthly_trend.map((x) => x.revenue || 1));
                  const revWidth = Math.min(100, (m.revenue / (maxVal || 1)) * 100);

                  return (
                    <div key={idx} className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center font-bold text-slate-700 dark:text-slate-300">
                        <span>{m.month}</span>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-slate-500">إيراد: {formatArNumber(m.revenue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                          <span className="text-primary font-black">
                            صافي: {formatArNumber(m.net_profit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                          </span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden flex">
                        <div
                          className="bg-primary h-full transition-all duration-500"
                          style={{ width: `${revWidth}%` }}
                          title={`إيراد ${m.revenue}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 2. SALES REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "sales" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">عدد الفواتير الصادرة</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(salesData?.summary.total_invoices_count ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                متوسط الفاتورة: {formatArNumber(salesData?.summary.average_invoice_value ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">صافي قيمة المبيعات</span>
              <div className="text-2xl font-black text-primary dark:text-[#22C55E] font-mono">
                {formatArNumber(salesData?.summary.total_net_sales ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                الخصومات الممنوحة: {formatArNumber(salesData?.summary.total_discounts ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">تكلفة البضاعة (COGS)</span>
              <div className="text-2xl font-black text-amber-600 font-mono">
                {formatArNumber(salesData?.summary.total_cogs ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                ضرائب المبيعات: {formatArNumber(salesData?.summary.total_tax ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">أرباح المبيعات المحققة</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(salesData?.summary.total_gross_profit ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">
                هامش ربح: {salesData?.summary.gross_profit_margin_percent ?? 0}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Selling Products */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" /> الأصناف الأكثر مبيعاً وتحقيقاً للإيراد
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                      <th className="pb-2">الصنف</th>
                      <th className="pb-2 text-center">الكمية المباعة</th>
                      <th className="pb-2 text-center">الإيراد</th>
                      <th className="pb-2 text-left">الربح</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                    {salesData?.top_products.length ? (
                      salesData.top_products.map((p, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                            {p.product_name}
                          </td>
                          <td className="py-2.5 text-center font-mono font-bold">{formatArNumber(p.quantity_sold)}</td>
                          <td className="py-2.5 text-center font-mono font-bold text-primary">
                            {formatArNumber(p.revenue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                          </td>
                          <td className="py-2.5 text-left font-mono font-bold text-primary">
                            {formatArNumber(p.profit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          لا توجد مبيعات في هذه الفترة
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment Methods & Cashier Efficiency */}
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#16A34A]" /> توزيع طرق الدفع والتحصيل
                </h3>
                <div className="space-y-3">
                  {salesData?.payment_methods_breakdown.map((pm, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {pm.method === "cash" ? "نقدي" : pm.method === "card" ? "بطاقة بنكية / مدى" : pm.method}
                      </span>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-slate-400">{pm.count} فاتورة</span>
                        <span className="font-bold text-primary">{formatArNumber(pm.total, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-500" /> إنتاجية ومبيعات الكاشيرية
                </h3>
                <div className="space-y-2">
                  {salesData?.cashier_performance.map((c, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{c.cashier_name}</span>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-slate-400">{c.invoices_count} عملية</span>
                        <span className="font-bold text-primary">{formatArNumber(c.total_sales, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 3. PURCHASES REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "purchases" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">فواتير الشراء الواردة</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(purchasesData?.summary.total_purchase_invoices ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">فواتير موردين رسمية</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي المشتريات</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(purchasesData?.summary.total_purchase_amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                خصومات مكتسبة: {formatArNumber(purchasesData?.summary.total_discount_amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">المدفوع نقداً/بنوك</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(purchasesData?.summary.total_paid_amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">تم سداده للموردين</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">المتبقي آجل للموردين</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(purchasesData?.summary.total_remaining_amount ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">ذمم دائنة مستحقة</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" /> كبار الموردين وحجم التوريدات
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                    <th className="pb-2">اسم المورد</th>
                    <th className="pb-2 text-center">عدد الفواتير</th>
                    <th className="pb-2 text-center">إجمالي المشتريات</th>
                    <th className="pb-2 text-center">المدفوع</th>
                    <th className="pb-2 text-left">المتبقي آجل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {purchasesData?.top_suppliers.map((s, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">{s.supplier_name}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{s.invoices_count}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{formatArNumber(s.total_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-center font-mono font-bold text-primary">
                        {formatArNumber(s.total_paid, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                      <td className="py-2.5 text-left font-mono font-bold text-rose-600">
                        {formatArNumber(s.total_remaining, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 4. INVENTORY & ABC VELOCITY SUITE */}
      {/* ==================================================== */}
      {activeTab === "inventory" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي الأصناف بالمخازن</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(inventoryData?.summary.total_products_count ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">دليل الأصناف النشطة</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">قيمة المخزون بالتكلفة</span>
              <div className="text-2xl font-black text-amber-600 font-mono">
                {formatArNumber(inventoryData?.summary.total_inventory_cost_value ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                القيمة بسعر البيع: {formatArNumber(inventoryData?.summary.total_inventory_retail_value ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">تنبيهات النواقص والعجز</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {inventoryData?.summary.out_of_stock_count ?? 0} نافد / {inventoryData?.summary.low_stock_count ?? 0} منخفض
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">تحتاج أوامر شراء فورية</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">تصنيف ABC للسرعة</span>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#86EFAC] font-black rounded text-xs">
                  A: {inventoryData?.summary.class_a_count ?? 0}
                </span>
                <span className="px-2 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-black rounded text-xs">
                  B: {inventoryData?.summary.class_b_count ?? 0}
                </span>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 font-black rounded text-xs">
                  C: {inventoryData?.summary.class_c_count ?? 0}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">تحليل حركة ومساهمة الإيراد</span>
            </div>
          </div>

          {/* ABC Analysis Table */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" /> مصفوفة حركة وسرعة دوران الأصناف (ABC Velocity Analysis)
              </span>
              <span className="text-xs text-slate-400 font-normal">
                A = أعلى 80% مساهمة، B = 15%، C = 5% (الأقل دوراناً)
              </span>
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                    <th className="pb-2">الصنف</th>
                    <th className="pb-2 text-center">الباركود</th>
                    <th className="pb-2 text-center">المخزون الحالي</th>
                    <th className="pb-2 text-center">سعر التكلفة</th>
                    <th className="pb-2 text-center">سعر البيع</th>
                    <th className="pb-2 text-center">المباع (90 يوم)</th>
                    <th className="pb-2 text-center">الإيراد التراكمي %</th>
                    <th className="pb-2 text-left">التصنيف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {inventoryData?.items.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                        {item.product_name}
                      </td>
                      <td className="py-2.5 text-center font-mono text-slate-400">{item.barcode ?? "-"}</td>
                      <td className="py-2.5 text-center font-mono font-bold">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            item.stock_status === "out_of_stock"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-400 font-black"
                              : item.stock_status === "low_stock"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400 font-bold"
                              : "text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {formatArNumber(item.current_stock)}
                        </span>
                      </td>
                      <td className="py-2.5 text-center font-mono">{formatArNumber(item.cost_price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{formatArNumber(item.selling_price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-center font-mono font-bold text-slate-600 dark:text-slate-400">
                        {formatArNumber(item.units_sold)}
                      </td>
                      <td className="py-2.5 text-center font-mono font-bold">
                        {item.cumulative_revenue_percent}%
                      </td>
                      <td className="py-2.5 text-left">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-black ${
                            item.abc_class === "A"
                              ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#86EFAC]"
                              : item.abc_class === "B"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          فئة {item.abc_class}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 5. TREASURY REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "treasury" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي رصيد الخزائن والسيولة</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(treasuryData?.summary.total_safes_balance ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                {treasuryData?.summary.active_safes_count ?? 0} خزن وحسابات بنكية نشطة
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">المقبوضات والوارد النقدي</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(treasuryData?.summary.total_inflows ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">تدفقات واردة للفترة</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">المدفوعات والمصروفات</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(treasuryData?.summary.total_outflows ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">
                منها مصروفات: {formatArNumber(treasuryData?.summary.total_expenses ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">صافي التدفق النقدي (Cashflow)</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(treasuryData?.summary.net_cash_flow ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">الفائض النقدي التشغيلي</span>
            </div>
          </div>

          {/* Safes Breakdown & Expenses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#16A34A]" /> أرصدة الخزن وقنوات السيولة
              </h3>
              <div className="space-y-2">
                {treasuryData?.safes_list.map((s, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-slate-200 block">{s.name_ar}</span>
                      <span className="text-[11px] text-slate-400 font-mono">{s.code} • {s.branch_name}</span>
                    </div>
                    <span className="text-sm font-black font-mono text-primary">
                      {formatArNumber(s.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Coins className="w-4 h-4 text-rose-500" /> تفصيل المصروفات التشغيلية حسب البند
              </h3>
              <div className="space-y-2">
                {treasuryData?.expenses_by_category.map((e, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{e.category_name}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-slate-400">{e.count} إيصال</span>
                      <span className="font-black text-rose-600">{formatArNumber(e.total_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 6. CUSTOMERS REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "customers" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي العملاء المسجلين</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(customersData?.summary.total_customers_count ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                العملاء النشطين: {customersData?.summary.active_customers_count ?? 0}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي ديون وذمم العملاء (آجل)</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(customersData?.summary.total_receivables_balance ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">مستحقات واجبة التحصيل</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">الحدود الائتمانية الممنوحة</span>
              <div className="text-2xl font-black text-blue-600 font-mono">
                {formatArNumber(customersData?.summary.total_credit_limits ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">سقف الائتمان الكلي</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">رصيد نقاط الولاء القائمة</span>
              <div className="text-2xl font-black text-amber-600 font-mono">
                {formatArNumber(customersData?.summary.total_loyalty_points_balance ?? 0)} نقطة
              </div>
              <span className="text-[11px] text-amber-600 font-bold mt-2 block">برنامج الولاء والمكافآت</span>
            </div>
          </div>

          {/* Aging Analysis & Debtors */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" /> أعمار الديون والمستحقات (Aging Analysis)
              </h3>
              <div className="space-y-3">
                {[
                  { label: "من 0 إلى 30 يوماً (ديون حديثة)", val: customersData?.aging_analysis.current_0_30 ?? 0, color: "text-primary" },
                  { label: "من 31 إلى 60 يوماً", val: customersData?.aging_analysis.aging_31_60 ?? 0, color: "text-blue-600" },
                  { label: "من 61 إلى 90 يوماً (تنبيه تحصيل)", val: customersData?.aging_analysis.aging_61_90 ?? 0, color: "text-amber-600" },
                  { label: "أكثر من 90 يوماً (ديون متعثرة)", val: customersData?.aging_analysis.over_90 ?? 0, color: "text-rose-600 font-black" },
                ].map((bucket, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{bucket.label}</span>
                    <span className={`font-mono text-sm ${bucket.color}`}>{formatArNumber(bucket.val, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> كبار المدينين المطلوب متابعتهم
              </h3>
              <div className="space-y-2">
                {customersData?.top_debtors.map((c, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-slate-200 block">{c.name}</span>
                      <span className="text-[11px] text-slate-400 font-mono">{c.phone}</span>
                    </div>
                    <span className="text-sm font-black font-mono text-rose-600">
                      {formatArNumber(c.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 7. SUPPLIERS REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "suppliers" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي الموردين</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(suppliersData?.summary.total_suppliers_count ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                النشطين: {suppliersData?.summary.active_suppliers_count ?? 0}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي مستحقات الموردين</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(suppliersData?.summary.total_payables_balance ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">ديون تجارية مستحقة للموردين</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي المشتريات المسجلة</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(suppliersData?.summary.total_purchases_recorded ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">حجم التوريدات التراكمي</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">المدفوعات المسددة للموردين</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(suppliersData?.summary.total_payments_made ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">سندات صرف دفعات</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" /> قائمة أرصدة الموردين المستحقة السداد
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                    <th className="pb-2">كود المورد</th>
                    <th className="pb-2">اسم المورد</th>
                    <th className="pb-2 text-center">الهاتف</th>
                    <th className="pb-2 text-center">إجمالي التوريدات</th>
                    <th className="pb-2 text-left">الرصيد الدائن المستحق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {suppliersData?.top_payables.map((s, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-mono text-slate-400">{s.code}</td>
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">{s.name}</td>
                      <td className="py-2.5 text-center font-mono text-slate-400">{s.phone}</td>
                      <td className="py-2.5 text-center font-mono font-bold">
                        {formatArNumber(s.total_purchases, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                      <td className="py-2.5 text-left font-mono font-bold text-rose-600">
                        {formatArNumber(s.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 8. EMPLOYEES & HR REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "employees" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي الكادر الوظيفي</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(employeesData?.summary.total_employees ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                على رأس العمل: {employeesData?.summary.active_employees ?? 0}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">حضور وانضباط الفترة</span>
              <div className="text-2xl font-black text-primary font-mono">
                {employeesData?.attendance_stats.present_count ?? 0} حضور
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                تأخير: {employeesData?.summary.total_late_minutes ?? 0} دقيقة
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">أرصدة سلف الموظفين القائمة</span>
              <div className="text-2xl font-black text-amber-600 font-mono">
                {formatArNumber(employeesData?.summary.total_advances_balance ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-amber-600 font-bold mt-2 block">تُخصم من مسيرات الرواتب</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي صافي الرواتب</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(employeesData?.summary.total_net_payroll ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">مسير الرواتب الشهري</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" /> تفصيل رواتب وبدلات الموظفين
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                    <th className="pb-2">اسم الموظف</th>
                    <th className="pb-2">المسمى الوظيفي</th>
                    <th className="pb-2 text-center">الراتب الأساسي</th>
                    <th className="pb-2 text-center">البدلات</th>
                    <th className="pb-2 text-center">الخصومات</th>
                    <th className="pb-2 text-left">الصافي المستحق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {employeesData?.payroll_breakdown.map((emp, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">{emp.employee_name}</td>
                      <td className="py-2.5 text-slate-500">{emp.job_title} ({emp.department})</td>
                      <td className="py-2.5 text-center font-mono">{formatArNumber(emp.base_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-center font-mono text-primary">+{formatArNumber(emp.total_allowances, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-center font-mono text-rose-500">-{formatArNumber(emp.total_deductions, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                      <td className="py-2.5 text-left font-mono font-bold text-primary">{formatArNumber(emp.net_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 9. COURIERS REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "couriers" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إجمالي طلبات التوصيل</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(couriersData?.summary.total_delivery_orders ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                نسبة النجاح والتسليم: {couriersData?.summary.delivery_success_rate ?? 0}%
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">تحصيلات الدفع عند الاستلام (COD)</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(couriersData?.summary.total_cod_collected ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">مبالغ مسلّمة نقدياً للمناديب</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">إيرادات خدمة التوصيل</span>
              <div className="text-2xl font-black text-primary font-mono">
                {formatArNumber(couriersData?.summary.total_delivery_fees ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">رسوم الشحن المحصلة</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">عهدة المناديب بانتظار التوريد</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(couriersData?.summary.pending_safe_settlement ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-rose-500 font-bold mt-2 block">مبالغ لم تُورد للخزينة بعد</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" /> كفاءة وإنتاجية المناديب
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                    <th className="pb-2">اسم المندوب</th>
                    <th className="pb-2 text-center">الطلبات المسندة</th>
                    <th className="pb-2 text-center">تم التسليم</th>
                    <th className="pb-2 text-center">المرتجع</th>
                    <th className="pb-2 text-center">نسبة الإنجاز</th>
                    <th className="pb-2 text-center">إجمالي التحصيل (COD)</th>
                    <th className="pb-2 text-left">العهدة الحالية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {couriersData?.couriers_performance.map((c, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">{c.name}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{c.orders_assigned}</td>
                      <td className="py-2.5 text-center font-mono font-bold text-primary">{c.orders_delivered}</td>
                      <td className="py-2.5 text-center font-mono font-bold text-rose-500">{c.orders_returned}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{c.success_rate}%</td>
                      <td className="py-2.5 text-center font-mono font-bold text-primary">
                        {formatArNumber(c.total_cash_collected, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                      <td className="py-2.5 text-left font-mono font-bold text-rose-600">
                        {formatArNumber(c.pending_settlement_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 10. PROMOTIONS & LOYALTY REPORT SUITE */}
      {/* ==================================================== */}
      {activeTab === "promotions" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">الحملات والعروض النشطة</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatArNumber(promotionsData?.summary.active_promotions_count ?? 0)}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">
                كوبونات نشطة: {promotionsData?.summary.active_coupons_count ?? 0}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">الخصومات الممنوحة للعملاء</span>
              <div className="text-2xl font-black text-rose-600 font-mono">
                {formatArNumber(promotionsData?.summary.total_discounts_granted ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </div>
              <span className="text-[11px] text-slate-400 mt-2 block">وفورات ترويجية للمتسوقين</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">نقاط الولاء المكتسبة / المستبدلة</span>
              <div className="text-2xl font-black text-amber-600 font-mono">
                {promotionsData?.summary.loyalty_points_earned ?? 0} / {promotionsData?.summary.loyalty_points_redeemed ?? 0}
              </div>
              <span className="text-[11px] text-amber-600 font-bold mt-2 block">معدل تفاعل العملاء</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs font-bold text-slate-500 block mb-1">تحويل عروض الأسعار</span>
              <div className="text-2xl font-black text-primary font-mono">
                {promotionsData?.summary.quotations_conversion_rate ?? 0}%
              </div>
              <span className="text-[11px] text-primary font-bold mt-2 block">
                {promotionsData?.summary.quotations_converted_count ?? 0} من {promotionsData?.summary.quotations_total_count ?? 0} عرض
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" /> أكثر العروض الترويجية استخداماً
              </h3>
              <div className="space-y-2">
                {promotionsData?.top_applied_promotions.map((p, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{p.name_ar}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-slate-400">{p.times_applied} تطبيق</span>
                      <span className="font-bold text-rose-600">{formatArNumber(p.total_discount_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#16A34A]" /> أكثر كوبونات الخصم تأثيراً
              </h3>
              <div className="space-y-2">
                {promotionsData?.top_coupons.map((c, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">{c.code}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-slate-400">{c.usage_count} استخدام</span>
                      <span className="font-bold text-primary">{formatArNumber(c.total_savings, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
