#Requires -Version 5.1
# MUQTAREN Cashier - Windows and/or Android build + CDN publish
# ASCII-only script for Windows PowerShell 5.1 compatibility.
#
# Usage:
#   build-windows-release.bat                  (interactive menu)
#   build-windows-release.bat -Target Both
#   build-windows-release.bat -Target Windows
#   build-windows-release.bat -Target Android
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\build-and-publish.ps1 -DiscoverOnly
#
# Credentials: copy publish.env.example to publish.env (gitignored).
# Primary publish: releases.muqtaren.com (SSH). GitHub Releases is also ON by default
# as a private backup (-SkipGitHub to disable).

[CmdletBinding()]
param(
  [ValidateSet('Both', 'Windows', 'Android')]
  [string]$Target = 'Both',
  [switch]$DiscoverOnly,
  [switch]$SkipGit,
  [switch]$SkipPublish,
  [switch]$SkipCdn,
  [switch]$SkipGitHub,
  [switch]$SkipInno,
  [switch]$SkipCatalog,
  [switch]$AllowUnsigned
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
  Write-Host ''
  Write-Host ("==> {0}" -f $Message) -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
  Write-Host ("    OK  {0}" -f $Message) -ForegroundColor Green
}

function Write-WarnLine([string]$Message) {
  Write-Host ("    !!  {0}" -f $Message) -ForegroundColor Yellow
}

function Die([string]$Message) {
  Write-Host ''
  Write-Host ("ERROR: {0}" -f $Message) -ForegroundColor Red
  exit 1
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir '..\..')).Path
Set-Location $RepoRoot

$DesktopDir = Join-Path $RepoRoot 'apps\desktop'
$MobileDir = Join-Path $RepoRoot 'apps\mobile'
$ReleaseDir = Join-Path $DesktopDir 'build\windows\x64\runner\Release'
$ApkPath = Join-Path $MobileDir 'build\app\outputs\flutter-apk\app-release.apk'
$DistDir = Join-Path $RepoRoot 'dist\app-releases'
$BundledIss = Join-Path $ScriptDir 'muqtaren-cashier.iss'
$PublishEnv = Join-Path $ScriptDir 'publish.env'
$ExeName = 'muqtaren_cashier.exe'
$GhRepo = 'mmed555/MO7I-Cashier'
$ProductName = 'MUQTAREN Cashier'
$DefaultCdnBase = 'https://releases.muqtaren.com'
$DefaultCdnRemoteRoot = '/www/wwwroot/releases.muqtaren.com'

function Get-PubspecInfo([string]$AppDir, [string]$Label) {
  $pubspec = Join-Path $AppDir 'pubspec.yaml'
  if (-not (Test-Path -LiteralPath $pubspec)) {
    Die ("Missing {0}. Flutter {1} scaffold must land first." -f $pubspec, $Label)
  }
  $line = Select-String -Path $pubspec -Pattern '^\s*version:\s*([0-9]+\.[0-9]+\.[0-9]+)(?:\+(\d+))?' | Select-Object -First 1
  if (-not $line) { Die ("Could not parse version from {0}" -f $pubspec) }
  $version = $line.Matches[0].Groups[1].Value
  $build = 0
  if ($line.Matches[0].Groups[2].Success -and $line.Matches[0].Groups[2].Value) {
    $build = [int]$line.Matches[0].Groups[2].Value
  }
  return @{
    Version = $version
    Build   = $build
    Label   = ('{0}+{1}' -f $version, $build)
    AppDir  = $AppDir
  }
}

function Get-PubspecVersion {
  return (Get-PubspecInfo -AppDir $DesktopDir -Label 'desktop').Version
}

