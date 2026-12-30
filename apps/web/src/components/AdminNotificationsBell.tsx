"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Bell,
  BellRing,
  BellOff,
  AlertTriangle,
  CalendarClock,
  Truck,
  ReceiptText,
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  CheckCheck,
  Sparkles,
  ChevronLeft,
  Volume2,
  VolumeX,
  Send,
  X,
  Trash2,
  SlidersHorizontal,
  MessageSquare,
  Wrench,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  disableDeviceNotifications,
  enableDeviceNotifications,
  findNewUnreadNotifications,
  formatRelativeArabicTime,
  getDeviceNotificationPermission,
  playNotificationChime,
  resolveTopNotificationSeverity,
  sanitizeNotificationHref,
  showLocalDeviceNotification,
  syncExistingPushSubscription,
  unlockNotificationAudio,
  type DevicePermissionState,
} from "@/lib/notifications-client";

export interface NotificationAlertItem {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  count: number;
  href: string;
}

export interface PersistentNotification {
  id: number;
  type: string;
  severity: "critical" | "warning" | "info";
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationPreferences {
  in_app_enabled: boolean;
  device_enabled: boolean;
  sound_enabled: boolean;
}

export interface NotificationOverview {
  total: number;
  unread_count?: number;
  operational_total?: number;
  counts: Record<string, number>;
  items: NotificationAlertItem[];
  notifications?: PersistentNotification[];
  device_push?: {
    configured: boolean;
    subscribed: boolean;
    subscription_count: number;
  };
  preferences?: NotificationPreferences;
  generated_at: string;
}

interface ToastItem {
  key: string;
  id: number | null;
  title: string;
  body: string;
  severity: "critical" | "warning" | "info";
  href: string;
}

type FeedFilter = "all" | "unread" | "critical";

const POLL_INTERVAL_MS = 30_000;
const TOAST_TTL_MS = 7_000;
const STATUS_TTL_MS = 5_000;
const SEEN_STORAGE_KEY = "casher_seen_notification_ids";

function getItemIcon(type: string) {
  switch (type) {
    case "low_stock":
    case "out_of_stock":
    case "damaged_goods_recorded":
      return AlertTriangle;
    case "expired_batches":
    case "expiring_soon":
      return CalendarClock;
    case "pending_deliveries":
    case "failed_deliveries":
    case "new_delivery_order":
    case "order_status_updated":
    case "order_out_for_delivery":
    case "order_delivered":
      return Truck;
    case "suspended_invoices":
    case "sale_completed":
    case "sale_returned":
      return ReceiptText;
    case "shift_closed":
    case "customer_payment_received":
    case "debt_reminder":
      return Wallet;
    case "maintenance_created":
    case "maintenance_update":
    case "maintenance_ready":
      return Wrench;
    case "whatsapp_inbound":
    case "whatsapp_session_disconnected":
      return MessageSquare;
    case "stock_transfer_updated":
      return ShoppingBag;
    case "fraud_alerts":
      return ShieldAlert;
    case "test":
      return BellRing;
    default:
      return Bell;
  }
}

function getSeverityClasses(severity: "critical" | "warning" | "info") {
  if (severity === "critical") {
    return {
      label: "حرج",
      iconWrap:
        "bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80",
      badge: "bg-rose-600 text-white",
      pill: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
      toastBorder: "border-rose-300 dark:border-rose-800",
      dot: "bg-rose-500",
    };
  }
  if (severity === "warning") {
    return {
      label: "تحذير",
      iconWrap:
        "bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80",
      badge: "bg-amber-500 text-white",
      pill: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
      toastBorder: "border-amber-300 dark:border-amber-800",
      dot: "bg-amber-500",
    };
  }
  return {
    label: "إشعار",
    iconWrap:
      "bg-emerald-50 text-[#0F4C3A] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80",
    badge: "bg-[#0F4C3A] text-white",
    pill: "bg-emerald-100 text-[#0F4C3A] dark:bg-emerald-950/70 dark:text-emerald-300",
    toastBorder: "border-emerald-300 dark:border-emerald-800",
    dot: "bg-emerald-500",
  };
}

function loadSeenIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    const recent = Array.from(ids).slice(-120);
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(recent));
  } catch {
    // ignore storage quota errors
  }
}

