"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Wrench,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Printer,
  ShieldCheck,
  Smartphone,
  Laptop,
  AlertTriangle,
  ArrowRight,
  Eye,
  Calendar,
  User,
  DollarSign,
  Activity,
  Layers,
  ChevronRight,
  RefreshCw,
  QrCode,
} from "lucide-react";
import type { MaintenanceTicket, MaintenanceTicketStats, MaintenanceTicketStatus } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { ThermalSlipModal } from "@/components/maintenance/thermal-slip";

// Sample mock data for offline/preview
const MOCK_TICKETS: MaintenanceTicket[] = [
  {
    id: 1,
    tenant_id: 1,
    ticket_number: "MT-20261123-0001",
    customer_name: "م. محمد عبد الرحمن",
    customer_phone: "0551234567",
    device_type: "smartphone",
    brand: "Apple",
    model: "iPhone 14 Pro",
    serial_number: "IMEI356789123456789",
    color: "ذهبي",
    reported_fault: "تفريغ شحن البطارية بسرعة وتوقف الجهاز فجأة عند 20%",
    diagnosis_notes: "صحة البطارية 72%، تحتاج لاستبدال ببطارية أصلية مع برمجة النسبة",
    status: "in_progress",
    priority: "urgent",
    cost_estimate: 280,
    labor_cost: 80,
    parts_cost: 200,
    total_price: 280,
    paid_amount: 100,
    payment_status: "partial",
    warranty_duration_days: 90,
    technician_name: "المهندس كريم حسام",
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    tenant_id: 1,
    ticket_number: "MT-20261123-0002",
    customer_name: "سارة عبد الله",
    customer_phone: "0509876543",
    device_type: "laptop",
    brand: "Dell",
    model: "XPS 15 9520",
    serial_number: "DLXPS987456",
    color: "فضي",
    reported_fault: "حرارة مرتفعة جداً وصوت مروحة التبريد صاخب مع بطء في الأداء",
    diagnosis_notes: "المعجون الحراري جاف تماماً وتراكم غبار كثيف على مبدد الحرارة",
    status: "ready_for_pickup",
    priority: "normal",
    cost_estimate: 150,
    labor_cost: 150,
    parts_cost: 0,
    total_price: 150,
    paid_amount: 150,
    payment_status: "paid",
    warranty_duration_days: 30,
    technician_name: "المهندس أحمد سمير",
    created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    tenant_id: 1,
    ticket_number: "MT-20261123-0003",
    customer_name: "خالد المحمود",
    customer_phone: "0543322110",
    device_type: "tablet",
    brand: "Samsung",
    model: "Galaxy Tab S8",
    serial_number: "SM-X700-112233",
    color: "رمادي داكن",
    reported_fault: "كسر في الشاشة الخارجية بالزاوية العلوية",
    diagnosis_notes: null,
    status: "diagnosing",
    priority: "normal",
    cost_estimate: 420,
    labor_cost: 100,
    parts_cost: 0,
    total_price: 100,
    paid_amount: 0,
    payment_status: "unpaid",
    warranty_duration_days: 60,
    technician_name: "المهندس كريم حسام",
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 4,
    tenant_id: 1,
    ticket_number: "MT-20261122-0012",
    customer_name: "عمر فاروق",
    customer_phone: "0567788990",
    device_type: "printer",
    brand: "HP",
    model: "LaserJet Pro M404dn",
    serial_number: "VNC3K99881",
    color: "أبيض",
    reported_fault: "حشر ورق متكرر ولا تسحب الورق من الدرج الرئيسي",
    diagnosis_notes: "بكرات سحب الورق تالفة ومتآكلة، تم استبدالها وتجربة 50 ورقة بنجاح",
    status: "delivered",
    priority: "low",
    cost_estimate: 180,
    labor_cost: 80,
    parts_cost: 100,
    total_price: 180,
    paid_amount: 180,
    payment_status: "paid",
    warranty_duration_days: 60,
    technician_name: "المهندس أحمد سمير",
    created_at: new Date(Date.now() - 3600000 * 48).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 12).toISOString(),
    delivered_at: new Date(Date.now() - 3600000 * 12).toISOString(),
  },
];

