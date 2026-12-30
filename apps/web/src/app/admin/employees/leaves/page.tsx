"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Trash2,
  AlertCircle,
  X,
  Search,
  Clock,
} from "lucide-react";
import type {
  Employee,
  EmployeeLeave,
  LeaveStats,
  LeaveStatus,
  LeaveType,
} from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { EmptyState } from "@/components/ui/empty-state";
import { extractApiError } from "@/lib/hr-utils";

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: "سنوية",
  sick: "مرضية",
  unpaid: "بدون راتب",
  emergency: "طارئة",
};

const LEAVE_TYPE_STYLES: Record<LeaveType, string> = {
  annual: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  sick: "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300",
  unpaid: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  emergency: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
};

const STATUS_META: Record<LeaveStatus, { label: string; style: string }> = {
  pending: {
    label: "بانتظار الاعتماد",
    style: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  },
  approved: {
    label: "معتمدة",
    style: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  rejected: {
    label: "مرفوضة",
    style: "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  },
};

export default function EmployeeLeavesPage() {
  const [leaves, setLeaves] = useState<EmployeeLeave[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<LeaveStats>({
    pending_count: 0,
    approved_count: 0,
    rejected_count: 0,
    total_days_approved: 0,
    unpaid_days_approved: 0,
  });

  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState<{
    employee_id: string;
    leave_type: LeaveType;
    start_date: string;
    end_date: string;
    notes: string;
  }>({
    employee_id: "",
    leave_type: "annual",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<EmployeeLeave | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [processingId, setProcessingId] = useState<number | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<EmployeeLeave | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const params = new URLSearchParams();
      params.set("per_page", "50");
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("leave_type", typeFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const res = await fetch(`${API_BASE}/employee-leaves?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل طلبات الإجازات"));
        return;
      }
      const rows = Array.isArray(json.data?.data)
        ? json.data.data
        : Array.isArray(json.data)
          ? json.data
          : [];
      setLeaves(rows);
      if (json.stats) setStats(json.stats);
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل الإجازات");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, searchQuery]);

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/employees?all=true`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setEmployees(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      // Optional dropdown load
    }
  }, []);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      const res = await fetch(`${API_BASE}/employee-leaves`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          employee_id: Number(form.employee_id),
          leave_type: form.leave_type,
          start_date: form.start_date,
          end_date: form.end_date,
          notes: form.notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(extractApiError(json, "تعذر تسجيل طلب الإجازة"));
        return;
      }
      showToast("success", json.message || "تم تسجيل طلب الإجازة بنجاح");
      setShowCreateModal(false);
      fetchLeaves();
    } catch {
      setFormError("تعذر الاتصال بالخادم أثناء الحفظ");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (leave: EmployeeLeave) => {
    setProcessingId(leave.id);
    try {
      const res = await fetch(`${API_BASE}/employee-leaves/${leave.id}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر اعتماد الإجازة"));
        return;
      }
      showToast("success", json.message || "تم اعتماد الإجازة");
      fetchLeaves();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setProcessingId(null);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    setProcessingId(rejectTarget.id);
    try {
      const res = await fetch(`${API_BASE}/employee-leaves/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ notes: rejectNotes.trim() || null }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر رفض الإجازة"));
        return;
      }
      showToast("success", json.message || "تم رفض طلب الإجازة");
      setRejectTarget(null);
      setRejectNotes("");
      fetchLeaves();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setProcessingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setProcessingId(deleteTarget.id);
    try {
      const res = await fetch(`${API_BASE}/employee-leaves/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حذف طلب الإجازة"));
        return;
      }
      showToast("success", "تم حذف طلب الإجازة بنجاح");
      setDeleteTarget(null);
      fetchLeaves();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setProcessingId(null);
    }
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
              <CalendarDays className="h-5 w-5" />
            </span>
            إدارة الإجازات والغياب المعذور
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            تنعكس الإجازات المعتمدة تلقائياً في الحضور كـ (معذور)، وتُخصم الإجازة بدون راتب تلقائياً من مسير الرواتب (الراتب ÷ 30).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchLeaves}
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            title="تحديث"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError("");
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            طلب إجازة جديد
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

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "بانتظار الاعتماد", value: stats.pending_count, icon: Clock, color: "text-amber-600 dark:text-amber-400" },
          { label: "إجازات معتمدة", value: stats.approved_count, icon: CheckCircle2, color: "text-emerald-600 dark:text-emerald-400" },
          { label: "إجمالي الأيام المعتمدة", value: stats.total_days_approved, icon: CalendarDays, color: "text-[#0F4C3A] dark:text-emerald-400" },
          { label: "أيام بدون راتب معتمدة", value: stats.unpaid_days_approved, icon: AlertCircle, color: "text-rose-600 dark:text-rose-400" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>{card.label}</span>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums dark:text-white">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters & Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 border-b border-slate-100 p-3 md:flex-row md:items-center dark:border-slate-800">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الموظف أو الكود..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">كل الحالات</option>
            <option value="pending">بانتظار الاعتماد</option>
            <option value="approved">معتمدة</option>
            <option value="rejected">مرفوضة</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">كل الأنواع</option>
            <option value="annual">سنوية</option>
            <option value="sick">مرضية</option>
            <option value="unpaid">بدون راتب</option>
            <option value="emergency">طارئة</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">جاري تحميل طلبات الإجازات...</div>
          ) : leaves.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="لا توجد طلبات إجازات مطابقة"
              description="سجّل طلبات الإجازات هنا ليتم اعتمادها وربطها تلقائياً بسجل الحضور ومسير الرواتب."
              compact
            />
          ) : (
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 text-start font-bold">الموظف</th>
                  <th className="px-4 py-3 text-center font-bold">النوع</th>
                  <th className="px-4 py-3 text-center font-bold">الفترة</th>
                  <th className="px-4 py-3 text-center font-bold">الأيام</th>
                  <th className="px-4 py-3 text-center font-bold">الحالة</th>
                  <th className="px-4 py-3 text-start font-bold">ملاحظات</th>
                  <th className="px-4 py-3 text-center font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaves.map((leave) => {
                  const statusMeta = STATUS_META[leave.status] || STATUS_META.pending;
                  return (
                    <tr key={leave.id} className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {leave.employee?.name || `موظف #${leave.employee_id}`}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {leave.employee?.code || ""}{leave.employee?.department ? ` • ${leave.employee.department}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${LEAVE_TYPE_STYLES[leave.leave_type]}`}>
                          {LEAVE_TYPE_LABELS[leave.leave_type]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-[11px]" dir="ltr">
                        {leave.start_date} → {leave.end_date}
                      </td>
                      <td className="px-4 py-3 text-center font-black tabular-nums">
                        {leave.days_count}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.style}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-500">
                        {leave.notes || "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          {leave.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={processingId === leave.id}
                                onClick={() => handleApprove(leave)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C3A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                اعتماد
                              </button>
                              <button
                                type="button"
                                disabled={processingId === leave.id}
                                onClick={() => {
                                  setRejectTarget(leave);
                                  setRejectNotes("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:hover:bg-rose-950/40"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                رفض
                              </button>
                            </>
                          )}
                          {leave.status !== "approved" && (
                            <button
                              type="button"
                              disabled={processingId === leave.id}
                              onClick={() => setDeleteTarget(leave)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                              title="حذف"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                          {leave.status === "approved" && leave.approver?.name && (
                            <span className="text-[10px] text-slate-400">
                              بواسطة {leave.approver.name}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create Leave Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">تسجيل طلب إجازة</h3>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">اختر الموظف...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">نوع الإجازة *</label>
                <select
                  required
                  value={form.leave_type}
                  onChange={(e) => setForm({ ...form, leave_type: e.target.value as LeaveType })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="annual">سنوية (مدفوعة)</option>
                  <option value="sick">مرضية (مدفوعة)</option>
                  <option value="emergency">طارئة (مدفوعة)</option>
                  <option value="unpaid">بدون راتب (تُخصم تلقائياً بالرواتب)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">من تاريخ *</label>
                  <input
                    required
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">إلى تاريخ *</label>
                  <input
                    required
                    type="date"
                    min={form.start_date}
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات / سبب الإجازة</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600"
                >
                  {submitting ? "جاري الحفظ..." : "تسجيل الطلب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">رفض طلب الإجازة</h3>
            <p className="mt-1 text-xs text-slate-500">
              طلب الموظف <strong>{rejectTarget.employee?.name}</strong> لمدة {rejectTarget.days_count} يوم.
            </p>
            <textarea
              rows={2}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="سبب الرفض (اختياري)..."
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={processingId === rejectTarget.id}
                onClick={confirmReject}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                تأكيد الرفض
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">تأكيد حذف الطلب</h3>
            <p className="mt-1 text-xs text-slate-500">
              هل تريد حذف طلب الإجازة للموظف <strong>{deleteTarget.employee?.name}</strong>؟
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={processingId === deleteTarget.id}
                onClick={confirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