function Find-InnoCompiler {
  $candidates = @(
    (Join-Path $env:LocalAppData 'Programs\Inno Setup 6\ISCC.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
    (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'),
    'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
    'C:\Program Files\Inno Setup 6\ISCC.exe'
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path -LiteralPath $p)) { return $p }
  }
  $cmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Invoke-DiscoverRemnants {
  Write-Step 'Discovering leftover Windows build / packaging files'

  $patterns = @(
    @{
      Label = 'Inno scripts (.iss)'
      Paths = @(
        (Join-Path $RepoRoot '*.iss'),
        (Join-Path $RepoRoot 'scripts\**\*.iss'),
        (Join-Path $RepoRoot 'apps\desktop\**\*.iss'),
        (Join-Path $RepoRoot 'dist\**\*.iss'),
        (Join-Path $env:USERPROFILE 'Desktop\*.iss'),
        (Join-Path $env:USERPROFILE 'Downloads\*.iss')
      )
    },
    @{
      Label = 'Old setup.exe / zip'
      Paths = @(
        (Join-Path $RepoRoot 'dist\**\*windows*setup*.exe'),
        (Join-Path $RepoRoot 'dist\**\*windows*.zip'),
        (Join-Path $RepoRoot 'apps\desktop\build\**\*setup*.exe'),
        (Join-Path $env:USERPROFILE 'Desktop\*cashier*windows*'),
        (Join-Path $env:USERPROFILE 'Downloads\*cashier*windows*'),
        (Join-Path $env:USERPROFILE 'Desktop\*mo7i*setup*.exe'),
        (Join-Path $env:USERPROFILE 'Downloads\*mo7i*setup*.exe')
      )
    },
    @{
      Label = 'Flutter Release folder'
      Paths = @(
        (Join-Path $ReleaseDir $ExeName)
      )
    },
    @{
      Label = 'Old AI agent scripts'
      Paths = @(
        (Join-Path $RepoRoot '*windows*.bat'),
        (Join-Path $RepoRoot '*windows*.ps1'),
        (Join-Path $RepoRoot 'build*.bat'),
        (Join-Path $RepoRoot 'publish*.bat'),
        (Join-Path $RepoRoot 'scripts\**\*windows*.bat'),
        (Join-Path $RepoRoot 'scripts\**\*windows*.ps1')
      )
    }
  )

  $found = @()
  foreach ($group in $patterns) {
    Write-Host ("  [{0}]" -f $group.Label)
    $any = $false
    foreach ($glob in $group.Paths) {
      $hits = @(Get-Item -Path $glob -ErrorAction SilentlyContinue)
      foreach ($h in $hits) {
        $any = $true
        $rel = $h.FullName
        if ($rel.StartsWith($RepoRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
          $rel = $rel.Substring($RepoRoot.Length).TrimStart('\')
        }
        if ($h.PSIsContainer) {
          $size = '<dir>'
        } else {
          $size = ('{0:N1} MB' -f ($h.Length / 1MB))
        }
        Write-Host ('    - {0}  ({1})' -f $rel, $size)
        $found += [pscustomobject]@{ Label = $group.Label; Path = $h.FullName; Size = $size }
      }
    }
    if (-not $any) {
      Write-Host '    (none)'
    }
  }

  Write-Host ''
  Write-Host 'Tools:'
  foreach ($t in @('git', 'flutter', 'gh', 'ISCC')) {
    if ($t -eq 'ISCC') {
      $iscc = Find-InnoCompiler
      if ($iscc) { Write-Ok ("Inno Setup: {0}" -f $iscc) } else { Write-WarnLine 'Inno Setup ISCC.exe not found' }
      continue
    }
    if ($t -eq 'flutter') {
      $flutter = Find-Flutter
      if ($flutter) { Write-Ok ("flutter = {0}" -f $flutter) } else { Write-WarnLine 'flutter not found (PATH or common install dirs)' }
      continue
    }
    $c = Get-Command $t -ErrorAction SilentlyContinue
    if ($c) { Write-Ok ("{0} = {1}" -f $t, $c.Source) } else { Write-WarnLine ("{0} not on PATH" -f $t) }
  }

  if (Test-Path -LiteralPath $PublishEnv) {
    Write-Ok 'publish.env present (CDN SSH / FLUTTER_ROOT / optional catalog)'
  } else {
    Write-WarnLine 'publish.env missing - copy publish.env.example (RELEASES_HOST + SSH required for CDN publish)'
  }
  if (Get-Command scp -ErrorAction SilentlyContinue) {
    Write-Ok 'scp (OpenSSH) available for CDN upload'
  } elseif (Get-Command pscp -ErrorAction SilentlyContinue) {
    Write-Ok 'pscp (PuTTY) available for CDN upload'
  } else {
    Write-WarnLine 'scp/pscp not found - install OpenSSH Client or PuTTY for CDN upload'
  }

  $pubspec = Join-Path $DesktopDir 'pubspec.yaml'
  if (Test-Path -LiteralPath $pubspec) {
    Write-Ok 'apps\desktop\pubspec.yaml present'
  } else {
    Write-WarnLine 'apps\desktop\pubspec.yaml missing - Flutter desktop scaffold not landed yet'
  }

  return $found
}

function Resolve-FlutterBat([string]$Hint) {
  if (-not $Hint) { return $null }
  $hint = $Hint.Trim().Trim('"')
  if (-not $hint) { return $null }

  # Accept either the SDK root (...\flutter) or the bat itself (...\flutter\bin\flutter.bat).
  if ($hint -match '(?i)[\\/]flutter\.bat$') {
    if (Test-Path -LiteralPath $hint) { return (Resolve-Path -LiteralPath $hint).Path }
    return $null
  }

  $bat = Join-Path $hint 'bin\flutter.bat'
  if (Test-Path -LiteralPath $bat) { return (Resolve-Path -LiteralPath $bat).Path }
  return $null
}

function Find-Flutter {
  # 1) Already on PATH
  $cmd = Get-Command flutter -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  # 2) Explicit env / publish.env (loaded later for Admin; peek file early too)
  foreach ($envName in @('FLUTTER_ROOT', 'FLUTTER_HOME', 'FLUTTER_SDK')) {
    $fromEnv = Resolve-FlutterBat ([string](Get-Item -Path ("Env:{0}" -f $envName) -ErrorAction SilentlyContinue).Value)
    if ($fromEnv) { return $fromEnv }
  }
  if (Test-Path -LiteralPath $PublishEnv) {
    Get-Content -LiteralPath $PublishEnv -Encoding UTF8 -ErrorAction SilentlyContinue | ForEach-Object {
      $line = $_.Trim()
      if ($line -match '^(?i)FLUTTER_(ROOT|HOME|SDK)\s*=\s*(.+)$') {
        $fromFile = Resolve-FlutterBat $Matches[2]
        if ($fromFile) { $script:__flutterFromPublishEnv = $fromFile }
      }
    }
    if ($script:__flutterFromPublishEnv) { return $script:__flutterFromPublishEnv }
  }

  # 3) Well-known Windows locations (any machine that cloned the repo)
  $candidates = New-Object System.Collections.Generic.List[string]
  foreach ($root in @('E:\flutter', 'D:\flutter', 'C:\flutter', 'F:\flutter')) {
    [void]$candidates.Add($root)
  }
  foreach ($base in @(
      $env:LOCALAPPDATA,
      $env:USERPROFILE,
      (Join-Path $env:USERPROFILE 'develop'),
      (Join-Path $env:USERPROFILE 'dev'),
      (Join-Path $env:USERPROFILE 'src'),
      (Join-Path $env:USERPROFILE 'tools'),
      'C:\src',
      'C:\tools',
      'C:\dev',
      'C:\Program Files',
      'C:\Program Files (x86)'
    )) {
    if (-not $base) { continue }
    [void]$candidates.Add((Join-Path $base 'flutter'))
    [void]$candidates.Add((Join-Path $base 'flutter_windows'))
  }

  foreach ($root in $candidates) {
    $hit = Resolve-FlutterBat $root
    if ($hit) { return $hit }
  }

  # 4) where.exe fallback (PATH may be incomplete for PowerShell)
  $where = Get-Command where.exe -ErrorAction SilentlyContinue
  if ($where) {
    $lines = & where.exe flutter 2>$null
    foreach ($line in @($lines)) {
      if ($line -and (Test-Path -LiteralPath $line)) { return $line }
    }
  }

  return $null
}

function Quote-CmdArg([string]$Value) {
  return ('"{0}"' -f ($Value -replace '"', '""'))
}

# Windows PowerShell 5.1 + $ErrorActionPreference=Stop treats native stderr
# (including harmless git CRLF warnings) as terminating NativeCommandError.
# Always run git through cmd so only the exit code matters.
function Invoke-Git {
  param(
    [Parameter(Mandatory = $true)][string[]]$GitArgs,
    [switch]$Quiet
  )
  $parts = @('git', '-C', (Quote-CmdArg $RepoRoot)) + @($GitArgs | ForEach-Object { Quote-CmdArg $_ })
  $cmdline = $parts -join ' '
  if ($Quiet) {
    cmd /c "$cmdline >nul 2>&1" | Out-Null
    return @{ ExitCode = $LASTEXITCODE; Output = @() }
  }
  $raw = cmd /c "$cmdline 2>&1"
  $lines = @()
  if ($null -ne $raw) {
    if ($raw -is [System.Array]) { $lines = @($raw | ForEach-Object { "$_" }) }
    else { $lines = @("$raw") }
  }
  return @{ ExitCode = $LASTEXITCODE; Output = $lines }
}

function Test-FlutterGeneratedRelativePath {
  param([Parameter(Mandatory = $true)][string]$RelativePath)
  $normalized = (($RelativePath -replace '\\', '/').Trim().Trim('"'))
  if ($normalized -match '(^|/)generated_plugin_registrant\.(cc|h|java|m|swift)$') { return $true }
  if ($normalized -match '(^|/)GeneratedPluginRegistrant\.(swift|h|m|java)$') { return $true }
  if ($normalized -match '(^|/)generated_plugins\.cmake$') { return $true }
  if ($normalized -match '^apps/(desktop|mobile)/lib/l10n/app_localizations.*\.dart$') { return $true }
  return $false
}

function Get-GitPorcelainPaths {
  param([string[]]$Lines)
  $paths = @()
  foreach ($line in @($Lines)) {
    if ([string]::IsNullOrWhiteSpace($line) -or $line.Length -lt 4) { continue }
    $rest = $line.Substring(3)
    if ($rest -match ' -> ') {
      $rest = ($rest -split ' -> ', 2)[1]
    }
    $paths += $rest.Trim().Trim('"')
  }
  return $paths
}

function Restore-FlutterGeneratedDirt {
  # Flutter rewrites plugin registrants on every pub get / desktop build.
  # Windows pub get also dirties the Linux and macOS copies. That churn
  # must not block a release pull of origin/main. Real source edits still fail.
  $status = Invoke-Git -GitArgs @('status', '--porcelain')
  if ($status.ExitCode -ne 0) {
    $status.Output | ForEach-Object { Write-Host $_ }
    Die 'git status failed'
  }

  $dirty = @()
  foreach ($rel in @(Get-GitPorcelainPaths -Lines $status.Output)) {
    if (Test-FlutterGeneratedRelativePath -RelativePath $rel) {
      $dirty += ($rel -replace '\\', '/')
    }
  }
  $dirty = @($dirty | Select-Object -Unique)
  if ($dirty.Count -eq 0) { return }

  Write-WarnLine ('Restoring {0} Flutter-generated file(s) before git sync' -f $dirty.Count)
  foreach ($rel in $dirty) {
    Write-Host ('    - {0}' -f $rel)
  }
  $checkoutArgs = @('checkout', '--') + $dirty
  $checkout = Invoke-Git -Quiet -GitArgs $checkoutArgs
  if ($checkout.ExitCode -ne 0) {
    Die 'Could not restore Flutter-generated files. Run: git checkout -- on those paths, then re-run.'
  }
}

function Assert-CleanGit {
  $status = Invoke-Git -GitArgs @('status', '--porcelain')
  if ($status.ExitCode -ne 0) {
    $status.Output | ForEach-Object { Write-Host $_ }
    Die 'git status failed'
  }
  $dirtyLines = @($status.Output | Where-Object { $_.Trim().Length -gt 0 })
  if ($dirtyLines.Count -gt 0) {
    $dirtyLines | ForEach-Object { Write-Host $_ }
    Die 'Working tree is not clean. Commit/stash/discard local changes first. (Script will not auto-stash.)'
  }
}

function Update-FromMain {
  Write-Step 'git fetch + merge latest origin/main (keep current branch)'
  Restore-FlutterGeneratedDirt
  Assert-CleanGit
  $fetch = Invoke-Git -GitArgs @('fetch', 'origin')
  if ($fetch.ExitCode -ne 0) {
    $fetch.Output | ForEach-Object { Write-Host $_ }
    Die 'git fetch failed'
  }

  $branchInfo = Invoke-Git -GitArgs @('rev-parse', '--abbrev-ref', 'HEAD')
  if ($branchInfo.ExitCode -ne 0 -or $branchInfo.Output.Count -lt 1) {
    Die 'Could not read current branch'
  }
  $branch = ("{0}" -f $branchInfo.Output[0]).Trim()
  Write-Ok ("Current branch: {0}" -f $branch)

  if ($branch -eq 'main') {
    $pull = Invoke-Git -GitArgs @('pull', '--ff-only', 'origin', 'main')
    if ($pull.ExitCode -ne 0) {
      $pull.Output | ForEach-Object { Write-Host $_ }
      Die 'git pull --ff-only failed on main. Resolve divergence manually.'
    }
  } else {
    $merge = Invoke-Git -GitArgs @('merge', '--ff-only', 'origin/main')
    if ($merge.ExitCode -ne 0) {
      $merge.Output | ForEach-Object { Write-Host $_ }
      Die ("Could not fast-forward merge origin/main into '{0}'. Resolve conflicts then re-run." -f $branch)
    }
  }
  $head = Invoke-Git -GitArgs @('rev-parse', '--short', 'HEAD')
  $headShort = if ($head.Output.Count -gt 0) { ("{0}" -f $head.Output[0]).Trim() } else { '?' }
  Write-Ok ("HEAD = {0} on {1} (includes origin/main)" -f $headShort, $branch)
}

function Die-FlutterStep([string]$Step) {
  Die (@"
$Step failed.

If the log above mentions symlink / Developer Mode:
  1) Run:  start ms-settings:developers
  2) Turn ON "Developer Mode"
  3) Close this window, open a NEW terminal, re-run build-windows-release.bat

Also required for Windows installer: Inno Setup 6 (ISCC.exe)
  https://jrsoftware.org/isdl.php
"@)
}

function Assert-WindowsDevModeHint {
  # Soft check: creating a directory symlink without admin usually needs Developer Mode.
  $probe = Join-Path $env:TEMP ('muqtaren-symlink-probe-' + [guid]::NewGuid().ToString('N'))
  $target = Join-Path $env:TEMP ('muqtaren-symlink-target-' + [guid]::NewGuid().ToString('N'))
  try {
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    $null = New-Item -ItemType SymbolicLink -Path $probe -Target $target -ErrorAction Stop
  } catch {
    Write-WarnLine 'Windows Developer Mode looks OFF (symlink create failed).'
    Write-WarnLine 'Flutter Windows builds need it. Run: start ms-settings:developers  then enable Developer Mode.'
  } finally {
    if (Test-Path -LiteralPath $probe) { Remove-Item -LiteralPath $probe -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue }
  }
}

function Build-FlutterAndroid {
  Write-Step 'flutter pub get + build apk --release (Android)'
  $flutter = Find-Flutter
  if (-not $flutter) {
    Die 'flutter not found. Install Flutter, add bin to PATH, or set FLUTTER_ROOT in publish.env'
  }
  if (-not (Test-Path -LiteralPath (Join-Path $MobileDir 'pubspec.yaml'))) {
    Die ("Missing apps\mobile scaffold at {0}" -f $MobileDir)
  }

  $androidDartDefines = @('--dart-define=MUQTAREN_API_BASE=https://cashier.muqtaren.com/api')
  if ($env:MUQTAREN_UPDATE_MANIFEST_PUBKEY) {
    $androidDartDefines += ('--dart-define=MUQTAREN_UPDATE_MANIFEST_PUBKEY={0}' -f $env:MUQTAREN_UPDATE_MANIFEST_PUBKEY.Trim())
  } elseif (-not $AllowUnsigned) {
    Die 'MUQTAREN_UPDATE_MANIFEST_PUBKEY is required in publish.env for signed update verification (MO7I-SEC-029). Pass -AllowUnsigned only for local dev.'
  } else {
    Write-WarnLine 'AllowUnsigned: building Android without MUQTAREN_UPDATE_MANIFEST_PUBKEY (auto-updates will fail closed).'
  }

  Push-Location $MobileDir
  try {
    & $flutter pub get
    if ($LASTEXITCODE -ne 0) { Die-FlutterStep 'flutter pub get (mobile)' }
    & $flutter build apk --release @androidDartDefines
    if ($LASTEXITCODE -ne 0) { Die-FlutterStep 'flutter build apk --release' }
  } finally {
    Pop-Location
  }

  if (-not (Test-Path -LiteralPath $ApkPath)) {
    Die ("APK missing after build: {0}" -f $ApkPath)
  }
  Write-Ok $ApkPath
  return ,$ApkPath
}

function Clear-StaleWindowsBuildCache {
  # CMake caches the old executable target name. After the rename from
  # mo7i_desktop / mo7i_cashier to muqtaren_cashier, a leftover cache fails with
  # "No target mo7i_desktop". Drop only the gitignored Windows build folder.
  $buildRoot = Join-Path $DesktopDir 'build\windows'
  if (-not (Test-Path -LiteralPath $buildRoot)) { return }

  $stale = $false
  $caches = @(Get-ChildItem -Path $buildRoot -Filter 'CMakeCache.txt' -Recurse -ErrorAction SilentlyContinue)
  foreach ($cache in $caches) {
    $text = Get-Content -LiteralPath $cache.FullName -Raw -ErrorAction SilentlyContinue
    if ([string]::IsNullOrWhiteSpace($text)) { continue }
    if ($text -match 'mo7i_desktop|mo7i_cashier') { $stale = $true; break }
    if ($text -notmatch 'muqtaren_cashier') { $stale = $true; break }
  }

  foreach ($oldExe in @('mo7i_desktop.exe', 'mo7i_cashier.exe')) {
    if (Test-Path -LiteralPath (Join-Path $ReleaseDir $oldExe)) { $stale = $true }
  }

  if (-not $stale) { return }

  Write-WarnLine 'Removing stale Windows CMake cache from the previous executable name'
  Remove-Item -LiteralPath $buildRoot -Recurse -Force
}

function Build-FlutterWindows {
  Write-Step 'flutter pub get + build windows --release'
  $flutter = Find-Flutter
  if (-not $flutter) {
    Die 'flutter not found. Set FLUTTER_ROOT (e.g. E:\flutter), add ...\flutter\bin to PATH, or set FLUTTER_ROOT in scripts\windows\publish.env.'
  }
  Write-Ok ("flutter = {0}" -f $flutter)
  Clear-StaleWindowsBuildCache
  Assert-WindowsDevModeHint
  if (-not (Find-InnoCompiler)) {
    Write-WarnLine 'Inno Setup ISCC.exe not found yet - install from https://jrsoftware.org/isdl.php before publish finishes.'
  }
  $winDartDefines = @('--dart-define=MUQTAREN_API_BASE=https://cashier.muqtaren.com/api')
  if ($env:MUQTAREN_UPDATE_MANIFEST_PUBKEY) {
    $winDartDefines += ('--dart-define=MUQTAREN_UPDATE_MANIFEST_PUBKEY={0}' -f $env:MUQTAREN_UPDATE_MANIFEST_PUBKEY.Trim())
  } elseif (-not $AllowUnsigned) {
    Die 'MUQTAREN_UPDATE_MANIFEST_PUBKEY is required in publish.env for signed update verification (MO7I-SEC-029). Pass -AllowUnsigned only for local dev.'
  } else {
    Write-WarnLine 'AllowUnsigned: building Windows without MUQTAREN_UPDATE_MANIFEST_PUBKEY (auto-updates will fail closed).'
  }

  Push-Location $DesktopDir
  try {
    & $flutter pub get
    if ($LASTEXITCODE -ne 0) { Die-FlutterStep 'flutter pub get (windows)' }
    & $flutter build windows --release @winDartDefines
    if ($LASTEXITCODE -ne 0) { Die-FlutterStep 'flutter build windows --release' }
  } finally {
    Pop-Location
  }

  $exe = Join-Path $ReleaseDir $ExeName
  if (-not (Test-Path -LiteralPath $exe)) {
    Die ("Expected exe missing: {0}. Ensure pubspec name produces {1}." -f $exe, $ExeName)
  }
  Write-Ok ("Built {0}" -f $exe)
}

function Build-InnoSetup([string]$Version) {
  Write-Step 'Inno Setup -> single setup.exe'

  $rootIss = @(Get-Item (Join-Path $RepoRoot '*.iss') -ErrorAction SilentlyContinue)
  foreach ($old in $rootIss) {
    Write-WarnLine ("Found leftover .iss at repo root: {0} - using bundled scripts\windows\muqtaren-cashier.iss" -f $old.Name)
  }

  if (-not (Test-Path -LiteralPath $BundledIss)) {
    Die ("Missing Inno script: {0}" -f $BundledIss)
  }

  $iscc = Find-InnoCompiler
  if (-not $iscc) {
    Die 'Inno Setup 6 not found. Install from https://jrsoftware.org/isdl.php then re-run.'
  }

  New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
  $outBase = ("muqtaren-cashier-{0}-windows-x64-setup" -f $Version)
  $outExe = Join-Path $DistDir ($outBase + '.exe')
  if (Test-Path -LiteralPath $outExe) {
    Write-WarnLine ("Removing previous {0}" -f $outExe)
    Remove-Item -Force -LiteralPath $outExe
  }

  $buildDirAbs = (Resolve-Path -LiteralPath $ReleaseDir).Path
  $outDirAbs = (Resolve-Path -LiteralPath $DistDir).Path

  # Capture ISCC stdout/stderr. Native console output joins the PowerShell
  # pipeline; otherwise the copyright banner pollutes the returned path and
  # later Resolve-Path / Get-FileHash treat it as a drive name.
  $isccLog = & $iscc `
    ("/DMyAppVersion={0}" -f $Version) `
    ("/DMyBuildDir={0}" -f $buildDirAbs) `
    ("/DMyOutputDir={0}" -f $outDirAbs) `
    ("/DMyOutputBase={0}" -f $outBase) `
    $BundledIss 2>&1

  if ($LASTEXITCODE -ne 0) {
    $isccLog | ForEach-Object { Write-Host $_ }
    Die 'ISCC failed'
  }
  if (-not (Test-Path -LiteralPath $outExe)) { Die ("Installer not produced: {0}" -f $outExe) }

  Write-Ok $outExe
  return ,$outExe
}

function Get-FileSha256([string]$Path) {
  return (Get-FileHash -Algorithm SHA256 -Path $Path).Hash.ToLowerInvariant()
}

function Find-SignTool {
  $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $kitRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
  if (Test-Path -LiteralPath $kitRoot) {
    $hit = Get-ChildItem -Path $kitRoot -Filter 'signtool.exe' -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '\\x64\\' } |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($hit) { return $hit.FullName }
  }
  return $null
}

function Invoke-AuthenticodeSign([string]$BinaryPath) {
  Write-Step ('Authenticode sign + verify: {0}' -f (Split-Path $BinaryPath -Leaf))
  Import-PublishEnvSoft

  $pfx = $env:SIGNING_PFX_PATH
  $pfxPass = $env:SIGNING_PFX_PASSWORD
  $thumbprint = $env:SIGNING_CERT_THUMBPRINT
  $timestampUrl = $env:SIGNING_TIMESTAMP_URL
  if (-not $timestampUrl) { $timestampUrl = 'http://timestamp.digicert.com' }

  if (-not $pfx -and -not $thumbprint) {
    if ($AllowUnsigned) {
      Write-WarnLine 'AllowUnsigned: skipping Authenticode signing for admin Windows installer (DO NOT distribute in production).'
      return
    }
    Die 'Windows Authenticode signing is required for PrivilegesRequired=admin installer (MO7I-SEC-029). Set SIGNING_PFX_PATH (+ SIGNING_PFX_PASSWORD) or SIGNING_CERT_THUMBPRINT in publish.env, or pass -AllowUnsigned for local dev only.'
  }

  $signtool = Find-SignTool
  if (-not $signtool) {
    Die 'signtool.exe not found. Install Windows SDK Signing Tools.'
  }

  $signArgs = @('sign', '/fd', 'SHA256', '/tr', $timestampUrl, '/td', 'SHA256')
  if ($pfx) {
    if (-not (Test-Path -LiteralPath $pfx)) {
      Die ("SIGNING_PFX_PATH not found: {0}" -f $pfx)
    }
    $signArgs += @('/f', $pfx)
    if ($pfxPass) { $signArgs += @('/p', $pfxPass) }
  } else {
    $signArgs += @('/sha1', $thumbprint)
  }
  $signArgs += $BinaryPath

  & $signtool @signArgs
  if ($LASTEXITCODE -ne 0) {
    Die 'signtool failed to sign Windows installer'
  }

  $sig = Get-AuthenticodeSignature -LiteralPath $BinaryPath
  if ($sig.Status -ne 'Valid') {
    Die ("Authenticode verification failed for {0}: Status={1}" -f $BinaryPath, $sig.Status)
  }
  Write-Ok ('Authenticode signature Valid ({0})' -f $sig.SignerCertificate.Subject)
}

function Get-ManifestCanonicalPayload {
  param(
    [Parameter(Mandatory = $true)][string]$Channel,
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][int]$Build,
    [Parameter(Mandatory = $true)][string]$AssetName,
    [Parameter(Mandatory = $true)][string]$DownloadUrl,
    [Parameter(Mandatory = $true)][string]$Sha256
  )
  # Must match canonicalUpdateManifestPayload() in packages/muqtaren_updates/lib/src/manifest.dart byte-for-byte.
  return (@(
    'muqtaren-update-v1',
    ('channel={0}' -f $Channel),
    ('version={0}' -f $Version),
    ('build={0}' -f $Build),
    ('asset_name={0}' -f $AssetName),
    ('download_url={0}' -f $DownloadUrl),
    ('sha256={0}' -f $Sha256.ToLowerInvariant())
  ) -join "`n")
}

function Invoke-Ed25519SignPayload([string]$CanonicalPayload) {
  Import-PublishEnvSoft
  $keyPath = $env:UPDATE_SIGNING_KEY_PATH
  if (-not $keyPath) {
    if ($AllowUnsigned) {
      Write-WarnLine 'AllowUnsigned: writing unsigned update.json manifest (clients will reject it unless signed).'
      return $null
    }
    Die 'UPDATE_SIGNING_KEY_PATH (offline Ed25519 PEM private key) is required to sign update.json (MO7I-SEC-029). Pass -AllowUnsigned only for local dev.'
  }
  if (-not (Test-Path -LiteralPath $keyPath)) {
    Die ("UPDATE_SIGNING_KEY_PATH not found: {0}" -f $keyPath)
  }
  $openssl = Get-Command openssl -ErrorAction SilentlyContinue
  if (-not $openssl) {
    Die 'openssl not found on PATH (required for Ed25519 manifest signing).'
  }

  $tmpDir = [System.IO.Path]::GetTempPath()
  $nonce = [guid]::NewGuid().ToString('N')
  $payloadFile = Join-Path $tmpDir ('muqtaren-manifest-' + $nonce + '.txt')
  $sigFile = Join-Path $tmpDir ('muqtaren-manifest-' + $nonce + '.sig')
  try {
    $utf8 = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllText($payloadFile, $CanonicalPayload, $utf8)
    & $openssl.Source pkeyutl -sign -rawin -inkey $keyPath -in $payloadFile -out $sigFile
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $sigFile)) {
      Die 'openssl Ed25519 signing failed'
    }
    $sigBytes = [System.IO.File]::ReadAllBytes($sigFile)
    if ($sigBytes.Length -ne 64) {
      Die ("Expected 64-byte Ed25519 signature, got {0} bytes" -f $sigBytes.Length)
    }
    return ([System.BitConverter]::ToString($sigBytes) -replace '-', '').ToLowerInvariant()
  } finally {
    if (Test-Path -LiteralPath $payloadFile) { Remove-Item -LiteralPath $payloadFile -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $sigFile) { Remove-Item -LiteralPath $sigFile -Force -ErrorAction SilentlyContinue }
  }
}