const STATUS_MAP: Record<MaintenanceTicketStatus, { label: string; color: string; border: string }> = {
  received: { label: "تم الاستلام", color: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300", border: "border-amber-300 dark:border-amber-700" },
  diagnosing: { label: "قيد الفحص", color: "bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300", border: "border-blue-300 dark:border-blue-700" },
  quoted: { label: "عرض السعر", color: "bg-purple-50 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300", border: "border-purple-300 dark:border-purple-700" },
  approved: { label: "تمت الموافقة", color: "bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300", border: "border-indigo-300 dark:border-indigo-700" },
  in_progress: { label: "جاري الإصلاح", color: "bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-300", border: "border-cyan-300 dark:border-cyan-700" },
  ready_for_pickup: { label: "جاهز للاستلام", color: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300", border: "border-emerald-300 dark:border-emerald-700" },
  delivered: { label: "تم التسليم", color: "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300", border: "border-neutral-300 dark:border-neutral-700" },
  unrepairable: { label: "تعذر الإصلاح", color: "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300", border: "border-rose-300 dark:border-rose-700" },
  cancelled: { label: "ملغاة", color: "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400", border: "border-neutral-300 dark:border-neutral-700" },
};

export default function MaintenanceTicketsPage() {
  const [tickets, setTickets] = useState<MaintenanceTicket[]>(MOCK_TICKETS);
  const [stats, setStats] = useState<MaintenanceTicketStats>({
    total: 4,
    received: 0,
    diagnosing: 1,
    quoted: 0,
    approved: 0,
    in_progress: 1,
    ready_for_pickup: 1,
    delivered: 1,
    unrepairable: 0,
    cancelled: 0,
    total_revenue: 180,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [deviceFilter, setDeviceFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTicketForSlip, setSelectedTicketForSlip] = useState<MaintenanceTicket | null>(null);

  const fetchTickets = async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/maintenance-tickets?`;
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (deviceFilter !== "all") params.append("device_type", deviceFilter);

      const [ticketsRes, statsRes] = await Promise.all([
        fetch(`${url}${params.toString()}`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/maintenance-tickets/stats`, { headers: getAuthHeaders() }),
      ]);

      if (ticketsRes.ok) {
        const json = await ticketsRes.json();
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          setTickets(json.data);
        }
      }

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        if (statsJson.data) {
          setStats(statsJson.data);
        }
      }
    } catch (e) {
      console.error("Failed to load maintenance tickets from API, using fallback data", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [statusFilter, deviceFilter]);

  const filteredTickets = tickets.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (deviceFilter !== "all" && t.device_type !== deviceFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      t.ticket_number.toLowerCase().includes(s) ||
      t.customer_name.toLowerCase().includes(s) ||
      t.customer_phone.includes(s) ||
      (t.serial_number && t.serial_number.toLowerCase().includes(s)) ||
      t.brand.toLowerCase().includes(s) ||
      t.model.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-6 p-4 md:p-8" dir="rtl">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
              <Wrench className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-neutral-900 dark:text-white">
                إدارة الصيانة والورشة وتتبع الضمانات
              </h1>
              <p className="text-sm text-neutral-500">
                تسجيل استلام الأجهزة، متابعة مراحل الفحص والإصلاح، استهلاك قطع الغيار، وشهادات الضمان
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/maintenance/warranty"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-700 shadow-xs hover:bg-neutral-50 active:scale-95 transition-all dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            فحص وإدارة الضمانات
          </Link>

          <Link
            href="/admin/maintenance/new"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" />
            استلام جهاز صيانة جديد
          </Link>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between text-neutral-500">
            <span className="text-xs font-semibold">إجمالي التذاكر</span>
            <Activity className="h-4 w-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-neutral-900 dark:text-white">
            {stats.total}
          </div>
          <p className="mt-1 text-[11px] text-neutral-400">جميع أجهزة الورشة</p>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 shadow-xs dark:border-blue-900/30 dark:bg-blue-950/20">
          <div className="flex items-center justify-between text-blue-700 dark:text-blue-300">
            <span className="text-xs font-semibold">قيد الفحص والتشخيص</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-blue-900 dark:text-blue-100">
            {stats.diagnosing + stats.received}
          </div>
          <p className="mt-1 text-[11px] text-blue-600 dark:text-blue-400">بانتظار تقرير المهندس</p>
        </div>

        <div className="rounded-2xl border border-cyan-100 bg-cyan-50/50 p-4 shadow-xs dark:border-cyan-900/30 dark:bg-cyan-950/20">
          <div className="flex items-center justify-between text-cyan-700 dark:text-cyan-300">
            <span className="text-xs font-semibold">جاري الإصلاح بالورشة</span>
            <Wrench className="h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-cyan-900 dark:text-cyan-100">
            {stats.in_progress}
          </div>
          <p className="mt-1 text-[11px] text-cyan-600 dark:text-cyan-400">قيد العمل والتركيب</p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 shadow-xs dark:border-emerald-900/30 dark:bg-emerald-950/20">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
            <span className="text-xs font-semibold">جاهز للاستلام</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-900 dark:text-emerald-100">
            {stats.ready_for_pickup}
          </div>
          <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">تم إشعار العميل</p>
        </div>

        <div className="col-span-2 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs sm:col-span-1 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between text-neutral-500">
            <span className="text-xs font-semibold">إيرادات الأجهزة المسلّمة</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {Number(stats.total_revenue || 0).toFixed(0)} <span className="text-xs font-normal text-neutral-400">ر.س</span>
          </div>
          <p className="mt-1 text-[11px] text-neutral-400">أجور العمل وقطع الغيار</p>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold">
            {[
              { id: "all", label: "الكل" },
              { id: "received", label: "تم الاستلام" },
              { id: "diagnosing", label: "قيد الفحص" },
              { id: "in_progress", label: "جاري الإصلاح" },
              { id: "ready_for_pickup", label: "جاهز للاستلام" },
              { id: "delivered", label: "تم التسليم" },
              { id: "unrepairable", label: "تعذر الإصلاح" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  statusFilter === tab.id
                    ? "bg-amber-500 text-white shadow-xs"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[280px]">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم التذكرة، العميل، الهاتف، أو السيريال..."
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 pr-9 pl-4 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Maintenance Tickets Table */}
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50/75 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-800/50 dark:text-neutral-400">
              <tr>
                <th className="py-3 px-4 font-bold">رقم التذكرة</th>
                <th className="py-3 px-4 font-bold">العميل والجوال</th>
                <th className="py-3 px-4 font-bold">الجهاز والسيريال</th>
                <th className="py-3 px-4 font-bold">العطل والشكوى</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold">التكلفة والمدفوع</th>
                <th className="py-3 px-4 font-bold">الفني والضمان</th>
                <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-neutral-400">
                    <Wrench className="mx-auto h-8 w-8 opacity-40 mb-2" />
                    لا توجد تذاكر صيانة مطابقة لخيارات البحث المحددة
                  </td>
                </tr>
              ) : (
                filteredTickets.map((ticket) => {
                  const statusConf = STATUS_MAP[ticket.status] || STATUS_MAP.received;
                  return (
                    <tr
                      key={ticket.id}
                      className="hover:bg-neutral-50/60 transition-colors dark:hover:bg-neutral-800/40"
                    >
                      {/* Ticket Number & Date */}
                      <td className="py-3 px-4">
                        <Link
                          href={`/admin/maintenance/${ticket.id}`}
                          className="font-bold text-amber-600 hover:underline dark:text-amber-400 font-sans"
                        >
                          {ticket.ticket_number}
                        </Link>
                        <p className="text-[10px] text-neutral-400 mt-0.5">
                          {new Date(ticket.created_at).toLocaleDateString("ar-SA")}
                        </p>
                      </td>

                      {/* Customer Info */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-neutral-900 dark:text-white">
                          {ticket.customer_name}
                        </div>
                        <p className="text-[11px] text-neutral-500 font-sans" dir="ltr">
                          {ticket.customer_phone}
                        </p>
                      </td>

                      {/* Device & Serial */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-neutral-800 dark:text-neutral-200">
                          {ticket.brand} {ticket.model}
                        </div>
                        {ticket.serial_number && (
                          <span className="inline-block rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-mono text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 mt-0.5">
                            {ticket.serial_number}
                          </span>
                        )}
                      </td>

                      {/* Defect Description */}
                      <td className="py-3 px-4 max-w-[220px]">
                        <p className="line-clamp-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                          {ticket.reported_fault}
                        </p>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-bold ${statusConf.color} ${statusConf.border}`}
                        >
                          {statusConf.label}
                        </span>
                      </td>

                      {/* Total Price & Payment */}
                      <td className="py-3 px-4 font-sans">
                        <div className="font-bold text-neutral-900 dark:text-white">
                          {Number(ticket.total_price || ticket.cost_estimate || 0).toFixed(2)} ر.س
                        </div>
                        <p className="text-[10px] text-emerald-600 font-semibold">
                          مدفوع: {Number(ticket.paid_amount || 0).toFixed(2)} ر.س
                        </p>
                      </td>

                      {/* Technician & Warranty */}
                      <td className="py-3 px-4">
                        <div className="text-[11px] text-neutral-700 dark:text-neutral-300">
                          {ticket.technician_name || "غير محدد"}
                        </div>
                        {ticket.warranty_duration_days > 0 && (
                          <div className="flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 mt-0.5">
                            <ShieldCheck className="h-3 w-3" />
                            <span>ضمان {ticket.warranty_duration_days} يوم</span>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Thermal Print Slip */}
                          <button
                            onClick={() => setSelectedTicketForSlip(ticket)}
                            title="طباعة إيصال الاستلام الحراري"
                            className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                          >
                            <Printer className="h-4 w-4" />
                          </button>

                          {/* View & Edit Details */}
                          <Link
                            href={`/admin/maintenance/${ticket.id}`}
                            title="متابعة تذكرة الصيانة وإدارة الإصلاح"
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 hover:bg-amber-500 hover:text-white transition-all dark:bg-amber-500/20 dark:text-amber-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>متابعة</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Thermal Slip Modal */}
      {selectedTicketForSlip && (
        <ThermalSlipModal
          ticket={selectedTicketForSlip}
          onClose={() => setSelectedTicketForSlip(null)}
          slipType={selectedTicketForSlip.status === "delivered" ? "delivery" : "intake"}
        />
      )}
    </div>
  );
}
