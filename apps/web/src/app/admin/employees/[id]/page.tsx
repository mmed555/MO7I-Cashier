"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  FileText,
  Users,
  Clock,
  Wallet,
  Receipt,
  Phone,
  Calendar,
  Building2,
  DollarSign,
  ArrowRight,
  Printer,
  CheckCircle2,
  AlertCircle,
  IdCard,
  CreditCard,
  History,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { EmployeeStatement } from "@mo7i/shared-types";

export default function EmployeeStatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const employeeId = resolvedParams.id;

  const [statement, setStatement] = useState<EmployeeStatement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"payrolls" | "advances">("payrolls");

  const fetchStatement = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/employees/${employeeId}/statement`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setStatement(data.data);
      }
    } catch (err) {
      console.error("Error fetching employee statement:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatement();
  }, [employeeId]);

  if (isLoading) {
    return (
      <div className="p-12 text-center text-slate-500" dir="rtl">
        <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-xs font-bold">جاري تحميل كشف حساب الموظف...</p>
      </div>
    );
  }

  if (!statement || !statement.employee) {
    return (
      <div className="p-12 text-center text-slate-400" dir="rtl">
        <AlertCircle className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-rose-400" />
        <p className="text-sm font-bold text-slate-700">لم يتم العثور على بيانات الموظف</p>
        <Link
          href="/admin/employees"
          className="inline-flex items-center gap-1.5 mt-3 text-xs font-bold text-emerald-600 hover:underline"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لدليل الموظفين</span>
        </Link>
      </div>
    );
  }

  const { employee, summary, payrolls, advances } = statement;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Back and Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/admin/employees"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لدليل الموظفين</span>
        </Link>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors print:hidden"
        >
          <Printer className="w-4 h-4" />
          <span>طباعة كشف الحساب</span>
        </button>
      </div>

      {/* Employee Profile Header Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 font-black text-xl flex items-center justify-center border border-emerald-500/20">
            {employee.name.slice(0, 2)}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-800">{employee.name}</h1>
              <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-lg font-bold">
                {employee.code}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  employee.status === "active"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {employee.status === "active" ? "على رأس العمل" : "موقوف"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>{employee.department || "العام"} - {employee.job_title || "موظف"}</span>
              </span>
              {employee.phone && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{employee.phone}</span>
                </span>
              )}
              {employee.national_id && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <IdCard className="w-3.5 h-3.5 text-slate-400" />
                  <span>قومي: {employee.national_id}</span>
                </span>
              )}
              {employee.hire_date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>تعيين: {employee.hire_date.split("T")[0]}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 text-left md:text-right w-full md:w-auto">
          <p className="text-xs font-bold text-slate-500">الراتب الأساسي الشهري</p>
          <h2 className="text-2xl font-black font-mono text-emerald-700 mt-0.5">
            {Number(employee.base_salary).toLocaleString("ar-EG")} <span className="text-xs text-slate-500">ج.م</span>
          </h2>
        </div>
      </div>

      {/* Statement Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الرواتب المصروفة</p>
            <h3 className="text-xl font-black text-slate-800 mt-1">
              {summary.total_salaries_paid.toLocaleString("ar-EG")} <span className="text-xs font-bold text-slate-500">ج.م</span>
            </h3>
            <span className="text-[11px] text-emerald-600 font-bold mt-1 inline-block">صافي ما تم استلامه</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <Receipt className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">رصيد السلف القائمة</p>
            <h3 className="text-xl font-black text-rose-600 mt-1">
              {summary.outstanding_advances.toLocaleString("ar-EG")} <span className="text-xs font-bold text-slate-500">ج.م</span>
            </h3>
            <span className="text-[11px] text-purple-600 font-bold mt-1 inline-block">
              من إجمالي {summary.total_advances_disbursed.toLocaleString("ar-EG")} ج.م سلف
            </span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي البدلات والإضافي</p>
            <h3 className="text-xl font-black text-blue-600 mt-1">
              {(summary.total_allowances + summary.total_overtime_paid).toLocaleString("ar-EG")}{" "}
              <span className="text-xs font-bold text-slate-500">ج.م</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">مكافآت وساعات إضافية</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الجزاءات والاستقطاعات</p>
            <h3 className="text-xl font-black text-amber-600 mt-1">
              {(summary.total_late_penalties + summary.total_other_deductions).toLocaleString("ar-EG")}{" "}
              <span className="text-xs font-bold text-slate-500">ج.م</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">تأخيرات واستقطاعات</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <TrendingDown className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Tabs Selector */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab("payrolls")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "payrolls"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>سجل مسيرات الرواتب ({payrolls.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("advances")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "advances"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>سجل السلف والتسويات ({advances.length})</span>
        </button>
      </div>

      {/* Tab 1: Payrolls History */}
      {activeTab === "payrolls" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {payrolls.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Receipt className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">لا يوجد مسيرات رواتب سابقة لهذا الموظف</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-3 px-4">رقم المسير</th>
                    <th className="py-3 px-4">الشهر والسنة</th>
                    <th className="py-3 px-4">الأساسي</th>
                    <th className="py-3 px-4">بدلات وإضافي</th>
                    <th className="py-3 px-4">جزاءات تأخير</th>
                    <th className="py-3 px-4">سلف مخصومة</th>
                    <th className="py-3 px-4">صافي الراتب</th>
                    <th className="py-3 px-4">حالة الصرف</th>
                    <th className="py-3 px-4">تاريخ الصرف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {payrolls.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.payroll_number}</td>
                      <td className="py-3 px-4 font-mono font-bold">
                        {p.month} / {p.year}
                      </td>
                      <td className="py-3 px-4 font-mono">{Number(p.base_salary).toLocaleString("ar-EG")}</td>
                      <td className="py-3 px-4 font-mono text-emerald-700">
                        +{(Number(p.allowances) + Number(p.overtime_amount)).toLocaleString("ar-EG")}
                      </td>
                      <td className="py-3 px-4 font-mono text-rose-600">
                        -{Number(p.late_penalties).toLocaleString("ar-EG")}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-purple-700">
                        -{Number(p.advances_deducted).toLocaleString("ar-EG")}
                      </td>
                      <td className="py-3 px-4 font-mono font-black text-slate-900 text-sm">
                        {Number(p.net_salary).toLocaleString("ar-EG")} ج.م
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            p.payment_status === "paid"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {p.payment_status === "paid" ? "تم الصرف" : "مسودة"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                        {p.paid_at ? new Date(p.paid_at).toLocaleDateString("ar-EG") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Advances Ledger */}
      {activeTab === "advances" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {advances.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Wallet className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">لا يوجد سلف مسجلة لهذا الموظف</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-3 px-4">رقم السند</th>
                    <th className="py-3 px-4">مبلغ السلفة</th>
                    <th className="py-3 px-4">شهر الخصم</th>
                    <th className="py-3 px-4">الخزينة</th>
                    <th className="py-3 px-4">تاريخ الطلب</th>
                    <th className="py-3 px-4">تاريخ الصرف</th>
                    <th className="py-3 px-4">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {advances.map((adv) => (
                    <tr key={adv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{adv.advance_number}</td>
                      <td className="py-3 px-4 font-mono font-bold text-purple-700 text-sm">
                        {Number(adv.amount).toLocaleString("ar-EG")} ج.م
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">{adv.deduction_month}</td>
                      <td className="py-3 px-4 text-slate-600">{adv.safe?.name_ar || adv.safe?.name || "الخزينة"}</td>
                      <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">{adv.request_date}</td>
                      <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                        {adv.disbursed_at ? new Date(adv.disbursed_at).toLocaleDateString("ar-EG") : "—"}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            adv.status === "deducted"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : adv.status === "disbursed"
                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {adv.status === "deducted"
                            ? "تم الخصم بالكامل"
                            : adv.status === "disbursed"
                            ? "مصروفة (قائمة)"
                            : "قيد الانتظار"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
