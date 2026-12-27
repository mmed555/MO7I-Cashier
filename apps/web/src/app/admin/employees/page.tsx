"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Phone,
  Coins,
  Calendar,
  Filter,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Clock,
  Wallet,
  ReceiptText,
  Eye,
  Trash2,
  Edit,
  ShieldCheck,
  Building2,
  Lock,
  IdCard,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Employee, CreateEmployeeDto } from "@mo7i/shared-types";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Info } from "lucide-react";

export default function EmployeesDirectoryPage() {
  const { currencyCode, symbol: currencySymbol } = useStoreCurrency();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");

  // Add/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState<CreateEmployeeDto>({
    name: "",
    code: "",
    username: "",
    phone: "",
    address: "",
    national_id: "",
    hire_date: new Date().toISOString().split("T")[0],
    base_salary: 5000,
    pin_code: "",
    password: "",
    status: "active",
    department: "المبيعات والكاشير",
    job_title: "كاشير",
    notes: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchEmployees = async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      let url = `${API_BASE}/employees?search=${encodeURIComponent(searchQuery)}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      if (departmentFilter !== "all") url += `&department=${encodeURIComponent(departmentFilter)}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "تعذر تحميل دليل الموظفين");
      }
      if (data.data) {
        setEmployees(data.data.data || data.data || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "حدث خطأ أثناء تحميل بيانات الموظفين");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [searchQuery, statusFilter, departmentFilter]);

  const handleOpenAddModal = () => {
    setEditingEmployee(null);
    setFormData({
      name: "",
      code: "",
      username: "",
      phone: "",
      address: "",
      national_id: "",
      hire_date: new Date().toISOString().split("T")[0],
      base_salary: 5000,
      pin_code: "",
      password: "",
      status: "active",
      department: "المبيعات والكاشير",
      job_title: "كاشير",
      notes: "",
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormData({
      name: emp.name,
      code: emp.code,
      username: emp.username || "",
      phone: emp.phone || "",
      address: emp.address || "",
      national_id: emp.national_id || "",
      hire_date: emp.hire_date ? emp.hire_date.split("T")[0] : "",
      base_salary: Number(emp.base_salary),
      pin_code: "",
      password: "",
      status: emp.status,
      department: emp.department || "",
      job_title: emp.job_title || "",
      notes: emp.notes || "",
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError("يرجى إدخال اسم الموظف كاملاً");
      return;
    }
    if (currencyCode === "EGP" && formData.national_id && formData.national_id.length !== 14) {
      setFormError("الرقم القومي يجب أن يتكون من 14 رقماً");
      return;
    }
    if (formData.pin_code && (formData.pin_code.length < 4 || formData.pin_code.length > 6)) {
      setFormError("رمز الـ PIN السريع يجب أن يتكون من 4 إلى 6 أرقام");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const url = editingEmployee
        ? `${API_BASE}/employees/${editingEmployee.id}`
        : `${API_BASE}/employees`;

      const method = editingEmployee ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(formData),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "حدث خطأ أثناء حفظ بيانات الموظف");
      }

      setFeedbackMsg(editingEmployee ? "تم تحديث بيانات الموظف بنجاح" : "تمت إضافة الموظف الجديد بنجاح");
      setIsModalOpen(false);

      if (editingEmployee && resData.data) {
        setEmployees((prev) =>
          prev.map((emp) => (emp.id === editingEmployee.id ? { ...emp, ...resData.data } : emp)),
        );
      } else if (resData.data) {
        setEmployees((prev) => {
          const withoutDup = prev.filter((emp) => emp.id !== resData.data.id);
          return [resData.data, ...withoutDup];
        });
      }
      await fetchEmployees();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setFormError(err.message || "فشلت عملية الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setErrorMsg("");

    try {
      const res = await fetch(`${API_BASE}/employees/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        setFeedbackMsg(`تم حذف الموظف (${deleteTarget.name}) بنجاح`);
        setDeleteTarget(null);
        await fetchEmployees();
        setTimeout(() => setFeedbackMsg(""), 4000);
      } else {
        setErrorMsg(resData.message || "تعذر حذف الموظف");
        setDeleteTarget(null);
      }
    } catch {
      setErrorMsg("حدث خطأ أثناء محاولة الحذف");
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // KPIs
  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((e) => e.status === "active").length;
  const totalBaseSalaries = employees.reduce((sum, e) => sum + (Number(e.base_salary) || 0), 0);
  const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback & Error Banners */}
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-sm font-bold flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-primary" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-[#0A3A2C] hover:text-[#052E1C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-bold flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg("")} className="hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top HR Navigation Pill Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2.5 rounded-xl bg-[#22C55E]/10 text-primary">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800">إدارة الموارد البشرية والموظفين</h1>
            <p className="text-xs text-slate-500">دليل الموظفين، سجل الحضور، السلف النقدية، ومسيرات الرواتب</p>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar w-full sm:w-auto pb-0.5 sm:pb-0">
          <Link
            href="/admin/employees"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-primary text-white shadow-xs whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span>دليل الموظفين</span>
          </Link>
          <Link
            href="/admin/employees/attendance"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>الحضور والانصراف</span>
          </Link>
          <Link
            href="/admin/employees/advances"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Wallet className="w-4 h-4 text-purple-600" />
            <span>السلف النقدية</span>
          </Link>
          <Link
            href="/admin/employees/payroll"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ReceiptText className="w-4 h-4 text-blue-600" />
            <span>مسيرات الرواتب</span>
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 flex gap-3 items-start text-xs text-sky-900">
        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-black">تسجيل دخول الكاشير عبر رمز PIN على شاشة نقطة البيع غير مفعّل حالياً. </span>
          <span>يمكن حفظ رمز PIN اختيارياً في ملف الموظف للاستخدام المستقبلي ولموافقات المشرف؛ الدخول الفعلي للكاشير يتم عبر حساب المستخدم وكلمة المرور.</span>
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الموظفين</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">{formatArNumber(totalEmployees)}</h3>
            <span className="text-[11px] text-primary font-bold mt-1 inline-block">
              {formatArNumber(activeEmployees)} على رأس العمل
            </span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الرواتب الأساسية</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {formatArNumber(totalBaseSalaries)} <span className="text-xs font-bold text-slate-500">{currencySymbol}</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">شهرياً قبل البدلات والاستقطاعات</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <Coins className="w-6 h-6" />
          </div>
        </div>

      </div>

      {/* Filter and Actions Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-1 items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={currencyCode === "EGP" ? "بحث بالاسم، الكود، الهاتف، أو الرقم القومي..." : "بحث بالاسم، الكود، الهاتف، أو رقم الهوية..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          >
            <option value="all">كل الحالات</option>
            <option value="active">على رأس العمل (نشط)</option>
            <option value="vacation">في إجازة</option>
            <option value="suspended">موقوف مؤقتاً</option>
          </select>

          {departments.length > 0 && (
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            >
              <option value="all">كل الأقسام</option>
              {departments.map((dept, i) => (
                <option key={i} value={dept || ""}>{dept}</option>
              ))}
            </select>
          )}

          <button
            onClick={() => fetchEmployees()}
            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
            title="تحديث"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="w-full md:w-auto flex items-center justify-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة موظف جديد</span>
        </button>
      </div>

      {/* Employees Grid / Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">كود الموظف</th>
                  <th className="py-3.5 px-4">الاسم والوظيفة</th>
                  <th className="py-3.5 px-4">القسم</th>
                  <th className="py-3.5 px-4">رقم الهاتف</th>
                  <th className="py-3.5 px-4">{currencyCode === "EGP" ? "الرقم القومي" : "رقم الهوية / الإقامة"}</th>
                  <th className="py-3.5 px-4">الراتب الأساسي</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                <TableSkeleton columns={8} rows={6} cellClassName="py-3.5 px-4" />
              </tbody>
            </table>
          </div>
        ) : employees.length === 0 ? (
          <EmptyState
            icon={Users}
            title="لا يوجد موظفون في الدليل"
            description="أضف أول موظف لربط الحضور والرواتب والأدوار، أو غيّر عوامل البحث إذا كنت تتوقع نتائج."
            actionLabel="إضافة موظف جديد"
            onAction={handleOpenAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">كود الموظف</th>
                  <th className="py-3.5 px-4">الاسم والوظيفة</th>
                  <th className="py-3.5 px-4">القسم</th>
                  <th className="py-3.5 px-4">رقم الهاتف</th>
                  <th className="py-3.5 px-4">{currencyCode === "EGP" ? "الرقم القومي" : "رقم الهوية / الإقامة"}</th>
                  <th className="py-3.5 px-4">الراتب الأساسي</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{emp.code}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 text-sm">{emp.name}</div>
                      <div className="text-[11px] text-slate-500">{emp.job_title || "موظف"}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 text-[11px] bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-lg">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        {emp.department || "العام"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600" dir="ltr">{emp.phone || "—"}</td>
                    <td className="py-3.5 px-4 font-mono text-slate-600" dir="ltr">{emp.national_id || "—"}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#0A3A2C]">
                      {formatArNumber(Number(emp.base_salary))} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          emp.status === "active"
                            ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                            : emp.status === "vacation"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {emp.status === "active"
                          ? "على رأس العمل"
                          : emp.status === "vacation"
                          ? "إجازة"
                          : "موقوف"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <Link
                          href={`/admin/employees/${emp.id}`}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#0A3A2C] transition-colors"
                          title="كشف حساب وسجل الموظف"
                        >
                          <FileText className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleOpenEditModal(emp)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-blue-700 transition-colors"
                          title="تعديل البيانات"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget({ id: emp.id, name: emp.name })}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-800">
                {editingEmployee ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم الموظف رباعي <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="مثال: محمد أحمد محمود علي"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    كود الموظف (اتركه فارغاً للتوليد التلقائي)
                  </label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    placeholder="EMP-0001"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">القسم</label>
                  <input
                    type="text"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    placeholder="مثال: المبيعات، المخازن، الحسابات"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي</label>
                  <input
                    type="text"
                    value={formData.job_title}
                    onChange={(e) => setFormData({ ...formData, job_title: e.target.value })}
                    placeholder="مثال: كاشير أول، أمين مخزن"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الراتب الأساسي الشهري ({currencySymbol}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.base_salary}
                    onChange={(e) => setFormData({ ...formData, base_salary: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {currencyCode === "EGP" ? "الرقم القومي (14 رقماً)" : "رقم الهوية / الإقامة"}
                  </label>
                  <input
                    type="text"
                    maxLength={currencyCode === "EGP" ? 14 : 30}
                    value={formData.national_id}
                    onChange={(e) => setFormData({ ...formData, national_id: e.target.value })}
                    placeholder="أدخل الرقم القومي أو رقم الهوية"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="أدخل رقم الهاتف"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-right focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ التعيين</label>
                  <input
                    type="date"
                    dir="ltr"
                    lang="en"
                    value={formData.hire_date}
                    onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-left focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                {/* POS Fast PIN code */}
                <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200/70">
                  <label className="block text-xs font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                    <span>رمز PIN السريع لنقطة البيع (4-6 أرقام)</span>
                  </label>
                  <input
                    type="password"
                    maxLength={6}
                    value={formData.pin_code}
                    onChange={(e) => setFormData({ ...formData, pin_code: e.target.value })}
                    placeholder={editingEmployee ? "اتركه فارغاً للإبقاء على الـ PIN الحالي" : "مثال: 1234"}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 text-xs font-mono tracking-widest focus:ring-2 focus:ring-amber-500/30"
                  />
                  <p className="text-[10px] text-amber-800 mt-1">
                    اختياري — يُخزَّن لتسجيل الدخول السريع على نقطة البيع لاحقاً (غير مفعّل على شاشة الكاشير اليوم)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة الموظف</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  >
                    <option value="active">على رأس العمل (نشط)</option>
                    <option value="vacation">في إجازة</option>
                    <option value="suspended">موقوف مؤقتاً</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العنوان والملاحظات</label>
                <textarea
                  rows={2}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="العنوان وملاحظات إضافية..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#0A3A2C] transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الحفظ..." : editingEmployee ? "تحديث الموظف" : "حفظ الموظف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">تأكيد حذف الموظف</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              هل أنت متأكد من حذف الموظف <span className="font-bold text-slate-900">{deleteTarget.name}</span>؟ لا يمكن التراجع عن هذه العملية.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteEmployee}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60"
              >
                {isDeleting ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