function Publish-GitHubRelease([string]$Version, [string]$SetupPath) {
  Write-Step 'Upload to GitHub Releases'
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Die 'gh CLI not on PATH (install GitHub CLI and run gh auth login)'
  }

  $tag = ('desktop-v{0}' -f $Version)
  $title = ('{0} {1}' -f $ProductName, $Version)
  $leaf = Split-Path $SetupPath -Leaf
  $sha = Get-FileSha256 $SetupPath
  $notes = @(
    'Windows x64 installer (Inno Setup) for MUQTAREN Cashier.',
    '',
    ('* File: {0}' -f $leaf),
    ('* SHA-256: {0}' -f $sha),
    '* Flutter desktop release from apps/desktop.'
  ) -join "`n"

  # Under $ErrorActionPreference=Stop, gh stderr ("release not found") becomes a
  # terminating NativeCommandError even with 2>$null. Probe via cmd exit code.
  $exists = $false
  cmd /c "gh release view `"$tag`" --repo $GhRepo >nul 2>&1" | Out-Null
  if ($LASTEXITCODE -eq 0) { $exists = $true }

  if ($exists) {
    Write-WarnLine ("Release {0} already exists - uploading asset (clobber)" -f $tag)
    $ghLog = gh release upload $tag $SetupPath --repo $GhRepo --clobber 2>&1
    if ($LASTEXITCODE -ne 0) {
      $ghLog | ForEach-Object { Write-Host $_ }
      Die 'gh release upload failed'
    }
  } else {
    $ghLog = gh release create $tag $SetupPath --repo $GhRepo --title $title --notes $notes 2>&1
    if ($LASTEXITCODE -ne 0) {
      $ghLog | ForEach-Object { Write-Host $_ }
      Die 'gh release create failed'
    }
  }

  $url = ('https://github.com/{0}/releases/download/{1}/{2}' -f $GhRepo, $tag, $leaf)
  Write-Ok $url
  return ,$url
}

function Import-PublishEnvSoft {
  # Soft-load KEY=VALUE lines into process env. Never fails if file missing.
  if (-not (Test-Path -LiteralPath $PublishEnv)) { return }
  # Explicit UTF-8 prevents PowerShell 5.1 ANSI decoding from corrupting Arabic RELEASES_NOTES.
  Get-Content -LiteralPath $PublishEnv -Encoding UTF8 | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith('#')) { return }
    $eq = $line.IndexOf('=')
    if ($eq -lt 1) { return }
    $key = $line.Substring(0, $eq).Trim()
    $val = $line.Substring($eq + 1).Trim()
    if (-not $key) { return }
    Set-Item -Path ('Env:{0}' -f $key) -Value $val
  }
}

function Get-CdnConfig {
  Import-PublishEnvSoft
  $hostName = $env:RELEASES_HOST
  if (-not $hostName) { $hostName = $env:CDN_HOST }
  $user = $env:RELEASES_USER
  if (-not $user) { $user = 'root' }
  $remoteRoot = $env:RELEASES_REMOTE_ROOT
  if (-not $remoteRoot) { $remoteRoot = $DefaultCdnRemoteRoot }
  $baseUrl = $env:RELEASES_BASE_URL
  if (-not $baseUrl) { $baseUrl = $DefaultCdnBase }
  $key = $env:RELEASES_SSH_KEY
  $pass = $env:RELEASES_PASSWORD
  return @{
    Host       = $hostName
    User       = $user
    RemoteRoot = $remoteRoot.TrimEnd('/').TrimEnd('\')
    BaseUrl    = $baseUrl.TrimEnd('/')
    SshKey     = $key
    Password   = $pass
  }
}

function Invoke-RemoteCopy([string]$LocalPath, [string]$RemoteRelPath, $Cdn) {
  if (-not (Test-Path -LiteralPath $LocalPath)) {
    Die ("Local file missing for CDN upload: {0}" -f $LocalPath)
  }
  $remoteSpec = ('{0}@{1}:{2}/{3}' -f $Cdn.User, $Cdn.Host, $Cdn.RemoteRoot, ($RemoteRelPath -replace '\\', '/'))

  if ($Cdn.Password -and (Get-Command pscp -ErrorAction SilentlyContinue)) {
    Write-Step ('pscp -> {0}' -f $remoteSpec)
    $args = @('-batch')
    if ($Cdn.SshKey) { $args += @('-i', $Cdn.SshKey) }
    $args += @('-pw', $Cdn.Password, $LocalPath, $remoteSpec)
    & pscp @args
    if ($LASTEXITCODE -ne 0) { Die 'pscp upload failed' }
    return
  }

  $scp = Get-Command scp -ErrorAction SilentlyContinue
  if (-not $scp) {
    Die 'scp not found. Install OpenSSH Client (Windows Optional Feature) or PuTTY pscp, and set RELEASES_SSH_KEY (preferred) or RELEASES_PASSWORD + pscp.'
  }

  Write-Step ('scp -> {0}' -f $remoteSpec)
  $scpArgs = @('-o', 'StrictHostKeyChecking=accept-new')
  if ($Cdn.SshKey) { $scpArgs += @('-i', $Cdn.SshKey) }
  $scpArgs += @($LocalPath, $remoteSpec)
  & scp @scpArgs
  if ($LASTEXITCODE -ne 0) {
    Die 'scp upload failed. Prefer RELEASES_SSH_KEY in publish.env (password prompts may hang under this launcher).'
  }
}

function Write-UpdateManifestFile {
  param(
    [Parameter(Mandatory = $true)][string]$OutPath,
    [Parameter(Mandatory = $true)][string]$Channel,
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][int]$Build,
    [Parameter(Mandatory = $true)][string]$Tag,
    [Parameter(Mandatory = $true)][string]$AssetName,
    [Parameter(Mandatory = $true)][string]$DownloadUrl,
    [Parameter(Mandatory = $true)][string]$Sha256,
    [string]$Notes
  )
  if (-not $Notes) {
    $Notes = ('MUQTAREN Cashier {0} {1}' -f $Channel, $Version)
  }
  $canonicalPayload = Get-ManifestCanonicalPayload `
    -Channel $Channel `
    -Version $Version `
    -Build $Build `
    -AssetName $AssetName `
    -DownloadUrl $DownloadUrl `
    -Sha256 $Sha256
  $sigHex = Invoke-Ed25519SignPayload -CanonicalPayload $canonicalPayload

  $published = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  $obj = [ordered]@{
    schema       = 1
    channel      = $Channel
    version      = $Version
    build        = $Build
    tag          = $Tag
    asset_name   = $AssetName
    download_url = $DownloadUrl
    sha256       = $Sha256
    published_at = $published
    notes        = $Notes
  }
  if ($sigHex) {
    $obj['signature_alg'] = 'ed25519'
    $obj['signature'] = $sigHex
  }
  $json = $obj | ConvertTo-Json -Depth 5
  $dir = Split-Path -Parent $OutPath
  if (-not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  # UTF-8 without BOM for the Flutter JSON parser.
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($OutPath, $json, $utf8)
  Write-Ok $OutPath
}

function Publish-CdnChannel {
  param(
    [Parameter(Mandatory = $true)][ValidateSet('android', 'windows')][string]$Channel,
    [Parameter(Mandatory = $true)][string]$LocalBinary,
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][int]$Build,
    [Parameter(Mandatory = $true)][string]$AssetName,
    [string]$Notes
  )

  $cdn = Get-CdnConfig
  if (-not $cdn.Host) {
    Die 'RELEASES_HOST missing in scripts\windows\publish.env (e.g. RELEASES_HOST=187.126.11.41). See publish.env.example.'
  }

  Write-Step ('CDN publish ({0}) -> {1}' -f $Channel, $cdn.BaseUrl)

  $sha = Get-FileSha256 $LocalBinary
  $tag = if ($Channel -eq 'android') { ('mobile-v{0}' -f $Version) } else { ('desktop-v{0}' -f $Version) }
  $downloadUrl = ('{0}/{1}/{2}' -f $cdn.BaseUrl, $Channel, $AssetName)
  $remoteBinary = ('{0}/{1}' -f $Channel, $AssetName)
  $remoteJson = ('{0}/update.json' -f $Channel)

  $stagingDir = Join-Path $DistDir 'cdn-staging'
  if (-not (Test-Path -LiteralPath $stagingDir)) {
    New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null
  }
  $localJson = Join-Path $stagingDir ('{0}-update.json' -f $Channel)

  Write-UpdateManifestFile `
    -OutPath $localJson `
    -Channel $Channel `
    -Version $Version `
    -Build $Build `
    -Tag $tag `
    -AssetName $AssetName `
    -DownloadUrl $downloadUrl `
    -Sha256 $sha `
    -Notes $Notes

  Invoke-RemoteCopy -LocalPath $LocalBinary -RemoteRelPath $remoteBinary -Cdn $cdn
  Invoke-RemoteCopy -LocalPath $localJson -RemoteRelPath $remoteJson -Cdn $cdn

  Write-Ok $downloadUrl
  Write-Ok ('{0}/{1}' -f $cdn.BaseUrl, $remoteJson)
  return ,$downloadUrl
}

