# Merchant phone store listings (operator)

**Who runs this:** the operator with a Google Play Console account and an Apple Developer account.  
**Agents prepare copy and metadata in this repo.** They do not pay store fees, sign in to Play Console or App Store Connect, or upload a binary.

GitHub Release APKs (`mobile-vX.Y.Z`, see [mobile-android-release.md](./mobile-android-release.md)) stay the homepage download. Store tracks are a separate publish.

Placeholder fields for Play / App Store forms: [`apps/mobile/store/listing.yaml`](../../apps/mobile/store/listing.yaml).

## Identity

| | Arabic | English |
|---|---|---|
| Title | مُقْتَرِن كاشير | MUQTAREN Cashier |
| Short description | نقاط البيع والمخزون لتاجر مُقْتَرِن، مع مزامنة دون اتصال. | POS, stock, and sales for MUQTAREN merchants, with offline sync. |

Play short description limit is 80 characters. Both strings above are within that limit. App Store subtitle limit is 30 characters; use **كاشير التاجر** / **Merchant cashier** if the full short description does not fit.

### Full description (Arabic)

مُقْتَرِن كاشير تطبيق التاجر على الجوال.

- نقطة البيع والمخزون والمبيعات والخزينة
- التقارير والموظفين وإعدادات المتجر
- واجهة المتجر والطلبات والعروض
- العمل بالعربية من اليمين إلى اليسار
- حفظ الجلسة على الجهاز، ثم المزامنة مع حساب المتجر عند الاتصال

التطبيق مخصص لموظفي المتجر. لوحة المنصة تبقى على الويب.

### Full description (English)

MUQTAREN Cashier is the merchant app for phone.

- Point of sale, inventory, sales, and treasury
- Reports, employees, and store settings
- Storefront mode for the shop, orders, and offers
- Arabic, right-to-left interface
- The session stays on the device and syncs to the store account when online

The app is for store staff. The platform console stays on the web.

## Privacy

The live privacy policy is the platform page served at `/privacy` (source: `apps/web/src/app/(storefront)/privacy/page.tsx`). Paste that public URL into both consoles. Do not invent a second policy for the app.

What the merchant app adds, for the operator’s store form:

- The Sanctum token and tenant id are stored in the OS secure store (Android Keystore / iOS Keychain).
- The app calls the existing MUQTAREN Cashier API for the signed-in store. It does not ship an ads SDK.
- Screenshots and review notes must use synthetic data only. No real customer phones, national IDs, or fiscal invoices.

## Screenshots checklist

Capture from a release build, portrait phone, Arabic UI. No real customer data.

- [ ] Login
- [ ] Two-step code screen (6 digits)
- [ ] Point of sale
- [ ] Products
- [ ] Sales
- [ ] Settings

Play Console needs at least two phone screenshots (shortest side ≥ 320px, longest side ≤ 3840px). App Store Connect needs the sizes Apple lists for the current iPhone displays; those sizes change, so read the current requirement in App Store Connect before export. A 7-inch and 10-inch tablet set is optional until a tablet listing is required.

## Versioning

Read `version` from `apps/mobile/pubspec.yaml`.

| Field | Example `0.1.1+2` |
|---|---|
| User-facing version | `0.1.1` |
| Android `versionCode` / iOS build | `2` (the number after `+`) |
| Git tag for the GitHub APK | `mobile-v0.1.1` |

Each Play upload needs a higher `versionCode`. Each App Store upload needs a higher build number. If `mobile-vX.Y.Z` already exists on GitHub, follow the suffix rule in [mobile-android-release.md](./mobile-android-release.md). Store consoles still need a unique version code even when the tag is suffixed.

## Google Play

Package name: `com.mo7i.mo7i_mobile`.

1. Create the app in Play Console with that package name. This step needs the operator’s developer account.
2. Build an Android App Bundle on a machine with the Flutter SDK and Android SDK:

   ```bash
   cd apps/mobile
   flutter pub get
   flutter build appbundle --release
   ```

   Artifact: `apps/mobile/build/app/outputs/bundle/release/app-release.aab`.  
   The GitHub APK is not the Play artifact.
3. Upload the `.aab` to the **Internal testing** track. Add tester emails. Confirm the listing copy from this file, the privacy URL, and the screenshot checklist.
4. Promote the same release to production only after internal testing looks right and Play’s review policy is accepted. Production is a separate rollout. Do not treat an internal upload as a public listing.

Signing: use the Play app-signing key Play offers, or an upload key the operator already holds. Do not commit keystores or service-account JSON.

## App Store

Bundle id: `com.mo7i.mo7iMobile`. Display name today in `Info.plist` is `MUQTAREN Cashier`; set the store name to **مُقْتَرِن كاشير** / **MUQTAREN Cashier** in App Store Connect. Changing the on-device display name is a separate app change.

1. Create the app record in App Store Connect. This needs the operator’s Apple Developer membership.
2. Archive and upload from a Mac with signing certificates and a provisioning profile. Those secrets stay off this repo. Linux agents do not run `flutter build ipa`.
3. Ship the build to TestFlight first. Add internal testers.
4. Submit for App Store review after TestFlight, with the copy and privacy URL from this file.

## Out of scope

- Paying the Google or Apple developer fee
- Uploading a binary from CI
- iOS signing secrets, Play service-account keys, and keystores
