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

export type NotificationChimeSeverity = "info" | "warning" | "critical";

export interface ChimeNote {
  frequency: number;
  harmonicMultiplier: number;
  startOffset: number;
  duration: number;
  gain: number;
  harmonicGain: number;
}

/**
 * Bright, high-clarity bell presets tuned to the 780Hz-2.6kHz presence band so
 * notifications cut cleanly through store/POS background noise without clipping.
 */
export const NOTIFICATION_CHIME_PRESETS: Record<NotificationChimeSeverity, readonly ChimeNote[]> = {
  info: [
    { frequency: 783.99, harmonicMultiplier: 2, startOffset: 0, duration: 0.24, gain: 0.34, harmonicGain: 0.16 },
    { frequency: 1046.5, harmonicMultiplier: 2, startOffset: 0.1, duration: 0.28, gain: 0.38, harmonicGain: 0.18 },
    { frequency: 1318.51, harmonicMultiplier: 2, startOffset: 0.2, duration: 0.48, gain: 0.4, harmonicGain: 0.18 },
  ],
  warning: [
    { frequency: 783.99, harmonicMultiplier: 2, startOffset: 0, duration: 0.22, gain: 0.38, harmonicGain: 0.18 },
    { frequency: 1046.5, harmonicMultiplier: 2, startOffset: 0.14, duration: 0.22, gain: 0.4, harmonicGain: 0.2 },
    { frequency: 880, harmonicMultiplier: 2, startOffset: 0.28, duration: 0.42, gain: 0.4, harmonicGain: 0.18 },
  ],
  critical: [
    { frequency: 880, harmonicMultiplier: 2, startOffset: 0, duration: 0.16, gain: 0.42, harmonicGain: 0.22 },
    { frequency: 1174.66, harmonicMultiplier: 2, startOffset: 0.1, duration: 0.2, gain: 0.44, harmonicGain: 0.24 },
    { frequency: 880, harmonicMultiplier: 2, startOffset: 0.34, duration: 0.16, gain: 0.42, harmonicGain: 0.22 },
    { frequency: 1174.66, harmonicMultiplier: 2, startOffset: 0.44, duration: 0.36, gain: 0.44, harmonicGain: 0.24 },
  ],
};

export function resolveTopNotificationSeverity(
  items: ReadonlyArray<{ severity?: NotificationChimeSeverity | string }>,
): NotificationChimeSeverity {
  if (items.some((item) => item.severity === "critical")) return "critical";
  if (items.some((item) => item.severity === "warning")) return "warning";
  return "info";
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockBound = false;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlock the shared Web Audio API context on the first user gesture so chimes
 * triggered later by background polling play reliably.
 */
export function unlockNotificationAudio(): void {
  if (typeof window === "undefined" || audioUnlockBound) return;
  audioUnlockBound = true;

  const handleGesture = () => {
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        void ctx.resume().then(() => {
          if (ctx.state === "running") {
            window.removeEventListener("pointerdown", handleGesture);
            window.removeEventListener("keydown", handleGesture);
          }
        }).catch(() => {});
      } else if (ctx.state === "running") {
        window.removeEventListener("pointerdown", handleGesture);
        window.removeEventListener("keydown", handleGesture);
      }
    } catch {
      // ignore autoplay restriction errors
    }
  };

  window.addEventListener("pointerdown", handleGesture, { passive: true });
  window.addEventListener("keydown", handleGesture, { passive: true });
}

function scheduleChimeNotes(ctx: AudioContext, notes: readonly ChimeNote[]): void {
  const baseTime = ctx.currentTime + 0.01;
  const compressor =
    typeof ctx.createDynamicsCompressor === "function" ? ctx.createDynamicsCompressor() : null;

  const output: AudioNode = compressor ?? ctx.destination;
  if (compressor) {
    compressor.threshold.setValueAtTime(-10, baseTime);
    compressor.knee.setValueAtTime(12, baseTime);
    compressor.ratio.setValueAtTime(6, baseTime);
    compressor.attack.setValueAtTime(0.003, baseTime);
    compressor.release.setValueAtTime(0.15, baseTime);
    compressor.connect(ctx.destination);
  }

  for (const note of notes) {
    const start = baseTime + note.startOffset;
    const end = start + note.duration;
    const attackEnd = Math.min(start + 0.012, end - 0.02);

    // Primary triangle tone carries much better on laptop/POS speakers than pure sine.
    const fundamental = ctx.createOscillator();
    const fundamentalGain = ctx.createGain();
    fundamental.type = "triangle";
    fundamental.frequency.setValueAtTime(note.frequency, start);
    fundamentalGain.gain.setValueAtTime(0.0001, start);
    fundamentalGain.gain.linearRampToValueAtTime(note.gain, attackEnd);
    fundamentalGain.gain.exponentialRampToValueAtTime(0.0001, end);
    fundamental.connect(fundamentalGain);
    fundamentalGain.connect(output);
    fundamental.start(start);
    fundamental.stop(end + 0.02);

    // Second harmonic sine shimmer adds crisp bell-like clarity.
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(note.frequency * note.harmonicMultiplier, start);
    overtoneGain.gain.setValueAtTime(0.0001, start);
    overtoneGain.gain.linearRampToValueAtTime(note.harmonicGain, attackEnd);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, end);
    overtone.connect(overtoneGain);
    overtoneGain.connect(output);
    overtone.start(start);
    overtone.stop(end + 0.02);
  }
}

/**
 * Play a loud, clear multi-tone notification chime using Web Audio API.
 */
export function playNotificationChime(severity: NotificationChimeSeverity = "info"): void {
  if (typeof window === "undefined") return;
  try {
    unlockNotificationAudio();
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const notes = NOTIFICATION_CHIME_PRESETS[severity] ?? NOTIFICATION_CHIME_PRESETS.info;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            scheduleChimeNotes(ctx, notes);
          }
        })
        .catch(() => {});
      return;
    }

    scheduleChimeNotes(ctx, notes);
  } catch {
    // Ignore autoplay restriction errors
  }
}

/**
 * Format an ISO timestamp as a concise Arabic relative label (e.g. "الآن", "منذ 5 د", "منذ ساعتين").
 */
export function formatRelativeArabicTime(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!iso) return "";
  const timeMs = Date.parse(iso);
  if (Number.isNaN(timeMs)) return "";

  const diffSec = Math.max(0, Math.floor((nowMs - timeMs) / 1000));
  if (diffSec < 45) return "الآن";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours === 1) return "منذ ساعة";
  if (diffHours === 2) return "منذ ساعتين";
  if (diffHours < 24) return `منذ ${diffHours} س`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "أمس";
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  return new Date(timeMs).toISOString().slice(0, 10);
}
