"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Phone,
  DollarSign,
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
  Receipt,
  Eye,
  Trash2,
  Edit,
  ShieldCheck,
  Building2,
  Lock,
  IdCard,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { Employee, CreateEmployeeDto } from "@mo7i/shared-types";

export default function EmployeesDirectoryPage() {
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

  // PIN Fast Test Modal
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinVerificationResult, setPinVerificationResult] = useState<{
    success: boolean;
    message: string;
    employeeName?: string;
    role?: string;
  } | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const fetchEmployees = async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/employees?search=${encodeURIComponent(searchQuery)}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      if (departmentFilter !== "all") url += `&department=${departmentFilter}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.data) {
        setEmployees(data.data.data || data.data || []);
      }
    } catch (err) {
      console.error("Error fetching employees:", err);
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
    if (formData.national_id && formData.national_id.length !== 14) {
      setFormError("الرقم القومي يجب أن يتكون من 14 رقماً بالضبط");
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
      fetchEmployees();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setFormError(err.message || "فشلت عملية الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEmployee = async (id: number, name: string) => {
    if (!confirm(`هل أنت متأكد من رغبتك في حذف الموظف (${name})؟`)) return;

    try {
      const res = await fetch(`${API_BASE}/employees/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        setFeedbackMsg(`تم حذف الموظف (${name}) بنجاح`);
        fetchEmployees();
        setTimeout(() => setFeedbackMsg(""), 4000);
      } else {
        alert(resData.message || "تعذر حذف الموظف");
      }
    } catch (err) {
      alert("حدث خطأ أثناء محاولة الحذف");
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;

    setIsVerifyingPin(true);
    setPinVerificationResult(null);

    try {
      const res = await fetch(`${API_BASE}/employees/verify-pin`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ pin_code: pinInput }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPinVerificationResult({
          success: true,
          message: "تم التحقق بنجاح! تم تسجيل دخول الكاشير.",
          employeeName: data.data.employee.name,
          role: data.data.employee.role?.name_ar || data.data.employee.job_title || "كاشير",
        });
      } else {
        setPinVerificationResult({
          success: false,
          message: data.message || "رمز الـ PIN غير صحيح",
        });
      }
    } catch (err: any) {
      setPinVerificationResult({
        success: false,
        message: "تعذر الاتصال بخادم التحقق من الـ PIN",
      });
    } finally {
      setIsVerifyingPin(false);
    }
  };

  // KPIs
  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((e) => e.status === "active").length;
  const totalBaseSalaries = employees.reduce((sum, e) => sum + (Number(e.base_salary) || 0), 0);
  const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback Banner */}
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top HR Navigation Pill Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800">إدارة الموارد البشرية والموظفين (HR)</h1>
            <p className="text-xs text-slate-500">دليل الموظفين، سجل الحضور، السلف النقدية، ومسيرات الرواتب</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/employees"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white shadow-xs"
          >
            <Users className="w-4 h-4" />
            <span>دليل الموظفين</span>
          </Link>
          <Link
            href="/admin/employees/attendance"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>الحضور والانصراف</span>
          </Link>
          <Link
            href="/admin/employees/advances"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <Wallet className="w-4 h-4 text-purple-600" />
            <span>السلف النقدية</span>
          </Link>
          <Link
            href="/admin/employees/payroll"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <Receipt className="w-4 h-4 text-blue-600" />
            <span>مسيرات الرواتب</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الموظفين</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">{totalEmployees}</h3>
            <span className="text-[11px] text-emerald-600 font-bold mt-1 inline-block">
              {activeEmployees} على رأس العمل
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
              {totalBaseSalaries.toLocaleString("ar-EG")} <span className="text-xs font-bold text-slate-500">ج.م</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">شهرياً قبل البدلات والاستقطاعات</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">حسابات الكاشيرية السريعة</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {employees.filter((e) => e.job_title?.includes("كاشير") || e.department?.includes("كاشير")).length}
            </h3>
            <span className="text-[11px] text-purple-600 font-bold mt-1 inline-block">مزودين برمز PIN للدخول السريع</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <KeyRound className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">اختبار تسجيل الكاشير (PIN)</p>
            <button
              onClick={() => {
                setPinInput("");
                setPinVerificationResult(null);
                setIsPinModalOpen(true);
              }}
              className="mt-2 text-xs font-bold bg-slate-800 text-white px-3 py-1.5 rounded-lg hover:bg-slate-900 transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>اختبار PIN الآن</span>
            </button>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Lock className="w-6 h-6" />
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
              placeholder="بحث بالاسم، الكود، الهاتف، أو الرقم القومي..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
          className="w-full md:w-auto flex items-center justify-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة موظف جديد</span>
        </button>
      </div>

      {/* Employees Grid / Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-bold">جاري تحميل قائمة الموظفين...</p>
          </div>
        ) : employees.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Users className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">لا يوجد موظفون مطابقون</p>
            <p className="text-xs text-slate-400 mt-1">ابدأ بإضافة موظف جديد إلى دليل المؤسسة</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">كود الموظف</th>
                  <th className="py-3.5 px-4">الاسم والوظيفة</th>
                  <th className="py-3.5 px-4">القسم</th>
                  <th className="py-3.5 px-4">رقم الهاتف</th>
                  <th className="py-3.5 px-4">الرقم القومي</th>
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
                    <td className="py-3.5 px-4 font-mono text-slate-600">{emp.phone || "—"}</td>
                    <td className="py-3.5 px-4 font-mono text-slate-600">{emp.national_id || "—"}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-700">
                      {Number(emp.base_salary).toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          emp.status === "active"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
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
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition-colors"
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
                          onClick={() => handleDeleteEmployee(emp.id, emp.name)}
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">القسم</label>
                  <input
                    type="text"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    placeholder="مثال: المبيعات، المخازن، الحسابات"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي</label>
                  <input
                    type="text"
                    value={formData.job_title}
                    onChange={(e) => setFormData({ ...formData, job_title: e.target.value })}
                    placeholder="مثال: كاشير أول، أمين مخزن"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الراتب الأساسي الشهري (ج.م) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.base_salary}
                    onChange={(e) => setFormData({ ...formData, base_salary: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الرقم القومي (14 رقماً)
                  </label>
                  <input
                    type="text"
                    maxLength={14}
                    value={formData.national_id}
                    onChange={(e) => setFormData({ ...formData, national_id: e.target.value })}
                    placeholder="29801011234567"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="01012345678"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ التعيين</label>
                  <input
                    type="date"
                    value={formData.hire_date}
                    onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
                  <p className="text-[10px] text-amber-800 mt-1">يستخدم للتبديل السريع بين الكاشيرية على شاشة البيع</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة الموظف</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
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
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الحفظ..." : editingEmployee ? "تحديث الموظف" : "حفظ الموظف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POS Cashier PIN Verification Fast Test Modal */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4 text-center">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>تسجيل دخول الكاشير السريع (PIN)</span>
              </h3>
              <button onClick={() => setIsPinModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              أدخل رمز الـ PIN المكون من 4 إلى 6 أرقام للتحقق من هوية الكاشير
            </p>

            <form onSubmit={handleVerifyPin} className="space-y-3">
              <input
                type="password"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                autoFocus
                className="w-full text-center py-3 text-2xl font-mono tracking-widest rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />

              {pinVerificationResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 ${
                    pinVerificationResult.success
                      ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                      : "bg-rose-50 border border-rose-200 text-rose-800"
                  }`}
                >
                  {pinVerificationResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <div>
                    <p>{pinVerificationResult.message}</p>
                    {pinVerificationResult.employeeName && (
                      <p className="mt-0.5 text-emerald-700">
                        الموظف: {pinVerificationResult.employeeName} ({pinVerificationResult.role})
                      </p>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifyingPin || !pinInput}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                {isVerifyingPin ? "جاري التحقق..." : "تأكيد الدخول"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
