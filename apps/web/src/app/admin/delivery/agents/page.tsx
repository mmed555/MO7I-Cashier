"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  Truck,
  Building2,
  LayoutGrid,
  Plus,
  Search,
  Phone,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Wallet,
  Car,
  Bike,
  ShieldCheck,
  Check,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { DeliveryAgent, VehicleType, DeliveryAgentStatus, Employee } from "@mo7i/shared-types";

export default function DeliveryAgentsDirectoryPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [agents, setAgents] = useState<DeliveryAgent[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");

  // Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<DeliveryAgent | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    vehicle_type: "motorcycle" as VehicleType,
    plate_number: "",
    employee_id: "",
    commission_rate: 0,
    status: "available" as DeliveryAgentStatus,
    notes: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchAgents = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/delivery/agents?search=${encodeURIComponent(searchQuery)}&per_page=100`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      if (vehicleFilter !== "all") url += `&vehicle_type=${vehicleFilter}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAgents(data.data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter, vehicleFilter]);

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/employees?all=true`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setEmployees(data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
    fetchEmployees();
  }, [fetchAgents, fetchEmployees]);

  const handleOpenCreateModal = () => {
    setEditingAgent(null);
    setFormData({
      name: "",
      phone: "",
      vehicle_type: "motorcycle",
      plate_number: "",
      employee_id: "",
      commission_rate: 0,
      status: "available",
      notes: "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (agent: DeliveryAgent) => {
    setEditingAgent(agent);
    setFormData({
      name: agent.name,
      phone: agent.phone,
      vehicle_type: agent.vehicle_type,
      plate_number: agent.plate_number || "",
      employee_id: agent.employee_id ? String(agent.employee_id) : "",
      commission_rate: agent.commission_rate || 0,
      status: agent.status,
      notes: agent.notes || "",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const payload: any = {
        name: formData.name,
        phone: formData.phone,
        vehicle_type: formData.vehicle_type,
        plate_number: formData.plate_number || null,
        commission_rate: Number(formData.commission_rate) || 0,
        status: formData.status,
        notes: formData.notes || null,
      };

      if (formData.employee_id) {
        payload.employee_id = Number(formData.employee_id);
      } else {
        payload.employee_id = null;
      }

      const url = editingAgent
        ? `${API_BASE}/delivery/agents/${editingAgent.id}`
        : `${API_BASE}/delivery/agents`;
      const method = editingAgent ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "حدث خطأ في حفظ بيانات المندوب");
      }

      setFeedbackMsg(data.message);
      setIsModalOpen(false);
      fetchAgents();
    } catch (err: any) {
      setErrorMsg(err.message || "فشلت العملية");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (agent: DeliveryAgent) => {
    if (!confirm(`هل أنت متأكد من حذف مندوب التوصيل "${agent.name}"؟`)) return;

    try {
      const res = await fetch(`${API_BASE}/delivery/agents/${agent.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل حذف المندوب");
      }

      setFeedbackMsg(data.message);
      fetchAgents();
    } catch (err: any) {
      setErrorMsg(err.message || "فشل الحذف");
    }
  };

  const getVehicleBadge = (vehicle: string) => {
    switch (vehicle) {
      case "motorcycle":
        return "دراجة نارية (موتوسيكل)";
      case "car":
        return "سيارة ملاكي";
      case "bicycle":
        return "دراجة هوائية (عجلة)";
      case "van":
        return "سيارة فان / بضائع";
      default:
        return vehicle;
    }
  };

  const getAgentStatusBadge = (st: string) => {
    switch (st) {
      case "available":
        return <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full border border-[#BBF7D0]"><span className="size-1.5 rounded-full bg-[#22C55E] animate-pulse"></span>متاح</span>;
      case "on_delivery":
        return <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200"><span className="size-1.5 rounded-full bg-sky-500"></span>في مهمة توصيل</span>;
      case "busy":
        return <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">مشغول</span>;
      case "offline":
        return <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">غير متصل</span>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Feedback Alerts */}
      {feedbackMsg && (
        <div className="flex items-center justify-between p-4 bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] rounded-xl text-sm font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-primary" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-[#0A3A2C] hover:text-[#052E1C]">
            <X className="size-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg("")} className="text-rose-700 hover:text-rose-900">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
              <Users className="size-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">سجل ودليل مناديب وسائقي التوصيل</h1>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                إدارة ملفات الكباتن، مركبات النقل، أرقام اللوحات، عمولات التوصيل، وأرصدة العهد النقدية
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm shadow-indigo-600/30 transition-all active:scale-95"
        >
          <Plus className="size-4" />
          <span>إضافة مندوب توصيل جديد</span>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs font-bold">
        <Link
          href="/admin/delivery"
          className="pb-3 px-3 text-slate-500 hover:text-slate-800 border-b-2 border-transparent transition-colors flex items-center gap-1.5"
        >
          <LayoutGrid className="size-4" />
          <span>لوحة التوجيه (Dispatcher Board)</span>
        </Link>
        <Link
          href="/admin/delivery/agents"
          className="pb-3 px-3 border-b-2 border-indigo-600 text-indigo-700 flex items-center gap-1.5"
        >
          <Users className="size-4" />
          <span>سجل ودليل المناديب ({agents.length})</span>
        </Link>
        <Link
          href="/admin/delivery/settlements"
          className="pb-3 px-3 text-slate-500 hover:text-slate-800 border-b-2 border-transparent transition-colors flex items-center gap-1.5"
        >
          <Building2 className="size-4" />
          <span>سجل توريدات الخزينة والتسويات</span>
        </Link>
      </div>

      {/* Filters Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <Search className="size-4 absolute right-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="البحث بالاسم، الهاتف، رقم اللوحة..."
              className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:border-indigo-500 font-medium"
            />
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/50 font-medium text-slate-700"
          >
            <option value="all">كل الحالات</option>
            <option value="available">متاح</option>
            <option value="on_delivery">في مهمة توصيل</option>
            <option value="busy">مشغول</option>
            <option value="offline">غير متصل</option>
          </select>

          {/* Vehicle Filter */}
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/50 font-medium text-slate-700"
          >
            <option value="all">كل أنواع المركبات</option>
            <option value="motorcycle">دراجة نارية (موتوسيكل)</option>
            <option value="car">سيارة ملاكي</option>
            <option value="bicycle">دراجة هوائية</option>
            <option value="van">سيارة فان</option>
          </select>

          <button
            onClick={() => fetchAgents()}
            className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors"
            title="تحديث البيانات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
              <tr>
                <th className="p-3">اسم المندوب</th>
                <th className="p-3">رقم الهاتف</th>
                <th className="p-3">المركبة واللوحة</th>
                <th className="p-3">الموظف المرتبط</th>
                <th className="p-3">العمولة</th>
                <th className="p-3">الطلبات النشطة</th>
                <th className="p-3">العهدة النقدية المعلقة</th>
                <th className="p-3">الحالة</th>
                <th className="p-3">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {agents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    لا يوجد مناديب مطابقين لمعايير البحث
                  </td>
                </tr>
              ) : (
                agents.map((ag) => (
                  <tr key={ag.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-xs">
                          {ag.name.slice(0, 1)}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 block">{ag.name}</span>
                          {ag.notes && <span className="text-[10px] text-slate-400 truncate block max-w-xs">{ag.notes}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono text-slate-700">
                      <div className="flex items-center gap-1.5">
                        <Phone className="size-3 text-primary" />
                        <a href={`tel:${ag.phone}`} className="hover:underline">{ag.phone}</a>
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">
                      <div className="font-bold">{getVehicleBadge(ag.vehicle_type)}</div>
                      {ag.plate_number && (
                        <div className="text-[11px] text-slate-400 font-mono">لوحة: {ag.plate_number}</div>
                      )}
                    </td>
                    <td className="p-3">
                      {ag.employee ? (
                        <span className="text-slate-800 font-bold bg-slate-100 px-2 py-0.5 rounded-md">
                          {ag.employee.name} ({ag.employee.code || "موظف داخلي"})
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">كابتن خارجي / متعاقد</span>
                      )}
                    </td>
                    <td className="p-3 font-bold text-slate-800">
                      {ag.commission_rate > 0 ? `${ag.commission_rate} ${currencySymbol}` : "—"}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {ag.active_orders_count || 0} طلب نشط
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`font-black ${Number(ag.current_cash_balance) > 0 ? "text-rose-600" : "text-slate-500"}`}>
                        {Number(ag.current_cash_balance).toLocaleString()} {currencySymbol}
                      </span>
                    </td>
                    <td className="p-3">
                      {getAgentStatusBadge(ag.status)}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(ag)}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-indigo-600 font-bold"
                          title="تعديل المندوب"
                        >
                          <Edit2 className="size-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(ag)}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-rose-600 font-bold"
                          title="حذف المندوب"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Create / Edit Delivery Agent */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Truck className="size-4 text-indigo-600" />
                <span>{editingAgent ? "تعديل بيانات مندوب التوصيل" : "إضافة مندوب توصيل جديد"}</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs font-medium">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">اسم المندوب / السائق *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="مثال: أحمد عبد الله"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">رقم الهاتف *</label>
                  <input
                    type="text"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="05XXXXXXXX"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              {/* Vehicle Type & Plate Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">نوع المركبة *</label>
                  <select
                    value={formData.vehicle_type}
                    onChange={(e) => setFormData({ ...formData, vehicle_type: e.target.value as VehicleType })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white"
                  >
                    <option value="motorcycle">دراجة نارية</option>
                    <option value="car">سيارة ملاكي</option>
                    <option value="bicycle">دراجة هوائية</option>
                    <option value="van">سيارة فان / بضائع</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">رقم اللوحة المعدنية</label>
                  <input
                    type="text"
                    value={formData.plate_number}
                    onChange={(e) => setFormData({ ...formData, plate_number: e.target.value })}
                    placeholder="مثال: أ ب ج 1234"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Link to Employee (HR) & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">ربط بموظف من سجل الموارد البشرية</label>
                  <select
                    value={formData.employee_id}
                    onChange={(e) => {
                      const empId = e.target.value;
                      setFormData((prev) => {
                        const emp = employees.find((em) => String(em.id) === empId);
                        return {
                          ...prev,
                          employee_id: empId,
                          name: prev.name || (emp ? emp.name : ""),
                          phone: prev.phone || (emp ? emp.phone || "" : ""),
                        };
                      });
                    }}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white"
                  >
                    <option value="">-- كابتن خارجي (غير مرتبط بموظف) --</option>
                    {employees.map((em) => (
                      <option key={em.id} value={em.id}>
                        {em.name} ({em.job_title || em.code || "موظف"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">حالة المندوب الحالية *</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as DeliveryAgentStatus })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white font-bold"
                  >
                    <option value="available">متاح للرحلات</option>
                    <option value="on_delivery">في مهمة توصيل</option>
                    <option value="busy">مشغول</option>
                    <option value="offline">غير متصل / إجازة</option>
                  </select>
                </div>
              </div>

              {/* Commission Rate & Notes */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">مكافأة / عمولة التوصيل لكل طلب ({currencySymbol})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.commission_rate}
                  onChange={(e) => setFormData({ ...formData, commission_rate: parseFloat(e.target.value) || 0 })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="ملاحظات حول مناطق التغطية أو مواعيد العمل..."
                  className="w-full p-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : editingAgent ? "حفظ التعديلات" : "إضافة المندوب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