function Publish-AppReleaseCatalog([string]$Version, [string]$DownloadUrl, [string]$SetupPath) {
  # OPTIONAL: register the Windows installer with a future catalog API.
  # Stubbed for MUQTAREN Cashier - skip unless ADMIN_USER + ADMIN_PASSWORD are set.
  Write-Step 'Optional catalog API registration (AppRelease / platform=windows)'

  if ($SkipCatalog) {
    Write-WarnLine 'SkipCatalog: leaving CDN / GitHub publish only'
    return
  }

  Import-PublishEnvSoft

  if (-not $env:ADMIN_USER -or -not $env:ADMIN_PASSWORD) {
    Write-WarnLine 'No ADMIN_USER/ADMIN_PASSWORD in publish.env - skipping catalog update (optional).'
    Write-WarnLine 'When a catalog API exists: set API_BASE + ADMIN_* then re-run with -SkipGit -SkipInno after upload,'
    Write-WarnLine 'or POST the release record manually (see docs/ops/windows-desktop-release.md).'
    return
  }

  if (-not $env:API_BASE) {
    Write-WarnLine 'ADMIN_* set but API_BASE missing - skipping catalog update'
    return
  }
  $env:API_BASE = $env:API_BASE.TrimEnd('/')

  $sha = Get-FileSha256 $SetupPath
  $bytes = (Get-Item -LiteralPath $SetupPath).Length
  $loginBody = @{ username = $env:ADMIN_USER; password = $env:ADMIN_PASSWORD } | ConvertTo-Json

  try {
    $login = Invoke-RestMethod -Method Post -Uri ($env:API_BASE + '/admin/auth/login') `
      -ContentType 'application/json' -Body $loginBody
  } catch {
    Write-WarnLine ("Catalog login failed (optional step): {0}" -f $_.Exception.Message)
    return
  }

  $token = $login.token
  if (-not $token -and $login.data) { $token = $login.data.token }
  if (-not $token) {
    Write-WarnLine 'Catalog login returned no token - skipping'
    return
  }

  $payloadObj = @{
    platform         = 'windows'
    version          = $Version
    download_url     = $DownloadUrl
    sha256           = $sha
    file_size_bytes  = $bytes
    release_notes    = ('Windows {0} x64 installer (Inno Setup) - MUQTAREN Cashier.' -f $Version)
    is_active        = $true
    published_at     = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  }
  $payload = $payloadObj | ConvertTo-Json

  $headers = @{
    Authorization = ('Bearer {0}' -f $token)
    Accept        = 'application/json'
  }

  try {
    $created = Invoke-RestMethod -Method Post -Uri ($env:API_BASE + '/admin/releases') `
      -ContentType 'application/json' -Headers $headers -Body $payload
  } catch {
    Write-WarnLine ("Catalog POST /admin/releases failed (optional): {0}" -f $_.Exception.Message)
    return
  }

  if ($created.id) {
    Write-Ok ('AppRelease id={0} version={1}' -f $created.id, $created.version)
  }
  if ($created.data -and $created.data.id) {
    Write-Ok ('AppRelease id={0}' -f $created.data.id)
  }

  try {
    $public = Invoke-RestMethod -Method Get -Uri ($env:API_BASE + '/public/releases')
    $win = $public.latest.windows
    if ($win) {
      Write-Ok ('Public catalog windows: {0} -> {1}' -f $win.version, $win.download_url)
    } else {
      Write-WarnLine 'Public catalog has no windows entry yet'
    }
  } catch {
    Write-WarnLine 'Could not verify GET /public/releases (optional)'
  }
}

