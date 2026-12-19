# Execution: Flutter Merchant Client Apps

**Goal:** Merchant phone + desktop Flutter apps (full admin surface over waves), web/backend unchanged; homepage download links; Android APK on GitHub Releases; Windows installer scripts for the operator to run locally (no CI Windows build in this wave).

**Map:** [#122](https://github.com/mmed555/MO7I-Cashier/issues/122) · **ADR:** [0025](../adr/0025-flutter-merchant-clients.md)

## Locked layout (#125 / #126)

```
apps/mobile/          # Flutter Android/iOS
apps/desktop/         # Flutter Windows/macOS (replace/retire Tauri UI path)
packages/muqtaren_sync/   # Dart SyncQueue + SyncClient + Drift (per #124)
packages/muqtaren_print/  # ESC/POS TCP + USB FFI surface (per #123)
packages/muqtaren_api/    # Dart DTOs / wire codecs (hand-maintained; OpenAPI later)
```

Legacy Tauri/TS mobile scaffolds → behaviour reference until deleted in a later ticket.

## Waves (verifiable units)

| Wave | Deliverable | Verify |
|------|-------------|--------|
| **W0** | Docs/ADR/AGENTS on `main` via PR | Review merge |
| **W1** | Flutter scaffold + shared packages + auth/tenant shell + empty admin nav | `flutter analyze`; `flutter test` in packages |
| **W2** | Homepage `#downloads` Android + Windows links (GH Releases URLs) | Web typecheck/build |
| **W3** | Android APK → `gh release` | Asset URL opens |
| **W4** | Windows `build-windows-release.bat` + ps1 + Inno `.iss` + `publish.env.example` | Scripts exist; **operator runs on Windows** |
| **W5+** | Module waves: POS → catalog → sales/treasury → … | Per-module PR |

## Operator owns

- Running Windows Flutter build + Inno + optional GH release on their machine (scripts only from agents).
- Publishing the merchant phone app to Google Play and the App Store. Listing copy and metadata live in [`docs/ops/mobile-store-listings.md`](../ops/mobile-store-listings.md). **Store publish = operator**, same as the Windows installer: agents do not pay store fees or upload binaries.

## Agent briefs

### A-Docs
Land ADR 0025, plan, glossary, AGENTS, supersession notes; update map #122 Decisions-so-far for #125/#126.

### A-Scaffold
Create Flutter apps + Dart packages per layout; minimal MUQTAREN RTL shell; Sanctum login stub; wire `muqtaren_sync` memory→Drift adapter skeleton; print mock target. PR `feat(flutter): scaffold merchant mobile+desktop clients`.

### A-Web-Downloads
Add downloads section on `SaaSPlatformLandingPage` / showcase: Android APK + Windows setup links from env/`NEXT_PUBLIC_*` or latest release convention `https://github.com/mmed555/MO7I-Cashier/releases/latest`. PR `feat(web): homepage merchant app download links`.

### A-Mobile-Release
`flutter build apk` from `apps/mobile`; `gh release create` with APK; document tag scheme `mobile-vX.Y.Z`. PR or release notes.

### A-Windows-Scripts
Port miqtarin-VPN pattern to this repo: root `build-windows-release.bat`, `scripts/windows/build-and-publish.ps1`, `muqtaren-cashier.iss`, `publish.env.example` targeting `apps/desktop`. **Do not run Windows build.** Optional catalog API hook stubbed/documented. PR `chore(desktop): Windows one-click build+publish scripts`.
EOF