export function AdminNotificationsBell({
  showNovaLink = false,
}: {
  showNovaLink?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"feed" | "live">("feed");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [data, setData] = useState<NotificationOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [permission, setPermission] = useState<DevicePermissionState>("default");
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    in_app_enabled: true,
    device_enabled: true,
    sound_enabled: true,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const prefsRef = useRef(prefs);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const showStatus = useCallback((msg: string | null) => {
    if (statusTimerRef.current) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusMessage(msg);
    if (msg) {
      statusTimerRef.current = window.setTimeout(() => {
        setStatusMessage(null);
        statusTimerRef.current = null;
      }, STATUS_TTL_MS);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const pushToast = useCallback((toast: ToastItem) => {
    setToasts((prev) => [toast, ...prev.filter((t) => t.key !== toast.key)].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.key !== toast.key));
    }, TOAST_TTL_MS);
  }, []);

  const announceNewNotifications = useCallback(
    (incoming: PersistentNotification[], nextPrefs: NotificationPreferences) => {
      const fresh = findNewUnreadNotifications(incoming, seenIdsRef.current);
      if (fresh.length === 0) return;

      fresh.forEach((n) => seenIdsRef.current.add(String(n.id)));
      saveSeenIds(seenIdsRef.current);

      if (nextPrefs.sound_enabled) {
        playNotificationChime(resolveTopNotificationSeverity(fresh));
      }

      // Show up to 2 most recent new alerts to avoid flooding the screen
      fresh.slice(0, 2).forEach((n) => {
        const href = sanitizeNotificationHref(n.href);
        if (nextPrefs.in_app_enabled) {
          pushToast({
            key: `notif-${n.id}`,
            id: n.id,
            title: n.title,
            body: n.body,
            severity: n.severity,
            href,
          });
        }
        if (nextPrefs.device_enabled && getDeviceNotificationPermission() === "granted") {
          void showLocalDeviceNotification({
            title: n.title,
            body: n.body,
            href,
            tag: `mo7i-notif-${n.id}`,
            severity: n.severity,
          });
        }
      });
    },
    [pushToast],
  );

  const fetchOverview = useCallback(
    async (isBackground = false) => {
      if (!isBackground) setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/notifications/overview`, {
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          if (!isBackground) setError("تعذّر تحديث التنبيهات حالياً");
          return;
        }
        const json = (await res.json().catch(() => null)) as {
          status?: string;
          data?: NotificationOverview;
        } | null;

        if (json?.status === "success" && json.data) {
          const payload = json.data;
          setData(payload);
          setError(null);

          const effectivePrefs = payload.preferences ?? prefsRef.current;
          if (payload.preferences) {
            setPrefs(payload.preferences);
          }

          const feed = payload.notifications ?? [];
          if (!initializedRef.current) {
            initializedRef.current = true;
            const storedSeen = loadSeenIds();
            if (storedSeen.size > 0) {
              seenIdsRef.current = storedSeen;
              announceNewNotifications(feed, effectivePrefs);
            } else {
              feed.forEach((n) => seenIdsRef.current.add(String(n.id)));
              saveSeenIds(seenIdsRef.current);
            }
          } else {
            announceNewNotifications(feed, effectivePrefs);
          }
        }
      } catch {
        if (!isBackground) setError("تعذّر الاتصال بخدمة التنبيهات");
      } finally {
        if (!isBackground) setLoading(false);
      }
    },
    [announceNewNotifications],
  );

  const applyIncomingStream = useCallback(
    (payload: {
      unread_count: number;
      latest_id: number;
      notifications: PersistentNotification[];
    }) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          total: payload.unread_count,
          unread_count: payload.unread_count,
          notifications: payload.notifications,
        };
      });
      if (!initializedRef.current) {
        initializedRef.current = true;
        const storedSeen = loadSeenIds();
        if (storedSeen.size > 0) {
          seenIdsRef.current = storedSeen;
          announceNewNotifications(payload.notifications, prefsRef.current);
        } else {
          payload.notifications.forEach((n) => seenIdsRef.current.add(String(n.id)));
          saveSeenIds(seenIdsRef.current);
        }
      } else {
        announceNewNotifications(payload.notifications, prefsRef.current);
      }
    },
    [announceNewNotifications],
  );

  useEffect(() => {
    unlockNotificationAudio();
    const initTimer = window.setTimeout(() => {
      setPermission(getDeviceNotificationPermission());
      void syncExistingPushSubscription();
      void fetchOverview(true);
    }, 0);

    let disposed = false;
    let sseActive = false;
    let currentAbort: AbortController | null = null;
    let reconnectTimer: number | null = null;
    let lastId = 0;
    let lastUnread = -1;

    const connectStream = async () => {
      if (disposed || document.visibilityState !== "visible") return;
      const controller = new AbortController();
      currentAbort = controller;

      try {
        const params = new URLSearchParams({ last_id: String(lastId) });
        if (lastUnread >= 0) params.set("last_unread", String(lastUnread));
        const res = await fetch(`${API_BASE}/notifications/stream?${params.toString()}`, {
          headers: {
            ...getAuthHeaders(),
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error("SSE_UNAVAILABLE");
        }

        sseActive = true;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!disposed) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const lines = block.split("\n");
            let eventName = "";
            let dataLine = "";
            for (const line of lines) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              if (line.startsWith("data:")) dataLine += line.slice(5).trim();
            }
            if (eventName === "notifications" && dataLine) {
              const parsed = JSON.parse(dataLine) as {
                unread_count?: number;
                latest_id?: number;
                notifications?: PersistentNotification[];
              };
              if (typeof parsed.latest_id === "number") lastId = parsed.latest_id;
              if (typeof parsed.unread_count === "number") lastUnread = parsed.unread_count;
              applyIncomingStream({
                unread_count: parsed.unread_count ?? 0,
                latest_id: parsed.latest_id ?? 0,
                notifications: parsed.notifications ?? [],
              });
            }
          }
        }

        sseActive = false;
        if (!disposed && document.visibilityState === "visible") {
          reconnectTimer = window.setTimeout(() => void connectStream(), 1500);
        }
      } catch {
        sseActive = false;
        if (!disposed && !controller.signal.aborted && document.visibilityState === "visible") {
          // Retry SSE gently after backoff; fallback interval covers the gap.
          reconnectTimer = window.setTimeout(() => void connectStream(), 15000);
        }
      }
    };

    const startStreamTimer = window.setTimeout(() => {
      void connectStream();
    }, 1200);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !sseActive) {
        void fetchOverview(true);
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setPermission(getDeviceNotificationPermission());
        void fetchOverview(true);
        if (!sseActive) {
          void connectStream();
        }
      } else {
        currentAbort?.abort();
        sseActive = false;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      window.clearTimeout(initTimer);
      window.clearTimeout(startStreamTimer);
      window.clearInterval(interval);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      currentAbort?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchOverview, applyIncomingStream]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const markRead = useCallback(async (id: number) => {
    setData((prev) => {
      if (!prev) return prev;
      let decremented = false;
      const updatedFeed = (prev.notifications ?? []).map((n) => {
        if (n.id === id && !n.read_at) {
          decremented = true;
          return { ...n, read_at: new Date().toISOString() };
        }
        return n;
      });
      const currentUnread = prev.unread_count ?? prev.total ?? 0;
      const nextUnread = decremented ? Math.max(0, currentUnread - 1) : currentUnread;
      return {
        ...prev,
        notifications: updatedFeed,
        unread_count: nextUnread,
        total: nextUnread,
      };
    });
    const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as {
      data?: { unread_count?: number };
    } | null;
    if (typeof json?.data?.unread_count === "number") {
      const authoritative = json.data.unread_count;
      setData((prev) => (prev ? { ...prev, unread_count: authoritative, total: authoritative } : prev));
    }
  }, []);

  const deleteNotification = useCallback(async (id: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const target = (prev.notifications ?? []).find((n) => n.id === id);
      const updatedFeed = (prev.notifications ?? []).filter((n) => n.id !== id);
      const currentUnread = prev.unread_count ?? prev.total ?? 0;
      const nextUnread = target && !target.read_at ? Math.max(0, currentUnread - 1) : currentUnread;
      return {
        ...prev,
        notifications: updatedFeed,
        unread_count: nextUnread,
        total: nextUnread,
      };
    });
    const res = await fetch(`${API_BASE}/notifications/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as {
      data?: { unread_count?: number };
    } | null;
    if (typeof json?.data?.unread_count === "number") {
      const authoritative = json.data.unread_count;
      setData((prev) => (prev ? { ...prev, unread_count: authoritative, total: authoritative } : prev));
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setData((prev) => {
      if (!prev) return prev;
      const nowIso = new Date().toISOString();
      return {
        ...prev,
        notifications: (prev.notifications ?? []).map((n) => ({
          ...n,
          read_at: n.read_at ?? nowIso,
        })),
        unread_count: 0,
        total: 0,
      };
    });
    await fetch(`${API_BASE}/notifications/read-all`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => {});
    showStatus("تم تحديد كل الإشعارات كمقروءة");
  }, [showStatus]);

  const updatePref = useCallback(async (patch: Partial<NotificationPreferences>) => {
    const next = { ...prefsRef.current, ...patch };
    setPrefs(next);
    await fetch(`${API_BASE}/notifications/preferences`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(patch),
    }).catch(() => {});
  }, []);

  const handleToggleDevicePush = useCallback(async () => {
    setEnablingPush(true);
    showStatus(null);
    try {
      if (permission === "granted" && prefs.device_enabled) {
        await disableDeviceNotifications();
        await updatePref({ device_enabled: false });
        showStatus("تم إيقاف إشعارات الجهاز لهذا الحساب");
        return;
      }

      const result = await enableDeviceNotifications();
      setPermission(result.permission);
      if (result.permission !== "granted") {
        showStatus(result.error ?? "لم يتم تفعيل إشعارات الجهاز");
        return;
      }

      await updatePref({ device_enabled: true });
      showStatus(
        result.subscribed
          ? "تم تفعيل إشعارات الجهاز في الخلفية بنجاح"
          : "تم تفعيل إشعارات الجهاز أثناء فتح النظام",
      );
      void fetchOverview(true);
    } finally {
      setEnablingPush(false);
    }
  }, [permission, prefs.device_enabled, updatePref, fetchOverview, showStatus]);

  const handleSendTest = useCallback(async () => {
    setTesting(true);
    showStatus(null);
    try {
      const res = await fetch(`${API_BASE}/notifications/test`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: "إشعار تجريبي من مُقترن كاشير",
          body: "يعمل نظام الإشعارات داخل الموقع وعلى الجهاز بنجاح.",
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: {
          notification?: PersistentNotification | null;
          push?: { sent: number; failed: number; configured: boolean };
        };
      } | null;

      if (res.ok && json?.status === "success") {
        const notif = json.data?.notification;
        const title = notif?.title ?? "إشعار تجريبي من مُقترن كاشير";
        const body = notif?.body ?? "يعمل نظام الإشعارات داخل الموقع وعلى الجهاز بنجاح.";

        if (notif?.id) {
          seenIdsRef.current.add(String(notif.id));
          saveSeenIds(seenIdsRef.current);
        }

        if (prefsRef.current.sound_enabled) {
          playNotificationChime("info");
        }

        pushToast({
          key: `test-${notif?.id ?? Date.now()}`,
          id: notif?.id ?? null,
          title,
          body,
          severity: "info",
          href: "/admin/notifications",
        });

        const pushSent = json.data?.push?.sent ?? 0;
        const pushFailed = json.data?.push?.failed ?? 0;

        let deviceShown = false;
        if (pushSent === 0 && getDeviceNotificationPermission() === "granted") {
          deviceShown = await showLocalDeviceNotification({
            title,
            body,
            href: "/admin/notifications",
            tag: notif?.id ? `mo7i-notif-${notif.id}` : `mo7i-test-${Date.now()}`,
            severity: "info",
          });
        }

        if (pushSent > 0) {
          showStatus("أُرسل الإشعار داخل الموقع وعبر Web Push للجهاز بنجاح.");
        } else if (deviceShown) {
          showStatus("أُرسل الإشعار داخل الموقع وعبر المتصفح للجهاز.");
        } else if (pushFailed > 0) {
          showStatus("أُرسل داخل الموقع، وفشل Web Push — أعد تفعيل إشعارات الجهاز.");
        } else {
          showStatus("أُرسل داخل الموقع (فعّل إذن المتصفح ليظهر على الجهاز).");
        }

        void fetchOverview(true);
      } else {
        showStatus("تعذّر إرسال الإشعار التجريبي");
      }
    } catch {
      showStatus("حدث خطأ أثناء إرسال الإشعار التجريبي");
    } finally {
      setTesting(false);
    }
  }, [pushToast, fetchOverview, showStatus]);

  const notifications = useMemo(() => data?.notifications ?? [], [data?.notifications]);
  const liveItems = data?.items ?? [];
  const unreadCount = data?.unread_count ?? 0;
  const total = data?.total ?? 0;
  const filteredNotifications = useMemo(() => {
    if (feedFilter === "unread") return notifications.filter((n) => !n.read_at);
    if (feedFilter === "critical") return notifications.filter((n) => n.severity === "critical");
    return notifications;
  }, [notifications, feedFilter]);

  const hasCritical = Boolean(
    notifications.some((n) => !n.read_at && n.severity === "critical") ||
      liveItems.some((i) => i.severity === "critical"),
  );
  const badgeText = total > 99 ? "99+" : String(total);
  const deviceActive = permission === "granted" && prefs.device_enabled;

  return (
    <>
      <div className="relative shrink-0" ref={containerRef}>
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) {
              setPermission(getDeviceNotificationPermission());
              void fetchOverview(false);
            }
          }}
          aria-label={total > 0 ? `التنبيهات (${total})` : "التنبيهات"}
          aria-expanded={open}
          aria-haspopup="dialog"
          title={total > 0 ? `لديك ${total} إشعار غير مقروء` : "لا توجد إشعارات جديدة"}
          className="inline-flex relative items-center justify-center size-9 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 shadow-2xs shrink-0 cursor-pointer"
        >
          {deviceActive ? (
            <BellRing className="size-4 text-[#0F4C3A] dark:text-emerald-400" />
          ) : (
            <Bell className="size-4" />
          )}
          {total > 0 && (
            <span
              className={`absolute -top-1.5 -start-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center leading-none border-2 border-white dark:border-slate-900 tabular-nums ${
                hasCritical ? "bg-rose-600 text-white" : "bg-amber-500 text-white"
              }`}
            >
              {badgeText}
            </span>
          )}
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="مركز الإشعارات والتنبيهات"
            dir="rtl"
            className="fixed sm:absolute top-16 sm:top-full end-3 sm:end-0 sm:mt-2 w-[min(26rem,calc(100vw-1.5rem))] max-h-[min(34rem,calc(100vh-5rem))] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>مركز الإشعارات</span>
                  {unreadCount > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[10px] font-black tabular-nums ${
                        hasCritical
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                      }`}
                    >
                      {unreadCount} غير مقروء
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  الموقع · الجهاز (Push) · واتساب
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    title="تحديد الكل كمقروء"
                    aria-label="تحديد الكل كمقروء"
                    className="inline-flex items-center justify-center size-8 rounded-lg text-slate-500 hover:text-[#0F4C3A] dark:hover:text-emerald-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <CheckCheck className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextEnabled = !prefs.sound_enabled;
                    if (nextEnabled) {
                      playNotificationChime("info");
                    }
                    void updatePref({ sound_enabled: nextEnabled });
                  }}
                  title={prefs.sound_enabled ? "كتم صوت الإشعارات" : "تفعيل صوت الإشعارات"}
                  aria-label={prefs.sound_enabled ? "كتم صوت الإشعارات" : "تفعيل صوت الإشعارات"}
                  className="inline-flex items-center justify-center size-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {prefs.sound_enabled ? (
                    <Volume2 className="size-3.5" />
                  ) : (
                    <VolumeX className="size-3.5 text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void fetchOverview(false)}
                  disabled={loading}
                  aria-label="تحديث التنبيهات"
                  className="inline-flex items-center justify-center size-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* Compact Device Push Strip */}
            <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex size-6 items-center justify-center rounded-lg shrink-0 ${
                      deviceActive
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {deviceActive ? <BellRing className="size-3.5" /> : <BellOff className="size-3.5" />}
                  </span>
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                    {deviceActive
                      ? "إشعارات الجهاز مفعّلة"
                      : permission === "denied"
                        ? "إشعارات الجهاز محظورة من المتصفح"
                        : permission === "unsupported"
                          ? "المتصفح لا يدعم الإشعارات"
                          : "فعّل إشعارات الجهاز للتنبيهات الفورية"}
                  </p>
                </div>

                {permission !== "unsupported" && (
                  <button
                    type="button"
                    disabled={enablingPush}
                    onClick={() => void handleToggleDevicePush()}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                      deviceActive
                        ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                        : "bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white"
                    }`}
                  >
                    {enablingPush ? "..." : deviceActive ? "إيقاف" : "تفعيل"}
                  </button>
                )}
              </div>

              {statusMessage && (
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg px-2.5 py-1.5">
                  <span className="leading-snug">{statusMessage}</span>
                  <button
                    type="button"
                    onClick={() => showStatus(null)}
                    aria-label="إخفاء الرسالة"
                    className="text-emerald-700/70 hover:text-emerald-900 dark:hover:text-emerald-200 shrink-0 cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Tabs + Filter Chips */}
            <div className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 px-2.5 py-1.5 space-y-1.5 shrink-0">
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("feed")}
                  className={`h-7 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    activeTab === "feed"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  الإشعارات ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("live")}
                  className={`h-7 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    activeTab === "live"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  حالة المتجر ({liveItems.length})
                </button>
              </div>

              {activeTab === "feed" && notifications.length > 0 && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: "all", label: "الكل" },
                      { key: "unread", label: "غير مقروء" },
                      { key: "critical", label: "حرج" },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setFeedFilter(chip.key)}
                      className={`h-6 px-2.5 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                        feedFilter === chip.key
                          ? "bg-[#0F4C3A] text-white"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="sidebar-scroll flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {error && !data ? (
                <div className="p-5 text-center space-y-2">
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{error}</p>
                  <button
                    type="button"
                    onClick={() => void fetchOverview(false)}
                    className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              ) : !data && loading ? (
                <div className="p-6 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                  جاري فحص الإشعارات...
                </div>
              ) : activeTab === "feed" ? (
                filteredNotifications.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="size-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="size-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {feedFilter === "all"
                        ? "لا توجد إشعارات محفوظة بعد"
                        : "لا توجد إشعارات مطابقة للتصفية"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      يمكنك إدارة الأحداث وقوالب الإرسال من «إدارة الإشعارات والقوالب».
                    </p>
                  </div>
                ) : (
                  filteredNotifications.map((item) => {
                    const Icon = getItemIcon(item.type);
                    const styles = getSeverityClasses(item.severity);
                    const isUnread = !item.read_at;
                    const relTime = formatRelativeArabicTime(item.created_at);
                    return (
                      <div
                        key={item.id}
                        className={`group flex items-start gap-2.5 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                          isUnread ? "bg-emerald-50/35 dark:bg-emerald-950/20" : ""
                        }`}
                      >
                        <Link
                          href={sanitizeNotificationHref(item.href)}
                          onClick={() => {
                            if (isUnread) void markRead(item.id);
                            setOpen(false);
                          }}
                          className="flex items-start gap-2.5 min-w-0 flex-1"
                        >
                          <div
                            className={`relative size-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${styles.iconWrap}`}
                          >
                            <Icon className="size-4" />
                            {isUnread && (
                              <span
                                className={`absolute -top-0.5 -start-0.5 size-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${styles.dot}`}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-xs leading-snug ${
                                  isUnread
                                    ? "font-black text-slate-950 dark:text-white"
                                    : "font-bold text-slate-700 dark:text-slate-300"
                                }`}
                              >
                                {item.title}
                              </p>
                              {relTime && (
                                <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                                  {relTime}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                              {item.body}
                            </p>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <span className={`inline-flex px-1.5 py-0.5 rounded-md text-[9px] font-bold ${styles.pill}`}>
                                {styles.label}
                              </span>
                            </div>
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void deleteNotification(item.id)}
                          title="حذف الإشعار"
                          aria-label="حذف الإشعار"
                          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 opacity-60 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 shrink-0 mt-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    );
                  })
                )
              ) : liveItems.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <div className="size-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="size-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    كل المؤشرات التشغيلية سليمة حالياً
                  </p>
                </div>
              ) : (
                liveItems.map((item) => {
                  const Icon = getItemIcon(item.id);
                  const styles = getSeverityClasses(item.severity);
                  return (
                    <Link
                      key={item.id}
                      href={sanitizeNotificationHref(item.href)}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <div
                        className={`size-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${styles.iconWrap}`}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </p>
                          <span
                            className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-md text-[10px] font-black tabular-nums shrink-0 ${styles.badge}`}
                          >
                            {item.count}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                      <ChevronLeft className="size-3.5 text-slate-400 shrink-0 mt-2.5" />
                    </Link>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center gap-2 shrink-0">
              <Link
                href="/admin/notifications"
                onClick={() => setOpen(false)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl text-xs font-bold text-white bg-[#0F4C3A] hover:bg-[#0A3A2C] transition-colors"
              >
                <SlidersHorizontal className="size-3.5" />
                <span>إدارة الإشعارات والقوالب</span>
              </Link>
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleSendTest()}
                title="إرسال إشعار تجريبي"
                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-xl text-xs font-bold text-[#0F4C3A] dark:text-emerald-300 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="size-3.5" />
                <span>{testing ? "..." : "تجريبي"}</span>
              </button>
              {showNovaLink && (
                <Link
                  href="/admin/nova"
                  onClick={() => setOpen(false)}
                  title="فتح مركز صقر"
                  className="inline-flex items-center justify-center size-9 rounded-xl text-[#0F4C3A] dark:text-emerald-300 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 transition-colors shrink-0"
                >
                  <Sparkles className="size-4" />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live In-App Toast Stack (portaled to body, bottom-left in RTL so it never covers header or sidebar) */}
      {typeof document !== "undefined" &&
        toasts.length > 0 &&
        createPortal(
          <div
            dir="rtl"
            aria-live="polite"
            className="fixed bottom-4 end-4 z-[70] flex flex-col gap-2 w-[min(22rem,calc(100vw-2rem))] print:hidden"
          >
            {toasts.map((toast) => {
              const styles = getSeverityClasses(toast.severity);
              return (
                <div
                  key={toast.key}
                  role="status"
                  className={`rounded-2xl border ${styles.toastBorder} bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl p-3 flex items-start gap-2.5`}
                >
                  <div
                    className={`size-8 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconWrap}`}
                  >
                    <BellRing className="size-4" />
                  </div>
                  <Link
                    href={toast.href}
                    onClick={() => {
                      if (toast.id) void markRead(toast.id);
                      setToasts((prev) => prev.filter((t) => t.key !== toast.key));
                    }}
                    className="min-w-0 flex-1"
                  >
                    <p className="text-xs font-black text-slate-900 dark:text-white leading-snug">
                      {toast.title}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      {toast.body}
                    </p>
                  </Link>
                  <button
                    type="button"
                    aria-label="إغلاق الإشعار"
                    onClick={() => setToasts((prev) => prev.filter((t) => t.key !== toast.key))}
                    className="inline-flex size-6 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
