#Requires -Version 5.1
# MO7I / MUQTAREN Cashier POS - Windows build + GitHub release (+ optional catalog)
# ASCII-only script for Windows PowerShell 5.1 compatibility.
#
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\build-and-publish.ps1 -DiscoverOnly
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\build-and-publish.ps1
#   build-windows-release.bat
#
# Credentials: copy publish.env.example to publish.env (gitignored).
# Catalog API registration is optional; omit ADMIN_* to skip that step.

[CmdletBinding()]
param(
  [switch]$DiscoverOnly,
  [switch]$SkipGit,
  [switch]$SkipPublish,
  [switch]$SkipInno,
  [switch]$SkipCatalog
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
$ReleaseDir = Join-Path $DesktopDir 'build\windows\x64\runner\Release'
$DistDir = Join-Path $RepoRoot 'dist\app-releases'
$BundledIss = Join-Path $ScriptDir 'mo7i-cashier.iss'
$PublishEnv = Join-Path $ScriptDir 'publish.env'
$ExeName = 'mo7i_cashier.exe'
$GhRepo = 'mmed555/MO7I-Cashier'
$ProductName = 'MUQTAREN Cashier POS'

function Get-PubspecVersion {
  $pubspec = Join-Path $DesktopDir 'pubspec.yaml'
  if (-not (Test-Path $pubspec)) {
    Die ("Missing {0}. Flutter desktop scaffold must land at apps\desktop first." -f $pubspec)
  }
  $line = Select-String -Path $pubspec -Pattern '^\s*version:\s*([0-9]+\.[0-9]+\.[0-9]+)' | Select-Object -First 1
  if (-not $line) { Die 'Could not parse version from pubspec.yaml' }
  return $line.Matches[0].Groups[1].Value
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
    Write-Ok 'publish.env present (optional credentials / FLUTTER_ROOT)'
  } else {
    Write-WarnLine 'publish.env missing - optional; copy publish.env.example for FLUTTER_ROOT or catalog API'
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
    Get-Content -LiteralPath $PublishEnv -ErrorAction SilentlyContinue | ForEach-Object {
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

function Restore-FlutterGeneratedDirt {
  # Flutter regenerates these on every pub get / windows build. Local churn
  # must not block a release pull of origin/main.
  $paths = @(
    'apps/desktop/lib/l10n/app_localizations.dart',
    'apps/desktop/lib/l10n/app_localizations_ar.dart',
    'apps/desktop/windows/flutter/generated_plugin_registrant.cc',
    'apps/desktop/windows/flutter/generated_plugin_registrant.h',
    'apps/desktop/windows/flutter/generated_plugins.cmake'
  )
  $dirty = @()
  foreach ($rel in $paths) {
    $full = Join-Path $RepoRoot $rel
    if (-not (Test-Path -LiteralPath $full)) { continue }
    $work = Invoke-Git -Quiet -GitArgs @('diff', '--quiet', '--', $rel)
    if ($work.ExitCode -ne 0) { $dirty += $rel }
    $index = Invoke-Git -Quiet -GitArgs @('diff', '--quiet', '--cached', '--', $rel)
    if ($index.ExitCode -ne 0) { $dirty += $rel }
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

function Build-FlutterWindows {
  Write-Step 'flutter pub get + build windows --release'
  $flutter = Find-Flutter
  if (-not $flutter) {
    Die 'flutter not found. Set FLUTTER_ROOT (e.g. E:\flutter), add ...\flutter\bin to PATH, or set FLUTTER_ROOT in scripts\windows\publish.env.'
  }
  Write-Ok ("flutter = {0}" -f $flutter)
  Push-Location $DesktopDir
  try {
    & $flutter pub get
    if ($LASTEXITCODE -ne 0) { Die 'flutter pub get failed' }
    & $flutter build windows --release
    if ($LASTEXITCODE -ne 0) { Die 'flutter build windows failed' }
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
    Write-WarnLine ("Found leftover .iss at repo root: {0} - using bundled scripts\windows\mo7i-cashier.iss" -f $old.Name)
  }

  if (-not (Test-Path -LiteralPath $BundledIss)) {
    Die ("Missing Inno script: {0}" -f $BundledIss)
  }

  $iscc = Find-InnoCompiler
  if (-not $iscc) {
    Die 'Inno Setup 6 not found. Install from https://jrsoftware.org/isdl.php then re-run.'
  }

  New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
  $outBase = ("mo7i-cashier-{0}-windows-x64-setup" -f $Version)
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
    'Windows x64 installer (Inno Setup) for MO7I / MUQTAREN Cashier POS.',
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
  Get-Content -LiteralPath $PublishEnv | ForEach-Object {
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

function Publish-AppReleaseCatalog([string]$Version, [string]$DownloadUrl, [string]$SetupPath) {
  # OPTIONAL: register the Windows installer with a future catalog API.
  # Stubbed for MO7I-Cashier - skip unless ADMIN_USER + ADMIN_PASSWORD are set.
  Write-Step 'Optional catalog API registration (AppRelease / platform=windows)'

  if ($SkipCatalog) {
    Write-WarnLine 'SkipCatalog: leaving GitHub release only'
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
    release_notes    = ('Windows {0} x64 installer (Inno Setup) - MUQTAREN Cashier POS.' -f $Version)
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
Import-PublishEnvSoft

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

$Version = Get-PubspecVersion
Write-Step ('Version from pubspec.yaml = {0}' -f $Version)

Build-FlutterWindows

if ($SkipInno) {
  Die 'SkipInno set but setup.exe is required for publish - unset SkipInno'
}

$setup = Build-InnoSetup -Version $Version
$sha = Get-FileSha256 $setup
$sizeMb = '{0:N1}' -f ((Get-Item -LiteralPath $setup).Length / 1MB)
Write-Ok ('SHA-256: {0}' -f $sha)
Write-Ok ('Size: {0} MB' -f $sizeMb)

if ($SkipPublish) {
  Write-WarnLine ('SkipPublish: installer left at {0}' -f $setup)
  exit 0
}

$url = Publish-GitHubRelease -Version $Version -SetupPath $setup
Publish-AppReleaseCatalog -Version $Version -DownloadUrl $url -SetupPath $setup

Write-Host ''
Write-Host '========================================' -ForegroundColor Green
Write-Host (' Windows {0} published' -f $Version) -ForegroundColor Green
Write-Host (' Installer: {0}' -f $setup)
Write-Host (' Download:  {0}' -f $url)
Write-Host (' Tag:       desktop-v{0}' -f $Version)
Write-Host ' Catalog API update is optional (see docs/ops/windows-desktop-release.md)'
Write-Host '========================================' -ForegroundColor Green
