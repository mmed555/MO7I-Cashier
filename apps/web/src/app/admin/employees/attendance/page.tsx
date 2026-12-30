"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Clock,
  Search,
  RefreshCw,
  LogIn,
  LogOut,
  Plus,
  Edit,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
  ChevronRight,
  ChevronLeft,
  Timer,
  UserX,
} from "lucide-react";
import type { AttendanceLog, AttendanceStats, AttendanceStatus, Employee } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  extractApiError,
  formatDateYmd,
  formatTimeAr,
  getLocalDateTimeInput,
  getLocalToday,
  useDebouncedValue,
} from "@/lib/hr-utils";

export default function AttendancePage() {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<AttendanceStats>({
    total_records: 0,
    present_count: 0,
    late_count: 0,
    absent_count: 0,
    half_day_count: 0,
    excused_count: 0,
    total_work_hours: 0,
    total_late_minutes: 0,
    total_overtime_minutes: 0,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [filterMode, setFilterMode] = useState<"day" | "range">("day");
  const [dateFilter, setDateFilter] = useState(getLocalToday());
  const [fromDate, setFromDate] = useState(getLocalToday().slice(0, 8) + "01");
  const [toDate, setToDate] = useState(getLocalToday());
  const [statusFilter, setStatusFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Quick Clock Modal
  const [showClockModal, setShowClockModal] = useState<"in" | "out" | null>(null);
  const [clockEmpId, setClockEmpId] = useState("");
  const [clockTime, setClockTime] = useState(getLocalDateTimeInput());
  const [clockShiftStart, setClockShiftStart] = useState("09:00");
  const [clockNotes, setClockNotes] = useState("");
  const [clockError, setClockError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Manual Entry / Edit Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    employee_id: "",
    date: getLocalToday(),
    clock_in: "",
    clock_out: "",
    status: "present" as AttendanceStatus,
    late_minutes: "0",
    notes: "",
  });
  const [manualError, setManualError] = useState("");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/employees?all=1`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (json?.success && Array.isArray(json.data)) {
        setEmployees(json.data);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("per_page", "25");
      if (filterMode === "day" && dateFilter) {
        params.append("date", dateFilter);
      } else if (filterMode === "range") {
        if (fromDate) params.append("from_date", fromDate);
        if (toDate) params.append("to_date", toDate);
      }
      if (statusFilter) params.append("status", statusFilter);
      if (employeeFilter) params.append("employee_id", employeeFilter);
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());

      const res = await fetch(`${API_BASE}/attendance?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل سجلات الحضور والانصراف"));
        return;
      }

      const paged = json.data;
      setLogs(Array.isArray(paged?.data) ? paged.data : []);
      setCurrentPage(paged?.current_page ?? 1);
      setLastPage(paged?.last_page ?? 1);
      setTotalItems(paged?.total ?? 0);
      if (json.stats) {
        setStats(json.stats);
      }
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل سجلات الحضور");
    } finally {
      setLoading(false);
    }
  }, [currentPage, filterMode, dateFilter, fromDate, toDate, statusFilter, employeeFilter, debouncedSearch]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const openClockModal = (mode: "in" | "out", empId?: number) => {
    setShowClockModal(mode);
    setClockEmpId(empId ? String(empId) : "");
    setClockTime(getLocalDateTimeInput());
    setClockShiftStart("09:00");
    setClockNotes("");
    setClockError("");
  };

  const handleClockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showClockModal) return;
    setSubmitting(true);
    setClockError("");
    try {
      const endpoint = showClockModal === "in" ? "clock-in" : "clock-out";
      const payload: Record<string, any> = {
        employee_id: Number(clockEmpId),
        date: clockTime ? clockTime.slice(0, 10) : getLocalToday(),
        notes: clockNotes.trim() || null,
      };
      if (showClockModal === "in") {
        payload.clock_in = clockTime || undefined;
        payload.shift_start = clockShiftStart || "09:00";
      } else {
        payload.clock_out = clockTime || undefined;
      }

      const res = await fetch(`${API_BASE}/attendance/${endpoint}`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setClockError(extractApiError(json, "تعذر تسجيل الحركة"));
        return;
      }

      showToast("success", json.message || "تم التسجيل بنجاح");
      setShowClockModal(null);
      fetchLogs();
    } catch {
      setClockError("تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const openManualModal = (log?: AttendanceLog) => {
    if (log) {
      setManualForm({
        employee_id: String(log.employee_id),
        date: formatDateYmd(log.date) === "—" ? getLocalToday() : formatDateYmd(log.date),
        clock_in: log.clock_in ? getLocalDateTimeInput(new Date(log.clock_in)) : "",
        clock_out: log.clock_out ? getLocalDateTimeInput(new Date(log.clock_out)) : "",
        status: log.status,
        late_minutes: String(log.late_minutes ?? 0),
        notes: log.notes || "",
      });
    } else {
      setManualForm({
        employee_id: "",
        date: filterMode === "day" && dateFilter ? dateFilter : getLocalToday(),
        clock_in: "",
        clock_out: "",
        status: "present",
        late_minutes: "0",
        notes: "",
      });
    }
    setManualError("");
    setShowManualModal(true);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setManualError("");
    try {
      const payload = {
        employee_id: Number(manualForm.employee_id),
        date: manualForm.date,
        clock_in: manualForm.clock_in || null,
        clock_out: manualForm.clock_out || null,
        status: manualForm.status,
        late_minutes: Math.max(0, parseInt(manualForm.late_minutes || "0", 10) || 0),
        notes: manualForm.notes.trim() || null,
      };
      const res = await fetch(`${API_BASE}/attendance/manual`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setManualError(extractApiError(json, "تعذر حفظ السجل"));
        return;
      }

      showToast("success", json.message || "تم حفظ سجل الحضور بنجاح");
      setShowManualModal(false);
      fetchLogs();
    } catch {
      setManualError("تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      present: { label: "حاضر", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800" },
      late: { label: "متأخر", cls: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800" },
      half_day: { label: "نصف يوم", cls: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800" },
      absent: { label: "غائب", cls: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800" },
      excused: { label: "إجازة / عذر", cls: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700" },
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

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-black text-slate-900 dark:text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
              <Clock className="h-5 w-5" />
            </span>
            الحضور والانصراف وساعات العمل
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            تسجيل الورديات اليومية مع احتساب تلقائي للتأخير، الساعات الإضافية، والورديات الليلية.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openClockModal("in")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <LogIn className="h-4 w-4" />
            تسجيل حضور
          </button>
          <button
            type="button"
            onClick={() => openClockModal("out")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <LogOut className="h-4 w-4" />
            تسجيل انصراف
          </button>
          <button
            type="button"
            onClick={() => openManualModal()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
            قيد يدوي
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
            <span>الحاضرون</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400">{stats.present_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">نصف يوم: {stats.half_day_count} • عذر: {stats.excused_count}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>متأخرون</span>
            <Timer className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-700 dark:text-amber-400">{stats.late_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">مجموع التأخير: {stats.total_late_minutes} د</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>الغياب</span>
            <UserX className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400">{stats.absent_count}</p>
          <p className="mt-1 text-[11px] text-slate-500">إجمالي السجلات: {stats.total_records}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>ساعات العمل</span>
            <Clock className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900 tabular-nums dark:text-white">
            {stats.total_work_hours} س
          </p>
          <p className="mt-1 text-[11px] text-slate-500">إضافي: {stats.total_overtime_minutes} د</p>
        </div>
      </div>

      {/* Filters (includes real search input!) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="بحث باسم الموظف أو الكود..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setFilterMode("day");
                setCurrentPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                filterMode === "day" ? "bg-[#0F4C3A] text-white dark:bg-emerald-600" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              يوم محدد
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode("range");
                setCurrentPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                filterMode === "range" ? "bg-[#0F4C3A] text-white dark:bg-emerald-600" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              نطاق تاريخ
            </button>
          </div>

          {filterMode === "day" ? (
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          ) : (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <span className="text-slate-400">إلى</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          )}

          <select
            value={employeeFilter}
            onChange={(e) => {
              setEmployeeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">كل الموظفين</option>
            {employees.map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.name}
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
            <option value="present">حاضر</option>
            <option value="late">متأخر</option>
            <option value="half_day">نصف يوم</option>
            <option value="absent">غائب</option>
            <option value="excused">إجازة / عذر</option>
          </select>

          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-4 py-3 text-start font-bold">الموظف</th>
                <th className="px-4 py-3 text-start font-bold">التاريخ</th>
                <th className="px-4 py-3 text-center font-bold">الحضور</th>
                <th className="px-4 py-3 text-center font-bold">الانصراف</th>
                <th className="px-4 py-3 text-center font-bold">ساعات العمل</th>
                <th className="px-4 py-3 text-center font-bold">تأخير / إضافي</th>
                <th className="px-4 py-3 text-center font-bold">الحالة</th>
                <th className="px-4 py-3 text-center font-bold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableSkeleton columns={8} rows={6} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={Calendar}
                      title="لا توجد سجلات حضور لهذا التحديد"
                      description="سجّل حضور موظف الآن أو غيّر نطاق التاريخ للاطلاع على سجلات سابقة."
                      actionLabel="تسجيل حضور"
                      onAction={() => openClockModal("in")}
                    />
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{log.employee?.name || "—"}</div>
                      <div className="font-mono text-[11px] text-slate-400">{log.employee?.code || ""}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">
                      {formatDateYmd(log.date)}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-emerald-700 dark:text-emerald-400">
                      {formatTimeAr(log.clock_in)}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-slate-700 dark:text-slate-300">
                      {formatTimeAr(log.clock_out)}
                    </td>
                    <td className="px-4 py-3 text-center font-bold tabular-nums text-slate-900 dark:text-white">
                      {Number(log.work_hours || 0).toFixed(2)} س
                    </td>
                    <td className="px-4 py-3 text-center text-[11px]">
                      <span className="text-amber-600 dark:text-amber-400">{log.late_minutes || 0} د</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-emerald-600 dark:text-emerald-400">+{log.overtime_minutes || 0} د</span>
                    </td>
                    <td className="px-4 py-3 text-center">{statusBadge(log.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        {!log.clock_out && log.clock_in && (
                          <button
                            type="button"
                            onClick={() => openClockModal("out", log.employee_id)}
                            className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-[#0F4C3A] hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                            title="تسجيل انصراف سريع"
                          >
                            انصراف
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openManualModal(log)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          title="تعديل السجل"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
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

      {/* Clock In/Out Modal */}
      {showClockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {showClockModal === "in" ? "تسجيل حضور موظف" : "تسجيل انصراف موظف"}
              </h2>
              <button type="button" onClick={() => setShowClockModal(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleClockSubmit} className="space-y-3 p-5 text-xs">
              {clockError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {clockError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الموظف *</label>
                <select
                  required
                  value={clockEmpId}
                  onChange={(e) => setClockEmpId(e.target.value)}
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
                  الوقت والتاريخ *
                </label>
                <input
                  required
                  type="datetime-local"
                  value={clockTime}
                  onChange={(e) => setClockTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              {showClockModal === "in" && (
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    بداية الوردية (لحساب التأخير)
                  </label>
                  <input
                    type="time"
                    value={clockShiftStart}
                    onChange={(e) => setClockShiftStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات</label>
                <input
                  value={clockNotes}
                  onChange={(e) => setClockNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowClockModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الحفظ..." : "تأكيد التسجيل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Entry / Edit Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                تعديل / قيد حضور يدوي
              </h2>
              <button type="button" onClick={() => setShowManualModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleManualSubmit} className="space-y-3 p-5 text-xs">
              {manualError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {manualError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الموظف *</label>
                  <select
                    required
                    value={manualForm.employee_id}
                    onChange={(e) => setManualForm({ ...manualForm, employee_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">اختر الموظف...</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">التاريخ *</label>
                  <input
                    required
                    type="date"
                    value={manualForm.date}
                    onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">وقت الحضور</label>
                  <input
                    type="datetime-local"
                    value={manualForm.clock_in}
                    onChange={(e) => setManualForm({ ...manualForm, clock_in: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">وقت الانصراف</label>
                  <input
                    type="datetime-local"
                    value={manualForm.clock_out}
                    onChange={(e) => setManualForm({ ...manualForm, clock_out: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الحالة *</label>
                  <select
                    required
                    value={manualForm.status}
                    onChange={(e) => setManualForm({ ...manualForm, status: e.target.value as AttendanceStatus })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="present">حاضر</option>
                    <option value="late">متأخر</option>
                    <option value="half_day">نصف يوم</option>
                    <option value="absent">غائب</option>
                    <option value="excused">إجازة / عذر</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">دقائق التأخير</label>
                  <input
                    type="number"
                    min="0"
                    value={manualForm.late_minutes}
                    onChange={(e) => setManualForm({ ...manualForm, late_minutes: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                يتم احتساب ساعات العمل والساعات الإضافية تلقائياً عند إدخال وقتي الحضور والانصراف.
              </p>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات</label>
                <input
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowManualModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submitting ? "جاري الحفظ..." : "حفظ السجل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
