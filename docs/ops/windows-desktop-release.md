# Windows / Android client release (operator)

**Who runs this:** the operator on a **Windows** machine with Flutter (+ Inno Setup 6 for desktop).  
**Agents must not** run `flutter build windows` or Inno Setup on Linux CI hosts. Android APK can also be built on Linux; this one-click launcher is Windows-oriented.

Targets:

- Desktop: `apps/desktop` → `muqtaren_cashier.exe` → Inno setup.exe  
- Mobile: `apps/mobile` → `app-release.apk`  
- Soft-update CDN: `https://releases.muqtaren.com` (primary)

## Prerequisites

| Tool | Notes |
|------|--------|
| Flutter SDK | On `PATH`, or set `FLUTTER_ROOT` |
| Inno Setup 6 | `ISCC.exe` (Windows target only) |
| Android SDK | For `-Target Android` / `Both` |
| OpenSSH `scp` or PuTTY `pscp` | CDN upload |
| Clean git working tree | Script restores Flutter-generated plugin files, then refuses to auto-stash other local edits |

Copy [`scripts/windows/publish.env.example`](../../scripts/windows/publish.env.example) → `scripts/windows/publish.env` and set at least:

- `RELEASES_HOST` (e.g. `187.126.11.41`)
- `RELEASES_SSH_KEY` (preferred) or `RELEASES_PASSWORD` + `pscp`

`publish.env` is gitignored. See also [client-update-releases.md](./client-update-releases.md).

## First-time PC setup

Full clone + `publish.env` + tool install: **[windows-operator-setup.md](./windows-operator-setup.md)** (Arabic steps included).

## One-click (interactive)

From the repo root on Windows, double-click or run:

```bat
build-windows-release.bat
```

A menu asks whether to pull `main`, build phone / Windows / both, and whether to publish.  
You can still pass switches directly (skips the menu):

```bat
build-windows-release.bat -Target Both
build-windows-release.bat -Target Windows
build-windows-release.bat -Target Android
```

Or PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\build-and-publish.ps1 -Target Both
```

What it does (default `-Target Both`):

1. Discover leftover build/packaging files and check tools  
2. `git fetch` + merge `origin/main` (unless `-SkipGit`)  
3. **Windows:** drop a stale `apps\desktop\build\windows` CMake cache if it still names `mo7i_desktop` / `mo7i_cashier`, then `flutter build windows --release` + Inno → `dist\app-releases\muqtaren-cashier-{version}-windows-x64-setup.exe`  
4. **Android:** `flutter build apk --release` → also copies under `dist\app-releases\`  
5. **CDN:** `scp`/`pscp` binary + rewritten `update.json` to `/www/wwwroot/releases.muqtaren.com/{windows\|android}/`  
6. **GitHub backup (default ON):** private `mmed555/MO7I-Cashier` Releases (`-SkipGitHub` to disable)  
7. Optional catalog API (only if `ADMIN_*` set)

## Useful switches

| Switch | Effect |
|--------|--------|
| `-Target Both\|Windows\|Android` | What to build (default `Both`) |
| `-DiscoverOnly` | Tool/path inventory only |
| `-SkipGit` | Do not fetch/merge `origin/main` |
| `-SkipPublish` | Build only; no CDN / GitHub |
| `-SkipCdn` | Do not upload to `releases.muqtaren.com` |
| `-SkipGitHub` | Skip private GitHub Releases backup (CDN still runs) |
| `-SkipCatalog` | Skip optional catalog POST |
| `-SkipInno` | Not supported for Windows publish (installer required) |

## Output / CDN URLs

| Artifact | Path / URL |
|----------|------------|
| Windows installer | `dist\app-releases\muqtaren-cashier-{ver}-windows-x64-setup.exe` |
| Android APK | `apps\mobile\build\app\outputs\flutter-apk\app-release.apk` |
| Windows channel | `https://releases.muqtaren.com/windows/update.json` |
| Android channel | `https://releases.muqtaren.com/android/update.json` |

Version + build come from each app `pubspec.yaml` (`version: x.y.z+build`). Bump `+build` on every ship.

`flutter pub get` on Windows rewrites the desktop plugin registrant files for Linux, macOS, and Windows. Those generated files are gitignored. The release script also restores any leftover tracked copies before `git pull`, so that churn does not fail the clean-tree check.

## In-app update checker

Apps read the CDN manifests only (ADR 0027). After a successful CDN publish, soft-update prompts use the new `download_url` in `update.json`.
