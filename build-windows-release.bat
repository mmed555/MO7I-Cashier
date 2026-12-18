@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo  MO7I / MUQTAREN Cashier POS - build + CDN publish
echo  =================================================
echo  Builds Windows installer and/or Android APK, uploads to
echo  releases.muqtaren.com, and refreshes channel update.json
echo  so the in-app soft-update checker sees the new download URL.
echo.
echo  Usage:
echo    build-windows-release.bat
echo    build-windows-release.bat -Target Both
echo    build-windows-release.bat -Target Windows
echo    build-windows-release.bat -Target Android
echo    build-windows-release.bat -SkipPublish
echo    build-windows-release.bat -PublishGitHub
echo.
echo  Required once: copy scripts\windows\publish.env.example to
echo  scripts\windows\publish.env and set RELEASES_HOST + SSH key/password.
echo.

REM Prepend common Flutter locations so child tools see flutter even when
REM PowerShell discovery is skipped. Safe no-op if the folder is missing.
if defined FLUTTER_ROOT if exist "%FLUTTER_ROOT%\bin\flutter.bat" set "PATH=%FLUTTER_ROOT%\bin;%PATH%"
if exist "E:\flutter\bin\flutter.bat" set "PATH=E:\flutter\bin;%PATH%"
if exist "D:\flutter\bin\flutter.bat" set "PATH=D:\flutter\bin;%PATH%"
if exist "C:\flutter\bin\flutter.bat" set "PATH=C:\flutter\bin;%PATH%"
if exist "%LOCALAPPDATA%\flutter\bin\flutter.bat" set "PATH=%LOCALAPPDATA%\flutter\bin;%PATH%"
if exist "%USERPROFILE%\flutter\bin\flutter.bat" set "PATH=%USERPROFILE%\flutter\bin;%PATH%"

REM Thin launcher. Real work is in PowerShell (git / flutter / Inno / scp / gh).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\build-and-publish.ps1" %*
set ERR=%ERRORLEVEL%

echo.
if %ERR% neq 0 (
  echo FAILED with exit code %ERR%.
  echo.
  echo Scroll up for the real ERROR line from PowerShell.
  echo Common causes: dirty git tree, missing Flutter / Inno / Android SDK,
  echo missing scripts\windows\publish.env ^(RELEASES_HOST / SSH^), scp/pscp auth,
  echo git merge conflict, or -PublishGitHub without gh auth.
  echo.
  echo Only if Flutter itself was missing:
  echo   1^) Install Flutter and add its bin folder to PATH, or
  echo   2^) Set FLUTTER_ROOT to the SDK folder ^(e.g. set FLUTTER_ROOT=E:\flutter^), or
  echo   3^) Put FLUTTER_ROOT=E:\flutter in scripts\windows\publish.env
  echo.
  pause
  exit /b %ERR%
)

echo DONE.
pause
exit /b 0
