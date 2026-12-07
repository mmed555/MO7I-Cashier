"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Scale,
  TrendingUp,
  Building2,
  Calendar,
  Printer,
  CheckCircle2,
  AlertCircle,
  FolderTree,
  BookOpen,
  RefreshCw,
  Percent,
  Landmark,
  Lock,
  ArrowUpRight,
  ArrowDownRight,
  HelpCircle,
  FileCheck2,
  RotateCcw
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { authFetch } from "@/lib/api";
import { formatCurrency, formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export default function FinancialStatementsPage() {
  const { currencyCode } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<"trial_balance" | "pnl" | "balance_sheet" | "zakat_tax" | "fiscal_lock">("trial_balance");

  // Data states
  const [trialBalance, setTrialBalance] = useState<any | null>(null);
  const [incomeStmt, setIncomeStmt] = useState<any | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<any | null>(null);
  const [zakatTax, setZakatTax] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Date filters
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [lockDate, setLockDate] = useState("");

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const dateParams = new URLSearchParams();
      if (fromDate) dateParams.append("from_date", fromDate);
      if (toDate) dateParams.append("to_date", toDate);
      const queryStr = dateParams.toString() ? `?${dateParams.toString()}` : "";

      const [tbRes, pnlRes, bsRes, ztRes] = await Promise.all([
        authFetch(`/api/accounting/trial-balance${queryStr}`).then((r) => r.json()),
        authFetch(`/api/accounting/income-statement${queryStr}`).then((r) => r.json()),
        authFetch(`/api/accounting/balance-sheet${toDate ? `?as_of_date=${toDate}` : ""}`).then((r) => r.json()),
        authFetch(`/api/accounting/zakat-and-tax`).then((r) => r.json()),
      ]);

      if (tbRes.success) setTrialBalance(tbRes.data);
      if (pnlRes.success) setIncomeStmt(pnlRes.data);
      if (bsRes.success) setBalanceSheet(bsRes.data);
      if (ztRes.success) setZakatTax(ztRes.data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [fromDate, toDate]);

  // Post Zakat Entry
  const handlePostZakat = async () => {
    if (!zakatTax?.zakat?.zakat_due_amount || zakatTax.zakat.zakat_due_amount <= 0) {
      showToast("error", "لا توجد زكاة مستحقة للسداد حالياً");
      return;
    }

    if (!confirm(`هل أنت متأكد من رغبتك في توليد وترحيل قيد الزكاة الشرعية بقيمة ${formatCurrency(zakatTax.zakat.zakat_due_amount, currencyCode)}؟`)) return;

    setActionLoading(true);
    try {
      const res = await authFetch("/api/accounting/zakat/post-entry", {
        method: "POST",
        body: JSON.stringify({
          amount: zakatTax.zakat.zakat_due_amount,
          notes: `إثبات وسداد زكاة المال لعام ${zakatTax.year} بناءً على الوعاء الزكوي المحسوب`,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", data.message || "تم ترحيل قيد الزكاة بنجاح ✅");
        loadData();
      } else {
        showToast("error", data.message || "فشلت العملية");
      }
    } catch {
      showToast("error", "حدث خطأ في الخادم");
    } finally {
      setActionLoading(false);
    }
  };

  // Lock Fiscal Period
  const handleLockPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockDate) return;

    setActionLoading(true);
    try {
      const res = await authFetch("/api/accounting/fiscal-years/lock", {
        method: "POST",
        body: JSON.stringify({ lock_date: lockDate }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", data.message || "تم تحديث تاريخ تجميد العمليات بنجاح ✅");
        loadData();
      } else {
        showToast("error", data.message || "فشلت العملية");
      }
    } catch {
      showToast("error", "حدث خطأ في الخادم");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-900 pb-12">
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl border text-xs font-black flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200 ${
            feedback.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#0F4C3A]/30"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/30"
          }`}
        >
          {feedback.type === "success" ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Header Section - High Contrast */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight">
              التقارير والقوائم المالية الختامية (Financial Statements)
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#DCFCE7] text-[#052E1C] border border-[#86EFAC]">
              <span className="size-2 rounded-full bg-primary animate-pulse" />
              الوقت الفعلي Real-Time
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            ميزان المراجعة بالمجاميع والأرصدة، قائمة الدخل والأرباح والخسائر، الميزانية العمومية، وحاسبة الزكاة والضرائب.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/accounting/chart-of-accounts"
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-extrabold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <FolderTree className="size-4 text-primary" />
            <span>شجرة الحسابات</span>
          </Link>
          <Link
            href="/admin/accounting/journal"
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-extrabold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <BookOpen className="size-4 text-blue-600" />
            <span>سجل القيود</span>
          </Link>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold shadow-md flex items-center gap-2 transition-all cursor-pointer"
          >
            <Printer className="size-4" />
            <span>طباعة التقرير</span>
          </button>
        </div>
      </div>

      {/* 2. Date Range Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs font-bold print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-slate-800 font-extrabold">
            <Calendar className="size-4 text-primary" />
            <span>تحديد النطاق الزمني للقوائم المالية:</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-slate-50 border border-slate-300 text-slate-900 font-bold font-mono rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-primary focus:bg-white transition-colors"
            />
            <span className="text-slate-500 font-bold">إلى</span>
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-slate-50 border border-slate-300 text-slate-900 font-bold font-mono rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-primary focus:bg-white transition-colors"
            />
          </div>
          {(fromDate || toDate) && (
            <button
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
              className="text-rose-600 hover:text-rose-700 hover:underline px-2 font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="size-3" />
              تصفير التاريخ
            </button>
          )}
        </div>

        <button
          onClick={loadData}
          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin text-primary" : ""}`} />
          <span>تحديث البيانات</span>
        </button>
      </div>

      {/* 3. Luxury Segmented Pill Tabs Navigation (High Contrast & Clear Identification) */}
      <div className="bg-slate-200/80 p-1.5 rounded-2xl border border-slate-300 shadow-inner flex flex-wrap items-center gap-1.5 print:hidden">
        {/* Tab 1 */}
        <button
          onClick={() => setActiveTab("trial_balance")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === "trial_balance"
              ? "bg-white text-slate-900 shadow-sm border border-slate-300/80 ring-1 ring-black/5 scale-[1.01]"
              : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
          }`}
        >
          <Scale className={`size-4 ${activeTab === "trial_balance" ? "text-indigo-600" : "text-slate-500"}`} />
          <span>1. ميزان المراجعة (Trial Balance)</span>
        </button>

        {/* Tab 2 */}
        <button
          onClick={() => setActiveTab("pnl")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === "pnl"
              ? "bg-white text-slate-900 shadow-sm border border-slate-300/80 ring-1 ring-black/5 scale-[1.01]"
              : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
          }`}
        >
          <TrendingUp className={`size-4 ${activeTab === "pnl" ? "text-primary" : "text-slate-500"}`} />
          <span>2. قائمة الدخل والأرباح (Income Statement P&L)</span>
        </button>

        {/* Tab 3 */}
        <button
          onClick={() => setActiveTab("balance_sheet")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === "balance_sheet"
              ? "bg-white text-slate-900 shadow-sm border border-slate-300/80 ring-1 ring-black/5 scale-[1.01]"
              : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
          }`}
        >
          <Building2 className={`size-4 ${activeTab === "balance_sheet" ? "text-blue-600" : "text-slate-500"}`} />
          <span>3. الميزانية العمومية (Balance Sheet)</span>
        </button>

        {/* Tab 4 */}
        <button
          onClick={() => setActiveTab("zakat_tax")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === "zakat_tax"
              ? "bg-white text-slate-900 shadow-sm border border-slate-300/80 ring-1 ring-black/5 scale-[1.01]"
              : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
          }`}
        >
          <Landmark className={`size-4 ${activeTab === "zakat_tax" ? "text-purple-600" : "text-slate-500"}`} />
          <span>4. حساب الزكاة والضرائب (Zakat & Tax)</span>
        </button>

        {/* Tab 5 */}
        <button
          onClick={() => setActiveTab("fiscal_lock")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === "fiscal_lock"
              ? "bg-white text-slate-900 shadow-sm border border-slate-300/80 ring-1 ring-black/5 scale-[1.01]"
              : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
          }`}
        >
          <Lock className={`size-4 ${activeTab === "fiscal_lock" ? "text-amber-600" : "text-slate-500"}`} />
          <span>5. إقفال السنة المالية (Fiscal Lock)</span>
        </button>
      </div>

      {/* ========================================================
          TAB 1: TRIAL BALANCE (ميزان المراجعة عالي التباين)
         ======================================================== */}
      {activeTab === "trial_balance" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Card Header with Status Badge */}
          <div className="p-4 lg:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Scale className="size-5 text-indigo-700" />
                <span>ميزان المراجعة بالأرصدة والمجاميع (Trial Balance)</span>
              </h3>
              <p className="text-xs font-semibold text-slate-500 mt-1">
                كشف شامل لكافة الحسابات المدينة والدائنة والتحقق من التوازن المحاسبي العام.
              </p>
            </div>

            {trialBalance && (
              <div
                className={`px-4 py-1.5 rounded-full text-xs font-black flex items-center gap-2 shadow-2xs border ${
                  trialBalance.is_balanced
                    ? "bg-[#DCFCE7] text-[#052E1C] border-[#86EFAC]"
                    : "bg-rose-100 text-rose-900 border-rose-300"
                }`}
              >
                {trialBalance.is_balanced ? (
                  <CheckCircle2 className="size-4 text-[#0A3A2C]" />
                ) : (
                  <AlertCircle className="size-4 text-rose-700" />
                )}
                <span>
                  {trialBalance.is_balanced
                    ? "الميزان متزن محاسبياً بنسبة 100% ✅"
                    : `يوجد فارق غير متزن: ${formatCurrency(trialBalance.discrepancy, currencyCode)} ❌`}
                </span>
              </div>
            )}
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-800 font-extrabold border-b-2 border-slate-300">
                <tr>
                  <th className="p-3.5">كود الحساب</th>
                  <th className="p-3.5">اسم الحساب المحاسبي</th>
                  <th className="p-3.5">النوع</th>
                  <th className="p-3.5">طبيعة الحساب</th>
                  <th className="p-3.5 text-left font-mono">حركات المدين (+)</th>
                  <th className="p-3.5 text-left font-mono">حركات الدائن (-)</th>
                  <th className="p-3.5 text-left font-mono">رصيد ختامي مدين</th>
                  <th className="p-3.5 text-left font-mono">رصيد ختامي دائن</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <TableSkeleton columns={8} rows={7} />
                ) : !trialBalance?.rows || trialBalance.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-500 font-bold">
                      لا توجد بيانات حسابات مسجلة في النظام
                    </td>
                  </tr>
                ) : (
                  trialBalance.rows.map((row: any) => {
                    const isParent = !row.is_leaf;
                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          isParent
                            ? "bg-slate-100/90 font-black text-slate-950 border-y border-slate-300"
                            : "hover:bg-slate-50 text-slate-800 font-semibold"
                        }`}
                      >
                        {/* Account Code */}
                        <td className="p-3.5 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-xs ${
                              isParent
                                ? "bg-slate-300/80 text-slate-950 font-black"
                                : "bg-indigo-50 text-indigo-900 border border-indigo-200"
                            }`}
                          >
                            {row.code}
                          </span>
                        </td>

                        {/* Account Name */}
                        <td className="p-3.5">
                          <span
                            style={{ marginRight: `${(row.level - 1) * 16}px` }}
                            className={isParent ? "text-sm text-slate-950 font-black" : "text-slate-800"}
                          >
                            {row.name_ar}
                          </span>
                        </td>

                        {/* Account Type */}
                        <td className="p-3.5 text-slate-600 text-[11px] font-mono">
                          {row.type}
                        </td>

                        {/* Account Nature */}
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                              row.nature === "debit"
                                ? "bg-blue-100 text-blue-900 border-blue-300"
                                : "bg-rose-100 text-rose-900 border-rose-300"
                            }`}
                          >
                            {row.nature === "debit" ? "مدين" : "دائن"}
                          </span>
                        </td>

                        {/* Period Debit */}
                        <td className="p-3.5 text-left font-mono font-bold text-slate-700">
                          {Number(row.period_debit) > 0 ? (
                            formatArNumber(row.period_debit)
                          ) : (
                            <span className="text-slate-300 font-normal">0.00</span>
                          )}
                        </td>

                        {/* Period Credit */}
                        <td className="p-3.5 text-left font-mono font-bold text-slate-700">
                          {Number(row.period_credit) > 0 ? (
                            formatArNumber(row.period_credit)
                          ) : (
                            <span className="text-slate-300 font-normal">0.00</span>
                          )}
                        </td>

                        {/* Ending Debit */}
                        <td className="p-3.5 text-left font-mono font-extrabold text-blue-950">
                          {Number(row.ending_debit) > 0 ? (
                            <span className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded border border-blue-200">
                              {formatCurrency(row.ending_debit, currencyCode)}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-normal">0.00</span>
                          )}
                        </td>

                        {/* Ending Credit */}
                        <td className="p-3.5 text-left font-mono font-extrabold text-rose-950">
                          {Number(row.ending_credit) > 0 ? (
                            <span className="bg-rose-50 text-rose-900 px-2 py-0.5 rounded border border-rose-200">
                              {formatCurrency(row.ending_credit, currencyCode)}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-normal">0.00</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>

              {/* Total Footer Row */}
              {trialBalance && (
                <tfoot className="bg-slate-900 text-white font-black border-t-2 border-slate-950 font-mono text-xs">
                  <tr>
                    <td colSpan={6} className="p-4 text-right font-sans text-sm tracking-wide">
                      إجمالي ميزان المراجعة العام:
                    </td>
                    <td className="p-4 text-left text-[#22C55E] text-sm font-black">
                      {formatCurrency(trialBalance.total_debit, currencyCode)}
                    </td>
                    <td className="p-4 text-left text-[#22C55E] text-sm font-black">
                      {formatCurrency(trialBalance.total_credit, currencyCode)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: INCOME STATEMENT (P&L - قائمة الدخل والأرباح)
         ======================================================== */}
      {activeTab === "pnl" && incomeStmt && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 lg:p-8 space-y-6 w-full">
          {/* Statement Header */}
          <div className="text-center border-b border-slate-200 pb-4 space-y-1">
            <h2 className="text-xl font-black text-slate-900">
              قائمة الدخل والأرباح والخسائر (Income Statement / P&L)
            </h2>
            <p className="text-xs text-slate-500 font-bold">
              عن الفترة المحاسبية حتى تاريخ {toDate || "اليوم"}
            </p>
          </div>

          {/* KPI Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
            <div className="p-2">
              <span className="text-slate-500 text-xs font-bold block mb-1">صافي الإيرادات والمبيعات</span>
              <span className="text-lg lg:text-xl font-black text-[#0F4C3A] font-mono">
                {formatCurrency(incomeStmt.total_revenues, currencyCode)}
              </span>
            </div>
            <div className="p-2 border-y md:border-y-0 md:border-x border-slate-200">
              <span className="text-slate-500 text-xs font-bold block mb-1">مجمل الربح (Gross Profit)</span>
              <span className="text-lg lg:text-xl font-black text-blue-800 font-mono">
                {formatCurrency(incomeStmt.gross_profit, currencyCode)}
              </span>
            </div>
            <div className="p-2">
              <span className="text-slate-500 text-xs font-bold block mb-1">صافي الربح التشغيلي (Net Profit)</span>
              <span
                className={`text-lg lg:text-xl font-black font-mono ${
                  incomeStmt.net_profit >= 0 ? "text-[#0A3A2C]" : "text-rose-700"
                }`}
              >
                {formatCurrency(incomeStmt.net_profit, currencyCode)}
              </span>
            </div>
          </div>

          {/* Section 1: Revenues */}
          <div className="space-y-2">
            <h4 className="font-black text-xs text-indigo-950 bg-indigo-50 p-2.5 rounded-xl border border-indigo-200 flex items-center justify-between">
              <span>1. الإيرادات التشغيلية والمبيعات (Revenues)</span>
              <span className="font-mono text-indigo-900">{formatCurrency(incomeStmt.total_revenues, currencyCode)}</span>
            </h4>
            <div className="divide-y divide-slate-200 text-xs pr-4 font-semibold text-slate-800">
              <div className="py-2.5 flex justify-between">
                <span>إجمالي مبيعات البضائع للجمهور</span>
                <span className="font-mono font-bold">{formatCurrency(incomeStmt.gross_sales, currencyCode)}</span>
              </div>
              <div className="py-2.5 flex justify-between text-rose-700">
                <span>(-) مردودات ومسموحات المبيعات</span>
                <span className="font-mono font-bold">({formatCurrency(incomeStmt.sales_returns, currencyCode)})</span>
              </div>
              <div className="py-2.5 flex justify-between font-extrabold bg-slate-100 px-3 rounded-lg text-slate-900">
                <span>= صافي مبيعات النشاط التجاري</span>
                <span className="font-mono text-[#0A3A2C]">{formatCurrency(incomeStmt.net_sales, currencyCode)}</span>
              </div>
              {Number(incomeStmt.other_income) > 0 && (
                <div className="py-2.5 flex justify-between">
                  <span>إيرادات تشغيلية ومساحات أخرى</span>
                  <span className="font-mono font-bold">{formatCurrency(incomeStmt.other_income, currencyCode)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: COGS */}
          <div className="space-y-2">
            <h4 className="font-black text-xs text-amber-950 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center justify-between">
              <span>2. تكلفة البضاعة المباعة (Cost of Goods Sold - COGS)</span>
              <span className="font-mono text-amber-900">({formatCurrency(incomeStmt.cogs, currencyCode)})</span>
            </h4>
            <div className="divide-y divide-slate-200 text-xs pr-4 font-semibold text-slate-800">
              <div className="py-2.5 flex justify-between">
                <span>تكلفة شراء الأصناف المباعة (COGS)</span>
                <span className="font-mono font-bold">{formatCurrency(incomeStmt.cogs, currencyCode)}</span>
              </div>
              <div className="py-2.5 flex justify-between font-extrabold bg-blue-50 px-3 rounded-lg text-blue-950">
                <span>= مجمل الربح التجاري (Gross Margin)</span>
                <span className="font-mono text-sm">{formatCurrency(incomeStmt.gross_profit, currencyCode)}</span>
              </div>
            </div>
          </div>

          {/* Section 3: Operating Expenses */}
          <div className="space-y-2">
            <h4 className="font-black text-xs text-rose-950 bg-rose-50 p-2.5 rounded-xl border border-rose-200 flex items-center justify-between">
              <span>3. المصروفات التشغيلية والإدارية (Operating Expenses)</span>
              <span className="font-mono text-rose-900">({formatCurrency(incomeStmt.total_operating_expenses, currencyCode)})</span>
            </h4>
            <div className="divide-y divide-slate-200 text-xs pr-4 font-semibold text-slate-800">
              {incomeStmt.expenses?.map((exp: any) => (
                <div key={exp.code} className="py-2.5 flex justify-between">
                  <span>
                    {exp.name_ar} <span className="text-[10px] text-slate-500 font-mono">({exp.code})</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900">{formatCurrency(exp.amount, currencyCode)}</span>
                </div>
              ))}
              <div className="py-2.5 flex justify-between font-extrabold bg-slate-100 px-3 rounded-lg text-slate-900">
                <span>= إجمالي المصروفات التشغيلية</span>
                <span className="font-mono text-rose-700">
                  {formatCurrency(incomeStmt.total_operating_expenses, currencyCode)}
                </span>
              </div>
            </div>
          </div>

          {/* Final Net Profit Box */}
          <div
            className={`p-5 rounded-2xl border flex flex-wrap items-center justify-between font-black gap-4 ${
              incomeStmt.net_profit >= 0
                ? "bg-[#ECFDF5] text-[#052E1C] border-[#86EFAC]"
                : "bg-rose-50 text-rose-950 border-rose-300"
            }`}
          >
            <div>
              <span className="text-base block">صافي الربح / (الخسارة) للفترة:</span>
              <span className="text-xs font-semibold text-slate-600">
                نسبة هامش الربح الصافي: <span className="font-mono font-bold text-slate-900">{incomeStmt.profit_margin_percent}%</span>
              </span>
            </div>
            <div className="text-2xl font-black font-mono">
              {formatCurrency(incomeStmt.net_profit, currencyCode)}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: BALANCE SHEET (الميزانية العمومية والمركز المالي)
         ======================================================== */}
      {activeTab === "balance_sheet" && balanceSheet && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 lg:p-8 space-y-6 w-full">
          <div className="text-center border-b border-slate-200 pb-4 space-y-1">
            <h2 className="text-xl font-black text-slate-900">الميزانية العمومية والمركز المالي (Balance Sheet)</h2>
            <p className="text-xs text-slate-500 font-bold">كما في تاريخ {toDate || "اليوم"}</p>
          </div>

          {/* Balance Check Badge */}
          <div className="flex justify-center">
            <span
              className={`px-4 py-1.5 rounded-full text-xs font-black flex items-center gap-2 border shadow-2xs ${
                balanceSheet.is_balanced
                  ? "bg-[#DCFCE7] text-[#052E1C] border-[#86EFAC]"
                  : "bg-rose-100 text-rose-950 border-rose-300"
              }`}
            >
              {balanceSheet.is_balanced ? <CheckCircle2 className="size-4 text-[#0A3A2C]" /> : <AlertCircle className="size-4 text-rose-700" />}
              <span>
                {balanceSheet.is_balanced
                  ? "معادلة المركز المالي متزنة: الأصول = الخصوم + حقوق الملكية ✅"
                  : `فارق غير متزن: ${formatCurrency(balanceSheet.discrepancy, currencyCode)} ❌`}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Right: Assets */}
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs font-black text-blue-950">
                <span>الأصول (Assets)</span>
                <span className="font-mono text-sm font-black">{formatCurrency(balanceSheet.total_assets, currencyCode)}</span>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 space-y-2 text-xs divide-y divide-slate-200 font-semibold text-slate-800">
                {balanceSheet.assets?.map((a: any) => (
                  <div key={a.code} className="pt-2 flex justify-between first:pt-0">
                    <span>
                      {a.name_ar} <span className="text-[10px] text-slate-500 font-mono">({a.code})</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900">{formatCurrency(a.balance, currencyCode)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Left: Liabilities & Equity */}
            <div className="space-y-4">
              <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl flex items-center justify-between text-xs font-black text-purple-950">
                <span>الخصوم وحقوق الملكية (Liabilities & Equity)</span>
                <span className="font-mono text-sm font-black">{formatCurrency(balanceSheet.total_liabilities_and_equity, currencyCode)}</span>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 space-y-4 text-xs font-semibold text-slate-800">
                {/* Liabilities */}
                <div>
                  <h5 className="font-black text-rose-900 mb-2 border-b border-slate-200 pb-1">الخصوم والالتزامات المتداولة:</h5>
                  <div className="space-y-1.5 divide-y divide-slate-200">
                    {balanceSheet.liabilities?.map((l: any) => (
                      <div key={l.code} className="pt-1.5 flex justify-between first:pt-0">
                        <span>{l.name_ar}</span>
                        <span className="font-mono font-bold text-slate-900">{formatCurrency(l.balance, currencyCode)}</span>
                      </div>
                    ))}
                    <div className="pt-2 flex justify-between font-extrabold text-rose-900">
                      <span>إجمالي الخصوم:</span>
                      <span className="font-mono">{formatCurrency(balanceSheet.total_liabilities, currencyCode)}</span>
                    </div>
                  </div>
                </div>

                {/* Equity */}
                <div>
                  <h5 className="font-black text-purple-900 mb-2 border-b border-slate-200 pb-1">حقوق الملكية والأرباح:</h5>
                  <div className="space-y-1.5 divide-y divide-slate-200">
                    {balanceSheet.equity?.map((e: any) => (
                      <div key={e.code} className="pt-1.5 flex justify-between first:pt-0">
                        <span>{e.name_ar}</span>
                        <span className="font-mono font-bold text-slate-900">{formatCurrency(e.balance, currencyCode)}</span>
                      </div>
                    ))}
                    <div className="pt-1.5 flex justify-between text-[#0F4C3A] font-bold">
                      <span>(+) صافي أرباح الفترة الحالية:</span>
                      <span className="font-mono">{formatCurrency(balanceSheet.current_period_net_profit, currencyCode)}</span>
                    </div>
                    <div className="pt-2 flex justify-between font-extrabold text-purple-900">
                      <span>إجمالي حقوق الملكية:</span>
                      <span className="font-mono">{formatCurrency(balanceSheet.total_equity, currencyCode)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 4: ZAKAT & TAX (حساب الزكاة والضرائب آلياً)
         ======================================================== */}
      {activeTab === "zakat_tax" && zakatTax && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
          {/* Zakat Box */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="size-5 text-purple-700" />
                <h3 className="font-black text-sm text-slate-900">حاسبة الزكاة الشرعية التلقائية</h3>
              </div>
              <span className="text-[10px] font-bold bg-purple-100 text-purple-900 px-2.5 py-0.5 rounded-full border border-purple-300">
                عام {zakatTax.year}
              </span>
            </div>

            <p className="text-xs text-slate-600 font-semibold">
              حساب الوعاء الزكوي الشرعي: (رأس المال + الأرباح المرحلة + صافي ربح العام) - الأصول الثابتة غير الخاضعة.
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs divide-y divide-slate-200 font-semibold text-slate-800">
              <div className="flex justify-between pt-1 first:pt-0">
                <span className="text-slate-600">رأس المال المدفوع:</span>
                <span className="font-mono font-bold text-slate-900">{formatCurrency(zakatTax.zakat.capital, currencyCode)}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="text-slate-600">الأرباح المرحلة والاحتياطيات:</span>
                <span className="font-mono font-bold text-slate-900">{formatCurrency(zakatTax.zakat.retained_earnings, currencyCode)}</span>
              </div>
              <div className="flex justify-between pt-2 text-[#0F4C3A]">
                <span>(+) صافي أرباح السنة المالية:</span>
                <span className="font-mono font-bold">{formatCurrency(zakatTax.zakat.annual_net_profit, currencyCode)}</span>
              </div>
              <div className="flex justify-between pt-2 text-rose-800">
                <span>(-) الأصول الثابتة المخصومة:</span>
                <span className="font-mono font-bold">({formatCurrency(zakatTax.zakat.deductible_fixed_assets, currencyCode)})</span>
              </div>
              <div className="flex justify-between pt-2.5 font-black text-indigo-950 bg-indigo-50 p-2.5 rounded-lg border border-indigo-200">
                <span>= الوعاء الزكوي الخاضع للزكاة:</span>
                <span className="font-mono text-sm">{formatCurrency(zakatTax.zakat.zakat_base, currencyCode)}</span>
              </div>
            </div>

            <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl flex flex-wrap items-center justify-between text-purple-950 font-black gap-3">
              <div>
                <span className="text-xs block text-purple-800 font-bold">مقدار الزكاة الشرعية الواجبة (2.5%):</span>
                <span className="text-xl font-mono">{formatCurrency(zakatTax.zakat.zakat_due_amount, currencyCode)}</span>
              </div>

              <button
                onClick={handlePostZakat}
                disabled={actionLoading || zakatTax.zakat.zakat_due_amount <= 0}
                className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all disabled:opacity-50"
              >
                {actionLoading ? "جاري الترحيل..." : "توليد قيد تسوية الزكاة"}
              </button>
            </div>
          </div>

          {/* Tax / VAT Box */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Percent className="size-5 text-blue-700" />
                <h3 className="font-black text-sm text-slate-900">ملخص الإقرار الضريبي (VAT Returns)</h3>
              </div>
              <span className="text-[10px] font-bold bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full border border-blue-300">
                ضريبة القيمة المضافة
              </span>
            </div>

            <p className="text-xs text-slate-600 font-semibold">
              حساب صافي الضريبة المستحقة للهيئة الضريبية: ضريبة المخرجات (المحصلة من المبيعات) - ضريبة المدخلات (المسددة على المشتريات).
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs divide-y divide-slate-200 font-semibold text-slate-800">
              <div className="flex justify-between pt-1 first:pt-0">
                <span className="text-slate-600">إجمالي المبيعات الخاضعة للضريبة:</span>
                <span className="font-mono font-bold text-slate-900">{formatCurrency(zakatTax.vat.gross_sales_taxable, currencyCode)}</span>
              </div>
              <div className="flex justify-between pt-2 text-blue-800 font-bold">
                <span>ضريبة المخرجات المحصلة (Output VAT):</span>
                <span className="font-mono">{formatCurrency(zakatTax.vat.output_vat_collected, currencyCode)}</span>
              </div>
              <div className="flex justify-between pt-2 text-slate-600">
                <span>(-) ضريبة المدخلات القابلة للخصم:</span>
                <span className="font-mono font-bold text-slate-900">({formatCurrency(zakatTax.vat.input_vat_deductible, currencyCode)})</span>
              </div>
            </div>

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between text-blue-950 font-black gap-3">
              <div>
                <span className="text-xs block text-blue-800 font-bold">صافي الضريبة المستحقة للسداد:</span>
                <span className="text-xl font-mono">{formatCurrency(zakatTax.vat.net_vat_payable, currencyCode)}</span>
              </div>

              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all"
              >
                تصدير نموذج الإقرار
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 5: FISCAL LOCK (إقفال وتجميد السنة المالية)
         ======================================================== */}
      {activeTab === "fiscal_lock" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 lg:p-8 w-full space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Lock className="size-5 text-amber-700" />
            <h3 className="font-black text-sm text-slate-900">تجميد العمليات وإقفال الفترة المالية (Fiscal Lock Dates)</h3>
          </div>

          <p className="text-xs text-slate-600 font-semibold leading-relaxed">
            منع أي موظف أو كاشير من إضافة أو تعديل أو إلغاء فواتير أو قيود محاسبية بتاريخ يسبق تاريخ الإقفال لحماية القوائم المالية المعتمدة من التلاعب.
          </p>

          <form onSubmit={handleLockPeriod} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                تاريخ الإقفال المحاسبي (Lock Date)
              </label>
              <input
                type="date"
                dir="ltr"
                lang="en"
                required
                value={lockDate}
                onChange={(e) => setLockDate(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-600 focus:bg-white transition-colors"
              />
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-xs font-bold flex items-center gap-2.5">
              <AlertCircle className="size-4 text-amber-700 shrink-0" />
              <span>
                تنبيه: سيتم رفض أي عملية أو قيد بتاريخ يسبق هذا التاريخ تلقائياً من قبل محرك المحاسبة.
              </span>
            </div>

            <button
              type="submit"
              disabled={actionLoading || !lockDate}
              className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? "جاري الحفظ..." : "اعتماد وتجميد الفترة المالية"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
