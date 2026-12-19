# ADR 0027 — Soft update discovery for Merchant Client Apps

## Context

Android and Windows Merchant Client Apps ship as sideloaded binaries (APK and Inno setup). The private `mmed555/MO7I-Cashier` repository returns 404 for unauthenticated release reads, and a GitHub token inside the app would also be able to read source. A separate public GitHub assets repo was considered; the operator preferred hosting on the MUQTAREN VPS instead. Play `in_app_update` and Windows silent install are later waves. Map [#154](https://github.com/mmed555/MO7I-Cashier/issues/154), research [#155](https://github.com/mmed555/MO7I-Cashier/issues/155), decision [#158](https://github.com/mmed555/MO7I-Cashier/issues/158).

## Options considered

1. Call the private GitHub Releases API from the app, with an embedded token.
2. Add `upgrader`, `auto_updater`, or `in_app_update`.
3. Hand-rolled GET of a public channel `update.json` on a dedicated static host, compare `version` then `build`, and open `download_url` in the browser. Package: `packages/muqtaren_updates`.
4. Public GitHub repo `mmed555/MO7I-Cashier-releases` as the static host (superseded by option 3 on `releases.muqtaren.com`).

## Decision

Option 3 on the operator VPS (aaPanel / nginx), host `releases.muqtaren.com`. Source stays private; no GitHub token in the app.

- Android: `GET https://releases.muqtaren.com/android/update.json`
- Windows: `GET https://releases.muqtaren.com/windows/update.json`
- `User-Agent: muqtaren-cashier`. No `Authorization`. Timeout 8 seconds. At most one attempt per 12 hours.
- Newer when remote semver is greater, or semver is equal and remote `build` is greater. Integer compare.
- Soft RTL prompt. Dismiss remembers `{channel, version, build}` until a greater pair exists. Download opens the URL externally.
- `download_url` must be `https://releases.muqtaren.com/android/<file>.apk` or `https://releases.muqtaren.com/windows/<file>.exe`.
- Play installs (`com.android.vending`) skip the prompt. Failures are silent. POS is not blocked.
- Tests may set `--dart-define=MUQTAREN_UPDATE_MANIFEST_URL=`.
- `min_build` / force-update is unread in v1. `sha256` is stored by the operator and not checked, because v1 does not download bytes.

`muqtaren_api` stays wire DTOs. This package owns the check because it needs Flutter, `http`, and `package_info_plus`.

## Consequences

- The operator publishes files under `/www/wwwroot/releases.muqtaren.com` and follows [`docs/ops/client-update-releases.md`](../ops/client-update-releases.md). Homepage download buttons may still point elsewhere.
- Desktop checks only on Windows. Mobile checks only on Android. Other hosts stay quiet unless the manifest override is set.
- A later force-update wave can read `min_build` from the same file without a new endpoint.
- `updates.muqtaren.com` is **not** used: the wildcard Next.js tenant router treats `updates` as a storefront slug.
