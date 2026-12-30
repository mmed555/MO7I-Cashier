"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ReceiptText,
  Search,
  RefreshCw,
  CheckCircle2,
  Banknote,
  Edit,
  Trash2,
  Printer,
  AlertCircle,
  X,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  CheckCheck,
  Coins,
  Wallet,
  Clock,
} from "lucide-react";
import type { PayrollRecord, PayrollStats } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ARABIC_MONTHS,
  extractApiError,
  formatSafeLabel,
  getYearOptions,
  useDebouncedValue,
} from "@/lib/hr-utils";

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  name_en?: string;
  code?: string;
  current_balance?: number;
}

export default function PayrollPage() {
  const { symbol, storeName, format } = useStoreCurrency();
  const now = new Date();
  const yearOptions = getYearOptions(now.getFullYear());

  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [stats, setStats] = useState<PayrollStats>({
    total_net_payroll: 0,
    total_advances_deducted: 0,
    total_deductions: 0,
    total_allowances: 0,
    paid_count: 0,
    approved_count: 0,
    draft_count: 0,
    pending_count: 0,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [generating, setGenerating] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState<PayrollRecord | null>(null);
  const [editForm, setEditForm] = useState({
    allowances: "0",
    deductions: "0",
    overtime_amount: "0",
    late_penalties: "0",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  // Pay modal
  const [payTarget, setPayTarget] = useState<PayrollRecord | null>(null);
  const [paySafeId, setPaySafeId] = useState("");
  const [payNotes, setPayNotes] = useState("");

  // Bulk pay modal
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBulkPayModal, setShowBulkPayModal] = useState(false);
  const [bulkPaySafeId, setBulkPaySafeId] = useState("");
  const [bulkPayNotes, setBulkPayNotes] = useState("");
  const [bulkPaying, setBulkPaying] = useState(false);

  // Delete draft modal
  const [deleteTarget, setDeleteTarget] = useState<PayrollRecord | null>(null);

  // Printable payslip modal
  const [payslipTarget, setPayslipTarget] = useState<PayrollRecord | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchSafes = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/safes`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      const list = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.data?.data)
          ? json.data.data
          : [];
      setSafes(list);
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchPayroll = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("per_page", "25");
      params.append("month", String(month));
      params.append("year", String(year));
      if (statusFilter) params.append("payment_status", statusFilter);
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());

      const res = await fetch(`${API_BASE}/payroll?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل مسير الرواتب"));
        return;
      }

      const paged = json.data;
      setRecords(Array.isArray(paged?.data) ? paged.data : []);
      setCurrentPage(paged?.current_page ?? 1);
      setLastPage(paged?.last_page ?? 1);
      setTotalItems(paged?.total ?? 0);
      if (json.stats) {
        setStats(json.stats);
      }
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل مسير الرواتب");
    } finally {
      setLoading(false);
    }
  }, [currentPage, month, year, statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchSafes();
  }, [fetchSafes]);

  useEffect(() => {
    fetchPayroll();
  }, [fetchPayroll]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch(`${API_BASE}/payroll/generate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ month, year }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر توليد مسير الرواتب"));
        return;
      }
      showToast("success", json.message || "تم توليد مسير الرواتب بنجاح");
      fetchPayroll();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setGenerating(false);
    }
  };

  const handleBulkApprove = async () => {
    setBulkApproving(true);
    try {
      const res = await fetch(`${API_BASE}/payroll/approve-bulk`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ month, year }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر اعتماد المسودات"));
        return;
      }
      showToast("success", json.message || "تم اعتماد المسودات بنجاح");
      fetchPayroll();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApproveOne = async (rec: PayrollRecord) => {
    try {
      const res = await fetch(`${API_BASE}/payroll/${rec.id}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر اعتماد الراتب"));
        return;
      }
      showToast("success", json.message || "تم اعتماد مسير الراتب");
      fetchPayroll();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    }
  };

  const openEditModal = (rec: PayrollRecord) => {
    setEditTarget(rec);
    setEditForm({
      allowances: String(rec.allowances ?? 0),
      deductions: String(rec.deductions ?? 0),
      overtime_amount: String(rec.overtime_amount ?? 0),
      late_penalties: String(rec.late_penalties ?? 0),
      notes: rec.notes || "",
    });
    setModalError("");
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    setModalError("");
    try {
      const res = await fetch(`${API_BASE}/payroll/${editTarget.id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          allowances: parseFloat(editForm.allowances) || 0,
          deductions: parseFloat(editForm.deductions) || 0,
          overtime_amount: parseFloat(editForm.overtime_amount) || 0,
          late_penalties: parseFloat(editForm.late_penalties) || 0,
          notes: editForm.notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setModalError(extractApiError(json, "تعذر تعديل بنود المسير"));
        return;
      }
      showToast("success", json.message || "تم تحديث المسير بنجاح");
      setEditTarget(null);
      fetchPayroll();
    } catch {
      setModalError("تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    setModalError("");
    try {
      const res = await fetch(`${API_BASE}/payroll/${payTarget.id}/pay`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          safe_id: Number(paySafeId),
          notes: payNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setModalError(extractApiError(json, "تعذر صرف الراتب"));
        return;
      }
      showToast("success", json.message || "تم صرف الراتب بنجاح");
      setPayTarget(null);
      fetchPayroll();
    } catch {
      setModalError("تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const approvedOnPage = records.filter((r) => r.payment_status === "approved");
  const allApprovedSelected =
    approvedOnPage.length > 0 && approvedOnPage.every((r) => selectedIds.includes(r.id));
  const selectedTotalNet = records
    .filter((r) => selectedIds.includes(r.id))
    .reduce((acc, r) => acc + Number(r.net_salary || 0), 0);

  const toggleSelectAllApproved = () => {
    if (allApprovedSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(approvedOnPage.map((r) => r.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setBulkPaying(true);
    setModalError("");
    try {
      const res = await fetch(`${API_BASE}/payroll/pay-bulk`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          payroll_ids: selectedIds,
          safe_id: Number(bulkPaySafeId),
          notes: bulkPayNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setModalError(extractApiError(json, "تعذر الصرف الجماعي"));
        return;
      }
      showToast("success", json.message || "تم الصرف الجماعي بنجاح");
      setShowBulkPayModal(false);
      setSelectedIds([]);
      setBulkPayNotes("");
      fetchPayroll();
    } catch {
      setModalError("تعذر الاتصال بالخادم");
    } finally {
      setBulkPaying(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/payroll/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حذف المسودة"));
        return;
      }
      showToast("success", json.message || "تم حذف المسودة");
      setDeleteTarget(null);
      fetchPayroll();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === "paid") {
      return (
        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800">
          مصروف
        </span>
      );
    }
    if (status === "approved") {
      return (
        <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800">
          معتمد
        </span>
      );
    }
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
        مسودة
      </span>
    );
  };

  const monthLabel = ARABIC_MONTHS.find((m) => m.value === month)?.label || String(month);

  return (
    <div dir="rtl" className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6 dark:bg-slate-950">
      {toast && (
        <div
          className={`fixed bottom-5 start-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold shadow-lg print:hidden ${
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

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between print:hidden">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-black text-slate-900 dark:text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
              <ReceiptText className="h-5 w-5" />
            </span>
            مسير الرواتب الشهري
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            احتساب تلقائي من الحضور والانصراف والسلف مع ترحيل قيد مزدوج متوازن لحساب الرواتب (5202).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stats.draft_count > 0 && (
            <button
              type="button"
              disabled={bulkApproving}
              onClick={handleBulkApprove}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
            >
              <CheckCheck className="h-4 w-4" />
              {bulkApproving ? "جاري الاعتماد..." : `اعتماد المسودات (${stats.draft_count})`}
            </button>
          )}
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setModalError("");
                setBulkPaySafeId(String(safes[0]?.id || ""));
                setShowBulkPayModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 dark:bg-emerald-500"
            >
              <Wallet className="h-4 w-4" />
              صرف المحدد ({selectedIds.length}) — {format(selectedTotalNet)}
            </button>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <Sparkles className="h-4 w-4" />
            {generating ? "جاري الاحتساب..." : `توليد مسير ${monthLabel} ${year}`}
          </button>
        </div>
      </div>

      <div className="print:hidden">
        <HrSubNav />
      </div>

      {pageError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 print:hidden dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Server-side KPIs (all filtered records, NOT just current page!) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>صافي المسير ({monthLabel})</span>
            <Coins className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-black tabular-nums text-slate-900 dark:text-white">
            {format(stats.total_net_payroll)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">بدلات: {format(stats.total_allowances)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>سلف مخصومة</span>
            <Wallet className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-xl font-black tabular-nums text-amber-700 dark:text-amber-400">
            {format(stats.total_advances_deducted)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">خصومات أخرى: {format(stats.total_deductions)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>تم الصرف</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400">{stats.paid_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">موظف استلم راتبه</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>بانتظار الصرف</span>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-sky-700 dark:text-sky-400">{stats.pending_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            مسودة: {stats.draft_count} • معتمد: {stats.approved_count}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm md:flex-row md:items-center print:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="بحث باسم الموظف أو الكود أو رقم المسير..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <select
          value={month}
          onChange={(e) => {
            setMonth(Number(e.target.value));
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          {ARABIC_MONTHS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={year}
          onChange={(e) => {
            setYear(Number(e.target.value));
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">كل الحالات</option>
          <option value="draft">مسودة</option>
          <option value="approved">معتمد</option>
          <option value="paid">مصروف</option>
        </select>
        <button
          type="button"
          onClick={fetchPayroll}
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          title="تحديث"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm print:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="w-9 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    aria-label="تحديد جميع المسيرات المعتمدة"
                    checked={allApprovedSelected}
                    disabled={approvedOnPage.length === 0}
                    onChange={toggleSelectAllApproved}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F4C3A]"
                  />
                </th>
                <th className="px-4 py-3 text-start font-bold">الموظف / المسير</th>
                <th className="px-4 py-3 text-start font-bold">الأساسي</th>
                <th className="px-4 py-3 text-start font-bold">بدلات</th>
                <th className="px-4 py-3 text-start font-bold">إضافي</th>
                <th className="px-4 py-3 text-start font-bold">خصومات</th>
                <th className="px-4 py-3 text-start font-bold">تأخير</th>
                <th className="px-4 py-3 text-start font-bold">سلف</th>
                <th className="px-4 py-3 text-start font-bold">الصافي</th>
                <th className="px-4 py-3 text-center font-bold">الحالة</th>
                <th className="px-4 py-3 text-center font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableSkeleton columns={11} rows={6} />
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={11}>
                    <EmptyState
                      icon={ReceiptText}
                      title={`لا يوجد مسير رواتب لشهر ${monthLabel} ${year}`}
                      description="اضغط على زر التوليد لاحتساب رواتب جميع الموظفين النشطين مع التأخير والإضافي والسلف تلقائياً."
                      actionLabel={`توليد مسير ${monthLabel} ${year}`}
                      onAction={handleGenerate}
                    />
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/50">
                    <td className="px-3 py-3 text-center">
                      {rec.payment_status === "approved" ? (
                        <input
                          type="checkbox"
                          aria-label={`تحديد مسير ${rec.employee?.name || rec.payroll_number}`}
                          checked={selectedIds.includes(rec.id)}
                          onChange={() => toggleSelectOne(rec.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F4C3A]"
                        />
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{rec.employee?.name || "—"}</div>
                      <div className="font-mono text-[10px] text-slate-400">{rec.payroll_number}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{format(Number(rec.base_salary))}</td>
                    <td className="px-4 py-3 tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{format(Number(rec.allowances))}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{format(Number(rec.overtime_amount))}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">
                      <div>-{format(Number(rec.deductions))}</div>
                      {Number(rec.unpaid_leave_deduction ?? 0) > 0 && (
                        <div className="mt-0.5 text-[10px] font-bold text-rose-500">
                          إجازة بدون راتب ({rec.unpaid_leave_days ?? 0} يوم): -{format(Number(rec.unpaid_leave_deduction))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">
                      -{format(Number(rec.late_penalties))}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-amber-700 dark:text-amber-400">
                      -{format(Number(rec.advances_deducted))}
                    </td>
                    <td className="px-4 py-3 font-black tabular-nums text-slate-900 dark:text-white">
                      {format(Number(rec.net_salary))}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {statusBadge(rec.payment_status)}
                      {rec.safe && (
                        <div className="mt-0.5 text-[10px] text-slate-400">{formatSafeLabel(rec.safe)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        {rec.payment_status !== "paid" && (
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                            title="تعديل البدلات والخصومات"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {rec.payment_status === "draft" && (
                          <button
                            type="button"
                            onClick={() => handleApproveOne(rec)}
                            className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/40 dark:text-sky-300"
                          >
                            اعتماد
                          </button>
                        )}
                        {rec.payment_status !== "paid" && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(rec);
                              setPaySafeId(String(safes[0]?.id || ""));
                              setPayNotes("");
                              setModalError("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C3A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#0A3A2C] dark:bg-emerald-600"
                          >
                            <Banknote className="h-3 w-3" />
                            صرف
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPayslipTarget(rec)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-[#0F4C3A] dark:text-slate-400"
                          title="قسيمة الراتب"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {rec.payment_status === "draft" && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="حذف المسودة"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
            <span>إجمالي السجلات: <strong className="text-slate-800 dark:text-white">{totalItems}</strong></span>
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

      {/* Edit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              تعديل بنود مسير: {editTarget.employee?.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              الراتب الأساسي: <strong>{format(Number(editTarget.base_salary))}</strong> — يُعاد احتساب السلف والصافي تلقائياً.
            </p>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3 text-xs">
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {modalError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">البدلات ({symbol})</label>
                  <input type="number" min="0" step="0.01" value={editForm.allowances} onChange={(e) => setEditForm({ ...editForm, allowances: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الإضافي ({symbol})</label>
                  <input type="number" min="0" step="0.01" value={editForm.overtime_amount} onChange={(e) => setEditForm({ ...editForm, overtime_amount: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">خصومات أخرى ({symbol})</label>
                  <input type="number" min="0" step="0.01" value={editForm.deductions} onChange={(e) => setEditForm({ ...editForm, deductions: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">جزاءات تأخير ({symbol})</label>
                  <input type="number" min="0" step="0.01" value={editForm.late_penalties} onChange={(e) => setEditForm({ ...editForm, late_penalties: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات</label>
                <textarea rows={2} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إلغاء</button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الحفظ..." : "حفظ وإعادة الحساب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">صرف راتب الموظف</h3>
            <p className="mt-1 text-xs text-slate-500">
              الموظف: <strong>{payTarget.employee?.name}</strong> — صافي المبلغ المستحق:{" "}
              <strong className="text-emerald-700 dark:text-emerald-400">{format(Number(payTarget.net_salary))}</strong>
            </p>
            <form onSubmit={handlePaySubmit} className="mt-4 space-y-3 text-xs">
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الخزينة *</label>
                <select
                  required
                  value={paySafeId}
                  onChange={(e) => setPaySafeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">اختر الخزينة...</option>
                  {safes.map((s) => (
                    <option key={s.id} value={String(s.id)}>{formatSafeLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات الصرف</label>
                <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إلغاء</button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الصرف..." : "تأكيد الصرف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Pay Modal */}
      {showBulkPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">صرف جماعي لمسيرات الرواتب</h3>
            <p className="mt-1 text-xs text-slate-500">
              عدد المسيرات المحددة: <strong>{selectedIds.length}</strong> — إجمالي الصافي المطلوب:{" "}
              <strong className="text-emerald-700 dark:text-emerald-400">{format(selectedTotalNet)}</strong>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              سيتم إنشاء قيد يومية واحد متوازن لحساب الرواتب (5202) وتسوية السلف تلقائياً داخل عملية واحدة آمنة.
            </p>
            <form onSubmit={handleBulkPaySubmit} className="mt-4 space-y-3 text-xs">
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">اختر الخزينة *</label>
                <select
                  required
                  value={bulkPaySafeId}
                  onChange={(e) => setBulkPaySafeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">اختر الخزينة...</option>
                  {safes.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {formatSafeLabel(s)}
                      {typeof s.current_balance !== "undefined" ? ` (الرصيد: ${format(Number(s.current_balance))})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات الدفعة (اختياري)</label>
                <input
                  value={bulkPayNotes}
                  onChange={(e) => setBulkPayNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPayModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={bulkPaying}
                  className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600"
                >
                  {bulkPaying ? "جاري الصرف الجماعي..." : "تأكيد الصرف الجماعي"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Draft Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">حذف مسودة مسير الراتب</h3>
            <p className="mt-1 text-xs text-slate-500">
              هل تريد حذف مسودة المسير <strong>{deleteTarget.payroll_number}</strong> للموظف{" "}
              <strong>{deleteTarget.employee?.name}</strong>؟
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إلغاء</button>
              <button type="button" disabled={submitting} onClick={handleDeleteConfirm} className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60">
                {submitting ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payslip Print Modal */}
      {payslipTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl print:border-0 print:shadow-none dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-black text-[#0F4C3A] dark:text-emerald-400">{storeName || "مقترن"}</h3>
                <p className="text-xs font-bold text-slate-500">قسيمة راتب — {monthLabel} {payslipTarget.year}</p>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">{payslipTarget.payroll_number}</span>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">الموظف</span><strong>{payslipTarget.employee?.name}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">الكود الوظيفي</span><strong className="font-mono">{payslipTarget.employee?.code}</strong></div>
              <hr className="my-2 border-slate-200 dark:border-slate-800" />
              <div className="flex justify-between"><span>الراتب الأساسي</span><span className="tabular-nums">{format(Number(payslipTarget.base_salary))}</span></div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>البدلات</span><span className="tabular-nums">+{format(Number(payslipTarget.allowances))}</span></div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>العمل الإضافي</span><span className="tabular-nums">+{format(Number(payslipTarget.overtime_amount))}</span></div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400"><span>خصومات أخرى</span><span className="tabular-nums">-{format(Number(payslipTarget.deductions))}</span></div>
              {Number(payslipTarget.unpaid_leave_deduction ?? 0) > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>خصم إجازة بدون راتب ({payslipTarget.unpaid_leave_days ?? 0} يوم)</span>
                  <span className="tabular-nums">-{format(Number(payslipTarget.unpaid_leave_deduction))}</span>
                </div>
              )}
              <div className="flex justify-between text-rose-600 dark:text-rose-400"><span>جزاءات التأخير</span><span className="tabular-nums">-{format(Number(payslipTarget.late_penalties))}</span></div>
              <div className="flex justify-between text-amber-700 dark:text-amber-400"><span>السلف المخصومة</span><span className="tabular-nums">-{format(Number(payslipTarget.advances_deducted))}</span></div>
              <hr className="my-2 border-slate-300 dark:border-slate-700" />
              <div className="flex justify-between text-base font-black text-slate-900 dark:text-white">
                <span>صافي المستحق</span>
                <span className="tabular-nums">{format(Number(payslipTarget.net_salary))}</span>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2 text-xs print:hidden">
              <button type="button" onClick={() => setPayslipTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إغلاق</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 font-bold text-white dark:bg-emerald-600">
                <Printer className="h-4 w-4" />
                طباعة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
