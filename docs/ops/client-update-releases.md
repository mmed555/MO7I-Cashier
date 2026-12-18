# Client update releases

How to publish the public files that Merchant Client Apps read for a soft update prompt. Apps never call private `mmed555/MO7I-Cashier` and never embed a GitHub token. ADR 0027.

Homepage buttons may still point at the private repository. That is a separate follow-up. The in-app checker only reads the public assets repository below.

## 1. Create the public repository (once)

Operator step. An agent may not have permission to create it.

1. Create **public** `mmed555/MO7I-Cashier-releases` (assets only; no app source).
2. Leave immutable releases **off**. Channel files are replaced with `--clobber`.
3. Confirm an unauthenticated browser can open a release asset. A private repo returns 404 with no token, which the app treats as "no update".

## 2. Tags

| Kind | Tag | Mutability | Contents |
| --- | --- | --- | --- |
| Channel pointer | `channel-android` | Replace `update.json` | Android manifest only |
| Channel pointer | `channel-windows` | Replace `update.json` | Windows manifest only |
| Binary | `mobile-vX.Y.Z` | Do not move the file | `app-release.apk` |
| Binary | `desktop-vX.Y.Z` | Do not move the file | `mo7i-cashier-X.Y.Z-windows-x64-setup.exe` |

No `+` in tags or file names. No drafts. No prereleases. The `+build` lives in `pubspec.yaml` and in `update.json` `build`, not in the tag. Bump `+build` on every ship, even when `x.y.z` stays the same (Android rejects a sideload whose versionCode is not higher).

Create channel releases once:

```bash
gh release create channel-android --repo mmed555/MO7I-Cashier-releases \
  --title "Android update channel" --latest=false --notes "Pointer. Replaced with --clobber."

gh release create channel-windows --repo mmed555/MO7I-Cashier-releases \
  --title "Windows update channel" --latest=false --notes "Pointer. Replaced with --clobber."
```

`--latest=false` keeps GitHub's single "latest" pointer away from these channels. Mobile and desktop must not share `/releases/latest`.

## 3. Filenames

| App | Build today | Public asset name |
| --- | --- | --- |
| Android | `apps/mobile/build/app/outputs/flutter-apk/app-release.apk` | `app-release.apk` |
| Windows | `dist/app-releases/mo7i-cashier-X.Y.Z-windows-x64-setup.exe` | same file name |

`X.Y.Z` is `pubspec.yaml` `version` before `+`. Windows script: `scripts/windows/build-and-publish.ps1` (still uploads to the **private** repo). Mirror the bytes to the public repo. Do not rename the APK.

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
  "download_url": "https://github.com/mmed555/MO7I-Cashier-releases/releases/download/mobile-v0.2.0/app-release.apk",
  "sha256": "<hex from sha256sum or the GitHub asset digest>",
  "published_at": "2026-12-18T12:00:00Z",
  "notes": "إصلاح درج النقدية"
}
```

Windows uses `"channel": "windows"`, tag `desktop-vX.Y.Z`, and `asset_name` `mo7i-cashier-X.Y.Z-windows-x64-setup.exe`.

Rules the app enforces:

- `version` is `x.y.z`. Compare version first, then `build` (integers, not string sort).
- `download_url` is `https://github.com/mmed555/MO7I-Cashier-releases/releases/download/<tag>/<asset_name>` and ends in `.apk` or `.exe`. Anything else is ignored.
- `notes` is optional and shown in the prompt.
- `sha256` is recorded for the operator. v1 does not download the file and does not check the hash.
- `min_build` is not read yet. Do not add it until the force-update wave.

The app requests:

- Android: `https://github.com/mmed555/MO7I-Cashier-releases/releases/download/channel-android/update.json`
- Windows: `https://github.com/mmed555/MO7I-Cashier-releases/releases/download/channel-windows/update.json`

`User-Agent: mo7i-cashier`. No `Authorization`. Timeout 8s. At most one try per 12 hours. Play Store installs (`com.android.vending`) skip the prompt.

## 5. Publish a ship

