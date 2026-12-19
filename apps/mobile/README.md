# muqtaren_mobile

Flutter Merchant Client App (Android/iOS) — ADR 0025.

MUQTAREN RTL Arabic shell, live Sanctum login, dual mode (POS | storefront). POS sales enqueue into a tenant-scoped Drift SyncQueue and flush to `POST /api/sync/batch`.

```bash
export PATH=/opt/flutter/bin:$PATH
flutter pub get && flutter analyze && flutter test
flutter run
```
