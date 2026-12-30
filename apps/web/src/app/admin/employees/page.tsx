"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Phone,
  Coins,
  Calendar,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  X,
  Eye,
  Trash2,
  Edit,
  ShieldCheck,
  Building2,
  Lock,
  IdCard,
  UserPlus,
  UserCheck,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import type { Employee, EmployeeStats, WorkShift } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  extractApiError,
  formatDateYmd,
  getLocalToday,
  useDebouncedValue,
} from "@/lib/hr-utils";

interface RoleOption {
  id: number;
  name_ar: string;
  name_en: string;
  is_system?: boolean;
}

interface UserOption {
  id: number;
  name: string;
  email: string;
  user_type?: string;
  role_id?: number | null;
  is_active?: boolean;
}

const INITIAL_FORM = {
  name: "",
  code: "",
  username: "",
  phone: "",
  address: "",
  national_id: "",
  hire_date: getLocalToday(),
  base_salary: "",
  department: "",
  job_title: "",
  role_id: "",
  work_shift_id: "",
  user_id: "",
  create_user_account: false,
  email: "",
  user_password: "",
  pin_code: "",
  password: "",
  status: "active" as "active" | "suspended" | "vacation",
  notes: "",
};

export default function EmployeesPage() {
  const { currencyCode, symbol, format } = useStoreCurrency();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<EmployeeStats>({
    total_count: 0,
    active_count: 0,
    vacation_count: 0,
    suspended_count: 0,
    total_monthly_salaries: 0,
    without_role_count: 0,
    linked_users_count: 0,
  });
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formData, setFormData] = useState({ ...INITIAL_FORM });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchMeta = useCallback(async () => {
    try {
      const [rolesRes, usersRes, shiftsRes] = await Promise.all([
        fetch(`${API_BASE}/rbac/roles`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/employees/user-options`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/work-shifts?active_only=true`, { headers: getAuthHeaders() }),
      ]);
      const rolesJson = await rolesRes.json().catch(() => null);
      if (rolesJson?.success && Array.isArray(rolesJson.data)) {
        setRoles(rolesJson.data);
      }
      const usersJson = await usersRes.json().catch(() => null);
      if (usersJson?.success && Array.isArray(usersJson.data)) {
        setUserOptions(usersJson.data);
      }
      const shiftsJson = await shiftsRes.json().catch(() => null);
      if (shiftsJson?.success && Array.isArray(shiftsJson.data)) {
        setShifts(shiftsJson.data);
      }
    } catch {
      // Non-blocking metadata load
    }
  }, []);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("per_page", "20");
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      if (statusFilter) params.append("status", statusFilter);
      if (roleFilter) params.append("role_id", roleFilter);

      const res = await fetch(`${API_BASE}/employees?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل قائمة الموظفين"));
        return;
      }

      const paged = json.data;
      setEmployees(Array.isArray(paged?.data) ? paged.data : []);
      setCurrentPage(paged?.current_page ?? 1);
      setLastPage(paged?.last_page ?? 1);
      setTotalItems(paged?.total ?? 0);
      if (json.stats) {
        setStats(json.stats);
      }
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل بيانات الموظفين");
    } finally {
      setLoading(false);
    }
  }, [currentPage, debouncedSearch, statusFilter, roleFilter]);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedId(null);
    setFormData({ ...INITIAL_FORM, hire_date: getLocalToday() });
    setFormError("");
    setShowModal(true);
  };

  const openEditModal = (emp: Employee) => {
    setIsEditing(true);
    setSelectedId(emp.id);
    setFormData({
      name: emp.name || "",
      code: emp.code || "",
      username: emp.username || "",
      phone: emp.phone || "",
      address: emp.address || "",
      national_id: emp.national_id || "",
      hire_date: formatDateYmd(emp.hire_date) === "—" ? getLocalToday() : formatDateYmd(emp.hire_date),
      base_salary: String(emp.base_salary ?? ""),
      department: emp.department || "",
      job_title: emp.job_title || "",
      role_id: emp.role_id ? String(emp.role_id) : "",
      work_shift_id: emp.work_shift_id ? String(emp.work_shift_id) : "",
      user_id: emp.user_id ? String(emp.user_id) : "",
      create_user_account: false,
      email: emp.user?.email || "",
      user_password: "",
      pin_code: "",
      password: "",
      status: emp.status || "active",
      notes: emp.notes || "",
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");

    try {
      const payload: Record<string, any> = {
        name: formData.name.trim(),
        code: formData.code.trim() || null,
        username: formData.username.trim() || null,
        phone: formData.phone.trim() || null,
        address: formData.address.trim() || null,
        national_id: formData.national_id.trim() || null,
        hire_date: formData.hire_date || null,
        base_salary: parseFloat(formData.base_salary) || 0,
        department: formData.department.trim() || null,
        job_title: formData.job_title.trim() || null,
        role_id: formData.role_id ? Number(formData.role_id) : null,
        work_shift_id: formData.work_shift_id ? Number(formData.work_shift_id) : null,
        user_id: formData.create_user_account ? null : formData.user_id ? Number(formData.user_id) : null,
        status: formData.status,
        notes: formData.notes.trim() || null,
      };

      if (formData.pin_code.trim()) payload.pin_code = formData.pin_code.trim();
      if (formData.password.trim()) payload.password = formData.password.trim();

      if (!isEditing && formData.create_user_account) {
        payload.create_user_account = true;
        payload.email = formData.email.trim();
        payload.user_password = formData.user_password;
      }

      const url = isEditing && selectedId ? `${API_BASE}/employees/${selectedId}` : `${API_BASE}/employees`;
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(extractApiError(json, "فشل حفظ بيانات الموظف"));
        return;
      }

      showToast("success", isEditing ? "تم تحديث بيانات الموظف بنجاح" : "تم إضافة الموظف بنجاح");
      setShowModal(false);
      fetchEmployees();
      fetchMeta();
    } catch {
      setFormError("تعذر الاتصال بالخادم أثناء حفظ البيانات");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/employees/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حذف الموظف"));
        return;
      }
      showToast("success", `تم حذف الموظف "${deleteTarget.name}" بنجاح`);
      setDeleteTarget(null);
      fetchEmployees();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === "active") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          نشط
        </span>
      );
    }
    if (status === "vacation") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          إجازة
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        موقوف
      </span>
    );
  };

  const isEgp = String(currencyCode || "").toUpperCase() === "EGP";

  return (
    <div dir="rtl" className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6 dark:bg-slate-950">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 start-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold shadow-lg ${
            toast.type === "success"
              ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
              : "bg-rose-600 text-white"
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
              <Users className="h-5 w-5" />
            </span>
            دليل الموظفين والموارد البشرية
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            إدارة ملفات العاملين، الأدوار والصلاحيات، ربط حسابات الدخول، ورمز PIN للكاشير.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchEmployees()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            إضافة موظف جديد
          </button>
        </div>
      </div>

      <HrSubNav />

      {pageError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Server-side KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الموظفين</span>
            <Users className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{stats.total_count}</p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            إجازة: {stats.vacation_count} • موقوف: {stats.suspended_count}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">على رأس العمل</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400">{stats.active_count}</p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            مرتبطون بحساب دخول: {stats.linked_users_count}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الرواتب الأساسية (نشط)</span>
            <Coins className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-black text-slate-900 tabular-nums dark:text-white">
            {format(stats.total_monthly_salaries)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">إجمالي شهري قبل البدلات والسلف</p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-sm ${
            stats.without_role_count > 0
              ? "border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/30"
              : "border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">بدون دور وظيفي</span>
            {stats.without_role_count > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
          </div>
          <p
            className={`mt-2 text-2xl font-black ${
              stats.without_role_count > 0
                ? "text-amber-700 dark:text-amber-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {stats.without_role_count}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.without_role_count > 0 ? "عيّن دوراً لتطبيق مصفوفة الصلاحيات" : "جميع الموظفين لديهم أدوار"}
          </p>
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
            placeholder="بحث بالاسم، الكود، الهاتف، الهوية أو المسمى الوظيفي..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs text-slate-800 outline-none transition focus:border-[#0F4C3A] focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="vacation">إجازة</option>
          <option value="suspended">موقوف</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="">كل الأدوار</option>
          {roles.map((r) => (
            <option key={r.id} value={String(r.id)}>
              {r.name_ar}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-4 py-3 text-start font-bold">الموظف</th>
                <th className="px-4 py-3 text-start font-bold">الدور والصلاحية</th>
                <th className="px-4 py-3 text-start font-bold">القسم / المسمى</th>
                <th className="px-4 py-3 text-start font-bold">التواصل</th>
                <th className="px-4 py-3 text-start font-bold">الراتب الأساسي</th>
                <th className="px-4 py-3 text-center font-bold">PIN / الحساب</th>
                <th className="px-4 py-3 text-center font-bold">الحالة</th>
                <th className="px-4 py-3 text-center font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableSkeleton columns={8} rows={6} />
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={Users}
                      title="لا يوجد موظفون مطابقون"
                      description="أضف موظفاً جديداً وعيّن له الدور الوظيفي المناسب ورمز PIN لتفعيل نظام الحضور والرواتب والصلاحيات."
                      actionLabel="إضافة موظف جديد"
                      onAction={openCreateModal}
                    />
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr
                    key={emp.id}
                    className="transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/employees/${emp.id}`}
                        className="group flex items-center gap-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F4C3A]/10 text-xs font-black text-[#0F4C3A] dark:bg-emerald-500/15 dark:text-emerald-300">
                          {(emp.name || "?").slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900 group-hover:text-[#0F4C3A] dark:text-white dark:group-hover:text-emerald-400">
                            {emp.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.code}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {emp.role ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C3A]/10 px-2.5 py-1 text-[11px] font-bold text-[#0F4C3A] dark:bg-emerald-500/15 dark:text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          {emp.role.name_ar}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          بدون دور
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <div className="font-semibold">{emp.job_title || "—"}</div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Building2 className="h-3 w-3" />
                        {emp.department || "غير محدد"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {emp.phone ? (
                        <div className="flex items-center gap-1 font-mono" dir="ltr">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {emp.phone}
                        </div>
                      ) : (
                        "—"
                      )}
                      {emp.hire_date && (
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                          <Calendar className="h-3 w-3" />
                          {formatDateYmd(emp.hire_date)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-black text-slate-900 tabular-nums dark:text-white">
                      {format(Number(emp.base_salary || 0))}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            emp.has_pin
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          <KeyRound className="h-3 w-3" />
                          {emp.has_pin ? "PIN مُعد" : "بلا PIN"}
                        </span>
                        {emp.user && (
                          <span
                            className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
                            title={emp.user.email}
                          >
                            <UserCheck className="h-3 w-3" />
                            حساب مربوط
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">{statusBadge(emp.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={`/admin/employees/${emp.id}`}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-emerald-50 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                          title="كشف الحساب والتفاصيل"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          title="تعديل"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          title="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && totalItems > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              إجمالي النتائج: <strong className="text-slate-800 dark:text-slate-200">{totalItems}</strong>
            </span>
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
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {currentPage} / {lastPage}
              </span>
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

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
                <UserPlus className="h-5 w-5 text-[#0F4C3A] dark:text-emerald-400" />
                {isEditing ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الاسم الكامل *</label>
                  <input
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    الكود الوظيفي (اختياري)
                  </label>
                  <input
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    placeholder="يُولّد تلقائياً EMP-0001"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    الدور الوظيفي (RBAC)
                  </label>
                  <select
                    value={formData.role_id}
                    onChange={(e) => setFormData({ ...formData, role_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">— بدون دور محدد —</option>
                    {roles.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.name_ar} ({r.name_en})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    قالب الوردية (اختياري)
                  </label>
                  <select
                    value={formData.work_shift_id}
                    onChange={(e) => setFormData({ ...formData, work_shift_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">— بدون قالب وردية (الإعداد الافتراضي) —</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name_ar} ({s.start_time} ← {s.end_time})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    الراتب الأساسي ({symbol}) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.base_salary}
                    onChange={(e) => setFormData({ ...formData, base_salary: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">المسمى الوظيفي</label>
                  <input
                    value={formData.job_title}
                    onChange={(e) => setFormData({ ...formData, job_title: e.target.value })}
                    placeholder="مثال: كاشير، مشرف وردية"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">القسم</label>
                  <input
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    placeholder="مثال: المبيعات، المستودعات"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">رقم الهاتف</label>
                  <input
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    dir="ltr"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-start outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                    <IdCard className="h-3.5 w-3.5 text-slate-400" />
                    رقم الهوية {isEgp ? "(14 رقم)" : "(6-25 خانة)"}
                  </label>
                  <input
                    value={formData.national_id}
                    onChange={(e) => setFormData({ ...formData, national_id: e.target.value })}
                    dir="ltr"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-start outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">تاريخ التعيين</label>
                  <input
                    type="date"
                    value={formData.hire_date}
                    onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">الحالة</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as "active" | "suspended" | "vacation" })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="active">نشط</option>
                    <option value="vacation">إجازة</option>
                    <option value="suspended">موقوف</option>
                  </select>
                </div>
              </div>

              {/* Login Account Link / Create */}
              <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[#0F4C3A] dark:text-emerald-300">
                    <Lock className="h-4 w-4" />
                    ربط حساب الدخول والصلاحيات
                  </span>
                  {!isEditing && (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={formData.create_user_account}
                        onChange={(e) =>
                          setFormData({ ...formData, create_user_account: e.target.checked, user_id: "" })
                        }
                        className="rounded border-slate-300 text-[#0F4C3A] focus:ring-emerald-500"
                      />
                      إنشاء حساب دخول جديد للموظف
                    </label>
                  )}
                </div>

                {!isEditing && formData.create_user_account ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                        البريد الإلكتروني للحساب *
                      </label>
                      <input
                        required
                        type="email"
                        dir="ltr"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="staff@store.com"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-start outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                        كلمة مرور الحساب *
                      </label>
                      <input
                        required
                        type="password"
                        minLength={6}
                        value={formData.user_password}
                        onChange={(e) => setFormData({ ...formData, user_password: e.target.value })}
                        placeholder="6 أحرف على الأقل"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                      ربط بمستخدم حالي (يزامن الدور تلقائياً)
                    </label>
                    <select
                      value={formData.user_id}
                      onChange={(e) => setFormData({ ...formData, user_id: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">— غير مرتبط بحساب دخول —</option>
                      {userOptions.map((u) => (
                        <option key={u.id} value={String(u.id)}>
                          {u.name} — {u.email}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                      رمز PIN السريع للكاشير (4-6 أرقام)
                    </label>
                    <input
                      type="password"
                      maxLength={6}
                      value={formData.pin_code}
                      onChange={(e) => setFormData({ ...formData, pin_code: e.target.value })}
                      placeholder={isEditing ? "اتركه فارغاً للإبقاء على الحالي" : "مثال: 1234"}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                      كلمة مرور تفويض المشرف (اختياري)
                    </label>
                    <input
                      type="password"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder={isEditing ? "اتركه فارغاً للإبقاء على الحالية" : "6 أحرف على الأقل"}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Separate Address & Notes fields (fixes old bug!) */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">العنوان</label>
                  <input
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="المدينة، الحي، الشارع..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">ملاحظات داخلية</label>
                  <input
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="أي ملاحظات إدارية أو تعاقدية..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white shadow-sm hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                >
                  {submitting ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : "إضافة الموظف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (no native confirm) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">تأكيد حذف الموظف</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  هل أنت متأكد من حذف الموظف <strong className="text-slate-800 dark:text-white">{deleteTarget.name}</strong>؟
                  يتم الحذف كأرشفة ناعمة مع بقاء سجلات الرواتب والسلف محفوظة.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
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
