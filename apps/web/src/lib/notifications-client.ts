import { API_BASE, getAuthHeaders } from "@/lib/api";

export type DevicePermissionState = "granted" | "denied" | "default" | "unsupported";

export interface LocalDeviceNotificationPayload {
  title: string;
  body: string;
  href?: string | null;
  tag?: string;
  severity?: "info" | "warning" | "critical";
}

export interface EnableDeviceNotificationsResult {
  permission: DevicePermissionState;
  subscribed: boolean;
  vapidConfigured: boolean;
  error?: string;
}

const SW_SCRIPT_PATH = "/sw-notifications.js";
export const NOTIFICATION_ICON_PATH = "/apple-icon.png";

/**
 * Convert a base64url VAPID public key into a Uint8Array suitable for PushManager.subscribe.
 */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData =
    typeof atob === "function"
      ? atob(base64)
      : Buffer.from(base64, "base64").toString("binary");
  const outputBuffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(outputBuffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Return IDs present in `incoming` that are unread and not already tracked in `seenIds`.
 */
export function findNewUnreadNotifications<
  T extends { id: number | string; read_at?: string | null },
>(incoming: T[], seenIds: Set<string>): T[] {
  return incoming.filter((item) => {
    const key = String(item.id);
    if (seenIds.has(key)) return false;
    return !item.read_at;
  });
}

/**
 * Build a safe internal app URL path for notification click navigation.
 */
export function sanitizeNotificationHref(href?: string | null): string {
  if (!href || typeof href !== "string") return "/admin";
  const trimmed = href.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/admin";
  return trimmed;
}

export function getDeviceNotificationPermission(): DevicePermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission as DevicePermissionState;
}

export async function registerNotificationsServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register(SW_SCRIPT_PATH, { scope: "/" });
    void reg.update().catch(() => {});
    return reg;
  } catch {
    return null;
  }
}

async function getActiveServiceWorkerRegistration(
  timeoutMs = 3000,
): Promise<ServiceWorkerRegistration | null> {
  const registered = await registerNotificationsServiceWorker();
  if (!registered || typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return registered;
  }
  if (registered.active) return registered;

  try {
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    return ready ?? registered;
  } catch {
    return registered;
  }
}

export async function syncExistingPushSubscription(): Promise<boolean> {
  if (getDeviceNotificationPermission() !== "granted") return false;
  const registration = await getActiveServiceWorkerRegistration();
  if (!registration || !("pushManager" in registration)) return false;
  const existing = await registration.pushManager.getSubscription().catch(() => null);
  if (!existing) return false;

  const json = existing.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;

  const res = await fetch(`${API_BASE}/notifications/push-subscriptions`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      device_label: navigator.platform || "متصفح الويب",
    }),
  }).catch(() => null);

  return Boolean(res?.ok);
}

export async function enableDeviceNotifications(): Promise<EnableDeviceNotificationsResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      permission: "unsupported",
      subscribed: false,
      vapidConfigured: false,
      error: "المتصفح الحالي لا يدعم إشعارات الجهاز.",
    };
  }

  let permission = Notification.permission as DevicePermissionState;
  if (permission === "default") {
    permission = (await Notification.requestPermission()) as DevicePermissionState;
  }

  if (permission !== "granted") {
    return {
      permission,
      subscribed: false,
      vapidConfigured: false,
      error:
        permission === "denied"
          ? "تم رفض صلاحية الإشعارات من المتصفح. فعّلها من إعدادات الموقع في شريط العنوان."
          : "لم يتم منح صلاحية إشعارات الجهاز.",
    };
  }

  const registration = await getActiveServiceWorkerRegistration();
  let vapidConfigured = false;
  let subscribed = false;

  try {
    const keyRes = await fetch(`${API_BASE}/notifications/vapid-public-key`, {
      headers: getAuthHeaders(),
    });
    if (keyRes.ok) {
      const keyJson = (await keyRes.json().catch(() => null)) as {
        status?: string;
        data?: { configured?: boolean; public_key?: string | null };
      } | null;
      const publicKey = keyJson?.data?.public_key ?? null;
      vapidConfigured = Boolean(keyJson?.data?.configured && publicKey);

      if (vapidConfigured && publicKey && registration && "pushManager" in registration) {
        let sub = await registration.pushManager.getSubscription();
        if (!sub) {
          sub = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }
        const subJson = sub.toJSON();
        if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
          const saveRes = await fetch(`${API_BASE}/notifications/push-subscriptions`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth },
              device_label: navigator.platform || "متصفح الويب",
            }),
          });
          subscribed = saveRes.ok;
        }
      }
    }
  } catch {
    // Permission is still granted; foreground SW/Notification API remains active.
  }

  return { permission, subscribed, vapidConfigured };
}

export async function disableDeviceNotifications(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const sub = await registration?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint ?? "";
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    await fetch(`${API_BASE}/notifications/push-subscriptions`, {
      method: "DELETE",
      headers: getAuthHeaders(),
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Show a real OS/device notification immediately via active Service Worker (preferred)
 * or fallback Notification constructor.
 */
export async function showLocalDeviceNotification(
  payload: LocalDeviceNotificationPayload,
): Promise<boolean> {
  if (getDeviceNotificationPermission() !== "granted") return false;
  const href = sanitizeNotificationHref(payload.href);
  const tag = payload.tag || `mo7i-notif-${Date.now()}`;
  const options: NotificationOptions & { renotify?: boolean } = {
    body: payload.body,
    icon: NOTIFICATION_ICON_PATH,
    badge: NOTIFICATION_ICON_PATH,
    tag,
    renotify: true,
    dir: "rtl",
    lang: "ar",
    requireInteraction: payload.severity === "critical",
    data: { href },
  };

  try {
    const registration = await getActiveServiceWorkerRegistration();
    if (registration && "showNotification" in registration) {
      try {
        await registration.showNotification(payload.title, options);
        return true;
      } catch {
        await registration.showNotification(payload.title, {
          body: payload.body,
          tag,
          data: { href },
        });
        return true;
      }
    }
  } catch {
    // Fall back to window.Notification
  }

  try {
    const notif = new Notification(payload.title, {
      body: payload.body,
      icon: NOTIFICATION_ICON_PATH,
      tag,
      dir: "rtl",
      lang: "ar",
    });
    notif.onclick = () => {
      window.focus();
      window.location.href = href;
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Play a gentle non-intrusive notification chime using Web Audio API.
 */
export function playNotificationChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 400);
  } catch {
    // Ignore autoplay restriction errors
  }
}
