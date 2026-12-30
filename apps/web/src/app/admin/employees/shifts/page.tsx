"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Plus,
  RefreshCw,
  Edit,
  Trash2,
  Moon,
  Sun,
  Users,
  CheckCircle2,
  AlertCircle,
  X,
  Clock,
} from "lucide-react";
import type { WorkShift, WorkShiftStats } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { EmptyState } from "@/components/ui/empty-state";
import { extractApiError } from "@/lib/hr-utils";

interface ShiftFormState {
  name_ar: string;
  name_en: string;
  start_time: string;
  end_time: string;
  grace_minutes: string;
  overtime_after_hours: string;
  is_overnight: boolean;
  is_active: boolean;
}

const DEFAULT_FORM: ShiftFormState = {
  name_ar: "",
  name_en: "",
  start_time: "09:00",
  end_time: "17:00",
  grace_minutes: "15",
  overtime_after_hours: "8",
  is_overnight: false,
  is_active: true,
};

export default function WorkShiftsPage() {
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [stats, setStats] = useState<WorkShiftStats>({
    total_count: 0,
    active_count: 0,
    overnight_count: 0,
    assigned_employees_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingShift, setEditingShift] = useState<WorkShift | null>(null);
  const [form, setForm] = useState<ShiftFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<WorkShift | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchShifts = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const res = await fetch(`${API_BASE}/work-shifts`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل قوالب الورديات"));
        return;
      }
      setShifts(Array.isArray(json.data) ? json.data : []);
      if (json.stats) setStats(json.stats);
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل قوالب الورديات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const openCreateModal = () => {
    setEditingShift(null);
    setForm(DEFAULT_FORM);
    setFormError("");
    setShowModal(true);
  };

  const openEditModal = (shift: WorkShift) => {
    setEditingShift(shift);
    setForm({
      name_ar: shift.name_ar,
      name_en: shift.name_en || "",
      start_time: shift.start_time,
      end_time: shift.end_time,
      grace_minutes: String(shift.grace_minutes),
      overtime_after_hours: String(shift.overtime_after_hours),
      is_overnight: Boolean(shift.is_overnight),
      is_active: Boolean(shift.is_active),
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      const url = editingShift
        ? `${API_BASE}/work-shifts/${editingShift.id}`
        : `${API_BASE}/work-shifts`;
      const method = editingShift ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name_ar: form.name_ar.trim(),
          name_en: form.name_en.trim() || null,
          start_time: form.start_time,
          end_time: form.end_time,
          grace_minutes: Number(form.grace_minutes || 0),
          overtime_after_hours: Number(form.overtime_after_hours || 8),
          is_overnight: form.is_overnight,
          is_active: form.is_active,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(extractApiError(json, "تعذر حفظ قالب الوردية"));
        return;
      }
      showToast("success", editingShift ? "تم تحديث قالب الوردية بنجاح" : "تم إنشاء قالب الوردية بنجاح");
      setShowModal(false);
      fetchShifts();
    } catch {
      setFormError("تعذر الاتصال بالخادم أثناء الحفظ");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/work-shifts/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حذف قالب الوردية"));
        setDeleteTarget(null);
        return;
      }
      showToast("success", json.message || "تم حذف قالب الوردية");
      setDeleteTarget(null);
      fetchShifts();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الحذف");
    } finally {
      setDeleting(false);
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
              <CalendarClock className="h-5 w-5" />
            </span>
            قوالب الورديات وساعات العمل
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            تحديد أوقات البداية والنهاية، فترة السماح بالتأخير، وحد احتساب الوقت الإضافي تلقائياً في الحضور والرواتب.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchShifts}
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            title="تحديث"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            إضافة قالب وردية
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
          { label: "إجمالي القوالب", value: stats.total_count, icon: CalendarClock, color: "text-[#0F4C3A] dark:text-emerald-400" },
          { label: "القوالب النشطة", value: stats.active_count, icon: CheckCircle2, color: "text-emerald-600 dark:text-emerald-400" },
          { label: "الورديات الليلية", value: stats.overnight_count, icon: Moon, color: "text-indigo-600 dark:text-indigo-400" },
          { label: "الموظفون المرتبطون", value: stats.assigned_employees_count, icon: Users, color: "text-amber-600 dark:text-amber-400" },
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

      {/* Shifts Grid / Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">جاري تحميل قوالب الورديات...</div>
        ) : shifts.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="لا توجد قوالب ورديات بعد"
            description="أنشئ قوالب الورديات (مثل: صباحية، مسائية، ليلية) واربطها بالموظفين ليُحتسب التأخير والعمل الإضافي تلقائياً."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                إضافة أول وردية
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 text-start font-bold">اسم الوردية</th>
                  <th className="px-4 py-3 text-center font-bold">الفترة</th>
                  <th className="px-4 py-3 text-center font-bold">فترة السماح</th>
                  <th className="px-4 py-3 text-center font-bold">الإضافي بعد</th>
                  <th className="px-4 py-3 text-center font-bold">الموظفون</th>
                  <th className="px-4 py-3 text-center font-bold">الحالة</th>
                  <th className="px-4 py-3 text-center font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shifts.map((shift) => (
                  <tr key={shift.id} className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        {shift.is_overnight ? (
                          <Moon className="h-4 w-4 text-indigo-500" />
                        ) : (
                          <Sun className="h-4 w-4 text-amber-500" />
                        )}
                        <span>{shift.name_ar}</span>
                      </div>
                      {shift.name_en && (
                        <div className="mt-0.5 text-[11px] text-slate-400">{shift.name_en}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-200" dir="ltr">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                        <Clock className="h-3 w-3 text-[#0F4C3A] dark:text-emerald-400" />
                        {shift.start_time} → {shift.end_time}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold tabular-nums">
                      {shift.grace_minutes} دقيقة
                    </td>
                    <td className="px-4 py-3 text-center font-bold tabular-nums">
                      {Number(shift.overtime_after_hours)} ساعة
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Users className="h-3 w-3" />
                        {shift.employees_count ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          shift.is_active
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {shift.is_active ? "نشط" : "معطّل"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(shift)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                          title="تعديل"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(shift)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          title="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {editingShift ? "تعديل قالب الوردية" : "إضافة قالب وردية جديد"}
            </h3>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">اسم الوردية (بالعربية) *</label>
                <input
                  required
                  value={form.name_ar}
                  onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
                  placeholder="مثال: الوردية الصباحية"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الاسم بالإنجليزية (اختياري)</label>
                <input
                  dir="ltr"
                  value={form.name_en}
                  onChange={(e) => setForm({ ...form, name_en: e.target.value })}
                  placeholder="Morning Shift"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-start dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">وقت البداية *</label>
                  <input
                    required
                    type="time"
                    value={form.start_time}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setForm({
                        ...form,
                        start_time: nextStart,
                        is_overnight: form.end_time <= nextStart,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">وقت النهاية *</label>
                  <input
                    required
                    type="time"
                    value={form.end_time}
                    onChange={(e) => {
                      const nextEnd = e.target.value;
                      setForm({
                        ...form,
                        end_time: nextEnd,
                        is_overnight: nextEnd <= form.start_time,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">السماح بالتأخير (دقيقة)</label>
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={form.grace_minutes}
                    onChange={(e) => setForm({ ...form, grace_minutes: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الإضافي بعد (ساعة)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="24"
                    value={form.overtime_after_hours}
                    onChange={(e) => setForm({ ...form, overtime_after_hours: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.is_overnight}
                    onChange={(e) => setForm({ ...form, is_overnight: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F4C3A]"
                  />
                  وردية ليلية (تمتد لليوم التالي)
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F4C3A]"
                  />
                  نشط
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600"
                >
                  {submitting ? "جاري الحفظ..." : editingShift ? "حفظ التعديلات" : "إنشاء الوردية"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">تأكيد حذف قالب الوردية</h3>
            <p className="mt-1 text-xs text-slate-500">
              هل تريد حذف قالب <strong>{deleteTarget.name_ar}</strong>؟
              {(deleteTarget.employees_count ?? 0) > 0 &&
                ` سيتم فك ارتباطه تلقائياً عن (${deleteTarget.employees_count}) موظف دون حذف بياناتهم.`}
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
                disabled={deleting}
                onClick={confirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