# -------------------- main --------------------
Write-Host ('Repo: {0}' -f $RepoRoot)
Write-Host ('Target: {0}' -f $Target)
Import-PublishEnvSoft

$doWindows = ($Target -eq 'Both' -or $Target -eq 'Windows')
$doAndroid = ($Target -eq 'Both' -or $Target -eq 'Android')

$remnants = Invoke-DiscoverRemnants
if ($DiscoverOnly) {
  Write-Host ''
  Write-Host ('Discover-only done. Found {0} path(s).' -f $remnants.Count)
  exit 0
}

if (-not $SkipGit) {
  Update-FromMain
} else {
  $skipBranch = Invoke-Git -GitArgs @('rev-parse', '--abbrev-ref', 'HEAD')
  $skipHead = Invoke-Git -GitArgs @('rev-parse', '--short', 'HEAD')
  $b = if ($skipBranch.Output.Count -gt 0) { ("{0}" -f $skipBranch.Output[0]).Trim() } else { '?' }
  $h = if ($skipHead.Output.Count -gt 0) { ("{0}" -f $skipHead.Output[0]).Trim() } else { '?' }
  Write-WarnLine ('SkipGit: using current tree ({0} @ {1})' -f $b, $h)
}

$summary = New-Object System.Collections.Generic.List[string]
$notes = $env:RELEASES_NOTES

