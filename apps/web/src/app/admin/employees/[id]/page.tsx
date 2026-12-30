"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  User,
  Phone,
  IdCard,
  Building2,
  Calendar,
  Coins,
  Wallet,
  ReceiptText,
  Clock,
  ShieldCheck,
  KeyRound,
  Printer,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  FileText,
} from "lucide-react";
import type { EmployeeStatement } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { EmptyState } from "@/components/ui/empty-state";
import { extractApiError, formatDateYmd, formatSafeLabel } from "@/lib/hr-utils";

export default function EmployeeDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const { format } = useStoreCurrency();

  const [statement, setStatement] = useState<EmployeeStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"payrolls" | "advances" | "attendance">("payrolls");

  const fetchStatement = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/employees/${id}/statement`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(extractApiError(json, "تعذر تحميل كشف حساب الموظف"));
        return;
      }
      setStatement(json.data);
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchStatement();
  }, [fetchStatement]);

  const employeeStatusBadge = (status: string) => {
    if (status === "active") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800">
          نشط
        </span>
      );
    }
    if (status === "vacation") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800">
          إجازة
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800">
        موقوف
      </span>
    );
  };

  const payrollStatusBadge = (status: string) => {
    if (status === "paid") {
      return <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">مصروف</span>;
    }
    if (status === "approved") {
      return <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">معتمد</span>;
    }
    return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">مسودة</span>;
  };

  const advanceStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      pending: { label: "قيد الانتظار", cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
      approved: { label: "موافق عليه", cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
      disbursed: { label: "مصروفة (قائمة)", cls: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300" },
      partially_deducted: { label: "مخصومة جزئياً", cls: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" },
      deducted: { label: "مخصومة", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
      rejected: { label: "مرفوضة", cls: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
    };
    const item = map[status] || { label: status, cls: "bg-slate-100 text-slate-600" };
    return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.cls}`}>{item.label}</span>;
  };

  const emp = statement?.employee;
  const summary = statement?.summary;

  return (
    <div dir="rtl" className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6 dark:bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/admin/employees"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowRight className="h-4 w-4" />
          العودة لدليل الموظفين
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchStatement}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#0A3A2C] dark:bg-emerald-600"
          >
            <Printer className="h-4 w-4" />
            طباعة كشف الحساب
          </button>
        </div>
      </div>

      <div className="print:hidden">
        <HrSubNav />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          جاري تحميل ملف وكشف حساب الموظف...
        </div>
      ) : error || !emp || !summary ? (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-5 w-5" />
          <span>{error || "لم يتم العثور على الموظف"}</span>
        </div>
      ) : (
        <>
          {/* Profile Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F4C3A] text-xl font-black text-white shadow-sm dark:bg-emerald-600">
                  {(emp.name || "?").slice(0, 1)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl font-black text-slate-900 dark:text-white">{emp.name}</h1>
                    {employeeStatusBadge(emp.status)}
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {emp.code}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-emerald-400" />
                      {emp.role ? emp.role.name_ar : "بدون دور معيّن"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" />
                      {emp.job_title || "—"} {emp.department ? `• ${emp.department}` : ""}
                    </span>
                    {emp.phone && (
                      <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                        <Phone className="h-3.5 w-3.5" />
                        {emp.phone}
                      </span>
                    )}
                    {emp.national_id && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <IdCard className="h-3.5 w-3.5" />
                        {emp.national_id}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      التعيين: {formatDateYmd(emp.hire_date)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <KeyRound className="h-3.5 w-3.5" />
                      {emp.has_pin ? "PIN مُعد" : "بلا PIN"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50/70 px-4 py-3 text-center dark:bg-emerald-950/30">
                <div className="text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-300">الراتب الأساسي</div>
                <div className="mt-0.5 text-xl font-black text-slate-900 tabular-nums dark:text-white">
                  {format(summary.base_salary)}
                </div>
              </div>
            </div>

            {(emp.address || emp.notes) && (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs md:grid-cols-2 dark:border-slate-800">
                {emp.address && (
                  <div>
                    <span className="font-bold text-slate-500">العنوان: </span>
                    <span className="text-slate-700 dark:text-slate-200">{emp.address}</span>
                  </div>
                )}
                {emp.notes && (
                  <div>
                    <span className="font-bold text-slate-500">ملاحظات: </span>
                    <span className="text-slate-700 dark:text-slate-200">{emp.notes}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>إجمالي الرواتب المصروفة</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-lg font-black text-emerald-700 tabular-nums dark:text-emerald-400">
                {format(summary.total_salaries_paid)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>السلف القائمة (لم تُخصم)</span>
                <Wallet className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 text-lg font-black text-amber-700 tabular-nums dark:text-amber-400">
                {format(summary.outstanding_advances)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>إجمالي البدلات والإضافي</span>
                <Coins className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-lg font-black text-slate-900 tabular-nums dark:text-white">
                {format(summary.total_allowances + summary.total_overtime_paid)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>أيام الحضور المسجلة</span>
                <Clock className="h-4 w-4 text-[#0F4C3A] dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-lg font-black text-slate-900 dark:text-white">
                {summary.attendance.days_present} يوم
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex gap-1 border-b border-slate-200 p-2 print:hidden dark:border-slate-800">
              {[
                { id: "payrolls" as const, label: `الرواتب (${statement.payrolls.length})`, icon: ReceiptText },
                { id: "advances" as const, label: `السلف (${statement.advances.length})`, icon: Wallet },
                { id: "attendance" as const, label: "ملخص الحضور", icon: Clock },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                      active
                        ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {activeTab === "payrolls" && (
              <div className="overflow-x-auto">
                {statement.payrolls.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="لا توجد مسيرات رواتب بعد"
                    description="ستظهر هنا تفاصيل مسيرات الرواتب الشهرية للموظف بمجرد توليدها."
                    compact
                  />
                ) : (
                  <table className="w-full text-start text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                        <th className="px-4 py-3 text-start font-bold">رقم المسير</th>
                        <th className="px-4 py-3 text-start font-bold">الشهر</th>
                        <th className="px-4 py-3 text-start font-bold">الأساسي</th>
                        <th className="px-4 py-3 text-start font-bold">بدلات + إضافي</th>
                        <th className="px-4 py-3 text-start font-bold">خصومات + تأخير</th>
                        <th className="px-4 py-3 text-start font-bold">سلف مخصومة</th>
                        <th className="px-4 py-3 text-start font-bold">الصافي</th>
                        <th className="px-4 py-3 text-center font-bold">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {statement.payrolls.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-slate-200">{p.payroll_number}</td>
                          <td className="px-4 py-3">{p.month}/{p.year}</td>
                          <td className="px-4 py-3 tabular-nums">{format(Number(p.base_salary))}</td>
                          <td className="px-4 py-3 tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{format(Number(p.allowances) + Number(p.overtime_amount))}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">
                            -{format(Number(p.deductions) + Number(p.late_penalties))}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-amber-700 dark:text-amber-400">
                            -{format(Number(p.advances_deducted))}
                          </td>
                          <td className="px-4 py-3 font-black tabular-nums text-slate-900 dark:text-white">
                            {format(Number(p.net_salary))}
                          </td>
                          <td className="px-4 py-3 text-center">{payrollStatusBadge(p.payment_status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === "advances" && (
              <div className="overflow-x-auto">
                {statement.advances.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title="لا توجد سلف مسجلة"
                    description="لم يتم طلب أو صرف أي سلف مالية لهذا الموظف."
                    compact
                  />
                ) : (
                  <table className="w-full text-start text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                        <th className="px-4 py-3 text-start font-bold">رقم السند</th>
                        <th className="px-4 py-3 text-start font-bold">المبلغ</th>
                        <th className="px-4 py-3 text-start font-bold">شهر الخصم</th>
                        <th className="px-4 py-3 text-start font-bold">الخزينة</th>
                        <th className="px-4 py-3 text-start font-bold">التاريخ</th>
                        <th className="px-4 py-3 text-center font-bold">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {statement.advances.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-slate-200">{a.advance_number}</td>
                          <td className="px-4 py-3 font-black tabular-nums text-slate-900 dark:text-white">
                            <div>{format(Number(a.amount))}</div>
                            {a.status === "partially_deducted" && (
                              <div className="mt-0.5 text-[10px] font-normal text-amber-700 dark:text-amber-400">
                                متبقٍ: {format(Number(a.remaining_amount ?? a.amount))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono">{a.deduction_month}</td>
                          <td className="px-4 py-3">{formatSafeLabel(a.safe)}</td>
                          <td className="px-4 py-3">{formatDateYmd(a.request_date)}</td>
                          <td className="px-4 py-3 text-center">{advanceStatusBadge(a.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === "attendance" && (
              <div className="grid grid-cols-2 gap-4 p-5 md:grid-cols-4">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="text-xs font-bold text-slate-500">أيام الحضور</div>
                  <div className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-400">
                    {summary.attendance.days_present}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="text-xs font-bold text-slate-500">إجمالي ساعات العمل</div>
                  <div className="mt-1 text-2xl font-black text-slate-900 tabular-nums dark:text-white">
                    {summary.attendance.total_work_hours} س
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="text-xs font-bold text-slate-500">دقائق التأخير</div>
                  <div className="mt-1 text-2xl font-black text-amber-600 tabular-nums dark:text-amber-400">
                    {summary.attendance.late_minutes} د
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="text-xs font-bold text-slate-500">دقائق الإضافي</div>
                  <div className="mt-1 text-2xl font-black text-[#0F4C3A] tabular-nums dark:text-emerald-400">
                    {summary.attendance.overtime_minutes} د
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
