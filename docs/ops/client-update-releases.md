# Client update releases

How to publish the public files that Merchant Client Apps read for a soft update prompt. Apps never call private `mmed555/MO7I-Cashier` and never embed a GitHub token. ADR 0027.

Channel host: **`https://releases.muqtaren.com`** (static nginx on the MUQTAREN VPS). Not a public GitHub releases repo.

Homepage buttons may still point at other URLs. The in-app checker only reads the paths below.

## 1. One-time site (already done on the VPS)

| Item | Value |
| --- | --- |
| DNS | `releases.muqtaren.com` → VPS `187.126.11.41` (wildcard / A already in place) |
| Docroot | `/www/wwwroot/releases.muqtaren.com` |
| Nginx | `/www/server/panel/vhost/nginx/releases.muqtaren.com.conf` (exact `server_name`, ahead of `*.muqtaren.com` → Next.js) |
| TLS | Wildcard cert `wildcard.muqtaren.com` |

Do **not** use `updates.muqtaren.com` — that host is caught by the storefront tenant router.

## 2. Layout

```
/www/wwwroot/releases.muqtaren.com/
  android/update.json
  android/app-release.apk
  windows/update.json
  windows/muqtaren-cashier-X.Y.Z-windows-x64-setup.exe
```

## 3. Filenames

| App | Build today | Public asset name |
| --- | --- | --- |
| Android | `apps/mobile/build/app/outputs/flutter-apk/app-release.apk` | `app-release.apk` |
| Windows | `dist/app-releases/muqtaren-cashier-X.Y.Z-windows-x64-setup.exe` | same file name |

`X.Y.Z` is `pubspec.yaml` `version` before `+`. Bump `+build` on every ship, even when `x.y.z` stays the same (Android rejects a sideload whose versionCode is not higher).

## 4. `update.json`

UTF-8. `schema` 1. `build` is a JSON number, not a string.

```json
{
  "schema": 1,
  "channel": "android",
  "version": "0.2.0",
  "build": 3,
  "tag": "mobile-v0.2.0",
  "asset_name": "app-release.apk",
  "download_url": "https://releases.muqtaren.com/android/app-release.apk",
  "sha256": "<hex from sha256sum>",
  "published_at": "2026-12-18T12:00:00Z",
  "notes": "إصلاح درج النقدية"
}
```

Windows uses `"channel": "windows"`, tag `desktop-vX.Y.Z`, `asset_name` `muqtaren-cashier-X.Y.Z-windows-x64-setup.exe`, and:

`https://releases.muqtaren.com/windows/muqtaren-cashier-X.Y.Z-windows-x64-setup.exe`

Rules the app enforces:

- `version` is `x.y.z`. Compare version first, then `build` (integers, not string sort).
- `download_url` host must be `releases.muqtaren.com` under `/android/*.apk` or `/windows/*.exe`. Anything else is ignored.
- `notes` is optional and shown in the prompt.
- `sha256` is recorded for the operator. v1 does not download the file and does not check the hash.
- `min_build` is not read yet. Do not add it until the force-update wave.

The app requests:

- Android: `https://releases.muqtaren.com/android/update.json`
- Windows: `https://releases.muqtaren.com/windows/update.json`

`User-Agent: muqtaren-cashier`. No `Authorization`. Timeout 8s. At most one try per 12 hours. Play Store installs (`com.android.vending`) skip the prompt.

## 5. Publish a ship

### Preferred (Windows operator PC)

1. Copy `scripts/windows/publish.env.example` → `scripts/windows/publish.env` and set `RELEASES_HOST` + `RELEASES_SSH_KEY` (or password + PuTTY `pscp`).
2. From the repo root:

```bat
build-windows-release.bat -Target Both
```

This builds Windows and/or Android (`-Target Windows` / `-Target Android`), uploads the binary to the VPS, and rewrites `update.json` with the new `download_url`. Details: [windows-desktop-release.md](./windows-desktop-release.md).

### Manual (any OS with scp)

```bash
# Android example. VERSION has no plus. BUILD is the pubspec +N.
VERSION=0.2.0
BUILD=3
APK=apps/mobile/build/app/outputs/flutter-apk/app-release.apk
SHA=$(sha256sum "$APK" | awk '{print $1}')
PUB_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)

scp "$APK" root@187.126.11.41:/www/wwwroot/releases.muqtaren.com/android/app-release.apk

ssh root@187.126.11.41 "cat > /www/wwwroot/releases.muqtaren.com/android/update.json" <<EOF
{
  "schema": 1,
  "channel": "android",
  "version": "$VERSION",
  "build": $BUILD,
  "tag": "mobile-v$VERSION",
  "asset_name": "app-release.apk",
  "download_url": "https://releases.muqtaren.com/android/app-release.apk",
  "sha256": "$SHA",
  "published_at": "$PUB_AT",
  "notes": "وصف مختصر للتحديث"
}
EOF
```

Windows: copy the `.exe` into `/windows/` and write `/windows/update.json` the same way with `channel: windows`.

## 6. Ship checklist

- [ ] `pubspec` `+build` bumped.
- [ ] Real APK/EXE uploaded under `/android` or `/windows` (not the placeholder text file).
- [ ] Matching `update.json` rewritten; `version` / `build` greater than the previous ship.
- [ ] `curl -s https://releases.muqtaren.com/android/update.json` (or windows) returns the new JSON.
- [ ] `sha256` matches `sha256sum` of the uploaded file.
- [ ] Optional: keep a private GitHub Release on `MUQTAREN Cashier` for archive; the app does not read it.

## 7. Arabic operator note

1. لا حاجة لمستودع GitHub عام. القناة على `releases.muqtaren.com`.
2. ارفع الملف ثم حدّث `update.json` في نفس المجلد.
3. الحقول: `version` مثل `0.2.0`، و `build` رقم صحيح، و `download_url` على `https://releases.muqtaren.com/...`. `notes` اختياري ويظهر في التنبيه.
