"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ReceiptText,
  Users,
  Clock,
  Wallet,
  Calendar,
  Sparkles,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Printer,
  FileText,
  ChevronDown,
  Building2,
  CreditCard,
  Banknote,
  Check,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { PayrollRecord, Employee } from "@mo7i/shared-types";

export default function PayrollPage() {
  const { symbol } = useStoreCurrency();
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Month & Year Filter
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Stats from backend
  const [stats, setStats] = useState({
    total_net_payroll: 0,
    total_advances_deducted: 0,
    paid_count: 0,
    pending_count: 0,
  });

  // Generate Payroll Modal
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Payout Modal
  const [payoutTarget, setPayoutTarget] = useState<PayrollRecord | null>(null);
  const [payoutSafeId, setPayoutSafeId] = useState<string>("");
  const [payoutNotes, setPayoutNotes] = useState("");
  const [isPaying, setIsPaying] = useState(false);

  // Feedback Messages
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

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

  const fetchPayrolls = async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/payroll?month=${selectedMonth}&year=${selectedYear}&search=${encodeURIComponent(searchQuery)}`;
      if (statusFilter !== "all") url += `&payment_status=${statusFilter}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setPayrolls(data.data.data || data.data || []);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error("Error fetching payroll:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSafes();
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchPayrolls();
  }, [selectedMonth, selectedYear, statusFilter, searchQuery]);

  // Handle Generate Payroll
  const handleGeneratePayroll = async () => {
    setIsGenerating(true);
    setErrorMsg("");

    try {
      const res = await fetch(`${API_BASE}/payroll/generate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          month: selectedMonth,
          year: selectedYear,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل احتساب مسير الرواتب");
      }

      setFeedbackMsg(data.message || "تم احتساب مسير الرواتب بنجاح");
      setIsGenerateModalOpen(false);
      fetchPayrolls();
      setTimeout(() => setFeedbackMsg(""), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء الاحتساب");
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle Approve
  const handleApprovePayroll = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/payroll/${id}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedbackMsg(data.message || "تم اعتماد مسير الراتب بنجاح");
        fetchPayrolls();
        setTimeout(() => setFeedbackMsg(""), 4000);
      } else {
        alert(data.message || "تعذر اعتماد المسير");
      }
    } catch (err) {
      alert("حدث خطأ أثناء الاعتماد");
    }
  };

  // Handle Pay from Safe
  const handleConfirmPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget || !payoutSafeId) return;

    setIsPaying(true);
    try {
      const res = await fetch(`${API_BASE}/payroll/${payoutTarget.id}/pay`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          safe_id: parseInt(payoutSafeId, 10),
          notes: payoutNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل صرف الراتب");
      }

      setFeedbackMsg(data.message || "تم صرف الراتب وخصمه من الخزينة بنجاح");
      setPayoutTarget(null);
      setPayoutNotes("");
      fetchPayrolls();
      setTimeout(() => setFeedbackMsg(""), 5000);
    } catch (err: any) {
      alert(err.message || "تعذر صرف الراتب");
    } finally {
      setIsPaying(false);
    }
  };

  // Summary figures
  const totalBase = payrolls.reduce((sum, p) => sum + (Number(p.base_salary) || 0), 0);
  const totalNet = payrolls.reduce((sum, p) => sum + (Number(p.net_salary) || 0), 0);
  const totalAdvances = payrolls.reduce((sum, p) => sum + (Number(p.advances_deducted) || 0), 0);
  const totalPenalties = payrolls.reduce((sum, p) => sum + (Number(p.late_penalties) || 0), 0);
  const totalOvertime = payrolls.reduce((sum, p) => sum + (Number(p.overtime_amount) || 0), 0);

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
          <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600">
            <ReceiptText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800">مسيرات الرواتب الشهرية والبدلات</h1>
            <p className="text-xs text-slate-500">احتساب الرواتب آلياً، خصم التأخيرات والسلف، وتسوية الصرف من الخزينة</p>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar w-full sm:w-auto pb-0.5 sm:pb-0">
          <Link
            href="/admin/employees"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-slate-500" />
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
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white shadow-xs whitespace-nowrap shrink-0"
          >
            <ReceiptText className="w-4 h-4" />
            <span>مسيرات الرواتب</span>
          </Link>
        </div>
      </div>

      {/* Month Selector Bar & Action */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold text-slate-700">الشهر المستحق:</span>
          </div>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
          >
            {[
              "يناير (1)", "فبراير (2)", "مارس (3)", "أبريل (4)", "مايو (5)", "يونيو (6)",
              "يوليو (7)", "أغسطس (8)", "سبتمبر (9)", "أكتوبر (10)", "نوفمبر (11)", "ديسمبر (12)"
            ].map((name, i) => (
              <option key={i + 1} value={i + 1}>{name}</option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
          >
            {[2025, 2026, 2027].map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          <button
            onClick={() => fetchPayrolls()}
            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
            title="تحديث"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={() => {
            setErrorMsg("");
            setIsGenerateModalOpen(true);
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 hover:bg-blue-700 transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          <span>توليد واحتساب مسير رواتب شهر {selectedMonth}/{selectedYear}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">صافي مسير الرواتب</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {formatArNumber(totalNet, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-primary font-bold mt-1 inline-block">
              بعد خصم السلف والجزاءات
            </span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <ReceiptText className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">سلف مخصومة هذا الشهر</p>
            <h3 className="text-2xl font-black text-purple-700 mt-1">
              {formatArNumber(totalAdvances, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-purple-600 font-bold mt-1 inline-block">تم استقطاعها آلياً</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">غرامات وجزاءات التأخير</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1">
              {formatArNumber(totalPenalties, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-500">{symbol}</span>
            </h3>
            <span className="text-[11px] text-primary font-bold mt-1 inline-block">
              + {formatArNumber(totalOvertime, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol} إضافي
            </span>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">حالة الصرف للشهر</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {payrolls.filter((p) => p.payment_status === "paid").length} / {payrolls.length}
            </h3>
            <span className="text-[11px] text-amber-600 font-bold mt-1 inline-block">
              {payrolls.filter((p) => p.payment_status !== "paid").length} بانتظار الصرف
            </span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم المسير أو اسم الموظف..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
        >
          <option value="all">كل حالات المسير</option>
          <option value="draft">مسودة</option>
          <option value="approved">معتمد للصرف</option>
          <option value="paid">تم الصرف</option>
        </select>
      </div>

      {/* Payroll Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-bold">جاري تحميل مسير الرواتب...</p>
          </div>
        ) : payrolls.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <ReceiptText className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">لم يتم إصدار مسير رواتب لشهر {selectedMonth}/{selectedYear}</p>
            <p className="text-xs text-slate-400 mt-1">اضغط على زر &quot;توليد واحتساب مسير الرواتب&quot; لاحتساب رواتب الموظفين آلياً</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">رقم المسير</th>
                  <th className="py-3.5 px-4">الموظف</th>
                  <th className="py-3.5 px-4">الأساسي</th>
                  <th className="py-3.5 px-4">بدلات / إضافي</th>
                  <th className="py-3.5 px-4">جزاءات تأخير</th>
                  <th className="py-3.5 px-4">سلف مخصومة</th>
                  <th className="py-3.5 px-4">صافي الراتب</th>
                  <th className="py-3.5 px-4">حالة الصرف</th>
                  <th className="py-3.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {payrolls.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{rec.payroll_number}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{rec.employee?.name || "موظف"}</div>
                      <div className="text-[11px] font-mono text-slate-400">{rec.employee?.code}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                      {formatArNumber(rec.base_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#0A3A2C]">
                      +{formatArNumber(Number(rec.allowances) + Number(rec.overtime_amount), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-rose-600">
                      -{formatArNumber(rec.late_penalties, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-700">
                      -{formatArNumber(rec.advances_deducted, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-black text-slate-900 text-sm">
                      {formatArNumber(rec.net_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          rec.payment_status === "paid"
                            ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                            : rec.payment_status === "approved"
                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {rec.payment_status === "paid"
                          ? "تم الصرف"
                          : rec.payment_status === "approved"
                          ? "معتمد للصرف"
                          : "مسودة"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        {rec.payment_status === "draft" && (
                          <button
                            onClick={() => handleApprovePayroll(rec.id)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                          >
                            اعتماد
                          </button>
                        )}
                        {rec.payment_status === "approved" && (
                          <button
                            onClick={() => {
                              setPayoutTarget(rec);
                              setPayoutSafeId(safes[0]?.id ? String(safes[0].id) : "");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-[#0A3A2C]"
                          >
                            صرف من الخزينة
                          </button>
                        )}
                        {rec.payment_status === "paid" && (
                          <span className="text-[11px] text-[#0A3A2C] font-bold">
                            صرف: {rec.safe?.name_ar || rec.safe?.name || "الخزينة"}
                          </span>
                        )}
                        {rec.employee_id && (
                          <Link
                            href={`/admin/employees/${rec.employee_id}`}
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

      {/* Generate Payroll Confirmation Modal */}
      {isGenerateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>

            <h3 className="font-bold text-base text-slate-800">
              توليد واحتساب مسير الرواتب لشهر {selectedMonth} / {selectedYear}
            </h3>

            <p className="text-xs text-slate-500 leading-relaxed text-right bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
              سيقوم النظام بالعمليات الآلية التالية:
              <br />• استدعاء الراتب الأساسي لجميع الموظفين النشطين.
              <br />• فحص سجل الحضور واحتساب جزاءات التأخير وساعات العمل الإضافية.
              <br />• فحص السلف المصروفة لشهر {selectedMonth}/{selectedYear} واستقطاعها تلقائياً.
              <br />• احتساب صافي الراتب لكل موظف وإنشاء مسير قابل للاعتماد والصرف.
            </p>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsGenerateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGeneratePayroll}
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isGenerating ? "جاري الاحتساب..." : "تأكيد الاحتساب والتوليد"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payout Confirmation Modal */}
      {payoutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Banknote className="w-4 h-4 text-primary" />
              <span>صرف راتب الموظف من الخزينة</span>
            </h3>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-xs space-y-1.5">
              <p>الموظف: <span className="font-bold text-slate-900">{payoutTarget.employee?.name}</span></p>
              <p>رقم المسير: <span className="font-mono font-bold text-slate-700">{payoutTarget.payroll_number}</span></p>
              <p>الراتب الأساسي: <span className="font-mono">{formatArNumber(payoutTarget.base_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}</span></p>
              {Number(payoutTarget.advances_deducted) > 0 && (
                <p className="text-purple-700 font-bold">
                  السلف المخصومة: -{formatArNumber(payoutTarget.advances_deducted, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol} (سيتم إغلاقها تلقائياً)
                </p>
              )}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-bold text-sm text-[#0F4C3A]">
                <span>الصافي المطلوب صرفه:</span>
                <span className="font-mono text-base">{formatArNumber(payoutTarget.net_salary, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}</span>
              </div>
            </div>

            <form onSubmit={handleConfirmPay} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الخزينة المسحوب منها</label>
                <select
                  required
                  value={payoutSafeId}
                  onChange={(e) => setPayoutSafeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الخزينة --</option>
                  {safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_ar || s.name} (رصيد: {formatArNumber(s.current_balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات الصرف</label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="ملاحظات الصرف..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayoutTarget(null)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isPaying || !payoutSafeId}
                  className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#0A3A2C] transition-colors disabled:opacity-50"
                >
                  {isPaying ? "جاري الصرف..." : "تأكيد صرف الراتب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
