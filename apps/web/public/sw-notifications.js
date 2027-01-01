/* Service Worker for MO7I Cashier / MUQTAREN Device Push Notifications */

function sanitizeSafePath(value, fallback = "/admin") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  if (trimmed !== "/" && !/^\/[^/\\]/.test(trimmed)) return fallback;
  try {
    const resolved = new URL(trimmed, self.location.origin);
    if (resolved.origin !== self.location.origin) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: "إشعار جديد", body: event.data.text() };
    }
  }

  const title = payload.title || "مُقترن كاشير — تنبيه جديد";
  const href = sanitizeSafePath(payload.href, "/admin");

  const options = {
    body: payload.body || "",
    icon: "/apple-icon.png",
    badge: "/apple-icon.png",
    tag: payload.tag || (payload.id ? `mo7i-notif-${payload.id}` : "mo7i-notif"),
    renotify: true,
    dir: "rtl",
    lang: "ar",
    requireInteraction: payload.severity === "critical",
    data: { href, id: payload.id || null },
  };

  event.waitUntil(
    self.registration.showNotification(title, options).catch(() =>
      self.registration.showNotification(title, {
        body: options.body,
        tag: options.tag,
        data: options.data,
      }),
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawHref =
    event.notification.data && typeof event.notification.data.href === "string"
      ? event.notification.data.href
      : "/admin";
  const targetPath = sanitizeSafePath(rawHref, "/admin");
  const targetUrl = new URL(targetPath, self.location.origin);
  if (targetUrl.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if ("navigate" in client && client.url) {
              try {
                if (client.url !== targetUrl.href) {
                  void client.navigate(targetUrl.href);
                }
              } catch {
                // ignore invalid URL
              }
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl.href);
        }
        return undefined;
      }),
  );
});
