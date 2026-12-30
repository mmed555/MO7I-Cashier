import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NOTIFICATION_CHIME_PRESETS,
  NOTIFICATION_ICON_PATH,
  findNewUnreadNotifications,
  formatRelativeArabicTime,
  playNotificationChime,
  resolveTopNotificationSeverity,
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

  it("defines clear audible multi-tone chime presets and distinct critical alert", () => {
    for (const severity of ["info", "warning", "critical"] as const) {
      const notes = NOTIFICATION_CHIME_PRESETS[severity];
      assert.ok(notes.length >= 3, `${severity} chime should have multiple notes`);
      for (const note of notes) {
        assert.ok(note.gain >= 0.3 && note.gain <= 0.6, `${severity} gain should be clearly audible`);
        assert.ok(note.frequency >= 700 && note.frequency <= 1600);
        assert.ok(note.harmonicGain > 0 && note.harmonicGain < note.gain);
      }
    }
    assert.ok(NOTIFICATION_CHIME_PRESETS.critical.length > NOTIFICATION_CHIME_PRESETS.info.length);
  });

  it("resolves highest notification severity accurately and safely no-ops without window", () => {
    assert.equal(resolveTopNotificationSeverity([{ severity: "info" }]), "info");
    assert.equal(
      resolveTopNotificationSeverity([{ severity: "info" }, { severity: "warning" }]),
      "warning",
    );
    assert.equal(
      resolveTopNotificationSeverity([
        { severity: "warning" },
        { severity: "critical" },
        { severity: "info" },
      ]),
      "critical",
    );
    assert.doesNotThrow(() => playNotificationChime("critical"));
  });

  it("formats Arabic relative timestamps accurately", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    assert.equal(formatRelativeArabicTime("2026-12-30T11:59:40Z", now), "الآن");
    assert.equal(formatRelativeArabicTime("2026-12-30T11:55:00Z", now), "منذ 5 د");
    assert.equal(formatRelativeArabicTime("2026-12-30T10:00:00Z", now), "منذ ساعتين");
    assert.equal(formatRelativeArabicTime("2026-12-29T12:00:00Z", now), "أمس");
    assert.equal(formatRelativeArabicTime("2026-12-10T12:00:00Z", now), "2026-12-10");
    assert.equal(formatRelativeArabicTime(null, now), "");
  });
});
