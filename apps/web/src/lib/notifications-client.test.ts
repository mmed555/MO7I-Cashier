import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NOTIFICATION_ICON_PATH,
  findNewUnreadNotifications,
  sanitizeNotificationHref,
  urlBase64ToUint8Array,
} from "./notifications-client";

describe("notifications-client", () => {
  it("uses a lightweight PNG notification icon instead of oversized logo.png", () => {
    assert.equal(NOTIFICATION_ICON_PATH, "/apple-icon.png");
    assert.ok(NOTIFICATION_ICON_PATH.endsWith(".png"));
  });

  it("converts base64url VAPID public keys into Uint8Array accurately", () => {
    const sample = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
    const bytes = urlBase64ToUint8Array(sample);
    assert.equal(bytes.length, 65);
    assert.equal(bytes[0], 0x04);
  });

  it("returns only unseen unread notifications", () => {
    const seen = new Set(["1", "3"]);
    const incoming = [
      { id: 1, read_at: null },
      { id: 2, read_at: "2026-12-30T10:00:00Z" },
      { id: 3, read_at: null },
      { id: 4, read_at: null },
    ];
    const result = findNewUnreadNotifications(incoming, seen);
    assert.deepEqual(result.map((r) => r.id), [4]);
  });

  it("sanitizes notification hrefs to internal relative paths only", () => {
    assert.equal(sanitizeNotificationHref("/admin/inventory/matrix"), "/admin/inventory/matrix");
    assert.equal(sanitizeNotificationHref("https://evil.example"), "/admin");
    assert.equal(sanitizeNotificationHref("//evil.example"), "/admin");
    assert.equal(sanitizeNotificationHref("javascript:alert(1)"), "/admin");
    assert.equal(sanitizeNotificationHref(null), "/admin");
  });
});