if ($doWindows) {
  $winInfo = Get-PubspecInfo -AppDir $DesktopDir -Label 'desktop'
  Write-Step ('Windows version from pubspec.yaml = {0}' -f $winInfo.Label)

  Build-FlutterWindows

  if ($SkipInno) {
    Die 'SkipInno set but setup.exe is required for Windows publish - unset SkipInno (or use -Target Android)'
  }

  $setup = Build-InnoSetup -Version $winInfo.Version
  Invoke-AuthenticodeSign -BinaryPath $setup
  $sha = Get-FileSha256 $setup
  $sizeMb = '{0:N1}' -f ((Get-Item -LiteralPath $setup).Length / 1MB)
  Write-Ok ('SHA-256: {0}' -f $sha)
  Write-Ok ('Size: {0} MB' -f $sizeMb)

  $winUrl = $null
  if ($SkipPublish) {
    Write-WarnLine ('SkipPublish: Windows installer left at {0}' -f $setup)
  } else {
    if (-not $SkipCdn) {
      $asset = Split-Path $setup -Leaf
      $winUrl = Publish-CdnChannel `
        -Channel 'windows' `
        -LocalBinary $setup `
        -Version $winInfo.Version `
        -Build $winInfo.Build `
        -AssetName $asset `
        -Notes $notes
    } else {
      Write-WarnLine 'SkipCdn: not uploading Windows to releases.muqtaren.com'
    }

    if (-not $SkipGitHub) {
      $ghUrl = Publish-GitHubRelease -Version $winInfo.Version -SetupPath $setup
      if (-not $winUrl) { $winUrl = $ghUrl }
      Publish-AppReleaseCatalog -Version $winInfo.Version -DownloadUrl $winUrl -SetupPath $setup
    } else {
      Write-WarnLine 'SkipGitHub: private GitHub backup upload skipped.'
    }
  }

  if ($winUrl) {
    [void]$summary.Add(('Windows {0} -> {1}' -f $winInfo.Label, $winUrl))
  } else {
    [void]$summary.Add(('Windows {0} built: {1}' -f $winInfo.Label, $setup))
  }
}

