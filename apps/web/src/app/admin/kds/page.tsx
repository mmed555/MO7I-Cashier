"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ChefHat,
  Flame,
  Coffee,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RotateCcw,
  ArrowRight,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Utensils,
  ExternalLink,
  Check,
  ChevronRight,
  Bell,
  Play,
  Layers,
  Sparkles,
  Info,
  X,
  Radio,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate } from "@/lib/store-currency";
import {
  KitchenOrder,
  KitchenOrderItem,
  KitchenOrderStatus,
  KitchenWaitStatus,
  KdsStats,
} from "@mo7i/shared-types";

// Stations definition
const STATIONS = [
  { id: "all", name: "جميع المحطات", icon: Layers },
  { id: "kitchen", name: "المطبخ الساخن", icon: ChefHat },
  { id: "grill", name: "المشويات", icon: Flame },
  { id: "beverages", name: "المشروبات والبار", icon: Coffee },
  { id: "bakery", name: "المخبوزات والحلويات", icon: Utensils },
];

export default function KitchenDisplaySystemPage() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [stats, setStats] = useState<KdsStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStation, setSelectedStation] = useState("all");
  const [selectedTab, setSelectedTab] = useState<"active" | "pending" | "preparing" | "ready" | "completed">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // New order form state
  const [newOrderForm, setNewOrderForm] = useState({
    order_number: "",
    order_type: "dine_in" as "dine_in" | "takeaway" | "delivery",
    table_number: "",
    guest_count: 2,
    waiter_name: "",
    priority: "normal" as "normal" | "urgent" | "vip",
    station: "kitchen",
    target_prep_minutes: 15,
    notes: "",
    items: [
      { item_name: "برجر مخصوص الشيف", quantity: 1, station: "kitchen", modifiers: "بدون مخلل, إكسترا صوص", notes: "" },
    ],
  });

  const prevOrdersCountRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Initialize Web Audio chime synthesizer
  const playChime = useCallback((type: "new_order" | "ready" | "item_check") => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "new_order") {
        // High upbeat double chime
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.setValueAtTime(880.0, now + 0.12); // A5
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (type === "ready") {
        // Grand bell chord
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
        osc.start(now);
        osc.stop(now + 0.6);
      } else {
        // Subtle click for item check
        osc.type = "sine";
        osc.frequency.setValueAtTime(987.77, now); // B5
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    } catch (e) {
      console.warn("Audio playback not permitted or unavailable", e);
    }
  }, [soundEnabled]);

  // Fetch KDS orders and stats
  const fetchKdsData = useCallback(async () => {
    try {
      const statusParam = selectedTab === "completed" ? "completed" : (selectedTab === "active" ? "active" : selectedTab);
      const stationParam = selectedStation !== "all" ? `&station=${selectedStation}` : "";
      const searchParam = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";

      const [ordersRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/kds/orders?status=${statusParam}${stationParam}${searchParam}`, {
          headers: getAuthHeaders(),
        }),
        fetch(`${API_BASE}/kds/stats`, {
          headers: getAuthHeaders(),
        }),
      ]);

      if (ordersRes.ok) {
        const json = await ordersRes.json();
        const incomingOrders: KitchenOrder[] = json.data || [];
        
        // Trigger sound if active orders increased
        if (selectedTab === "active" && incomingOrders.length > prevOrdersCountRef.current && prevOrdersCountRef.current > 0) {
          playChime("new_order");
        }
        prevOrdersCountRef.current = incomingOrders.length;
        setOrders(incomingOrders);
      }

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setStats(statsJson.data || null);
      }
    } catch (err) {
      console.error("Failed to fetch KDS data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedStation, selectedTab, searchQuery, playChime]);

  // Initial load and periodic polling
  useEffect(() => {
    fetchKdsData();
    const interval = setInterval(fetchKdsData, 5000);
    return () => clearInterval(interval);
  }, [fetchKdsData]);

  // SSE Live Event Stream Listener
  useEffect(() => {
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(`${API_BASE}/kds/stream?station=${selectedStation}`);
      eventSource.onopen = () => {
        setSseConnected(true);
      };
      eventSource.addEventListener("initial_snapshot", (e: MessageEvent) => {
        try {
          const snapshot = JSON.parse(e.data);
          if (Array.isArray(snapshot) && selectedTab === "active") {
            setOrders(snapshot);
          }
        } catch (err) {
          console.error("Error parsing SSE snapshot:", err);
        }
      });
      eventSource.onerror = () => {
        setSseConnected(false);
      };
    } catch (e) {
      console.warn("SSE stream unavailable, falling back to polling", e);
    }

    return () => {
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [selectedStation, selectedTab]);

  // Toggle fullscreen
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  // Bump order stage
  const handleBump = async (orderId: number) => {
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`${API_BASE}/kds/orders/${orderId}/bump`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data?.status === "ready") {
          playChime("ready");
        }
        await fetchKdsData();
      }
    } catch (e) {
      console.error("Failed to bump order:", e);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Recall order
  const handleRecall = async (orderId: number) => {
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`${API_BASE}/kds/orders/${orderId}/recall`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        await fetchKdsData();
      }
    } catch (e) {
      console.error("Failed to recall order:", e);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Toggle single item status
  const handleToggleItemStatus = async (orderId: number, itemId: number, currentStatus: string) => {
    const nextStatus = currentStatus === "ready" ? "preparing" : "ready";
    playChime("item_check");

    // Optimistic UI update
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          items: order.items.map((item) =>
            item.id === itemId ? { ...item, status: nextStatus } : item
          ),
        };
      })
    );

    try {
      const res = await fetch(`${API_BASE}/kds/items/${itemId}/status`, {
        method: "PUT",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.order_status === "ready") {
          playChime("ready");
        }
        await fetchKdsData();
      }
    } catch (e) {
      console.error("Failed to toggle item status:", e);
      fetchKdsData();
    }
  };

  // Submit new manual order
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...newOrderForm,
        items: newOrderForm.items.map((i) => ({
          ...i,
          modifiers: i.modifiers ? i.modifiers.split(",").map((s) => s.trim()).filter(Boolean) : [],
        })),
      };

      const res = await fetch(`${API_BASE}/kds/orders`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsNewOrderModalOpen(false);
        playChime("new_order");
        fetchKdsData();
      }
    } catch (err) {
      console.error("Failed to create KDS order:", err);
    }
  };

  // Helpers for wait status color styling
  const getWaitBadge = (status: KitchenWaitStatus, elapsed: number, priority: string) => {
    if (priority === "urgent" || priority === "vip") {
      return (
        <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 animate-pulse">
          <Flame className="w-3.5 h-3.5 text-rose-400" />
          {priority === "vip" ? "عاجل ومميز" : "عاجل"}
        </span>
      );
    }

    if (status === "delayed") {
      return (
        <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-red-500/20 text-red-300 border border-red-500/40 flex items-center gap-1 animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
          متأخر ({elapsed} د)
        </span>
      );
    }

    if (status === "warning") {
      return (
        <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          تحذير ({elapsed} د)
        </span>
      );
    }

    return (
      <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-[#22C55E]/20 text-[#86EFAC] border border-[#22C55E]/40 flex items-center gap-1">
        <Clock className="w-3.5 h-3.5 text-[#22C55E]" />
        في الموعد ({elapsed} د)
      </span>
    );
  };

  const getCardBorder = (waitStatus: KitchenWaitStatus, status: KitchenOrderStatus, priority: string) => {
    if (status === "ready") return "border-[#22C55E] ring-2 ring-[#22C55E]/20 bg-slate-900/90";
    if (priority === "urgent" || waitStatus === "delayed") return "border-rose-500 ring-2 ring-rose-500/30 animate-pulse bg-slate-900/90";
    if (waitStatus === "warning") return "border-amber-500 ring-1 ring-amber-500/20 bg-slate-900/90";
    return "border-slate-800 hover:border-slate-700 bg-slate-900/90";
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none antialiased">
      {/* Top Header Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-3 sticky top-0 z-40 shadow-xl">
        <div className="max-w-[1920px] mx-auto flex flex-wrap items-center justify-between gap-4">
          {/* Title & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <ChefHat className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                  شاشة المطبخ الذكية
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
                    بث مباشر
                  </span>
                </h1>
              </div>
              <p className="text-xs text-slate-400">إدارة ومتابعة تحضير الوجبات لحظياً بمؤشرات زمنية تفاعلية</p>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          {stats && (
            <div className="hidden lg:flex items-center gap-3 bg-slate-950/70 border border-slate-800/80 px-4 py-1.5 rounded-xl text-xs font-medium">
              <div className="flex items-center gap-2 pr-2 border-l border-slate-800">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-ping"></span>
                <span className="text-slate-400">النشطة:</span>
                <span className="text-blue-400 font-bold text-sm">{stats.active_orders_count}</span>
              </div>
              <div className="flex items-center gap-2 pr-2 border-l border-slate-800">
                <span className="text-slate-400">قيد التحضير:</span>
                <span className="text-amber-400 font-bold text-sm">{stats.preparing_count}</span>
              </div>
              <div className="flex items-center gap-2 pr-2 border-l border-slate-800">
                <span className="text-slate-400">جاهزة:</span>
                <span className="text-[#22C55E] font-bold text-sm">{stats.ready_count}</span>
              </div>
              <div className="flex items-center gap-2 pr-2 border-l border-slate-800">
                <span className="text-slate-400">متأخرة:</span>
                <span className={`font-bold text-sm ${stats.delayed_count > 0 ? "text-rose-400 animate-pulse" : "text-slate-400"}`}>
                  {stats.delayed_count}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-400">متوسط التحضير:</span>
                <span className="text-indigo-400 font-bold text-sm">{stats.avg_prep_minutes} د</span>
              </div>
            </div>
          )}

          {/* Control Actions & Tools */}
          <div className="flex items-center gap-2">
            {/* Live SSE indicator */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
              <span className={`w-2 h-2 rounded-full ${sseConnected ? "bg-[#22C55E] shadow-sm shadow-[#22C55E]" : "bg-amber-500 animate-pulse"}`}></span>
              <span className="text-slate-400 hidden sm:inline">{sseConnected ? "بث فوري نشط" : "تحديث تلقائي"}</span>
            </div>

            {/* Sound toggle */}
            <button
              onClick={() => {
                setSoundEnabled(!soundEnabled);
                if (!soundEnabled) playChime("item_check");
              }}
              title={soundEnabled ? "كتم التنبيهات الصوتية" : "تفعيل التنبيهات الصوتية"}
              className={`p-2 rounded-lg border transition-all ${
                soundEnabled
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20"
                  : "bg-slate-800 text-slate-500 border-slate-700 hover:text-slate-300"
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Fullscreen toggle */}
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? "إنهاء ملء الشاشة" : "عرض بملء الشاشة للتثبيت على الجدار"}
              className="p-2 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-all"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Manual refresh */}
            <button
              onClick={fetchKdsData}
              title="تحديث فوري"
              aria-label="تحديث فوري"
              className="size-10 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-amber-400" : ""}`} />
            </button>

            {/* New Kitchen Order */}
            <button
              onClick={() => setIsNewOrderModalOpen(true)}
              className="flex items-center gap-2 px-3 min-h-10 rounded-lg bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs shadow-md shadow-orange-950 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">طلب مطبخ جديد</span>
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Station & Stage Navigation */}
      <div className="bg-slate-900/60 border-b border-slate-800 px-4 py-2.5 backdrop-blur-md">
        <div className="max-w-[1920px] mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Station Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar w-full md:w-auto pb-1 md:pb-0">
            {STATIONS.map((station) => {
              const Icon = station.icon;
              const isSelected = selectedStation === station.id;
              return (
                <button
                  key={station.id}
                  onClick={() => setSelectedStation(station.id)}
                  className={`flex items-center gap-2 px-3.5 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-orange-500 text-white shadow-md shadow-orange-500/20"
                      : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {station.name}
                </button>
              );
            })}
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 w-full md:w-auto overflow-x-auto hide-scrollbar">
            <button
              onClick={() => setSelectedTab("active")}
              className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                selectedTab === "active"
                  ? "bg-slate-800 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              النشطة ({stats?.active_orders_count ?? 0})
            </button>
            <button
              onClick={() => setSelectedTab("pending")}
              className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                selectedTab === "pending"
                  ? "bg-slate-800 text-blue-400 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              انتظار ({stats?.pending_count ?? 0})
            </button>
            <button
              onClick={() => setSelectedTab("preparing")}
              className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                selectedTab === "preparing"
                  ? "bg-slate-800 text-amber-400 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              تحضير ({stats?.preparing_count ?? 0})
            </button>
            <button
              onClick={() => setSelectedTab("ready")}
              className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                selectedTab === "ready"
                  ? "bg-slate-800 text-[#22C55E] shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              جاهزة ({stats?.ready_count ?? 0})
            </button>
            <button
              onClick={() => setSelectedTab("completed")}
              className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                selectedTab === "completed"
                  ? "bg-slate-800 text-indigo-400 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              المكتملة اليوم ({stats?.completed_today_count ?? 0})
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Kitchen Order Cards */}
      <main className="flex-1 p-4 max-w-[1920px] mx-auto w-full">
        {isLoading && orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
            <RefreshCw className="w-8 h-8 text-orange-500 animate-spin" />
            <p className="text-slate-400 font-bold text-sm">جاري مزامنة شاشة تحضير الطلبات...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-8 bg-slate-900/40 rounded-2xl border border-dashed border-slate-800">
            <div className="w-16 h-16 rounded-full bg-slate-800/80 flex items-center justify-center mb-4 text-slate-500">
              <CheckCircle2 className="w-8 h-8 text-[#16A34A]" />
            </div>
            <h3 className="text-lg font-bold text-slate-200">المطبخ هادئ تماماً!</h3>
            <p className="text-sm text-slate-400 max-w-md mt-1">
              لا توجد طلبات معلقة تحت هذا التصنيف حالياً. سيتم إصدار تنبيه صوتي فوري عند إرسال طلب جديد من الكاشير.
            </p>
            <button
              onClick={() => setIsNewOrderModalOpen(true)}
              className="mt-4 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-orange-400 font-bold text-xs border border-slate-700 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              إرسال طلب تجريبي للمطبخ
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {orders.map((order) => {
              const waitStatus = order.wait_status;
              const isUrgent = order.priority === "urgent" || order.priority === "vip";
              const isReady = order.status === "ready";
              const isServed = order.status === "served";

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border shadow-lg flex flex-col overflow-hidden transition-all duration-200 ${getCardBorder(
                    waitStatus,
                    order.status,
                    order.priority
                  )}`}
                >
                  {/* Order Card Header */}
                  <div
                    className={`px-4 py-3 border-b flex items-center justify-between ${
                      isReady
                        ? "bg-[#052E1C]/40 border-[#22C55E]/30 text-[#BBF7D0]"
                        : isUrgent || waitStatus === "delayed"
                        ? "bg-rose-950/40 border-rose-500/30 text-rose-200"
                        : waitStatus === "warning"
                        ? "bg-amber-950/40 border-amber-500/30 text-amber-200"
                        : "bg-slate-800/60 border-slate-700 text-slate-200"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-black tracking-wider">
                          #{order.order_number}
                        </span>
                        {order.table_number && (
                          <span className="px-2 py-0.5 rounded bg-black/40 text-amber-300 font-bold text-xs border border-amber-500/30">
                            طاولة {order.table_number}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                        <span>{order.order_type === "dine_in" ? "صالة" : order.order_type === "takeaway" ? "سفري" : "دليفري"}</span>
                        {order.waiter_name && <span>• {order.waiter_name}</span>}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      {getWaitBadge(waitStatus, order.elapsed_minutes, order.priority)}
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatArDate(order.created_at, true)}
                      </span>
                    </div>
                  </div>

                  {/* Order Items List */}
                  <div className="p-3 flex-1 flex flex-col gap-2 bg-slate-900/60 divide-y divide-slate-800/60">
                    {order.items.map((item) => {
                      const isItemReady = item.status === "ready";
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleToggleItemStatus(order.id, item.id, item.status)}
                          className={`pt-2 first:pt-0 cursor-pointer group flex items-start justify-between gap-2 transition-all p-1.5 rounded-lg ${
                            isItemReady
                              ? "bg-[#052E1C]/20 text-slate-400 line-through opacity-75"
                              : "hover:bg-slate-800/60 text-slate-100"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            {/* Touch check box */}
                            <div
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 border transition-all ${
                                isItemReady
                                  ? "bg-[#22C55E] border-[#4ADE80] text-white"
                                  : "bg-slate-800 border-slate-700 text-transparent group-hover:border-slate-500"
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </div>

                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-black text-amber-400 text-sm">{item.quantity}x</span>
                                <span className={`text-sm font-bold ${isItemReady ? "text-slate-400" : "text-white"}`}>
                                  {item.item_name}
                                </span>
                              </div>

                              {/* Modifiers & Notes */}
                              {item.modifiers && Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {item.modifiers.map((mod, idx) => (
                                    <span
                                      key={idx}
                                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                    >
                                      {mod}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {item.notes && (
                                <p className="text-[11px] text-amber-300/90 mt-0.5 italic">
                                  ملاحظة: {item.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {order.notes && (
                      <div className="pt-2 text-[11px] text-amber-400 bg-amber-950/20 px-2 py-1.5 rounded-lg border border-amber-500/20 mt-1">
                        <span className="font-bold">توجيه: </span>
                        {order.notes}
                      </div>
                    )}
                  </div>

                  {/* Order Actions / Bump Pipeline */}
                  <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-2">
                    {/* Recall button */}
                    {(order.status === "ready" || order.status === "served") && (
                      <button
                        onClick={() => handleRecall(order.id)}
                        disabled={actionLoadingId === order.id}
                        title="استرجاع للمرحلة السابقة"
                        aria-label="استرجاع للمرحلة السابقة"
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold transition-all disabled:opacity-50"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}

                    {/* Stage Bump Action Button */}
                    <button
                      onClick={() => handleBump(order.id)}
                      disabled={actionLoadingId === order.id || isServed}
                      className={`flex-1 py-3 min-h-11 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all ${
                        order.status === "pending"
                          ? "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/40"
                          : order.status === "preparing"
                          ? "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-900/40"
                          : order.status === "ready"
                          ? "bg-primary hover:bg-[#0A3A2C] text-white shadow-[#052E1C]/40"
                          : "bg-slate-800 text-slate-500 cursor-not-allowed"
                      } disabled:opacity-50`}
                    >
                      {actionLoadingId === order.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : order.status === "pending" ? (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          بدء التحضير
                        </>
                      ) : order.status === "preparing" ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          جاهز للتسليم
                        </>
                      ) : order.status === "ready" ? (
                        <>
                          <Check className="w-4 h-4 stroke-[3]" />
                          تم التسليم (إنهاء)
                        </>
                      ) : (
                        "مكتمل"
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* New Manual Order Modal */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
              <h3 className="font-black text-base text-white flex items-center gap-2">
                <ChefHat className="w-5 h-5 text-orange-400" />
                إنشاء طلب مطبخ تجريبي / يدوي
              </h3>
              <button
                onClick={() => setIsNewOrderModalOpen(false)}
                aria-label="إغلاق"
                className="size-10 flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">رقم الطلب (اختياري)</label>
                  <input
                    type="text"
                    value={newOrderForm.order_number}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, order_number: e.target.value })}
                    placeholder="مثال: #104"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">نوع الطلب</label>
                  <select
                    value={newOrderForm.order_type}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, order_type: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-orange-500"
                  >
                    <option value="dine_in">صالة</option>
                    <option value="takeaway">استلام ذاتي</option>
                    <option value="delivery">توصيل</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">رقم الطاولة</label>
                  <input
                    type="text"
                    value={newOrderForm.table_number}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, table_number: e.target.value })}
                    placeholder="مثال: T-04"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">الأولوية</label>
                  <select
                    value={newOrderForm.priority}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, priority: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-orange-500"
                  >
                    <option value="normal">عادي</option>
                    <option value="urgent">عاجل</option>
                    <option value="vip">عاجل ومميز</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">وقت التحضير (د)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={newOrderForm.target_prep_minutes}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, target_prep_minutes: parseInt(e.target.value) || 15 })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="border border-slate-800 rounded-xl p-3 bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-orange-400">أصناف الوجبة</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewOrderForm({
                        ...newOrderForm,
                        items: [
                          ...newOrderForm.items,
                          { item_name: "مشروب غازي مثلج", quantity: 1, station: "beverages", modifiers: "", notes: "" },
                        ],
                      })
                    }
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة صنف
                  </button>
                </div>

                {newOrderForm.items.map((item, idx) => (
                  <div key={idx} className="space-y-2 border-b border-slate-800/80 pb-2 last:border-0 last:pb-0">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <input
                          type="text"
                          required
                          value={item.item_name}
                          onChange={(e) => {
                            const updated = [...newOrderForm.items];
                            updated[idx].item_name = e.target.value;
                            setNewOrderForm({ ...newOrderForm, items: updated });
                          }}
                          placeholder="اسم الصنف"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => {
                            const updated = [...newOrderForm.items];
                            updated[idx].quantity = parseFloat(e.target.value) || 1;
                            setNewOrderForm({ ...newOrderForm, items: updated });
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.modifiers}
                        onChange={(e) => {
                          const updated = [...newOrderForm.items];
                          updated[idx].modifiers = e.target.value;
                          setNewOrderForm({ ...newOrderForm, items: updated });
                        }}
                        placeholder="إضافات / تعديلات (مفصولة بفاصلة)"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-white"
                      />
                      <select
                        value={item.station}
                        onChange={(e) => {
                          const updated = [...newOrderForm.items];
                          updated[idx].station = e.target.value;
                          setNewOrderForm({ ...newOrderForm, items: updated });
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-white"
                      >
                        <option value="kitchen">المطبخ الساخن</option>
                        <option value="grill">المشويات</option>
                        <option value="beverages">المشروبات</option>
                        <option value="bakery">المخبوزات</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">ملاحظات عامة</label>
                <textarea
                  rows={2}
                  value={newOrderForm.notes}
                  onChange={(e) => setNewOrderForm({ ...newOrderForm, notes: e.target.value })}
                  placeholder="ملاحظات توجيهية لطاقم المطبخ..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs shadow-lg shadow-orange-950 flex items-center gap-2"
                >
                  <ChefHat className="w-4 h-4" />
                  إرسال الطلب للمطبخ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
