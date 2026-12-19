"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Truck,
  Users,
  Wallet,
  Clock,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Phone,
  MapPin,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Building2,
  ArrowRightLeft,
  Navigation,
  Check,
  UserCheck,
  LayoutGrid,
  ListFilter,
  AlertTriangle,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import {
  DeliveryOrder,
  DeliveryAgent,
  DeliveryStats,
  DeliveryOrderStatus,
} from "@mo7i/shared-types";

export default function DeliveryDispatcherPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [stats, setStats] = useState<DeliveryStats | null>(null);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [agents, setAgents] = useState<DeliveryAgent[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [availableInvoices, setAvailableInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");

  // Filters
  const [selectedAgentFilter, setSelectedAgentFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [targetOrderForAssign, setTargetOrderForAssign] = useState<DeliveryOrder | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");

  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [targetOrderForStatus, setTargetOrderForStatus] = useState<DeliveryOrder | null>(null);
  const [newStatus, setNewStatus] = useState<DeliveryOrderStatus>("in_transit");
  const [codCollectedAmount, setCodCollectedAmount] = useState<number>(0);
  const [failureReason, setFailureReason] = useState("");

  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [settleAgentId, setSettleAgentId] = useState<string>("");
  const [settleSafeId, setSettleSafeId] = useState<string>("");
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleNotes, setSettleNotes] = useState("");

  // Loading & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // New Order Form
  const [orderFormData, setOrderFormData] = useState({
    invoice_id: "",
    delivery_agent_id: "",
    customer_name: "",
    customer_phone: "",
    customer_address: "",
    latitude: "",
    longitude: "",
    delivery_fee: 30,
    order_amount: 0,
    notes: "",
  });

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/stats`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setStats(data.data);
      }
    } catch (err) {
      console.error("Error fetching stats:", err);
    }
  }, []);

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/agents?per_page=100`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAgents(data.data.data || []);
      }
    } catch (err) {
      console.error("Error fetching agents:", err);
    }
  }, []);

  const fetchSafes = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/treasury/safes`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setSafes(data.data || []);
      }
    } catch (err) {
      console.error("Error fetching safes:", err);
    }
  }, []);

  const fetchAvailableInvoices = async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/orders/available-invoices`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAvailableInvoices(data.data || []);
      }
    } catch (err) {
      console.error("Error fetching available invoices:", err);
    }
  };

  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/delivery/orders?search=${encodeURIComponent(searchQuery)}&per_page=100`;
      if (selectedAgentFilter !== "all") {
        url += `&delivery_agent_id=${selectedAgentFilter}`;
      }
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setOrders(data.data.data || []);
      }
    } catch (err) {
      console.error("Error fetching orders:", err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedAgentFilter]);

  useEffect(() => {
    fetchStats();
    fetchAgents();
    fetchSafes();
  }, [fetchStats, fetchAgents, fetchSafes]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Handle invoice select in new order modal
  const handleInvoiceChange = (invoiceId: string) => {
    const inv = availableInvoices.find((i) => String(i.id) === invoiceId);
    if (inv) {
      setOrderFormData((prev) => ({
        ...prev,
        invoice_id: invoiceId,
        customer_name: inv.client_name || "",
        customer_phone: inv.client_phone || "",
        order_amount: Number(inv.total_net) || 0,
        delivery_fee: Number(inv.delivery_fee) || 30,
      }));
    } else {
      setOrderFormData((prev) => ({ ...prev, invoice_id: invoiceId }));
    }
  };

  // Submit New Order
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderFormData.invoice_id) {
      setErrorMsg("يرجى اختيار فاتورة المبيعات لربطها بأمر التوصيل");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const payload: any = {
        invoice_id: Number(orderFormData.invoice_id),
        customer_name: orderFormData.customer_name,
        customer_phone: orderFormData.customer_phone,
        customer_address: orderFormData.customer_address,
        delivery_fee: Number(orderFormData.delivery_fee),
        order_amount: Number(orderFormData.order_amount),
        notes: orderFormData.notes,
      };

      if (orderFormData.delivery_agent_id) {
        payload.delivery_agent_id = Number(orderFormData.delivery_agent_id);
      }
      if (orderFormData.latitude) {
        payload.latitude = parseFloat(orderFormData.latitude);
      }
      if (orderFormData.longitude) {
        payload.longitude = parseFloat(orderFormData.longitude);
      }

      const res = await fetch(`${API_BASE}/delivery/orders`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل إنشاء أمر التوصيل");
      }

      setFeedbackMsg(data.message || "تم إنشاء أمر التوصيل بنجاح");
      setIsNewOrderModalOpen(false);
      setOrderFormData({
        invoice_id: "",
        delivery_agent_id: "",
        customer_name: "",
        customer_phone: "",
        customer_address: "",
        latitude: "",
        longitude: "",
        delivery_fee: 30,
        order_amount: 0,
        notes: "",
      });
      fetchOrders();
      fetchStats();
      fetchAgents();
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ غير متوقع");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Assign Order
  const handleAssignOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderForAssign || !selectedAgentId) return;

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/delivery/orders/${targetOrderForAssign.id}/assign`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ delivery_agent_id: Number(selectedAgentId) }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل إسناد الطلب للمندوب");
      }

      setFeedbackMsg(data.message);
      setIsAssignModalOpen(false);
      setTargetOrderForAssign(null);
      setSelectedAgentId("");
      fetchOrders();
      fetchStats();
      fetchAgents();
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Status Update
  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderForStatus) return;

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const payload: any = {
        status: newStatus,
      };
      if (newStatus === "delivered") {
        payload.cod_collected = Number(codCollectedAmount);
      }
      if (newStatus === "failed" || newStatus === "returned") {
        payload.failure_reason = failureReason;
      }

      const res = await fetch(`${API_BASE}/delivery/orders/${targetOrderForStatus.id}/status`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل تحديث حالة الطلب");
      }

      setFeedbackMsg(data.message);
      setIsStatusModalOpen(false);
      setTargetOrderForStatus(null);
      fetchOrders();
      fetchStats();
      fetchAgents();
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Safe Cash Settlement
  const handleSettleCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleAgentId || !settleSafeId || settleAmount <= 0) {
      setErrorMsg("يرجى اختيار المندوب والخزينة وتحديد مبلغ أكبر من الصفر");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/delivery/settlements`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          delivery_agent_id: Number(settleAgentId),
          safe_id: Number(settleSafeId),
          amount: Number(settleAmount),
          notes: settleNotes,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشلت عملية توريد النقدية");
      }

      setFeedbackMsg(data.message);
      setIsSettleModalOpen(false);
      setSettleAgentId("");
      setSettleSafeId("");
      setSettleAmount(0);
      setSettleNotes("");
      fetchStats();
      fetchAgents();
      fetchSafes();
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء التسوية");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Group orders for Kanban columns
  const kanbanColumns = [
    {
      id: "pending",
      title: "قيد التوجيه والإسناد",
      color: "border-amber-300 bg-amber-50/40 text-amber-900",
      badgeColor: "bg-amber-100 text-amber-800",
      orders: orders.filter((o) => o.status === "pending"),
    },
    {
      id: "dispatched",
      title: "مسندة للمندوب (جاهزة للاستلام)",
      color: "border-sky-300 bg-sky-50/40 text-sky-900",
      badgeColor: "bg-sky-100 text-sky-800",
      orders: orders.filter((o) => o.status === "dispatched"),
    },
    {
      id: "in_transit",
      title: "جاري التوصيل بالطريق",
      color: "border-indigo-300 bg-indigo-50/40 text-indigo-900",
      badgeColor: "bg-indigo-100 text-indigo-800",
      orders: orders.filter((o) => o.status === "in_transit"),
    },
    {
      id: "delivered",
      title: "تم التسليم وتحصيل المبلغ",
      color: "border-[#86EFAC] bg-[#ECFDF5]/40 text-[#052E1C]",
      badgeColor: "bg-[#DCFCE7] text-[#0F4C3A]",
      orders: orders.filter((o) => o.status === "delivered"),
    },
    {
      id: "failed_returned",
      title: "تعذر التسليم / مرتجع",
      color: "border-rose-300 bg-rose-50/40 text-rose-900",
      badgeColor: "bg-rose-100 text-rose-800",
      orders: orders.filter((o) => o.status === "failed" || o.status === "returned" || o.status === "cancelled"),
    },
  ];

  const getStatusBadge = (status: DeliveryOrderStatus) => {
    switch (status) {
      case "pending":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-200">قيد التوجيه</span>;
      case "dispatched":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">تم التوجيه</span>;
      case "in_transit":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">بالطريق للعميل</span>;
      case "delivered":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#DCFCE7] text-[#0F4C3A] border border-[#BBF7D0]">تم التسليم والتحصيل</span>;
      case "failed":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-rose-100 text-rose-800 border border-rose-200">فشل التسليم</span>;
      case "returned":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-red-100 text-red-800 border border-red-200">مرتجع للمتجر</span>;
      case "cancelled":
        return <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-slate-100 text-slate-800 border border-slate-200">ملغي</span>;
      default:
        return null;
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
        return <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A3A2C] bg-[#ECFDF5] px-2 py-0.5 rounded-full border border-[#BBF7D0]"><span className="size-1.5 rounded-full bg-[#22C55E] animate-pulse"></span>متاح</span>;
      case "on_delivery":
        return <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200"><span className="size-1.5 rounded-full bg-sky-500"></span>في مهمة توصيل</span>;
      case "busy":
        return <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">مشغول</span>;
      case "offline":
        return <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">غير متصل</span>;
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

      {/* Top Header & Navigation Tabs */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
              <Truck className="size-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">إدارة التوصيل وتوجيه المناديب الميداني (Dispatcher)</h1>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                لوحة التحكم اللوجستية، تعيين الطلبات، تتبع حركة المناديب، وتسوية العهد النقدية مع الخزائن
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div data-tour="delivery-header-actions" className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              fetchAvailableInvoices();
              setIsNewOrderModalOpen(true);
            }}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm shadow-indigo-600/30 transition-all active:scale-95"
          >
            <Plus className="size-4" />
            <span>أمر توصيل جديد</span>
          </button>

          <button
            onClick={() => setIsSettleModalOpen(true)}
            className="inline-flex items-center gap-2 bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm shadow-[#0F4C3A]/30 transition-all active:scale-95"
          >
            <Wallet className="size-4" />
            <span>تسوية نقدية للخزينة</span>
          </button>

          <Link
            href="/delivery/driver"
            target="_blank"
            className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95"
          >
            <Navigation className="size-4" />
            <span>شاشة السائق المتنقلة</span>
            <ExternalLink className="size-3 opacity-70" />
          </Link>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs font-bold">
        <Link
          href="/admin/delivery"
          className="pb-3 px-3 border-b-2 border-indigo-600 text-indigo-700 flex items-center gap-1.5"
        >
          <LayoutGrid className="size-4" />
          <span>لوحة التوجيه (Dispatcher Board)</span>
        </Link>
        <Link
          href="/admin/delivery/agents"
          className="pb-3 px-3 text-slate-500 hover:text-slate-800 border-b-2 border-transparent transition-colors flex items-center gap-1.5"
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

      {/* Operational Summary Metrics Bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">إجمالي المناديب</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xl font-black text-slate-900">{stats.total_agents}</span>
              <Users className="size-4 text-indigo-500" />
            </div>
            <div className="flex items-center gap-2 mt-1 text-[10px] font-bold text-slate-500">
              <span className="text-primary font-bold">{`${stats.available_agents} متاح`}</span>
              <span>•</span>
              <span className="text-sky-600 font-bold">{`${stats.on_delivery_agents} بالطريق`}</span>
            </div>
          </div>

          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">طلبات قيد التوجيه</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xl font-black text-amber-600">{stats.pending_orders}</span>
              <Clock className="size-4 text-amber-500" />
            </div>
            <span className="text-[10px] text-slate-400 font-medium mt-1 block">بانتظار الإسناد للمندوب</span>
          </div>

          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">جاري التوصيل</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xl font-black text-indigo-600">{stats.in_transit_orders + stats.dispatched_orders}</span>
              <Truck className="size-4 text-indigo-500" />
            </div>
            <span className="text-[10px] text-indigo-600 font-bold mt-1 block">{stats.in_transit_orders} بالطريق حالياً</span>
          </div>

          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">تم تسليمه اليوم</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xl font-black text-primary">{stats.delivered_today}</span>
              <CheckCircle2 className="size-4 text-[#16A34A]" />
            </div>
            <span className="text-[10px] text-[#0A3A2C] font-bold mt-1 block">مكتمل وناجح</span>
          </div>

          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">نقدية بعهدة المناديب (COD)</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-lg font-black text-rose-600">{Number(stats.total_cash_in_custody).toLocaleString()} <span className="text-[11px] font-bold">{currencySymbol}</span></span>
              <Wallet className="size-4 text-rose-500" />
            </div>
            <span className="text-[10px] text-slate-500 font-medium mt-1 block">مبالغ محصلة لم تورد</span>
          </div>

          <div className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">تم توريده للخزينة اليوم</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-lg font-black text-primary">{Number(stats.total_settled_today).toLocaleString()} <span className="text-[11px] font-bold">{currencySymbol}</span></span>
              <Building2 className="size-4 text-[#16A34A]" />
            </div>
            <span className="text-[10px] text-[#0A3A2C] font-bold mt-1 block">تسويات نقدية مقبوضة</span>
          </div>
        </div>
      )}

      {/* Control Strip & Filters */}
      <div data-tour="delivery-filters-bar" className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <Search className="size-4 absolute right-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="رقم الأوردر، الفاتورة، العميل، الهاتف..."
              className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:border-indigo-500 font-medium"
            />
          </div>

          {/* Courier Filter */}
          <select
            value={selectedAgentFilter}
            onChange={(e) => setSelectedAgentFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/50 font-medium text-slate-700 focus:outline-hidden focus:border-indigo-500"
          >
            <option value="all">كل المناديب ({agents.length})</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.name} ({ag.status === "available" ? "متاح" : ag.status === "on_delivery" ? "بالطريق" : ag.status})
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              fetchOrders();
              fetchStats();
            }}
            className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors"
            title="تحديث البيانات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* View Switcher: Kanban vs Table */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-end sm:self-auto">
          <button
            onClick={() => setViewMode("kanban")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              viewMode === "kanban" ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <LayoutGrid className="size-3.5" />
            <span>لوحة كانبان (Kanban)</span>
          </button>
          <button
            onClick={() => setViewMode("table")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              viewMode === "table" ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ListFilter className="size-3.5" />
            <span>جدول تفصيلي</span>
          </button>
        </div>
      </div>

      {/* Available Couriers Strip */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <Users className="size-4 text-indigo-600" />
            <span>حالة المناديب الميدانيين المتصلين</span>
          </h2>
          <Link href="/admin/delivery/agents" className="text-[11px] font-bold text-indigo-600 hover:underline">
            عرض وتعديل الدليل الكامل &larr;
          </Link>
        </div>
        <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-thin">
          {agents.length === 0 ? (
            <p className="text-xs text-slate-400">لا يوجد مناديب مسجلين بعد. انقر على &quot;دليل المناديب&quot; لإضافة سائقين.</p>
          ) : (
            agents.map((ag) => (
              <div
                key={ag.id}
                className="shrink-0 flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-indigo-300 transition-all text-xs"
              >
                <div className="size-8 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-xs">
                  {ag.name.slice(0, 1)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">{ag.name}</span>
                    {getAgentStatusBadge(ag.status)}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                    <span>{getVehicleBadge(ag.vehicle_type)}</span>
                    <span>•</span>
                    <span className="font-bold text-rose-600">عهدة: {Number(ag.current_cash_balance).toLocaleString()} {currencySymbol}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Kanban Board View */}
      {viewMode === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-start">
          {kanbanColumns.map((col) => (
            <div key={col.id} className="bg-slate-100/70 rounded-2xl p-3 border border-slate-200/80 space-y-3">
              {/* Column Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="text-xs font-black text-slate-800">{col.title}</span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${col.badgeColor}`}>
                  {col.orders.length}
                </span>
              </div>

              {/* Order Cards */}
              <div className="space-y-2.5 max-h-[calc(100vh-320px)] overflow-y-auto pr-0.5 scrollbar-thin">
                {col.orders.length === 0 ? (
                  <div className="p-4 text-center rounded-xl border border-dashed border-slate-300 text-slate-400 text-xs">
                    لا توجد طلبات في هذه الحالة
                  </div>
                ) : (
                  col.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all space-y-2.5"
                    >
                      {/* Top Row: Order ID & Fee */}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                          {ord.delivery_order_number}
                        </span>
                        <span className="font-bold text-slate-700">
                          {Number(ord.total_to_collect).toLocaleString()} {currencySymbol}
                        </span>
                      </div>

                      {/* Invoice Link */}
                      <div className="text-[11px] text-slate-500 font-medium">
                        فاتورة: <span className="font-mono text-slate-700 font-bold">{ord.invoice?.invoice_no}</span>
                      </div>

                      {/* Customer Info */}
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-slate-800">{ord.customer_name || "عميل بدون اسم"}</div>
                        {ord.customer_phone && (
                          <div className="flex items-center gap-1.5 text-slate-600 text-[11px]">
                            <Phone className="size-3 text-primary" />
                            <a href={`tel:${ord.customer_phone}`} className="hover:underline font-mono">
                              {ord.customer_phone}
                            </a>
                          </div>
                        )}
                        {ord.customer_address && (
                          <div className="flex items-start gap-1 text-slate-500 text-[11px] line-clamp-2">
                            <MapPin className="size-3 shrink-0 text-rose-500 mt-0.5" />
                            <span>{ord.customer_address}</span>
                          </div>
                        )}
                      </div>

                      {/* Assigned Driver */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        {ord.agent ? (
                          <div className="flex items-center gap-1 text-slate-700 font-bold">
                            <Truck className="size-3 text-indigo-600" />
                            <span>{ord.agent.name}</span>
                          </div>
                        ) : (
                          <span className="text-amber-600 font-bold">غير مسند لمندوب</span>
                        )}

                        {ord.status === "pending" ? (
                          <button
                            onClick={() => {
                              setTargetOrderForAssign(ord);
                              setSelectedAgentId(ord.delivery_agent_id ? String(ord.delivery_agent_id) : "");
                              setIsAssignModalOpen(true);
                            }}
                            className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            توجيه لمندوب &larr;
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setTargetOrderForStatus(ord);
                              setNewStatus(ord.status === "dispatched" ? "in_transit" : ord.status === "in_transit" ? "delivered" : ord.status);
                              setCodCollectedAmount(ord.total_to_collect);
                              setIsStatusModalOpen(true);
                            }}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            تغيير الحالة
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Detailed Table View */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="p-3">رقم الأوردر</th>
                  <th className="p-3">الفاتورة</th>
                  <th className="p-3">العميل</th>
                  <th className="p-3">العنوان</th>
                  <th className="p-3">المندوب المسند</th>
                  <th className="p-3">قيمة الأوردر + التوصيل</th>
                  <th className="p-3">المحصل (COD)</th>
                  <th className="p-3">الحالة</th>
                  <th className="p-3">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {isLoading && <TableSkeleton columns={9} rows={5} cellClassName="p-3" />}
                {!isLoading && orders.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      <EmptyState
                        icon={Truck}
                        title="لا توجد أوامر توصيل"
                        description="أنشئ أمر توصيل من فاتورة مبيعات معلّقة، أو عيّن مندوباً وتابع التحصيل (COD)."
                        actionLabel="إنشاء أمر توصيل"
                        onAction={() => setIsNewOrderModalOpen(true)}
                      />
                    </td>
                  </tr>
                ) : (
                  !isLoading &&
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3 font-mono font-bold text-indigo-700">
                        {ord.delivery_order_number}
                      </td>
                      <td className="p-3 font-mono text-slate-700">
                        {ord.invoice?.invoice_no}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-800">{ord.customer_name || "—"}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{ord.customer_phone || "—"}</div>
                      </td>
                      <td className="p-3 text-slate-600 max-w-xs truncate">
                        {ord.customer_address || "—"}
                      </td>
                      <td className="p-3 font-bold text-slate-800">
                        {ord.agent ? ord.agent.name : <span className="text-amber-600">غير مسند</span>}
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {Number(ord.total_to_collect).toLocaleString()} {currencySymbol}
                        <span className="text-[10px] text-slate-400 block font-normal">(خدمة: {ord.delivery_fee} {currencySymbol})</span>
                      </td>
                      <td className="p-3 font-bold text-primary">
                        {Number(ord.cod_collected).toLocaleString()} {currencySymbol}
                      </td>
                      <td className="p-3">
                        {getStatusBadge(ord.status)}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setTargetOrderForAssign(ord);
                              setSelectedAgentId(ord.delivery_agent_id ? String(ord.delivery_agent_id) : "");
                              setIsAssignModalOpen(true);
                            }}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-indigo-600 font-bold"
                            title="إسناد/تغيير المندوب"
                          >
                            <Truck className="size-4" />
                          </button>
                          <button
                            onClick={() => {
                              setTargetOrderForStatus(ord);
                              setNewStatus(ord.status);
                              setCodCollectedAmount(ord.total_to_collect);
                              setIsStatusModalOpen(true);
                            }}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-700 font-bold"
                            title="تحديث الحالة"
                          >
                            <RefreshCw className="size-4" />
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
      )}

      {/* MODAL: New Delivery Order */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Truck className="size-4 text-indigo-600" />
                <span>إنشاء أمر توصيل جديد من فاتورة مبيعات</span>
              </h3>
              <button onClick={() => setIsNewOrderModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-5 space-y-4 text-xs font-medium">
              {/* Select Invoice */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  اختر فاتورة المبيعات المطلوب توصيلها *
                </label>
                <select
                  value={orderFormData.invoice_id}
                  onChange={(e) => handleInvoiceChange(e.target.value)}
                  required
                  className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white"
                >
                  <option value="">-- اختر الفاتورة من القائمة المتاحة --</option>
                  {availableInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_no} | العميل: {inv.client_name} | الإجمالي: {inv.total_net} {currencySymbol}
                    </option>
                  ))}
                </select>
                {availableInvoices.length === 0 && (
                  <p className="text-[11px] text-amber-600 mt-1">لا توجد فواتير مبيعات معلقة جاهزة للتوصيل حالياً.</p>
                )}
              </div>

              {/* Assign to Agent */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  إسناد لمندوب التوصيل (اختياري)
                </label>
                <select
                  value={orderFormData.delivery_agent_id}
                  onChange={(e) => setOrderFormData({ ...orderFormData, delivery_agent_id: e.target.value })}
                  className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white"
                >
                  <option value="">-- ترك الطلب قيد التوجيه (لاحقاً) --</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({getVehicleBadge(ag.vehicle_type)}) - {ag.status === "available" ? "متاح" : "مشغول"}
                    </option>
                  ))}
                </select>
              </div>

              {/* Customer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">اسم العميل</label>
                  <input
                    type="text"
                    value={orderFormData.customer_name}
                    onChange={(e) => setOrderFormData({ ...orderFormData, customer_name: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">رقم هاتف العميل</label>
                  <input
                    type="text"
                    value={orderFormData.customer_phone}
                    onChange={(e) => setOrderFormData({ ...orderFormData, customer_phone: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              {/* Address */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">عنوان التوصيل بالتفصيل</label>
                <textarea
                  rows={2}
                  value={orderFormData.customer_address}
                  onChange={(e) => setOrderFormData({ ...orderFormData, customer_address: e.target.value })}
                  placeholder="المنطقة، الشارع، رقم العمارة، الطابق، الشقة، علامة مميزة..."
                  className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              {/* Financials: Order Amount & Delivery Fee */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">مبلغ الأوردر ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={orderFormData.order_amount}
                    onChange={(e) => setOrderFormData({ ...orderFormData, order_amount: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">تكلفة خدمة التوصيل ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={orderFormData.delivery_fee}
                    onChange={(e) => setOrderFormData({ ...orderFormData, delivery_fee: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
                <div className="sm:col-span-2 text-right font-black text-indigo-700">
                  إجمالي المبلغ المطلوب تحصيله عند الباب: {(Number(orderFormData.order_amount) + Number(orderFormData.delivery_fee)).toLocaleString()} {currencySymbol}
                </div>
              </div>

              {/* GPS Coordinates (Optional) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1 text-[11px]">خط العرض (Latitude)</label>
                  <input
                    type="text"
                    value={orderFormData.latitude}
                    onChange={(e) => setOrderFormData({ ...orderFormData, latitude: e.target.value })}
                    placeholder="e.g. 30.0444"
                    className="w-full p-2 rounded-xl border border-slate-300 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1 text-[11px]">خط الطول (Longitude)</label>
                  <input
                    type="text"
                    value={orderFormData.longitude}
                    onChange={(e) => setOrderFormData({ ...orderFormData, longitude: e.target.value })}
                    placeholder="e.g. 31.2357"
                    className="w-full p-2 rounded-xl border border-slate-300 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الإنشاء..." : "حفظ وإنشاء أمر التوصيل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Assign Order to Courier */}
      {isAssignModalOpen && targetOrderForAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Truck className="size-4 text-indigo-600" />
                <span>إسناد الطلب {targetOrderForAssign.delivery_order_number} لمندوب</span>
              </h3>
              <button onClick={() => setIsAssignModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleAssignOrder} className="p-5 space-y-4 text-xs font-medium">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1 text-slate-700">
                <div>العميل: <span className="font-bold">{targetOrderForAssign.customer_name}</span></div>
                <div>العنوان: <span className="font-bold">{targetOrderForAssign.customer_address || "—"}</span></div>
                <div>المبلغ المطلوب: <span className="font-black text-indigo-700">{Number(targetOrderForAssign.total_to_collect).toLocaleString()} {currencySymbol}</span></div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">اختر المندوب الميداني *</label>
                <select
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white"
                >
                  <option value="">-- اختر مناديب التوصيل --</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({getVehicleBadge(ag.vehicle_type)}) — {ag.status === "available" ? "متاح للرحلة" : "مشغول حالياً"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedAgentId}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الإسناد..." : "تأكيد التوجيه"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Update Order Status */}
      {isStatusModalOpen && targetOrderForStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <RefreshCw className="size-4 text-indigo-600" />
                <span>تحديث حالة الطلب {targetOrderForStatus.delivery_order_number}</span>
              </h3>
              <button onClick={() => setIsStatusModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleStatusUpdate} className="p-5 space-y-4 text-xs font-medium">
              <div>
                <label className="block text-slate-700 font-bold mb-1">الحالة الجديدة *</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as DeliveryOrderStatus)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-indigo-500 bg-white font-bold"
                >
                  <option value="dispatched">تم التوجيه (Dispatched)</option>
                  <option value="in_transit">جاري التوصيل بالطريق (In Transit)</option>
                  <option value="delivered">تم التسليم وتحصيل المبلغ (Delivered)</option>
                  <option value="failed">تعذر التسليم (Failed)</option>
                  <option value="returned">مرتجع للمتجر (Returned)</option>
                  <option value="cancelled">إلغاء الطلب (Cancelled)</option>
                </select>
              </div>

              {newStatus === "delivered" && (
                <div className="p-3 bg-[#ECFDF5] rounded-xl border border-[#BBF7D0] space-y-2">
                  <label className="block text-[#052E1C] font-bold">المبلغ النقدي المحصل من العميل ({currencySymbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={codCollectedAmount}
                    onChange={(e) => setCodCollectedAmount(parseFloat(e.target.value) || 0)}
                    required
                    className="w-full p-2 rounded-xl border border-[#86EFAC] bg-white font-black text-[#0F4C3A]"
                  />
                  <p className="text-[11px] text-[#0A3A2C]">
                    سيتم إضافة هذا المبلغ تلقائياً إلى رصيد عهدة المندوب ({targetOrderForStatus.agent?.name}) لحين توريده للخزينة.
                  </p>
                </div>
              )}

              {(newStatus === "failed" || newStatus === "returned") && (
                <div>
                  <label className="block text-slate-700 font-bold mb-1">سبب تعذر التسليم أو الارتجاع</label>
                  <input
                    type="text"
                    value={failureReason}
                    onChange={(e) => setFailureReason(e.target.value)}
                    placeholder="مثال: العميل لا يرد على الهاتف، العنوان غير واضح، رفض الاستلام..."
                    className="w-full p-2 rounded-xl border border-slate-300"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التحديث..." : "تأكيد التحديث"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Settle Courier Cash to Safe */}
      {isSettleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-[#ECFDF5]">
              <h3 className="text-sm font-black text-[#052E1C] flex items-center gap-2">
                <Wallet className="size-4 text-primary" />
                <span>توريد نقدية تحصيل دليفري من مندوب إلى الخزينة</span>
              </h3>
              <button onClick={() => setIsSettleModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSettleCash} className="p-5 space-y-4 text-xs font-medium">
              {/* Select Courier */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">اختر المندوب المورد *</label>
                <select
                  value={settleAgentId}
                  onChange={(e) => {
                    setSettleAgentId(e.target.value);
                    const ag = agents.find((a) => String(a.id) === e.target.value);
                    if (ag) {
                      setSettleAmount(Number(ag.current_cash_balance) || 0);
                    }
                  }}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-primary bg-white"
                >
                  <option value="">-- اختر المندوب --</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} | رصيد العهدة النقدية: {Number(ag.current_cash_balance).toLocaleString()} {currencySymbol}
                    </option>
                  ))}
                </select>
              </div>

              {/* Select Safe */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">الخزينة المستلمة للنقدية *</label>
                <select
                  value={settleSafeId}
                  onChange={(e) => setSettleSafeId(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:border-primary bg-white"
                >
                  <option value="">-- اختر الخزينة --</option>
                  {safes.map((sf) => (
                    <option key={sf.id} value={sf.id}>
                      {sf.name_ar || sf.name || sf.code} (الرصيد: {Number(sf.current_balance).toLocaleString()} {currencySymbol})
                    </option>
                  ))}
                </select>
              </div>

              {/* Settle Amount */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">المبلغ المورد نقداً ({currencySymbol}) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(parseFloat(e.target.value) || 0)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-black text-slate-900 text-sm"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">ملاحظات وسند التوريد</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="مثال: توريد نقدية أوردرات وردية الصباح كاملة"
                  className="w-full p-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSettleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !settleAgentId || !settleSafeId || settleAmount <= 0}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التوريد..." : "تأكيد إيداع النقدية بالخزينة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