if ($doAndroid) {
  $mobInfo = Get-PubspecInfo -AppDir $MobileDir -Label 'mobile'
  Write-Step ('Android version from pubspec.yaml = {0}' -f $mobInfo.Label)

  $apk = Build-FlutterAndroid
  $sha = Get-FileSha256 $apk
  $sizeMb = '{0:N1}' -f ((Get-Item -LiteralPath $apk).Length / 1MB)
  Write-Ok ('SHA-256: {0}' -f $sha)
  Write-Ok ('Size: {0} MB' -f $sizeMb)

  # Keep a dated copy under dist\ for the operator archive.
  if (-not (Test-Path -LiteralPath $DistDir)) {
    New-Item -ItemType Directory -Path $DistDir -Force | Out-Null
  }
  $apkCopy = Join-Path $DistDir ('app-release-{0}.apk' -f $mobInfo.Version)
  Copy-Item -LiteralPath $apk -Destination $apkCopy -Force

  $apkUrl = $null
  if ($SkipPublish) {
    Write-WarnLine ('SkipPublish: APK left at {0}' -f $apk)
  } else {
    if (-not $SkipCdn) {
      $apkUrl = Publish-CdnChannel `
        -Channel 'android' `
        -LocalBinary $apk `
        -Version $mobInfo.Version `
        -Build $mobInfo.Build `
        -AssetName 'app-release.apk' `
        -Notes $notes
    } else {
      Write-WarnLine 'SkipCdn: not uploading Android to releases.muqtaren.com'
    }

    if (-not $SkipGitHub) {
      if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        Die 'gh CLI not on PATH (needed for private GitHub backup). Install GitHub CLI, run gh auth login, or pass -SkipGitHub.'
      }
      $tag = ('mobile-v{0}' -f $mobInfo.Version)
      Write-Step ('GitHub Releases upload {0}' -f $tag)
      $exists = $false
      cmd /c "gh release view `"$tag`" --repo $GhRepo >nul 2>&1" | Out-Null
      if ($LASTEXITCODE -eq 0) { $exists = $true }
      if ($exists) {
        gh release upload $tag $apk --repo $GhRepo --clobber | Out-Null
      } else {
        gh release create $tag $apk --repo $GhRepo --title ("Mobile {0}" -f $mobInfo.Version) --notes 'Android APK' | Out-Null
      }
      if ($LASTEXITCODE -ne 0) { Die 'gh mobile release failed' }
    } else {
      Write-WarnLine 'SkipGitHub: private GitHub backup upload skipped.'
    }
  }

  if ($apkUrl) {
    [void]$summary.Add(('Android {0} -> {1}' -f $mobInfo.Label, $apkUrl))
  } else {
    [void]$summary.Add(('Android {0} built: {1}' -f $mobInfo.Label, $apk))
  }
}

Write-Host ''
Write-Host '========================================' -ForegroundColor Green
Write-Host ' Publish summary' -ForegroundColor Green
foreach ($line in $summary) {
  Write-Host ('  - {0}' -f $line)
}
Write-Host ' In-app checker reads https://releases.muqtaren.com/{android|windows}/update.json'
Write-Host '========================================' -ForegroundColor Green
