"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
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
  Plus,
  RefreshCw,
  Utensils,
  Check,
  Play,
  Layers,
  X,
  Trash2,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { formatArDate } from "@/lib/store-currency";
import type {
  KitchenOrder,
  KitchenOrderStatus,
  KitchenWaitStatus,
  KdsStats,
} from "@mo7i/shared-types";

const STATIONS = [
  { id: "all", name: "جميع المحطات", icon: Layers },
  { id: "kitchen", name: "المطبخ الساخن", icon: ChefHat },
  { id: "grill", name: "المشويات", icon: Flame },
  { id: "beverages", name: "المشروبات والبار", icon: Coffee },
  { id: "bakery", name: "المخبوزات والحلويات", icon: Utensils },
];

type NewOrderFormItem = {
  item_name: string;
  quantity: number;
  station: string;
  modifiers: string;
  notes: string;
};

const createDefaultOrderForm = () => ({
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
    {
      item_name: "",
      quantity: 1,
      station: "kitchen",
      modifiers: "",
      notes: "",
    },
  ] as NewOrderFormItem[],
});

function formatQty(value: number | string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "1";
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export default function KitchenDisplaySystemPage() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [stats, setStats] = useState<KdsStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [actionError, setActionError] = useState("");
  const [selectedStation, setSelectedStation] = useState("all");
  const [selectedTab, setSelectedTab] = useState<
    "active" | "pending" | "preparing" | "ready" | "completed"
  >("active");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(true);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [createError, setCreateError] = useState("");
  const [newOrderForm, setNewOrderForm] = useState(createDefaultOrderForm);
  const [, setClockTick] = useState(0);

  const seenActiveIdsRef = useRef<Set<number> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const createInFlightRef = useRef(false);

  // Close audio context cleanly on unmount
  useEffect(() => {
    return () => {
      fetchAbortRef.current?.abort();
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Sync fullscreen state when exited via Esc
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Light clock tick every 30s so elapsed labels refresh smoothly
  useEffect(() => {
    const t = window.setInterval(() => setClockTick((v) => v + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Close modal on Escape
  useEffect(() => {
    if (!isNewOrderModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsNewOrderModalOpen(false);
        setCreateError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewOrderModalOpen]);

  const playChime = useCallback(
    (type: "new_order" | "ready" | "item_check", forcePlay = false) => {
      if (!forcePlay && !soundEnabled) return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioContextRef.current || audioContextRef.current.state === "closed") {
          audioContextRef.current = new AudioCtx();
        }
        const ctx = audioContextRef.current;
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === "new_order") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.setValueAtTime(880.0, now + 0.12);
          gain.gain.setValueAtTime(0.28, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.start(now);
          osc.stop(now + 0.45);
        } else if (type === "ready") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.setValueAtTime(659.25, now + 0.1);
          osc.frequency.setValueAtTime(783.99, now + 0.2);
          gain.gain.setValueAtTime(0.35, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
          osc.start(now);
          osc.stop(now + 0.6);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(987.77, now);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          osc.start(now);
          osc.stop(now + 0.1);
        }
      } catch {
        // Audio playback unavailable in current browser policy
      }
    },
    [soundEnabled],
  );

  // Authenticated polling with AbortController & station-scoped stats
  const fetchKdsData = useCallback(async () => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const stationQuery =
        selectedStation !== "all" ? `station=${encodeURIComponent(selectedStation)}` : "";
      const ordersParams = new URLSearchParams({ status: selectedTab });
      if (selectedStation !== "all") ordersParams.set("station", selectedStation);

      const [ordersRes, statsRes] = await Promise.all([
        authFetch(`/api/kds/orders?${ordersParams.toString()}`, {
          signal: controller.signal,
        }),
        authFetch(`/api/kds/stats${stationQuery ? `?${stationQuery}` : ""}`, {
          signal: controller.signal,
        }),
      ]);

      if (controller.signal.aborted) return;

      if (!ordersRes.ok) {
        setIsLiveConnected(false);
        setFetchError("تعذر تحديث طلبات المطبخ من الخادم.");
        return;
      }

      const json = await ordersRes.json();
      const incomingOrders: KitchenOrder[] = Array.isArray(json?.data) ? json.data : [];

      if (selectedTab === "active") {
        const nextIds = new Set(incomingOrders.map((o) => o.id));
        if (seenActiveIdsRef.current !== null) {
          let hasNewOrder = false;
          for (const id of nextIds) {
            if (!seenActiveIdsRef.current.has(id)) {
              hasNewOrder = true;
              break;
            }
          }
          if (hasNewOrder) playChime("new_order");
        }
        seenActiveIdsRef.current = nextIds;
      }

      setOrders(incomingOrders);
      setIsLiveConnected(true);
      setFetchError("");

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setStats(statsJson?.data || null);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
      setIsLiveConnected(false);
      setFetchError("تعذر الاتصال بشاشة المطبخ. سيتم إعادة المحاولة تلقائياً.");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedStation, selectedTab, playChime]);

  useEffect(() => {
    void fetchKdsData();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchKdsData();
      }
    }, 4000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchKdsData();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchKdsData]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleBump = async (orderId: number) => {
    setActionLoadingId(orderId);
    setActionError("");
    try {
      const res = await authFetch(`/api/kds/orders/${orderId}/bump`, {
        method: "POST",
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        setActionError(errJson?.message || "تعذر تحديث حالة الطلب.");
        return;
      }
      const json = await res.json();
      if (json?.data?.status === "ready") {
        playChime("ready");
      }
      await fetchKdsData();
    } catch {
      setActionError("تعذر الاتصال بالخادم لتحديث الطلب.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRecall = async (orderId: number) => {
    setActionLoadingId(orderId);
    setActionError("");
    try {
      const res = await authFetch(`/api/kds/orders/${orderId}/recall`, {
        method: "POST",
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        setActionError(errJson?.message || "تعذر استرجاع الطلب.");
        return;
      }
      await fetchKdsData();
    } catch {
      setActionError("تعذر الاتصال بالخادم لاسترجاع الطلب.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleItemStatus = async (
    orderId: number,
    itemId: number,
    currentStatus: string,
  ) => {
    const previousOrders = orders;
    const nextStatus = currentStatus === "ready" ? "preparing" : "ready";
    setActionError("");
    playChime("item_check");

    setOrders((prev) =>
      prev.map((order) =>
        order.id !== orderId
          ? order
          : {
              ...order,
              items: order.items.map((item) =>
                item.id === itemId ? { ...item, status: nextStatus } : item,
              ),
            },
      ),
    );

    try {
      const res = await authFetch(`/api/kds/items/${itemId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        setOrders(previousOrders);
        const errJson = await res.json().catch(() => null);
        setActionError(errJson?.message || "تعذر تحديث حالة الصنف.");
        return;
      }
      const json = await res.json();
      if (json?.order_status === "ready") {
        playChime("ready");
      }
      await fetchKdsData();
    } catch {
      setOrders(previousOrders);
      setActionError("تعذر الاتصال بالخادم لتحديث حالة الصنف.");
    }
  };

  const closeNewOrderModal = () => {
    setIsNewOrderModalOpen(false);
    setCreateError("");
    setNewOrderForm(createDefaultOrderForm());
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createInFlightRef.current) return;

    const cleanItems = newOrderForm.items
      .map((i) => ({
        ...i,
        item_name: i.item_name.trim(),
        quantity: Number(i.quantity) > 0 ? Number(i.quantity) : 1,
        modifiers: i.modifiers
          ? i.modifiers
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        notes: i.notes.trim(),
      }))
      .filter((i) => i.item_name.length > 0);

    if (cleanItems.length === 0) {
      setCreateError("أضف صنفاً واحداً على الأقل مع كتابة اسمه.");
      return;
    }

    createInFlightRef.current = true;
    setIsCreatingOrder(true);
    setCreateError("");
    try {
      const res = await authFetch("/api/kds/orders", {
        method: "POST",
        body: JSON.stringify({
          ...newOrderForm,
          order_number: newOrderForm.order_number.trim() || undefined,
          table_number: newOrderForm.table_number.trim() || undefined,
          waiter_name: newOrderForm.waiter_name.trim() || undefined,
          notes: newOrderForm.notes.trim() || undefined,
          items: cleanItems,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setCreateError(json?.message || "تعذر إنشاء طلب المطبخ.");
        return;
      }

      closeNewOrderModal();
      playChime("new_order");
      await fetchKdsData();
    } catch {
      setCreateError("تعذر الاتصال بالخادم لإرسال الطلب.");
    } finally {
      createInFlightRef.current = false;
      setIsCreatingOrder(false);
    }
  };

  const getWaitBadge = (status: KitchenWaitStatus, elapsed: number, priority: string) => {
    if (priority === "urgent" || priority === "vip") {
      return (
        <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40 flex items-center gap-1">
          <Flame className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          {priority === "vip" ? "عاجل ومميز" : "عاجل"}
        </span>
      );
    }
    if (status === "delayed") {
      return (
        <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40 flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          متأخر ({Math.max(0, elapsed)} د)
        </span>
      );
    }
    if (status === "warning") {
      return (
        <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          تحذير ({Math.max(0, elapsed)} د)
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-[#ECFDF5] dark:bg-[#22C55E]/20 text-[#0F4C3A] dark:text-[#86EFAC] border border-[#BBF7D0] dark:border-[#22C55E]/40 flex items-center gap-1">
        <Clock className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E]" />
        في الموعد ({Math.max(0, elapsed)} د)
      </span>
    );
  };

  const getCardBorder = (
    waitStatus: KitchenWaitStatus,
    status: KitchenOrderStatus,
    priority: string,
  ) => {
    if (status === "ready") {
      return "border-[#22C55E] ring-1 ring-[#22C55E]/30 bg-white dark:bg-slate-900";
    }
    if (priority === "urgent" || priority === "vip" || waitStatus === "delayed") {
      return "border-rose-400 dark:border-rose-500 ring-1 ring-rose-400/30 bg-white dark:bg-slate-900";
    }
    if (waitStatus === "warning") {
      return "border-amber-400 dark:border-amber-500 ring-1 ring-amber-400/25 bg-white dark:bg-slate-900";
    }
    return "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900";
  };

  return (
    <div className="min-h-[calc(100dvh-5rem)] bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
      {/* Header Bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F4C3A] flex items-center justify-center shadow-xs shrink-0">
              <ChefHat className="w-5 h-5 text-[#F6C667]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  شاشة المطبخ الذكية (KDS)
                </h1>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#0F4C3A]/50 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#BBF7D0] dark:border-[#22C55E]/30">
                  {isLiveConnected ? "مزامنة مباشرة" : "انقطع الاتصال"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                متابعة وتحضير الطلبات لحظياً بمؤشرات الوقت والأولوية
              </p>
            </div>
          </div>

          {/* Metrics Strip */}
          {stats && (
            <div className="hidden xl:flex items-center gap-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-4 py-1.5 rounded-xl text-xs font-medium">
              <div className="flex items-center gap-1.5 pe-3 border-e border-slate-200 dark:border-slate-800">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-slate-500 dark:text-slate-400">النشطة:</span>
                <span className="text-blue-600 dark:text-blue-400 font-black font-mono text-sm">
                  {stats.active_orders_count}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pe-3 border-e border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">قيد التحضير:</span>
                <span className="text-amber-600 dark:text-amber-400 font-black font-mono text-sm">
                  {stats.preparing_count}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pe-3 border-e border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">جاهزة:</span>
                <span className="text-[#16A34A] dark:text-[#4ADE80] font-black font-mono text-sm">
                  {stats.ready_count}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pe-3 border-e border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">متأخرة:</span>
                <span
                  className={`font-black font-mono text-sm ${
                    stats.delayed_count > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {stats.delayed_count}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">متوسط التحضير:</span>
                <span className="text-[#0F4C3A] dark:text-[#4ADE80] font-black font-mono text-sm">
                  {stats.avg_prep_minutes} د
                </span>
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playChime("item_check", true);
              }}
              aria-label={soundEnabled ? "كتم التنبيهات الصوتية" : "تفعيل التنبيهات الصوتية"}
              title={soundEnabled ? "كتم التنبيهات الصوتية" : "تفعيل التنبيهات الصوتية"}
              className={`size-11 flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                soundEnabled
                  ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/45 text-[#0F4C3A] dark:text-[#4ADE80] border-[#22C55E]/40"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "إنهاء ملء الشاشة" : "وضع ملء الشاشة"}
              title={isFullscreen ? "إنهاء ملء الشاشة" : "عرض بملء الشاشة"}
              className="size-11 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void fetchKdsData()}
              aria-label="تحديث فوري"
              title="تحديث فوري"
              className="size-11 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#0F4C3A] dark:text-[#4ADE80]" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateError("");
                setIsNewOrderModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">طلب مطبخ جديد</span>
            </button>
          </div>
        </div>
      </header>

      {/* Station & Status Filter Bar */}
      <div className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {STATIONS.map((station) => {
              const Icon = station.icon;
              const isSelected = selectedStation === station.id;
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => setSelectedStation(station.id)}
                  className={`flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {station.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-white dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {[
              { id: "active" as const, label: `النشطة (${stats?.active_orders_count ?? 0})`, activeCls: "bg-[#0F4C3A] text-white" },
              { id: "pending" as const, label: `انتظار (${stats?.pending_count ?? 0})`, activeCls: "bg-blue-600 text-white" },
              { id: "preparing" as const, label: `تحضير (${stats?.preparing_count ?? 0})`, activeCls: "bg-amber-600 text-white" },
              { id: "ready" as const, label: `جاهزة (${stats?.ready_count ?? 0})`, activeCls: "bg-[#16A34A] text-white" },
              { id: "completed" as const, label: `المكتملة (${stats?.completed_today_count ?? 0})`, activeCls: "bg-slate-700 text-white" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={`px-3 min-h-10 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTab === tab.id
                    ? tab.activeCls
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inline Error Banner */}
      {(fetchError || actionError) && (
        <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError || fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError("");
              void fetchKdsData();
            }}
            className="underline cursor-pointer shrink-0"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Orders Grid */}
      <div className="flex-1 p-4">
        {isLoading && orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[45vh] gap-3">
            <RefreshCw className="w-8 h-8 text-[#0F4C3A] dark:text-[#4ADE80] animate-spin" />
            <p className="text-slate-500 dark:text-slate-400 font-bold text-sm">
              جاري مزامنة شاشة تحضير الطلبات...
            </p>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[45vh] text-center p-8 bg-white dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
            <div className="w-16 h-16 rounded-full bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-[#16A34A] dark:text-[#4ADE80]" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              المطبخ هادئ تماماً!
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1">
              لا توجد طلبات تحت هذا التصنيف حالياً. سيتم إصدار تنبيه صوتي فوري عند وصول طلب جديد.
            </p>
            <button
              type="button"
              onClick={() => setIsNewOrderModalOpen(true)}
              className="mt-4 min-h-11 px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white font-bold text-xs transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              إرسال طلب يدوي للمطبخ
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {orders.map((order) => {
              const waitStatus = order.wait_status;
              const isUrgent = order.priority === "urgent" || order.priority === "vip";
              const isReady = order.status === "ready";
              const isServed = order.status === "served";
              const isCancelled = order.status === "cancelled";

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border shadow-xs flex flex-col overflow-hidden transition-all ${getCardBorder(
                    waitStatus,
                    order.status,
                    order.priority,
                  )}`}
                >
                  {/* Card Header */}
                  <div
                    className={`px-4 py-3 border-b flex items-start justify-between gap-2 ${
                      isReady
                        ? "bg-[#ECFDF5] dark:bg-[#052E1C]/50 border-[#BBF7D0] dark:border-[#22C55E]/30"
                        : isUrgent || waitStatus === "delayed"
                          ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30"
                          : waitStatus === "warning"
                            ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-500/30"
                            : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          dir="ltr"
                          className="font-mono text-base font-black tracking-wider text-slate-900 dark:text-white"
                        >
                          #{order.order_number}
                        </span>
                        {order.table_number && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-black/40 text-amber-900 dark:text-[#F6C667] font-bold text-xs border border-amber-300 dark:border-[#F6C667]/30">
                            طاولة {order.table_number}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>
                          {order.order_type === "dine_in"
                            ? "صالة"
                            : order.order_type === "takeaway"
                              ? "سفري"
                              : "توصيل"}
                        </span>
                        {order.waiter_name && <span>• {order.waiter_name}</span>}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {getWaitBadge(waitStatus, order.elapsed_minutes, order.priority)}
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                        {formatArDate(order.created_at, true)}
                      </span>
                    </div>
                  </div>

                  {/* Items List */}
                  <div className="p-3 flex-1 flex flex-col gap-1.5 divide-y divide-slate-100 dark:divide-slate-800/80">
                    {order.items.map((item) => {
                      const isItemReady = item.status === "ready";
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={isItemReady}
                          disabled={isCancelled || isServed}
                          onClick={() =>
                            void handleToggleItemStatus(order.id, item.id, item.status)
                          }
                          className={`w-full text-start pt-2 first:pt-0 cursor-pointer disabled:cursor-default group flex items-start gap-2.5 transition-colors p-2 rounded-xl min-h-11 ${
                            isItemReady
                              ? "bg-[#ECFDF5]/60 dark:bg-[#052E1C]/25 text-slate-500 dark:text-slate-400 line-through"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 border transition-colors ${
                              isItemReady
                                ? "bg-[#22C55E] border-[#16A34A] text-white"
                                : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent group-hover:border-[#0F4C3A]"
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className="font-black font-mono text-[#0F4C3A] dark:text-[#F6C667] text-sm"
                              >
                                {formatQty(item.quantity)}×
                              </span>
                              <span
                                className={`text-sm font-bold ${
                                  isItemReady
                                    ? "text-slate-400 dark:text-slate-500"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {item.item_name}
                              </span>
                            </div>

                            {item.modifiers &&
                              Array.isArray(item.modifiers) &&
                              item.modifiers.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {item.modifiers.map((mod, idx) => (
                                    <span
                                      key={idx}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-500/30"
                                    >
                                      {mod}
                                    </span>
                                  ))}
                                </div>
                              )}

                            {item.notes && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                                ملاحظة: {item.notes}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {order.notes && (
                      <div className="pt-2 text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-2 rounded-lg border border-amber-200 dark:border-amber-500/30 mt-1">
                        <span className="font-bold">توجيه: </span>
                        {order.notes}
                      </div>
                    )}
                  </div>

                  {/* Action Footer */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    {(order.status === "ready" || order.status === "served") && (
                      <button
                        type="button"
                        onClick={() => void handleRecall(order.id)}
                        disabled={actionLoadingId === order.id}
                        title="استرجاع للمرحلة السابقة"
                        aria-label="استرجاع للمرحلة السابقة"
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleBump(order.id)}
                      disabled={actionLoadingId === order.id || isServed || isCancelled}
                      className={`flex-1 min-h-11 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
                        order.status === "pending"
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : order.status === "preparing"
                            ? "bg-amber-600 hover:bg-amber-700 text-white"
                            : order.status === "ready"
                              ? "bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed"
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
                      ) : isCancelled ? (
                        "ملغى"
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
      </div>

      {/* New Manual Order Modal */}
      {isNewOrderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4"
          onClick={closeNewOrderModal}
          role="dialog"
          aria-modal="true"
          aria-label="إنشاء طلب مطبخ يدوي"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between sticky top-0 z-10">
              <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <ChefHat className="w-5 h-5 text-[#0F4C3A] dark:text-[#4ADE80]" />
                إنشاء طلب مطبخ يدوي
              </h3>
              <button
                type="button"
                onClick={closeNewOrderModal}
                aria-label="إغلاق"
                className="size-11 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-4 sm:p-5 space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-bold">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الطلب (اختياري)
                  </label>
                  <input
                    type="text"
                    value={newOrderForm.order_number}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({ ...prev, order_number: e.target.value }))
                    }
                    placeholder="مثال: 104"
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نوع الطلب
                  </label>
                  <select
                    value={newOrderForm.order_type}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({
                        ...prev,
                        order_type: e.target.value as "dine_in" | "takeaway" | "delivery",
                      }))
                    }
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  >
                    <option value="dine_in">صالة</option>
                    <option value="takeaway">استلام ذاتي</option>
                    <option value="delivery">توصيل</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الطاولة
                  </label>
                  <input
                    type="text"
                    value={newOrderForm.table_number}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({ ...prev, table_number: e.target.value }))
                    }
                    placeholder="T-04"
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المحطة الرئيسية
                  </label>
                  <select
                    value={newOrderForm.station}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({ ...prev, station: e.target.value }))
                    }
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  >
                    <option value="kitchen">المطبخ الساخن</option>
                    <option value="grill">المشويات</option>
                    <option value="beverages">المشروبات</option>
                    <option value="bakery">المخبوزات</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الأولوية
                  </label>
                  <select
                    value={newOrderForm.priority}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({
                        ...prev,
                        priority: e.target.value as "normal" | "urgent" | "vip",
                      }))
                    }
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  >
                    <option value="normal">عادي</option>
                    <option value="urgent">عاجل</option>
                    <option value="vip">عاجل ومميز</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    وقت التحضير المستهدف (دقائق)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={newOrderForm.target_prep_minutes}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({
                        ...prev,
                        target_prep_minutes: Math.max(1, parseInt(e.target.value, 10) || 15),
                      }))
                    }
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم النادل (اختياري)
                  </label>
                  <input
                    type="text"
                    value={newOrderForm.waiter_name}
                    onChange={(e) =>
                      setNewOrderForm((prev) => ({ ...prev, waiter_name: e.target.value }))
                    }
                    placeholder="أحمد"
                    className="w-full min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50 dark:bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                    أصناف الطلب
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewOrderForm((prev) => ({
                        ...prev,
                        items: [
                          ...prev.items,
                          {
                            item_name: "",
                            quantity: 1,
                            station: prev.station,
                            modifiers: "",
                            notes: "",
                          },
                        ],
                      }))
                    }
                    className="min-h-9 px-2.5 rounded-lg text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة صنف
                  </button>
                </div>

                {newOrderForm.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={item.item_name}
                        onChange={(e) =>
                          setNewOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it, i) =>
                              i === idx ? { ...it, item_name: e.target.value } : it,
                            ),
                          }))
                        }
                        placeholder="اسم الصنف"
                        className="flex-1 min-w-0 min-h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.1"
                        value={item.quantity}
                        onChange={(e) =>
                          setNewOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it, i) =>
                              i === idx
                                ? { ...it, quantity: Math.max(0.1, parseFloat(e.target.value) || 1) }
                                : it,
                            ),
                          }))
                        }
                        aria-label="الكمية"
                        className="w-20 min-h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-center font-mono text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                      {newOrderForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewOrderForm((prev) => ({
                              ...prev,
                              items: prev.items.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="حذف الصنف"
                          className="size-10 flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.modifiers}
                        onChange={(e) =>
                          setNewOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it, i) =>
                              i === idx ? { ...it, modifiers: e.target.value } : it,
                            ),
                          }))
                        }
                        placeholder="إضافات / تعديلات (مفصولة بفاصلة)"
                        className="w-full min-h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 text-base sm:text-[11px] text-slate-900 dark:text-white"
                      />
                      <select
                        value={item.station}
                        onChange={(e) =>
                          setNewOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((it, i) =>
                              i === idx ? { ...it, station: e.target.value } : it,
                            ),
                          }))
                        }
                        className="w-full min-h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 text-base sm:text-[11px] text-slate-900 dark:text-white"
                      >
                        <option value="kitchen">المطبخ الساخن</option>
                        <option value="grill">المشويات</option>
                        <option value="beverages">المشروبات</option>
                        <option value="bakery">المخبوزات</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={item.notes}
                      onChange={(e) =>
                        setNewOrderForm((prev) => ({
                          ...prev,
                          items: prev.items.map((it, i) =>
                            i === idx ? { ...it, notes: e.target.value } : it,
                          ),
                        }))
                      }
                      placeholder="ملاحظة خاصة بالصنف (اختياري)"
                      className="w-full min-h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 text-base sm:text-[11px] text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات عامة
                </label>
                <textarea
                  rows={2}
                  value={newOrderForm.notes}
                  onChange={(e) =>
                    setNewOrderForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="ملاحظات توجيهية لطاقم المطبخ..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0F4C3A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeNewOrderModal}
                  className="min-h-11 px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isCreatingOrder}
                  className="min-h-11 px-5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {isCreatingOrder ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ChefHat className="w-4 h-4" />
                  )}
                  <span>إرسال الطلب للمطبخ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
