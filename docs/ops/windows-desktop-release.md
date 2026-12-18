# Windows desktop release (operator)

**Who runs this:** the operator on a Windows machine with Flutter + Inno Setup 6 + GitHub CLI.  
**Agents must not** run `flutter build windows` or Inno Setup on Linux CI hosts.

Ported from the MUQTAREN VPN one-click pattern. Targets Flutter at `apps/desktop` (binary `mo7i_cashier.exe`).

## Prerequisites

| Tool | Notes |
|------|--------|
| Flutter SDK (Windows desktop enabled) | On `PATH`, or set `FLUTTER_ROOT` |
| Inno Setup 6 | Provides `ISCC.exe` |
| GitHub CLI (`gh`) | `gh auth login` with push access to `mmed555/MO7I-Cashier` |
| Clean git working tree | Script refuses to auto-stash |

Optional: copy [`scripts/windows/publish.env.example`](../../scripts/windows/publish.env.example) → `scripts/windows/publish.env` for `FLUTTER_ROOT` or future catalog API credentials. `publish.env` is gitignored.

## One-click

From the repo root on Windows:

```bat
build-windows-release.bat
```

Or PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\build-and-publish.ps1
```

What it does:

1. Discover leftover build/packaging files and check tools  
2. `git fetch` + fast-forward merge `origin/main` (unless `-SkipGit`)  
3. `flutter pub get` + `flutter build windows --release` in `apps/desktop`  
4. Inno Setup → `dist\app-releases\mo7i-cashier-{version}-windows-x64-setup.exe`  
5. GitHub Release tag `desktop-v{version}` on `mmed555/MO7I-Cashier`  
6. Optional catalog API registration (skipped unless `ADMIN_USER` / `ADMIN_PASSWORD` / `API_BASE` are set)

## Useful switches

| Switch | Effect |
|--------|--------|
| `-DiscoverOnly` | Tool/path inventory only |
| `-SkipGit` | Do not fetch/merge `origin/main` |
| `-SkipPublish` | Build installer; do not upload |
| `-SkipCatalog` | Upload to GitHub; skip catalog POST |

## Output layout

| Artifact | Path / URL |
|----------|------------|
| Flutter Release folder | `apps\desktop\build\windows\x64\runner\Release\` |
| Installer | `dist\app-releases\mo7i-cashier-{ver}-windows-x64-setup.exe` |
| Download URL | `https://github.com/mmed555/MO7I-Cashier/releases/download/desktop-v{ver}/…` |

Version is read from `apps/desktop/pubspec.yaml` (`version: x.y.z+build`).

## In-app update checker

The script above still uploads to private `mmed555/MO7I-Cashier`. The desktop app does not read that repo. Mirror `mo7i-cashier-{ver}-windows-x64-setup.exe` to public `mmed555/MO7I-Cashier-releases` under tag `desktop-v{ver}` and refresh `channel-windows/update.json`. Steps: [client-update-releases.md](./client-update-releases.md).

## Catalog API (optional / stub)

MO7I-Cashier does **not** require live admin credentials for a Windows publish. Homepage download links can point at GitHub Releases directly.

If a future `AppRelease` catalog exists (same shape as MUQTAREN VPN):

1. Set in `publish.env`: `API_BASE`, `ADMIN_USER`, `ADMIN_PASSWORD`  
2. Script POSTs to `{API_BASE}/admin/releases` after GitHub upload  
3. Failure of that step is a warning only; the GitHub asset remains the source of truth

## Scaffold note

Until the Flutter desktop scaffold lands under `apps/desktop`, `-DiscoverOnly` still works; a full build fails with a clear missing-`pubspec.yaml` error. Expected Inno binary name: `mo7i_cashier.exe` (match `name:` in `pubspec.yaml`).
