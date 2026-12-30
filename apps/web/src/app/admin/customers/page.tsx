"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Phone,
  Coins,
  History,
  CheckCircle2,
  AlertTriangle,
  Ban,
  Calendar,
  Filter,
  RefreshCw,
  Eye,
  Edit,
  Send,
  CreditCard,
  Banknote,
  UserCheck,
  TrendingDown,
  TrendingUp,
  X,
  FileText,
  Clock,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { CustomerPayoutModal } from "@/components/customers/CustomerPayoutModal";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export default function CustomersDirectoryPage() {
  const { currencyCode, symbol: currencySymbol } = useStoreCurrency();
  const [customers, setCustomers] = useState<any[]>([]);
  const [kpis, setKpis] = useState<any>({
    total_customers: 0,
    total_debit: 0,
    total_credit: 0,
    due_today_count: 0,
    overdue_count: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  // Filters, Sorting & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [balanceFilter, setBalanceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentDayFilter, setPaymentDayFilter] = useState("all");
  const [sortBy, setSortBy] = useState("highest_debt");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(50);
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 50,
    total: 0,
    from: 0,
    to: 0,
  });
  const abortControllerRef = useRef<AbortController | null>(null);

  // Collection (تنزيل من الحساب / تحصيل) Modal
  const [collectTarget, setCollectTarget] = useState<any | null>(null);
  const [collectAmount, setCollectAmount] = useState<string>("");
  const [collectMethod, setCollectMethod] = useState<"cash" | "visa" | "wallet" | "cheque">("cash");
  const [collectNotes, setCollectNotes] = useState("");
  const [isSubmittingCollect, setIsSubmittingCollect] = useState(false);
  const [collectSuccessMsg, setCollectSuccessMsg] = useState("");
  const [collectErrorMsg, setCollectErrorMsg] = useState("");

  // Customer Credit Payout (صرف رصيد دائن للعميل) Modal
  const [payoutTarget, setPayoutTarget] = useState<any | null>(null);

  const fetchCustomers = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(perPage),
        sort: sortBy,
      });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (balanceFilter !== "all") params.set("balance_type", balanceFilter);
      if (statusFilter !== "all") params.set("credit_status", statusFilter);
      if (paymentDayFilter !== "all") params.set("payment_day", paymentDayFilter);

      const res = await fetch(`${API_BASE}/customers?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const data = await res.json();
      if (data.status === "success") {
        const paginated = data.data || {};
        const rows = Array.isArray(paginated.data) ? paginated.data : [];
        const currentPage = Number(paginated.current_page) || page;
        const lastPage = Number(paginated.last_page) || 1;
        const total = Number(paginated.total) || rows.length;
        const resolvedPerPage = Number(paginated.per_page) || perPage;

        setCustomers(rows);
        setPagination({
          current_page: currentPage,
          last_page: lastPage,
          per_page: resolvedPerPage,
          total,
          from: Number(paginated.from) || (rows.length > 0 ? (currentPage - 1) * resolvedPerPage + 1 : 0),
          to: Number(paginated.to) || (rows.length > 0 ? (currentPage - 1) * resolvedPerPage + rows.length : 0),
        });
        if (data.kpis) setKpis(data.kpis);
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.error(err);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [searchQuery, balanceFilter, statusFilter, paymentDayFilter, sortBy, page, perPage]);

  useEffect(() => {
    fetchCustomers();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchCustomers]);

  // Handle Collection Submit
  const handleConfirmCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget || !collectAmount || parseFloat(collectAmount) <= 0) return;

    setIsSubmittingCollect(true);
    setCollectSuccessMsg("");
    setCollectErrorMsg("");

    try {
      const res = await fetch(`${API_BASE}/customers/${collectTarget.id}/collect`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(collectAmount),
          payment_method: collectMethod,
          notes: collectNotes,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setCollectSuccessMsg("تم تسجيل إيصال التحصيل وتحديث رصيد العميل بنجاح!");
        setTimeout(() => {
          setCollectTarget(null);
          setCollectAmount("");
          setCollectNotes("");
          setCollectSuccessMsg("");
          fetchCustomers();
        }, 1500);
      } else {
        setCollectErrorMsg(data.message || "تعذر تسجيل التحصيل");
      }
    } catch {
      setCollectErrorMsg("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmittingCollect(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#ECFDF5] border border-[#DCFCE7] rounded-xl flex items-center justify-center text-primary">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">إدارة العملاء وحسابات الآجل</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              سجل العملاء، تتبع مديونيات الشراء الآجل، كشوف الحسابات، والتحصيل المالي المباشر
            </p>
          </div>
        </div>

        <div data-tour="customers-actions" className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchCustomers}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-600 transition-colors cursor-pointer"
            title="تحديث القائمة"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-primary" : ""}`} />
          </button>
          <Link
            href="/admin/customers/monthly-payments"
            className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>المدفوعات الشهرية</span>
          </Link>
          <Link
            href="/admin/customers/new"
            className="bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة عميل جديد</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Customers */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي العملاء المسجلين</span>
            {isLoading ? (
              <Skeleton className="h-6 w-20 mt-1" />
            ) : (
              <span className="text-xl font-black text-slate-800">{formatArNumber(kpis.total_customers)} عميل</span>
            )}
          </div>
        </div>

        {/* Total Debit */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي المديونيات المطلوبة (مدين)</span>
            {isLoading ? (
              <Skeleton className="h-6 w-24 mt-1" />
            ) : (
              <span className="text-xl font-black text-rose-600">
                {formatArNumber(Number(kpis.total_debit))} {currencySymbol}
              </span>
            )}
          </div>
        </div>

        {/* Total Credit */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] text-primary flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">أرصدة مقدمة للعملاء (دائن)</span>
            {isLoading ? (
              <Skeleton className="h-6 w-24 mt-1" />
            ) : (
              <span className="text-xl font-black text-[#0A3A2C]">
                {formatArNumber(Number(kpis.total_credit))} {currencySymbol}
              </span>
            )}
          </div>
        </div>

        {/* Due / Overdue Count */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">مستحق السداد / متأخر</span>
            {isLoading ? (
              <Skeleton className="h-6 w-28 mt-1" />
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-amber-700">{formatArNumber(kpis.due_today_count)} اليوم</span>
                <span className="text-xs text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                  {formatArNumber(kpis.overdue_count)} متأخر
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Table Card with Search & Filters */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        {/* Filters Bar */}
        <div data-tour="customers-search-bar" className="p-4 border-b border-border bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={
                currencyCode === "EGP"
                  ? "ابحث بالاسم، رقم الهاتف، الكود، أو الرقم القومي..."
                  : "ابحث بالاسم، رقم الهاتف، الكود، أو رقم الهوية..."
              }
              className="w-full bg-white border border-border rounded-xl pr-10 pl-4 py-2 text-xs font-medium focus:outline-hidden focus:border-primary"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Sort Filter */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="ترتيب العملاء"
              className="bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
            >
              <option value="highest_debt">الترتيب: الأعلى مديونية</option>
              <option value="newest">الترتيب: الأحدث إضافة</option>
              <option value="oldest">الترتيب: الأقدم إضافة</option>
              <option value="lowest_balance">الترتيب: الأقل رصيداً</option>
              <option value="name_asc">الترتيب: الاسم (أ - ي)</option>
            </select>

            {/* Balance Filter */}
            <select
              value={balanceFilter}
              onChange={(e) => {
                setBalanceFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
            >
              <option value="all">جميع الأرصدة</option>
              <option value="debit">عليهم مديونية (مدين)</option>
              <option value="credit">لهم رصيد مقدم (دائن)</option>
              <option value="zero">رصيد متزن (صفر)</option>
            </select>

            {/* Credit Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
            >
              <option value="all">جميع الحالات</option>
              <option value="active">نشط / منتظم 🟢</option>
              <option value="overdue">متأخر عن السداد 🟡</option>
              <option value="blacklisted">محظور (قائمة سوداء) 🔴</option>
            </select>

            {/* Payment Day Filter */}
            <select
              value={paymentDayFilter}
              onChange={(e) => {
                setPaymentDayFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
            >
              <option value="all">كل أيام السداد</option>
              <option value="1">يوم 1 في الشهر</option>
              <option value="5">يوم 5 في الشهر</option>
              <option value="10">يوم 10 في الشهر</option>
              <option value="15">يوم 15 في الشهر</option>
              <option value="20">يوم 20 في الشهر</option>
              <option value="25">يوم 25 في الشهر</option>
              <option value="30">يوم 30 في الشهر</option>
            </select>
          </div>
        </div>

        {/* Customers Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">كود واسم العميل</th>
                <th className="p-3.5">رقم الهاتف</th>
                <th className="p-3.5 text-center">الرصيد الحالي</th>
                <th className="p-3.5 text-center">سقف الائتمان</th>
                <th className="p-3.5 text-center">يوم السداد</th>
                <th className="p-3.5 text-center">حالة الحساب</th>
                <th className="p-3.5 text-center">خصم / نقاط</th>
                <th className="p-3.5 text-center">إجراءات وعمليات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <Skeleton className="size-8 rounded-full shrink-0" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-16" />
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-4 w-20 mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-4 w-16 mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-4 w-12 mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-5 w-20 rounded-full mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <Skeleton className="h-4 w-14 mx-auto" />
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Skeleton className="size-8 rounded-lg" />
                        <Skeleton className="size-8 rounded-lg" />
                        <Skeleton className="size-8 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={Users}
                      title="لا يوجد عملاء"
                      description="سجّل أول عميل لربط المبيعات الآجلة، النقاط، والكشوف، أو عدّل البحث والفلتر."
                      actionLabel="إضافة عميل جديد"
                      actionHref="/admin/customers/new"
                    />
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const bal = Number(c.current_balance) || 0;
                  const limit = Number(c.credit_limit) || 0;
                  const isOverLimit = limit > 0 && bal > limit;
                  const isNearLimit = limit > 0 && bal >= limit * 0.8 && bal <= limit;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Customer Name & Code */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] text-[#0A3A2C] flex items-center justify-center font-bold text-xs">
                            {c.name.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800">{c.name}</span>
                              {c.parent && (
                                <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-md border border-blue-100">
                                  تابع لـ: {c.parent.name}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 block">{c.code}</span>
                          </div>
                        </div>
                      </td>

                      {/* Phone */}
                      <td className="p-3.5 font-mono text-slate-600">
                        <div>{c.phone_1}</div>
                        {c.phone_2 && <div className="text-[10px] text-slate-400">{c.phone_2}</div>}
                      </td>

                      {/* Current Balance */}
                      <td className="p-3.5 text-center">
                        <span
                          className={`font-black font-mono text-xs px-2.5 py-1 rounded-xl inline-block ${
                            bal > 0
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : bal < 0
                              ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {bal > 0
                            ? `${formatArNumber(bal)} ${currencySymbol} (مدين)`
                            : bal < 0
                            ? `${formatArNumber(Math.abs(bal))} ${currencySymbol} (دائن)`
                            : `0.00 ${currencySymbol} (متزن)`}
                        </span>
                      </td>

                      {/* Credit Limit */}
                      <td className="p-3.5 text-center">
                        {limit > 0 ? (
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-700 font-mono">
                              {formatArNumber(limit)} {currencySymbol}
                            </span>
                            {isOverLimit && (
                              <span className="block text-[10px] text-rose-600 font-bold">تجاوز الحد 🚫</span>
                            )}
                            {isNearLimit && (
                              <span className="block text-[10px] text-amber-600 font-bold">اقترب من الحد ⚠️</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Payment Day */}
                      <td className="p-3.5 text-center font-bold text-slate-700">
                        {c.monthly_payment_day ? (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px]">
                            يوم {c.monthly_payment_day}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Credit Status */}
                      <td className="p-3.5 text-center">
                        {c.credit_status === "blacklisted" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            محظور 🔴
                          </span>
                        ) : c.credit_status === "overdue" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            متأخر 🟡
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                            نشط 🟢
                          </span>
                        )}
                      </td>

                      {/* Discount / Loyalty */}
                      <td className="p-3.5 text-center">
                        <div className="text-[11px] text-slate-600 font-bold">
                          {c.discount_percentage > 0 && (
                            <span className="text-purple-700 block">خصم {c.discount_percentage}%</span>
                          )}
                          <span className="text-primary font-mono">{formatArNumber(c.loyalty_points || 0)} نقطة</span>
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Quick Collect Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setCollectTarget(c);
                              setCollectAmount(bal > 0 ? String(bal) : "");
                              setCollectNotes("");
                              setCollectSuccessMsg("");
                              setCollectErrorMsg("");
                            }}
                            className="bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] border border-[#BBF7D0] px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                            title="تحصيل وتنزيل من الحساب"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            تحصيل
                          </button>

                          {/* Payout Credit Balance Button (visible when customer has credit balance < 0) */}
                          {bal < 0 && (
                            <button
                              type="button"
                              onClick={() => setPayoutTarget(c)}
                              className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                              title="صرف الرصيد الدائن للعميل"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              صرف رصيد
                            </button>
                          )}

                          {/* Statement Button */}
                          <Link
                            href={`/admin/customers/${c.id}/statement`}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                            title="كشف الحساب التفصيلي"
                          >
                            <FileText className="w-4 h-4" />
                          </Link>

                          {/* Edit Button */}
                          <Link
                            href={`/admin/customers/${c.id}/edit`}
                            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                            title="تعديل بيانات العميل"
                          >
                            <Edit className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {pagination.total > 0 && (
          <div className="px-4 py-3 border-t border-border bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span className="font-medium">
                عرض{" "}
                <strong className="text-slate-800 font-mono">
                  {formatArNumber(pagination.from)}–{formatArNumber(pagination.to)}
                </strong>{" "}
                من أصل{" "}
                <strong className="text-slate-800 font-mono">
                  {formatArNumber(pagination.total)}
                </strong>{" "}
                عميل
              </span>

              <label className="flex items-center gap-1.5 text-slate-500">
                <span>لكل صفحة:</span>
                <select
                  value={perPage}
                  onChange={(e) => {
                    setPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  aria-label="عدد العملاء في الصفحة"
                  className="bg-white border border-border rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLoading || pagination.current_page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white border border-border rounded-lg font-bold text-slate-700 flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابق</span>
              </button>

              <span className="px-2 font-bold text-slate-600 font-mono whitespace-nowrap">
                صفحة {formatArNumber(pagination.current_page)} من {formatArNumber(pagination.last_page)}
              </span>

              <button
                type="button"
                disabled={isLoading || pagination.current_page >= pagination.last_page}
                onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white border border-border rounded-lg font-bold text-slate-700 flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <span>التالي</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collection / Settlement Modal (تنزيل من الحساب) */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-[#ECFDF5] text-primary rounded-xl flex items-center justify-center">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">إيصال تحصيل وتنزيل من الحساب</h3>
                  <p className="text-[11px] text-slate-400 font-mono">العميل: {collectTarget.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Due Balance Card */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-border flex justify-between items-center text-xs">
              <span className="text-slate-600 font-bold">الرصيد المستحق حالياً:</span>
              <span className="font-black text-rose-600 text-base font-mono">
                {formatArNumber(Number(collectTarget.current_balance))} {currencySymbol}
              </span>
            </div>

            {collectErrorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold">
                {collectErrorMsg}
              </div>
            )}

            {collectSuccessMsg ? (
              <div className="p-4 bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-primary" />
                {collectSuccessMsg}
              </div>
            ) : (
              <form onSubmit={handleConfirmCollect} className="space-y-3.5">
                {/* Amount */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">المبلغ المحصل ({currencySymbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white border border-border rounded-xl px-4 py-2.5 text-center text-lg font-black font-mono focus:outline-hidden focus:border-primary"
                    autoFocus
                  />
                </div>

                {/* Method */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">طريقة الاستلام</label>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {[
                      { id: "cash", label: "نقدي" },
                      { id: "visa", label: "فيزا/مدى" },
                      { id: "wallet", label: "محفظة" },
                      { id: "cheque", label: "شيك" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCollectMethod(m.id as any)}
                        className={`py-2 rounded-xl border font-bold transition-all cursor-pointer ${
                          collectMethod === m.id
                            ? "bg-[#ECFDF5] border-[#22C55E] text-[#0F4C3A]"
                            : "bg-slate-50 border-border text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">ملاحظات / رقم الحوالة</label>
                  <input
                    type="text"
                    value={collectNotes}
                    onChange={(e) => setCollectNotes(e.target.value)}
                    placeholder="مثال: سداد قسط شهر يونيو..."
                    className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:border-primary"
                  />
                </div>

                {/* Submit Buttons */}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCollectTarget(null)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingCollect || !collectAmount}
                    className="flex-1 bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSubmittingCollect ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        جاري الحفظ...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        تأكيد التحصيل والتنزيل
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Customer Credit Payout Modal (صرف رصيد دائن للعميل) */}
      {payoutTarget && (
        <CustomerPayoutModal
          customer={payoutTarget}
          onClose={() => setPayoutTarget(null)}
          onSuccess={fetchCustomers}
        />
      )}
    </div>
  );
}
