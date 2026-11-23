"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Clock,
  Users,
  Calendar,
  Search,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  X,
  LogIn,
  LogOut,
  Edit,
  Wallet,
  Receipt,
  FileText,
  Building2,
  AlertCircle,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { AttendanceLog, Employee } from "@mo7i/shared-types";

export default function AttendancePage() {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Quick Action Modals
  const [isClockInOpen, setIsClockInOpen] = useState(false);
  const [isClockOutOpen, setIsClockOutOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  // Form states
  const [targetEmployeeId, setTargetEmployeeId] = useState<string>("");
  const [clockInDate, setClockInDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [clockInTime, setClockInTime] = useState<string>("");
  const [shiftStart, setShiftStart] = useState<string>("09:00");

  const [clockOutDate, setClockOutDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [clockOutTime, setClockOutTime] = useState<string>("");

  const [manualData, setManualData] = useState({
    employee_id: "",
    date: new Date().toISOString().split("T")[0],
    clock_in: "",
    clock_out: "",
    work_hours: 8,
    late_minutes: 0,
    overtime_minutes: 0,
    status: "present",
    notes: "",
  });

  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load Employees for Dropdown
  const fetchEmployeesList = async () => {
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

  // Load Attendance Logs
  const fetchAttendance = async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/attendance?date=${selectedDate}`;
      if (employeeFilter !== "all") url += `&employee_id=${employeeFilter}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setLogs(data.data.data || data.data || []);
      }
    } catch (err) {
      console.error("Error fetching attendance:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeesList();
  }, []);

  useEffect(() => {
    fetchAttendance();
  }, [selectedDate, employeeFilter, statusFilter, searchQuery]);

  // Handle Clock In
  const handleClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmployeeId) return;

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const payload: any = {
        employee_id: parseInt(targetEmployeeId, 10),
        date: clockInDate,
        shift_start: shiftStart,
      };
      if (clockInTime) {
        payload.clock_in = `${clockInDate} ${clockInTime}:00`;
      }

      const res = await fetch(`${API_BASE}/attendance/clock-in`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل تسجيل الحضور");
      }

      setFeedbackMsg(data.message || "تم تسجيل الحضور بنجاح");
      setIsClockInOpen(false);
      fetchAttendance();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء تسجيل الحضور");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Clock Out
  const handleClockOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmployeeId) return;

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const payload: any = {
        employee_id: parseInt(targetEmployeeId, 10),
        date: clockOutDate,
      };
      if (clockOutTime) {
        payload.clock_out = `${clockOutDate} ${clockOutTime}:00`;
      }

      const res = await fetch(`${API_BASE}/attendance/clock-out`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل تسجيل الانصراف");
      }

      setFeedbackMsg(data.message || "تم تسجيل الانصراف بنجاح");
      setIsClockOutOpen(false);
      fetchAttendance();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء تسجيل الانصراف");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Manual Attendance
  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualData.employee_id) return;

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const payload = {
        employee_id: parseInt(manualData.employee_id, 10),
        date: manualData.date,
        clock_in: manualData.clock_in ? `${manualData.date} ${manualData.clock_in}:00` : null,
        clock_out: manualData.clock_out ? `${manualData.date} ${manualData.clock_out}:00` : null,
        work_hours: parseFloat(manualData.work_hours.toString()) || 0,
        late_minutes: parseInt(manualData.late_minutes.toString(), 10) || 0,
        overtime_minutes: parseInt(manualData.overtime_minutes.toString(), 10) || 0,
        status: manualData.status,
        notes: manualData.notes,
      };

      const res = await fetch(`${API_BASE}/attendance/manual`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل حفظ السجل يدوياً");
      }

      setFeedbackMsg("تم حفظ وتعديل سجل الحضور بنجاح");
      setIsManualModalOpen(false);
      fetchAttendance();
      setTimeout(() => setFeedbackMsg(""), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء الحفظ");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stats calculation
  const presentCount = logs.filter((l) => l.status === "present" || l.status === "late").length;
  const lateCount = logs.filter((l) => l.status === "late" || l.late_minutes > 0).length;
  const totalLateMinutes = logs.reduce((sum, l) => sum + (l.late_minutes || 0), 0);
  const totalOvertimeMinutes = logs.reduce((sum, l) => sum + (l.overtime_minutes || 0), 0);
  const totalWorkHours = logs.reduce((sum, l) => sum + (Number(l.work_hours) || 0), 0);

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback Banner */}
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center justify-between">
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
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800">سجل الحضور والانصراف والورديات</h1>
            <p className="text-xs text-slate-500">تسجيل حضور وانصراف الموظفين، احتساب التأخيرات وساعات العمل الإضافية</p>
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
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-600 text-white shadow-xs"
          >
            <Clock className="w-4 h-4" />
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
            <p className="text-xs font-bold text-slate-500">الحاضرون اليوم</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">{presentCount}</h3>
            <span className="text-[11px] text-emerald-600 font-bold mt-1 inline-block">سجلات حضور مسجلة</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">ساعات العمل المحتسبة</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">
              {totalWorkHours.toFixed(1)} <span className="text-xs font-bold text-slate-500">ساعة</span>
            </h3>
            <span className="text-[11px] text-blue-600 font-bold mt-1 inline-block">
              + {Math.round(totalOvertimeMinutes / 60)} ساعة إضافية
            </span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">حالات التأخير</p>
            <h3 className="text-2xl font-black text-amber-600 mt-1">{lateCount}</h3>
            <span className="text-[11px] text-rose-600 font-bold mt-1 inline-block">
              إجمالي {totalLateMinutes} دقيقة تأخير
            </span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <p className="text-xs font-bold text-slate-500">إجراءات سريعة</p>
          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={() => {
                setTargetEmployeeId(employees[0]?.id ? String(employees[0].id) : "");
                setErrorMsg("");
                setIsClockInOpen(true);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 text-white text-xs font-bold py-2 rounded-xl hover:bg-emerald-700 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>حضور</span>
            </button>
            <button
              onClick={() => {
                setTargetEmployeeId(employees[0]?.id ? String(employees[0].id) : "");
                setErrorMsg("");
                setIsClockOutOpen(true);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 bg-rose-600 text-white text-xs font-bold py-2 rounded-xl hover:bg-rose-700 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>انصراف</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Actions Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap flex-1 items-center gap-3 w-full md:w-auto">
          <div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          >
            <option value="all">كل الموظفين</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.code})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          >
            <option value="all">كل الحالات</option>
            <option value="present">حاضر في الموعد</option>
            <option value="late">متأخر</option>
            <option value="absent">غائب</option>
            <option value="excused">إجازة / عذر</option>
          </select>

          <button
            onClick={() => fetchAttendance()}
            className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
            title="تحديث"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={() => {
            setManualData({
              employee_id: employees[0]?.id ? String(employees[0].id) : "",
              date: selectedDate,
              clock_in: "09:00",
              clock_out: "17:00",
              work_hours: 8,
              late_minutes: 0,
              overtime_minutes: 0,
              status: "present",
              notes: "",
            });
            setErrorMsg("");
            setIsManualModalOpen(true);
          }}
          className="w-full md:w-auto flex items-center justify-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>إدخال يدوي / تسوية حضور</span>
        </button>
      </div>

      {/* Attendance Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-bold">جاري تحميل سجل الحضور...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Clock className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">لا يوجد سجلات حضور لهذا التاريخ</p>
            <p className="text-xs text-slate-400 mt-1">سجل حضور الموظفين عبر أزرار الحضور والانصراف السريعة</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="py-3.5 px-4">الموظف</th>
                  <th className="py-3.5 px-4">التاريخ</th>
                  <th className="py-3.5 px-4">وقت الحضور</th>
                  <th className="py-3.5 px-4">وقت الانصراف</th>
                  <th className="py-3.5 px-4">ساعات العمل</th>
                  <th className="py-3.5 px-4">دقائق التأخير</th>
                  <th className="py-3.5 px-4">الإضافي</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{log.employee?.name || "موظف"}</div>
                      <div className="text-[11px] font-mono text-slate-400">{log.employee?.code}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600">{log.date}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-700">
                      {log.clock_in ? new Date(log.clock_in).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-rose-700">
                      {log.clock_out ? new Date(log.clock_out).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {Number(log.work_hours) > 0 ? `${Number(log.work_hours).toFixed(1)} س` : "—"}
                    </td>
                    <td className="py-3.5 px-4">
                      {log.late_minutes > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          {log.late_minutes} دقيقة
                        </span>
                      ) : (
                        <span className="text-slate-400 font-mono">0</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {log.overtime_minutes > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          +{log.overtime_minutes} دقيقة
                        </span>
                      ) : (
                        <span className="text-slate-400 font-mono">0</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === "present"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : log.status === "late"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {log.status === "present"
                          ? "حاضر في الموعد"
                          : log.status === "late"
                          ? "متأخر"
                          : log.status === "absent"
                          ? "غائب"
                          : "إجازة"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">{log.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Clock In Modal */}
      {isClockInOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <LogIn className="w-4 h-4 text-emerald-600" />
                <span>تسجيل حضور موظف (Clock In)</span>
              </h3>
              <button onClick={() => setIsClockInOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleClockIn} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اختر الموظف</label>
                <select
                  required
                  value={targetEmployeeId}
                  onChange={(e) => setTargetEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الموظف --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code}) - {emp.job_title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    required
                    value={clockInDate}
                    onChange={(e) => setClockInDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">بداية الوردية الرسمية</label>
                  <input
                    type="time"
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  وقت الحضور الفعلي (اتركه فارغاً للتوقيت الحالي)
                </label>
                <input
                  type="time"
                  value={clockInTime}
                  onChange={(e) => setClockInTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsClockInOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التسجيل..." : "تأكيد تسجيل الحضور"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clock Out Modal */}
      {isClockOutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <LogOut className="w-4 h-4 text-rose-600" />
                <span>تسجيل انصراف موظف (Clock Out)</span>
              </h3>
              <button onClick={() => setIsClockOutOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleClockOut} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اختر الموظف</label>
                <select
                  required
                  value={targetEmployeeId}
                  onChange={(e) => setTargetEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الموظف --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code}) - {emp.job_title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                <input
                  type="date"
                  required
                  value={clockOutDate}
                  onChange={(e) => setClockOutDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  وقت الانصراف الفعلي (اتركه فارغاً للتوقيت الحالي)
                </label>
                <input
                  type="time"
                  value={clockOutTime}
                  onChange={(e) => setClockOutTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsClockOutOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التسجيل..." : "تأكيد تسجيل الانصراف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Entry Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Edit className="w-4 h-4 text-slate-700" />
                <span>إدخال وتعديل يدوي لحضور الموظف</span>
              </h3>
              <button onClick={() => setIsManualModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleManualSave} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموظف</label>
                <select
                  required
                  value={manualData.employee_id}
                  onChange={(e) => setManualData({ ...manualData, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="">-- اختر الموظف --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    required
                    value={manualData.date}
                    onChange={(e) => setManualData({ ...manualData, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة الحضور</label>
                  <select
                    value={manualData.status}
                    onChange={(e) => setManualData({ ...manualData, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    <option value="present">حاضر في الموعد</option>
                    <option value="late">متأخر</option>
                    <option value="absent">غائب</option>
                    <option value="excused">إجازة / عذر</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">وقت الحضور</label>
                  <input
                    type="time"
                    value={manualData.clock_in}
                    onChange={(e) => setManualData({ ...manualData, clock_in: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">وقت الانصراف</label>
                  <input
                    type="time"
                    value={manualData.clock_out}
                    onChange={(e) => setManualData({ ...manualData, clock_out: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ساعات العمل</label>
                  <input
                    type="number"
                    step="0.1"
                    value={manualData.work_hours}
                    onChange={(e) => setManualData({ ...manualData, work_hours: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">دقائق التأخير</label>
                  <input
                    type="number"
                    value={manualData.late_minutes}
                    onChange={(e) => setManualData({ ...manualData, late_minutes: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">دقائق الإضافي</label>
                  <input
                    type="number"
                    value={manualData.overtime_minutes}
                    onChange={(e) => setManualData({ ...manualData, overtime_minutes: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={manualData.notes}
                  onChange={(e) => setManualData({ ...manualData, notes: e.target.value })}
                  placeholder="ملاحظات الحضور أو أسباب التأخير/الغياب..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : "حفظ السجل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
