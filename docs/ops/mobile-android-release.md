# Merchant Client Android release

How to rebuild and publish the Merchant Client Android APK for homepage downloads.

## Prerequisites

- Flutter SDK (`PATH` includes `/opt/flutter/bin` on CI/build hosts)
- Android SDK: `ANDROID_HOME=/opt/android-sdk`
- Repo checkout that includes the Flutter app under `apps/mobile` (see ADR 0025 / `feat/flutter-merchant-scaffold`)

## Build

```bash
export PATH="/opt/flutter/bin:$PATH"
export ANDROID_HOME=/opt/android-sdk
export ANDROID_SDK_ROOT=/opt/android-sdk

cd apps/mobile
flutter pub get
flutter build apk --release
```

Artifact:

`apps/mobile/build/app/outputs/flutter-apk/app-release.apk`

## Version and tag

Read `version` from `apps/mobile/pubspec.yaml` (e.g. `0.1.0+1` → release version `0.1.0`).

Tag format: `mobile-vX.Y.Z`. If that tag already exists, add a unique prerelease suffix (e.g. `mobile-v0.1.0+scaffold1`).

## Publish

```bash
TAG=mobile-v0.1.0
APK=apps/mobile/build/app/outputs/flutter-apk/app-release.apk

gh release create "$TAG" "$APK" \
  --repo mmed555/MO7I-Cashier \
  --title "Mobile 0.1.0" \
  --notes "Merchant Client Android APK (Flutter scaffold)."
```

Browser download URL pattern:

`https://github.com/mmed555/MO7I-Cashier/releases/download/<tag>/app-release.apk`

Current scaffold release: [mobile-v0.1.0](https://github.com/mmed555/MO7I-Cashier/releases/tag/mobile-v0.1.0)

## Verify

```bash
gh release view mobile-v0.1.0 --repo mmed555/MO7I-Cashier
```

Confirm the `app-release.apk` asset is listed.
