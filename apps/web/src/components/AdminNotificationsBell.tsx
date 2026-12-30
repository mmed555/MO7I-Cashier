"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  disableDeviceNotifications,
  enableDeviceNotifications,
  findNewUnreadNotifications,
  getDeviceNotificationPermission,
  playNotificationChime,
  sanitizeNotificationHref,
  showLocalDeviceNotification,
  syncExistingPushSubscription,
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

const POLL_INTERVAL_MS = 30_000;
const TOAST_TTL_MS = 7_000;
const SEEN_STORAGE_KEY = "casher_seen_notification_ids";

function getItemIcon(type: string) {
  switch (type) {
    case "low_stock":
      return AlertTriangle;
    case "expired_batches":
    case "expiring_soon":
      return CalendarClock;
    case "pending_deliveries":
    case "failed_deliveries":
      return Truck;
    case "suspended_invoices":
      return ReceiptText;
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
      iconWrap:
        "bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80",
      badge: "bg-rose-600 text-white",
      toastBorder: "border-rose-300 dark:border-rose-800",
      dot: "bg-rose-500",
    };
  }
  if (severity === "warning") {
    return {
      iconWrap:
        "bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80",
      badge: "bg-amber-500 text-white",
      toastBorder: "border-amber-300 dark:border-amber-800",
      dot: "bg-amber-500",
    };
  }
  return {
    iconWrap:
      "bg-emerald-50 text-[#0F4C3A] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80",
    badge: "bg-[#0F4C3A] text-white",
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

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const pushToast = useCallback((toast: ToastItem) => {
    setToasts((prev) => [toast, ...prev.filter((t) => t.key !== toast.key)].slice(0, 4));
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
        playNotificationChime();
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
            // Hydrate seen IDs on first load so historical alerts don't blast toasts on refresh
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

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      setPermission(getDeviceNotificationPermission());
      void syncExistingPushSubscription();
      void fetchOverview(true);
    }, 0);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchOverview(true);
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setPermission(getDeviceNotificationPermission());
        void fetchOverview(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchOverview]);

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
      const updatedFeed = (prev.notifications ?? []).map((n) =>
        n.id === id && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n,
      );
      const nextUnread = updatedFeed.filter((n) => !n.read_at).length;
      return {
        ...prev,
        notifications: updatedFeed,
        unread_count: nextUnread,
        total: nextUnread,
      };
    });
    await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => {});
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
    setStatusMessage("تم تحديد كل الإشعارات كمقروءة");
  }, []);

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
    setStatusMessage(null);
    try {
      if (permission === "granted" && prefs.device_enabled) {
        await disableDeviceNotifications();
        await updatePref({ device_enabled: false });
        setStatusMessage("تم إيقاف إشعارات الجهاز لهذا الحساب");
        return;
      }

      const result = await enableDeviceNotifications();
      setPermission(result.permission);
      if (result.permission !== "granted") {
        setStatusMessage(result.error ?? "لم يتم تفعيل إشعارات الجهاز");
        return;
      }

      await updatePref({ device_enabled: true });
      setStatusMessage(
        result.subscribed
          ? "تم تفعيل إشعارات الجهاز في الخلفية بنجاح"
          : "تم تفعيل إشعارات الجهاز أثناء فتح النظام",
      );
      void fetchOverview(true);
    } finally {
      setEnablingPush(false);
    }
  }, [permission, prefs.device_enabled, updatePref, fetchOverview]);

  const handleSendTest = useCallback(async () => {
    setTesting(true);
    setStatusMessage(null);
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
          playNotificationChime();
        }

        pushToast({
          key: `test-${notif?.id ?? Date.now()}`,
          id: notif?.id ?? null,
          title,
          body,
          severity: "info",
          href: "/admin",
        });

        const pushSent = json.data?.push?.sent ?? 0;
        const pushFailed = json.data?.push?.failed ?? 0;

        let deviceShown = false;
        if (pushSent === 0 && getDeviceNotificationPermission() === "granted") {
          deviceShown = await showLocalDeviceNotification({
            title,
            body,
            href: "/admin",
            tag: notif?.id ? `mo7i-notif-${notif.id}` : `mo7i-test-${Date.now()}`,
            severity: "info",
          });
        }

        if (pushSent > 0) {
          setStatusMessage(
            "أُرسل عبر Web Push للجهاز. إن لم يظهر إشعار النظام، تأكد من السماح بإشعارات Chrome في إعدادات Windows وإيقاف وضع عدم الإزعاج.",
          );
        } else if (deviceShown) {
          setStatusMessage("أُرسل الإشعار داخل الموقع وعبر المتصفح للجهاز.");
        } else if (pushFailed > 0) {
          setStatusMessage("أُرسل داخل الموقع، لكن فشل الإرسال عبر Web Push — أعد تفعيل إشعارات الجهاز.");
        } else {
          setStatusMessage("أُرسل الإشعار داخل الموقع (فعّل إذن المتصفح ليظهر على الجهاز).");
        }

        void fetchOverview(true);
      } else {
        setStatusMessage("تعذّر إرسال الإشعار التجريبي");
      }
    } catch {
      setStatusMessage("حدث خطأ أثناء إرسال الإشعار التجريبي");
    } finally {
      setTesting(false);
    }
  }, [pushToast, fetchOverview]);

  const notifications = data?.notifications ?? [];
  const liveItems = data?.items ?? [];
  const unreadCount = data?.unread_count ?? 0;
  const total = data?.total ?? 0;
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
            className="fixed sm:absolute top-16 sm:top-full end-3 sm:end-0 sm:mt-2 w-[min(24rem,calc(100vw-1.5rem))] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>الإشعارات والتنبيهات</span>
                  {unreadCount > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[10px] font-black tabular-nums ${
                        hasCritical
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                      }`}
                    >
                      {unreadCount}
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  إشعارات داخل الموقع + إشعارات الجهاز الفورية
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
                  onClick={() => void updatePref({ sound_enabled: !prefs.sound_enabled })}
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

            {/* Device Push Control Strip */}
            <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {deviceActive ? (
                    <span className="inline-flex size-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 shrink-0">
                      <BellRing className="size-3.5" />
                    </span>
                  ) : (
                    <span className="inline-flex size-6 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">
                      <BellOff className="size-3.5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {deviceActive
                        ? "إشعارات الجهاز مفعّلة"
                        : permission === "denied"
                          ? "إشعارات الجهاز محظورة"
                          : permission === "unsupported"
                            ? "المتصفح لا يدعم الإشعارات"
                            : "إشعارات الجهاز غير مفعّلة"}
                    </p>
                    {data?.device_push && !data.device_push.configured && deviceActive && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        تعمل أثناء فتح المتصفح (أضف VAPID للخلفية)
                      </p>
                    )}
                  </div>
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
                <p className="text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg px-2.5 py-1.5">
                  {statusMessage}
                </p>
              )}
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-1 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("feed")}
                className={`h-8 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  activeTab === "feed"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                الواردة ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("live")}
                className={`h-8 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  activeTab === "live"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                ملخص حي ({liveItems.length})
              </button>
            </div>

            {/* Body */}
            <div className="sidebar-scroll max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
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
                notifications.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="size-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="size-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      لا توجد إشعارات محفوظة بعد
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      اضغط «إرسال إشعار تجريبي» بالأسفل لتجربة النظام فوراً.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => {
                    const Icon = getItemIcon(item.type);
                    const styles = getSeverityClasses(item.severity);
                    const isUnread = !item.read_at;
                    return (
                      <Link
                        key={item.id}
                        href={sanitizeNotificationHref(item.href)}
                        onClick={() => {
                          if (isUnread) void markRead(item.id);
                          setOpen(false);
                        }}
                        className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                          isUnread ? "bg-emerald-50/35 dark:bg-emerald-950/20" : ""
                        }`}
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
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs truncate ${
                              isUnread
                                ? "font-black text-slate-950 dark:text-white"
                                : "font-bold text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {item.body}
                          </p>
                        </div>
                        <ChevronLeft className="size-3.5 text-slate-400 shrink-0 mt-2.5" />
                      </Link>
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
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </p>
                          <span
                            className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-md text-[10px] font-black tabular-nums shrink-0 ${styles.badge}`}
                          >
                            {item.count}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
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
            <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-2">
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleSendTest()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl text-xs font-bold text-white bg-[#0F4C3A] hover:bg-[#0A3A2C] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="size-3.5" />
                <span>{testing ? "جاري الإرسال..." : "إرسال إشعار تجريبي"}</span>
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

      {/* Live In-App Toast Stack (portaled to body to escape sticky backdrop-blur header) */}
      {typeof document !== "undefined" &&
        toasts.length > 0 &&
        createPortal(
          <div
            dir="rtl"
            aria-live="polite"
            className="fixed bottom-4 start-4 z-[70] flex flex-col gap-2 w-[min(22rem,calc(100vw-2rem))] print:hidden"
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
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate">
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
