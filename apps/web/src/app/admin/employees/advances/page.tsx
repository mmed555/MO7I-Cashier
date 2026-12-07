"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Wallet,
  Users,
  Clock,
  ReceiptText,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Coins,
  Calendar,
  Building2,
  FileText,
  ArrowUpRight,
  ShieldAlert,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { EmployeeAdvance, Employee } from "@mo7i/shared-types";

export default function EmployeeAdvancesPage() {
  const { symbol } = useStoreCurrency();
  const [advances, setAdvances] = useState<EmployeeAdvance[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState<string>("");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employee_id: "",
    safe_id: "",
    amount: 1000,
    deduction_month: new Date().toISOString().slice(0, 7), // "YYYY-MM"
    request_date: new Date().toISOString().split("T")[0],
    auto_disburse: true,
    notes: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Disburse Confirmation Modal
  const [disburseTarget, setDisburseTarget] = useState<EmployeeAdvance | null>(null);
  const [disburseSafeId, setDisburseSafeId] = useState<string>("");
  const [isDisbursing, setIsDisbursing] = useState(false);

  // Fetch Safes
  const fetchSafes = async () => {
    try {
      const res = await fetch(`${API_BASE}/treasury/safes`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setSafes(data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch Employees
  const fetchEmployees = async () => {
    try {
      const res = await fetch(`${API_BASE}/employees?all=true`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setEmployees(data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch Advances
  const fetchAdvances = async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/employee-advances?search=${encodeURIComponent(searchQuery)}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      if (monthFilter) url += `&deduction_month=${monthFilter}`;
      if (employeeFilter !== "all") url += `&employee_id=${employeeFilter}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAdvances(data.data.data || data.data || []);
      }
    } catch (err) {
      console.error("Error fetching advances:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSafes();
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchAdvances();
  }, [statusFilter, monthFilter, employeeFilter, searchQuery]);

  const handleOpenAddModal = () => {
    setFormData({
      employee_id: employees[0]?.id ? String(employees[0].id) : "",
      safe_id: safes[0]?.id ? String(safes[0].id) : "",
      amount: 1000,
      deduction_month: new Date().toISOString().slice(0, 7),
      request_date: new Date().toISOString().split("T")[0],
      auto_disburse: true,
      notes: "",
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmitAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employee_id) {
      setFormError("يرجى اختيار الموظف");
      return;
    }
    if (!formData.safe_id) {
      setFormError("يرجى اختيار الخزينة للصرف");
      return;
    }
    if (formData.amount <= 0) {
      setFormError("قيمة السلفة يجب أن تكون أكبر من الصفر");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const payload = {
        employee_id: parseInt(formData.employee_id, 10),
        safe_id: parseInt(formData.safe_id, 10),
        amount: parseFloat(formData.amount.toString()),
        deduction_month: formData.deduction_month,
        request_date: formData.request_date,
        auto_disburse: formData.auto_disburse,
        notes: formData.notes,
      };

      const res = await fetch(`${API_BASE}/employee-advances`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "حدث خطأ أثناء حفظ السلفة");
      }

      setFeedbackMsg(resData.message || "تم تسجيل السلفة بنجاح");
      setIsModalOpen(false);
      fetchAdvances();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setFormError(err.message || "فشلت العملية");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDisburse = async () => {
    if (!disburseTarget) return;

    setIsDisbursing(true);
    try {
      const res = await fetch(`${API_BASE}/employee-advances/${disburseTarget.id}/disburse`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ safe_id: disburseSafeId || disburseTarget.safe_id }),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "فشل صرف السلفة");
      }

      setFeedbackMsg(resData.message || "تم صرف السلفة وخصمها من الخزينة بنجاح");
      setDisburseTarget(null);
      fetchAdvances();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      alert(err.message || "تعذر صرف السلفة");
    } finally {
      setIsDisbursing(false);
    }
  };

  const handleRejectAdvance = async (id: number) => {
    const reason = prompt("يرجى إدخال سبب الرفض (اختياري):");
    if (reason === null) return;

    try {
      const res = await fetch(`${API_BASE}/employee-advances/${id}/reject`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ notes: reason }),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        setFeedbackMsg("تم رفض السلفة بنجاح");
        fetchAdvances();
        setTimeout(() => setFeedbackMsg(""), 4000);
      } else {
        alert(resData.message || "تعذر رفض السلفة");
      }
    } catch (err) {
      alert("حدث خطأ أثناء الرفض");
    }
  };

  // KPIs
  const totalDisbursed = advances
    .filter((a) => a.status === "disbursed" || a.status === "deducted")
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const totalDeducted = advances
    .filter((a) => a.status === "deducted")
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const outstandingBalance = advances
    .filter((a) => a.status === "disbursed")
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const pendingCount = advances.filter((a) => a.status === "pending" || a.status === "approved").length;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback Banner */}
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-sm font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-primary" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-[#0A3A2C] hover:text-[#052E1C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top HR Navigation Pill Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800">سلف ومستحقات الموظفين النقدية</h1>
            <p className="text-xs text-slate-500">صرف السلف النقدية من الخزينة، الترحيل للدفاتر، والخصم التلقائي من مسيرات الرواتب</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/employees"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <Users className="w-4 h-4 text-slate-500" />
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
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600 text-white shadow-xs"
          >
            <Wallet className="w-4 h-4" />
            <span>السلف النقدية</span>
          </Link>
          <Link
            href="/admin/employees/payroll"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <ReceiptText className="w-4 h-4 text-blue-600" />
            <span>مسيرات الرواتب</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي السلف المصروفة</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {formatArNumber(totalDisbursed, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-purple-600 font-bold mt-1 inline-block">خرجت من الخزن</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <ArrowUpRight className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">سلف مخصومة من الرواتب</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {formatArNumber(totalDeducted, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-primary font-bold mt-1 inline-block">تمت تسويتها تلقائياً</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">رصيد السلف القائم (معلقة)</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1">
              {formatArNumber(outstandingBalance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-rose-600 font-bold mt-1 inline-block">بانتظار الخصم من الراتب</span>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">طلبات سلف قيد الموافقة</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">{pendingCount}</h3>
            <span className="text-[11px] text-amber-600 font-bold mt-1 inline-block">بانتظار الصرف من الخزينة</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Actions Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap flex-1 items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="بحث برقم السلفة أو اسم الموظف..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
          >
            <option value="all">كل الحالات</option>
            <option value="disbursed">مصروفة (قائمة)</option>
            <option value="deducted">تم خصمها بالكامل</option>
            <option value="pending">قيد الانتظار</option>
            <option value="rejected">مرفوضة</option>
          </select>

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
            title="شهر الخصم"
          />

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
          >
            <option value="all">كل الموظفين</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>

          <button
            onClick={() => fetchAdvances()}
            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
            title="تحديث"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="w-full md:w-auto flex items-center justify-center gap-2 bg-purple-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-purple-600/20 hover:bg-purple-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>طلب / صرف سلفة جديدة</span>
        </button>
      </div>

      {/* Advances Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-bold">جاري تحميل سجل السلف...</p>
          </div>
        ) : advances.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Wallet className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">لا توجد سلف مطابقة</p>
            <p className="text-xs text-slate-400 mt-1">اضغط على &quot;طلب / صرف سلفة جديدة&quot; لتسجيل أول سلفة نقدية</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">رقم السند</th>
                  <th className="py-3.5 px-4">الموظف</th>
                  <th className="py-3.5 px-4">قيمة السلفة</th>
                  <th className="py-3.5 px-4">شهر الخصم</th>
                  <th className="py-3.5 px-4">خزينة الصرف</th>
                  <th className="py-3.5 px-4">تاريخ الطلب / الصرف</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {advances.map((adv) => (
                  <tr key={adv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{adv.advance_number}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{adv.employee?.name || "موظف"}</div>
                      <div className="text-[11px] font-mono text-slate-400">{adv.employee?.code}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-700 text-sm">
                      {formatArNumber(adv.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                      {adv.deduction_month}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {adv.safe?.name_ar || adv.safe?.name || "الخزينة الرئيسية"}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                      {adv.disbursed_at ? (
                        <span>صرفت: {formatArDate(adv.disbursed_at)}</span>
                      ) : (
                        <span>طلب: {adv.request_date}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          adv.status === "deducted"
                            ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                            : adv.status === "disbursed"
                            ? "bg-purple-50 text-purple-700 border border-purple-200"
                            : adv.status === "pending"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {adv.status === "deducted"
                          ? "تم الخصم بالكامل"
                          : adv.status === "disbursed"
                          ? "مصروفة (قائمة)"
                          : adv.status === "pending"
                          ? "قيد الانتظار"
                          : "مرفوضة"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        {adv.status === "pending" && (
                          <>
                            <button
                              onClick={() => {
                                setDisburseTarget(adv);
                                setDisburseSafeId(String(adv.safe_id));
                              }}
                              className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-[#0A3A2C]"
                            >
                              صرف الآن
                            </button>
                            <button
                              onClick={() => handleRejectAdvance(adv.id)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-bold hover:bg-rose-50"
                            >
                              رفض
                            </button>
                          </>
                        )}
                        {adv.employee_id && (
                          <Link
                            href={`/admin/employees/${adv.employee_id}`}
                            className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="كشف حساب الموظف"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Disburse Advance Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-purple-600" />
                <span>طلب وصرف سلفة نقدية لموظف</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitAdvance} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموظف</label>
                <select
                  required
                  value={formData.employee_id}
                  onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الموظف --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code}) - راتب: {formatArNumber(emp.base_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">خزينة الصرف</label>
                <select
                  required
                  value={formData.safe_id}
                  onChange={(e) => setFormData({ ...formData, safe_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الخزينة --</option>
                  {safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_ar || s.name} (الرصيد الحالي: {formatArNumber(s.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">مبلغ السلفة ({symbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شهر الخصم من الراتب</label>
                  <input
                    type="month"
                    required
                    value={formData.deduction_month}
                    onChange={(e) => setFormData({ ...formData, deduction_month: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الطلب</label>
                <input
                  type="date"
                  required
                  value={formData.request_date}
                  onChange={(e) => setFormData({ ...formData, request_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">السبب / الملاحظات</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="سبب طلب السلفة..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="auto_disburse"
                  checked={formData.auto_disburse}
                  onChange={(e) => setFormData({ ...formData, auto_disburse: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600 border-slate-300 focus:ring-purple-500"
                />
                <label htmlFor="auto_disburse" className="text-xs font-bold text-purple-900 cursor-pointer">
                  صرف فوري من الخزينة الآن وترحيل القيد المحاسبي
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : "تأكيد طلب السلفة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disburse Pending Modal */}
      {disburseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-800">تأكيد صرف السلفة من الخزينة</h3>
            <p className="text-xs text-slate-600">
              أنت على وشك صرف سلفة بقيمة{" "}
              <span className="font-bold font-mono text-purple-700">{formatArNumber(disburseTarget.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}</span>{" "}
              للموظف <span className="font-bold">{disburseTarget.employee?.name}</span>.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الخزينة المسحوب منها</label>
              <select
                value={disburseSafeId}
                onChange={(e) => setDisburseSafeId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              >
                {safes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name_ar || s.name} (رصيد: {formatArNumber(s.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisburseTarget(null)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDisbursing}
                onClick={handleConfirmDisburse}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#0A3A2C]"
              >
                {isDisbursing ? "جاري الصرف..." : "تأكيد الصرف الآن"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
