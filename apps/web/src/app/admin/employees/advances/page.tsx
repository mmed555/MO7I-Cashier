"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Wallet,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Banknote,
  AlertCircle,
  X,
  ChevronRight,
  ChevronLeft,
  Clock,
  Check,
} from "lucide-react";
import type { AdvanceStats, Employee, EmployeeAdvance } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  extractApiError,
  formatDateYmd,
  formatSafeLabel,
  getLocalCurrentMonth,
  getLocalToday,
  useDebouncedValue,
} from "@/lib/hr-utils";

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  name_en?: string;
  code?: string;
  balance?: number;
}

export default function AdvancesPage() {
  const { symbol, format } = useStoreCurrency();

  const [advances, setAdvances] = useState<EmployeeAdvance[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [stats, setStats] = useState<AdvanceStats>({
    pending_count: 0,
    approved_count: 0,
    disbursed_count: 0,
    deducted_count: 0,
    rejected_count: 0,
    pending_amount: 0,
    outstanding_amount: 0,
    deducted_amount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [statusFilter, setStatusFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Create Modal (auto_disburse defaults to FALSE for financial safety)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({
    employee_id: "",
    safe_id: "",
    amount: "",
    deduction_month: getLocalCurrentMonth(),
    request_date: getLocalToday(),
    auto_disburse: false,
    notes: "",
  });
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Disburse Modal
  const [disburseTarget, setDisburseTarget] = useState<EmployeeAdvance | null>(null);
  const [disburseSafeId, setDisburseSafeId] = useState("");

  // Reject Modal (replaces native prompt!)
  const [rejectTarget, setRejectTarget] = useState<EmployeeAdvance | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchMeta = useCallback(async () => {
    try {
      const [empRes, safeRes] = await Promise.all([
        fetch(`${API_BASE}/employees?all=1`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/safes`, { headers: getAuthHeaders() }),
      ]);
      const empJson = await empRes.json().catch(() => null);
      if (empJson?.success && Array.isArray(empJson.data)) setEmployees(empJson.data);
      const safeJson = await safeRes.json().catch(() => null);
      const list = Array.isArray(safeJson?.data)
        ? safeJson.data
        : Array.isArray(safeJson?.data?.data)
          ? safeJson.data.data
          : [];
      setSafes(list);
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchAdvances = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("per_page", "25");
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      if (statusFilter) params.append("status", statusFilter);
      if (monthFilter) params.append("deduction_month", monthFilter);

      const res = await fetch(`${API_BASE}/employee-advances?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل سجل السلف المالية"));
        return;
      }

      const paged = json.data;
      setAdvances(Array.isArray(paged?.data) ? paged.data : []);
      setCurrentPage(paged?.current_page ?? 1);
      setLastPage(paged?.last_page ?? 1);
      setTotalItems(paged?.total ?? 0);
      if (json.stats) setStats(json.stats);
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل السلف");
    } finally {
      setLoading(false);
    }
  }, [currentPage, debouncedSearch, statusFilter, monthFilter]);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  useEffect(() => {
    fetchAdvances();
  }, [fetchAdvances]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      const res = await fetch(`${API_BASE}/employee-advances`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          employee_id: Number(form.employee_id),
          safe_id: form.safe_id ? Number(form.safe_id) : null,
          amount: parseFloat(form.amount),
          deduction_month: form.deduction_month,
          request_date: form.request_date,
          auto_disburse: form.auto_disburse,
          notes: form.notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(extractApiError(json, "تعذر حفظ طلب السلفة"));
        return;
      }
      showToast("success", json.message || "تم تسجيل طلب السلفة بنجاح");
      setShowCreateModal(false);
      setForm({
        employee_id: "",
        safe_id: "",
        amount: "",
        deduction_month: getLocalCurrentMonth(),
        request_date: getLocalToday(),
        auto_disburse: false,
        notes: "",
      });
      fetchAdvances();
    } catch {
      setFormError("تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (adv: EmployeeAdvance) => {
    try {
      const res = await fetch(`${API_BASE}/employee-advances/${adv.id}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر الموافقة على السلفة"));
        return;
      }
      showToast("success", json.message || "تمت الموافقة على السلفة");
      fetchAdvances();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    }
  };

  const handleDisburse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disburseTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/employee-advances/${disburseTarget.id}/disburse`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ safe_id: Number(disburseSafeId || disburseTarget.safe_id) }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر صرف السلفة"));
        return;
      }
      showToast("success", json.message || "تم صرف السلفة من الخزينة");
      setDisburseTarget(null);
      fetchAdvances();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/employee-advances/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ notes: rejectReason.trim() || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر رفض السلفة"));
        return;
      }
      showToast("success", json.message || "تم رفض طلب السلفة");
      setRejectTarget(null);
      setRejectReason("");
      fetchAdvances();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      pending: { label: "قيد الانتظار", cls: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800" },
      approved: { label: "موافق عليها", cls: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800" },
      disbursed: { label: "مصروفة (قائمة)", cls: "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:ring-orange-800" },
      partially_deducted: { label: "مخصومة جزئياً", cls: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800" },
      deducted: { label: "مخصومة بالراتب", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800" },
      rejected: { label: "مرفوضة", cls: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800" },
    };
    const item = map[status] || { label: status, cls: "bg-slate-100 text-slate-600 ring-slate-200" };
    return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${item.cls}`}>{item.label}</span>;
  };

  return (
    <div dir="rtl" className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6 dark:bg-slate-950">
      {toast && (
        <div
          className={`fixed bottom-5 start-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold shadow-lg ${
            toast.type === "success" ? "bg-[#0F4C3A] text-white dark:bg-emerald-600" : "bg-rose-600 text-white"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="ms-1 opacity-80 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-black text-slate-900 dark:text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
              <Wallet className="h-5 w-5" />
            </span>
            السلف والعهد المالية للموظفين
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            دورة اعتماد متكاملة: طلب سلفة ← موافقة ← صرف من الخزينة بقيد مزدوج (1140) ← خصم تلقائي في مسير الرواتب.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAdvances}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            طلب سلفة جديدة
          </button>
        </div>
      </div>

      <HrSubNav />

      {pageError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Server-side KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>قيد الانتظار / موافق عليها</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-xl font-black text-amber-700 tabular-nums dark:text-amber-400">
            {format(stats.pending_amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            معلقة: {stats.pending_count} • موافق عليها: {stats.approved_count}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>سلف قائمة (للخصم)</span>
            <Banknote className="h-4 w-4 text-orange-600" />
          </div>
          <p className="mt-2 text-xl font-black text-orange-700 tabular-nums dark:text-orange-400">
            {format(stats.outstanding_amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">عدد السندات المصروفة: {stats.disbursed_count}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>تم تسويتها بالراتب</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl font-black text-emerald-700 tabular-nums dark:text-emerald-400">
            {format(stats.deducted_amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">عدد المخصومة: {stats.deducted_count}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>طلبات مرفوضة</span>
            <XCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400">{stats.rejected_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">إجمالي السندات: {totalItems}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm md:flex-row md:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="بحث برقم السند أو اسم الموظف أو الكود..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">كل الحالات</option>
          <option value="pending">قيد الانتظار</option>
          <option value="approved">موافق عليها</option>
          <option value="disbursed">مصروفة (قائمة)</option>
          <option value="partially_deducted">مخصومة جزئياً</option>
          <option value="deducted">مخصومة بالراتب</option>
          <option value="rejected">مرفوضة</option>
        </select>
        <input
          type="month"
          value={monthFilter}
          onChange={(e) => {
            setMonthFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-4 py-3 text-start font-bold">رقم السند</th>
                <th className="px-4 py-3 text-start font-bold">الموظف</th>
                <th className="px-4 py-3 text-start font-bold">المبلغ</th>
                <th className="px-4 py-3 text-start font-bold">شهر الخصم</th>
                <th className="px-4 py-3 text-start font-bold">الخزينة</th>
                <th className="px-4 py-3 text-start font-bold">تاريخ الطلب</th>
                <th className="px-4 py-3 text-center font-bold">الحالة</th>
                <th className="px-4 py-3 text-center font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableSkeleton columns={8} rows={6} />
              ) : advances.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={Wallet}
                      title="لا توجد سلف مالية مطابقة"
                      description="يمكنك تسجيل طلب سلفة جديد ليُعتمد ثم يُصرف من الخزينة ويُخصم تلقائياً عند توليد مسير الرواتب."
                      actionLabel="طلب سلفة جديدة"
                      onAction={() => setShowCreateModal(true)}
                    />
                  </td>
                </tr>
              ) : (
                advances.map((adv) => (
                  <tr key={adv.id} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                      {adv.advance_number}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{adv.employee?.name || "—"}</div>
                      <div className="font-mono text-[11px] text-slate-400">{adv.employee?.code || ""}</div>
                    </td>
                    <td className="px-4 py-3 font-black tabular-nums text-slate-900 dark:text-white">
                      <div>{format(Number(adv.amount || 0))}</div>
                      {adv.status === "partially_deducted" && (
                        <div className="mt-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                          مخصوم: {format(Number(adv.deducted_amount || 0))} • متبقٍ: {format(Number(adv.remaining_amount ?? adv.amount ?? 0))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">{adv.deduction_month}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{adv.safe ? formatSafeLabel(adv.safe) : "—"}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{formatDateYmd(adv.request_date)}</td>
                    <td className="px-4 py-3 text-center">{statusBadge(adv.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {adv.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => handleApprove(adv)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300"
                          >
                            <Check className="h-3 w-3" />
                            موافقة
                          </button>
                        )}
                        {(adv.status === "pending" || adv.status === "approved") && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDisburseTarget(adv);
                                setDisburseSafeId(String(adv.safe_id || safes[0]?.id || ""));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C3A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0A3A2C] dark:bg-emerald-600"
                            >
                              <Banknote className="h-3 w-3" />
                              صرف
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(adv);
                                setRejectReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              رفض
                            </button>
                          </>
                        )}
                        {(adv.status === "disbursed" || adv.status === "partially_deducted" || adv.status === "deducted" || adv.status === "rejected") && (
                          <span className="text-[11px] text-slate-400">{adv.notes ? "بملاحظات" : "—"}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && totalItems > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span>إجمالي السندات: <strong className="text-slate-800 dark:text-white">{totalItems}</strong></span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronRight className="h-3.5 w-3.5" />
                السابق
              </button>
              <span className="font-bold">{currentPage} / {lastPage}</span>
              <button
                type="button"
                disabled={currentPage >= lastPage}
                onClick={() => setCurrentPage((p) => Math.min(lastPage, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold disabled:opacity-40 dark:border-slate-700"
              >
                التالي
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h2 className="text-base font-black text-slate-900 dark:text-white">طلب سلفة جديدة</h2>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 p-5 text-xs">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الموظف *</label>
                <select
                  required
                  value={form.employee_id}
                  onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">اختر الموظف...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.name} ({emp.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                  الخزينة المراد الصرف منها {form.auto_disburse ? "*" : "(اختياري عند الطلب)"}
                </label>
                <select
                  required={form.auto_disburse}
                  value={form.safe_id}
                  onChange={(e) => setForm({ ...form, safe_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">{form.auto_disburse ? "اختر الخزينة..." : "تُحدد لاحقاً عند الصرف..."}</option>
                  {safes.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {formatSafeLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">المبلغ ({symbol}) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">شهر الخصم *</label>
                  <input
                    required
                    type="month"
                    value={form.deduction_month}
                    onChange={(e) => setForm({ ...form, deduction_month: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات / سبب الطلب</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                <input
                  type="checkbox"
                  checked={form.auto_disburse}
                  onChange={(e) => setForm({ ...form, auto_disburse: e.target.checked })}
                  className="mt-0.5 rounded border-amber-400 text-[#0F4C3A] focus:ring-emerald-500"
                />
                <span>
                  <strong className="block text-amber-800 dark:text-amber-300">صرف فوري من الخزينة الآن</strong>
                  <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                    افتراضياً يُسجَّل الطلب كـ &quot;قيد الانتظار&quot; لحين موافقة المدير قبل خصم النقدية.
                  </span>
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الحفظ..." : form.auto_disburse ? "تسجيل وصرف الآن" : "إرسال الطلب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disburse Modal */}
      {disburseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">صرف سلفة من الخزينة</h3>
            <p className="mt-1 text-xs text-slate-500">
              صرف مبلغ <strong className="text-slate-900 dark:text-white">{format(Number(disburseTarget.amount))}</strong>{" "}
              للموظف <strong>{disburseTarget.employee?.name}</strong> (سند {disburseTarget.advance_number}).
            </p>
            <form onSubmit={handleDisburse} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">اختر الخزينة *</label>
                <select
                  required
                  value={disburseSafeId}
                  onChange={(e) => setDisburseSafeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {safes.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {formatSafeLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDisburseTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الصرف..." : "تأكيد الصرف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal (no native prompt) */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">رفض طلب السلفة</h3>
            <p className="mt-1 text-xs text-slate-500">
              طلب الموظف <strong>{rejectTarget.employee?.name}</strong> بمبلغ {format(Number(rejectTarget.amount))}.
            </p>
            <form onSubmit={handleReject} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">سبب الرفض (اختياري)</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="أدخل سبب رفض الطلب..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-rose-600 px-5 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60">
                  {submitting ? "جاري الرفض..." : "تأكيد الرفض"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