```bash
# Android example. VERSION has no plus. BUILD is the pubspec +N.
VERSION=0.2.0
BUILD=3
TAG=mobile-v0.2.0
APK=apps/mobile/build/app/outputs/flutter-apk/app-release.apk
SHA=$(sha256sum "$APK" | awk '{print $1}')

gh release create "$TAG" "$APK#app-release.apk" \
  --repo mmed555/MO7I-Cashier-releases \
  --title "Mobile $VERSION" \
  --latest=false \
  --notes "Merchant Client Android APK."

cat > update.json <<EOF
{
  "schema": 1,
  "channel": "android",
  "version": "$VERSION",
  "build": $BUILD,
  "tag": "$TAG",
  "asset_name": "app-release.apk",
  "download_url": "https://github.com/mmed555/MO7I-Cashier-releases/releases/download/$TAG/app-release.apk",
  "sha256": "$SHA",
  "published_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF

gh release upload channel-android update.json \
  --repo mmed555/MO7I-Cashier-releases \
  --clobber
```

Windows is the same with `channel-windows`, tag `desktop-vX.Y.Z`, and the setup `.exe`.

## 6. Checklist

- [ ] `apps/mobile` or `apps/desktop` `pubspec.yaml` `version` bumped. `+build` incremented on every ship.
- [ ] Tag is `mobile-vX.Y.Z` or `desktop-vX.Y.Z`. No `+`, no prerelease, no draft.
- [ ] File name is `app-release.apk` or `mo7i-cashier-X.Y.Z-windows-x64-setup.exe`.
- [ ] Asset uploaded to **public** `mmed555/MO7I-Cashier-releases` with `--latest=false`.
- [ ] `download_url` uses that host and ends with `asset_name`.
- [ ] `version` / `build` in `update.json` are greater than the previous channel file (version, then build).
- [ ] `sha256` copied from `sha256sum` or `gh release view <tag> --repo mmed555/MO7I-Cashier-releases --json assets`.
- [ ] `update.json` uploaded to `channel-android` or `channel-windows` with `--clobber`.
- [ ] `curl -fsSL -A mo7i-cashier <channel url>` returns 200 and the new JSON with no login.
- [ ] Private repository was not given a token for the app to use.

Override for a fixture build (not a store ship):

```bash
flutter run --dart-define=MO7I_UPDATE_MANIFEST_URL=https://example.test/update.json
```

Loopback `http://127.0.0.1` is accepted only for that define. The download URL inside JSON stays on the public GitHub host.

## العربية

تطبيقات التاجر تطلب ملفاً عاماً واحداً. لا تتصل بمستودع `MO7I-Cashier` الخاص، ولا تحمل رمزاً لـ GitHub.

1. أنشئ مستودعاً **عاماً** باسم `mmed555/MO7I-Cashier-releases` إن لم يكن موجوداً. اترك الإصدارات القابلة للاستبدال (ليست immutable) حتى يعمل `--clobber`.
2. وسمان ثابتان للقناة: `channel-android` و `channel-windows`. كل واحد يحمل `update.json` ويُستبدل عند كل نشر.
3. وسم الملف الثنائي لا يتغير: `mobile-vX.Y.Z` أو `desktop-vX.Y.Z`. ممنوع `+` في اسم الوسم أو الملف. ممنوع المسودة والإصدار التجريبي.
4. أسماء الملفات: `app-release.apk` و `mo7i-cashier-X.Y.Z-windows-x64-setup.exe`.
5. الحقول: `version` مثل `0.2.0`، و `build` رقم صحيح، و `download_url` يبدأ بـ `https://github.com/mmed555/MO7I-Cashier-releases/releases/download/`. `notes` اختياري ويظهر في التنبيه.
6. التطبيق يقارن الإصدار ثم رقم البناء. إذا كان البعيد أكبر يظهر تنبيه يمكن إغلاقه. «لاحقاً» يسكت هذا الزوج حتى يصدر زوج أكبر. الفشل (مهلة، 404، JSON تالف) صامت ونقطة البيع تتابع.
7. قائمة التحقق في القسم الإنجليزي هي نفس الخطوات. بعد الرفع افتح رابط القناة في نافذة خاصة وتأكد أن `update.json` يُحمَّل بلا تسجيل دخول.
