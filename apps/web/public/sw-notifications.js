/* Service Worker for MO7I Cashier / MUQTAREN Device Push Notifications */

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
  const href = typeof payload.href === "string" && payload.href.startsWith("/")
    ? payload.href
    : "/admin";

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
  const targetPath =
    event.notification.data && typeof event.notification.data.href === "string"
      ? event.notification.data.href
      : "/admin";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if ("navigate" in client && client.url) {
              try {
                const targetUrl = new URL(targetPath, self.location.origin).href;
                if (client.url !== targetUrl) {
                  void client.navigate(targetUrl);
                }
              } catch {
                // ignore invalid URL
              }
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetPath);
        }
        return undefined;
      }),
  );
});
