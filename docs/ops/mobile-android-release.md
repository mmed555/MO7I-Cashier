# Merchant Client Android release

How to rebuild and publish the Merchant Client Android APK for homepage downloads.

## Prerequisites

- Flutter SDK (`PATH` includes `/opt/flutter/bin` on CI/build hosts)
- Android SDK: `ANDROID_HOME=/opt/android-sdk`
- Repo checkout that includes the Flutter app under `apps/mobile` (see ADR 0025 / `feat/flutter-merchant-scaffold`)

## Release signing (official APK / Play Store)

`apps/mobile/android/app/build.gradle.kts` reads signing credentials from `apps/mobile/android/key.properties` (gitignored alongside `**/*.jks` and `**/*.keystore`).

1. Copy `apps/mobile/android/key.properties.example` to `apps/mobile/android/key.properties`.
2. Place your upload keystore at:
   - Linux/macOS: `<repo>/apps/mobile/android/muqtaren-upload.jks`
   - Windows: `<repo>\apps\mobile\android\muqtaren-upload.jks`
3. Keep `storeFile=muqtaren-upload.jks` (resolved relative to `apps/mobile/android/`) and set `storePassword`, `keyPassword`, and `keyAlias`.
4. Never commit `key.properties` or any `.jks` / `.keystore` file. Back them up securely outside Git.

If `key.properties` is missing or incomplete, Gradle logs a warning and falls back to `debug` signing so local smoke builds still work. To enforce official signing on a release build, pass `-PrequireReleaseSigning=true` to Gradle (via `flutter build apk --release -PrequireReleaseSigning=true` or in `apps/mobile/android`).

**Important migration note:** Existing installs signed with `Android Debug` cannot update in-place to an APK signed with a new official release keystore. Uninstall the debug-signed app once, install the officially signed APK, and all subsequent releases signed with the same keystore will update in-place.

## Build

```bash
export PATH="/opt/flutter/bin:$PATH"
export ANDROID_HOME=/opt/android-sdk
export ANDROID_SDK_ROOT=/opt/android-sdk

cd apps/mobile
flutter pub get
# Release APKs default to https://cashier.muqtaren.com/api (kDefaultMuqtarenApiBase).
# Local Laravel: --dart-define=MUQTAREN_API_BASE=http://127.0.0.1:8000/api
flutter build apk --release --dart-define=MUQTAREN_API_BASE=https://cashier.muqtaren.com/api
```

Artifact:

`apps/mobile/build/app/outputs/flutter-apk/app-release.apk`

## Version and tag

Read `version` from `apps/mobile/pubspec.yaml` (e.g. `0.1.1+2` → release version `0.1.1`, Android `versionCode` `2`).

Tag format: `mobile-vX.Y.Z`. If that tag already exists, add a unique prerelease suffix (e.g. `mobile-v0.1.0+scaffold1`).

## Publish

```bash
TAG=mobile-v0.1.1
APK=apps/mobile/build/app/outputs/flutter-apk/app-release.apk

gh release create "$TAG" "$APK" \
  --repo mmed555/MO7I-Cashier \
  --title "Mobile 0.1.1" \
  --notes "Merchant Client Android APK."
```

Browser download URL pattern:

`https://github.com/mmed555/MO7I-Cashier/releases/download/<tag>/app-release.apk`

Direct asset for this tag:

`https://github.com/mmed555/MO7I-Cashier/releases/download/mobile-v0.1.1/app-release.apk`

Current release: [mobile-v0.1.1](https://github.com/mmed555/MO7I-Cashier/releases/tag/mobile-v0.1.1)

Previous scaffold release: [mobile-v0.1.0](https://github.com/mmed555/MO7I-Cashier/releases/tag/mobile-v0.1.0)

### Homepage downloads

The landing downloads section uses `NEXT_PUBLIC_MOBILE_APK_URL`, which defaults to:

`https://github.com/mmed555/MO7I-Cashier/releases/latest`

That URL stays valid for `mobile-v0.1.1`: GitHub serves the newest non-prerelease tag there, and this tag supersedes `mobile-v0.1.0`. No web code change is required. The page lists `app-release.apk`; it does not deep-link the asset filename.

## Verify

```bash
gh release view mobile-v0.1.1 --repo mmed555/MO7I-Cashier
```

Confirm the `app-release.apk` asset is listed.

## In-app update checker

The merchant app does not read this private release. Copy `app-release.apk` to `releases.muqtaren.com/android/` and refresh `android/update.json`. Steps: [client-update-releases.md](./client-update-releases.md).

## Play and App Store

Homepage APK tags are not a Play or App Store publish. Listing copy, the App Bundle command, and internal-testing versus production steps are in [mobile-store-listings.md](./mobile-store-listings.md). That publish stays with the operator.
