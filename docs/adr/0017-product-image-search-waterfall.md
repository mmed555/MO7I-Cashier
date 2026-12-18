# 0017. Hybrid Waterfall Product Image Search by Name

Store managers can search and attach product and per-unit images by name directly inside `ProductImageGalleryUploader` (`GET /api/media/search` and `POST /api/media/import-from-url`) without leaving the product create/edit form. Searches follow a cost-controlled three-tier waterfall:
1. **Shared Muqtarin Catalog (`shared_product_media`)**: Free, instant local index matching barcode and normalized Arabic/Latin product titles (`أ/إ/آ -> ا`, `ة -> ه`, `ى -> ي`, stripped diacritics) prioritized by unit match and `usage_count`.
2. **Open Food Facts**: Free external lookup by barcode (`/api/v2/product/{barcode}.json`) and product name (`/cgi/search.pl`), fail-open on upstream timeouts.
3. **Serper Google Images (`google.serper.dev/images`)**: Fallback when free sources yield `< 6` items (or when `force_web=1` is requested), cached for 24 hours by normalized query + `packshot` mode.

Every selected external image is downloaded server-side through `RemoteUrlSecurityGuard`, verified via `finfo` MIME inspection (`image/jpeg`, `png`, `webp`, `gif`, `avif`), stored under the tenant's `/api/media/tenants/{tenantId}/{folder}/...` directory (with GD thumbnail generation when supported), and indexed into `shared_product_media`. Paid Tier 3 access uses either the store's encrypted BYOK key (`tenants.media_search_settings.serper_api_key_encrypted`) without monthly limits or the SuperAdmin platform key (`SystemSetting` `serper_api_key`) metered per tenant by `ImageSearchPlanGate` (`SubscriptionPlan.features_json['image_search_monthly_requests']`, default Starter 30 / Growth 200 / Enterprise 1000, overridable via `TenantOverride`).

## Considered Options

1. **Hotlink external image URLs directly onto products** — rejected; external CDN links break, trigger CORS/hotlink blocks in POS/Offline caches, and bypass tenant media ownership.
2. **Send every search straight to Serper without free tiers or plan quotas** — rejected; exposes platform API spend to unbounded tenant consumption and skips instant reusable matches.
3. **Client-side fetch of remote URLs** — rejected; blocked by browser CORS on merchant/brand sites and prevents centralized SSRF validation.

## Consequences

- `StoreSettingsController` exposes masked BYOK configuration and live monthly quota status under `data.media_search`; `SystemSettingController` encrypts/masks platform `serper_api_key` under the `media_search` group.
- `RemoteUrlSecurityGuard` rejects private/loopback/link-local/reserved IPs, internal hostnames (`localhost`, `*.local`, `*.internal`), embedded URL credentials, non-HTTP(S) schemes, unsafe redirects, and oversized payloads (`> 8 MB`).
- `ProductImageGalleryUploader` displays source badges (`مكتبة مقترن`, `Open Food Facts`, `بحث الويب`), image dimensions (`W×H`), `< 300px` low-resolution warnings, `packshot` white-background filtering, single/multi-select import, and live quota indicators.
