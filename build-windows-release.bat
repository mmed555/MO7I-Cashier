@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

REM Prepend common Flutter locations so child tools see flutter even when
REM PowerShell discovery is skipped. Safe no-op if the folder is missing.
if defined FLUTTER_ROOT if exist "%FLUTTER_ROOT%\bin\flutter.bat" set "PATH=%FLUTTER_ROOT%\bin;%PATH%"
if exist "E:\flutter\bin\flutter.bat" set "PATH=E:\flutter\bin;%PATH%"
if exist "D:\flutter\bin\flutter.bat" set "PATH=D:\flutter\bin;%PATH%"
if exist "C:\flutter\bin\flutter.bat" set "PATH=C:\flutter\bin;%PATH%"
if exist "%LOCALAPPDATA%\flutter\bin\flutter.bat" set "PATH=%LOCALAPPDATA%\flutter\bin;%PATH%"
if exist "%USERPROFILE%\flutter\bin\flutter.bat" set "PATH=%USERPROFILE%\flutter\bin;%PATH%"

set "PS1=%~dp0scripts\windows\build-and-publish.ps1"
set "EXTRA="

REM If the operator already passed PowerShell switches, skip the menu.
if not "%~1"=="" goto RUN_DIRECT

:MENU
cls
echo.
echo  ================================================================
echo   MO7I / MUQTAREN Cashier - build + publish
echo  ================================================================
echo   CDN:    https://releases.muqtaren.com  (in-app update channel)
echo   Backup: private GitHub Releases on mmed555/MO7I-Cashier
echo.
echo   Setup once: see docs\ops\windows-operator-setup.md
echo   And copy scripts\windows\publish.env.example -^> publish.env
echo.
echo   Choose:
echo     1^) Pull latest main + build BOTH ^(phone + Windows^) + publish
echo     2^) Pull latest main + build WINDOWS only + publish
echo     3^) Pull latest main + build ANDROID ^(phone^) only + publish
echo     4^) Build BOTH without git pull + publish
echo     5^) Build WINDOWS only without git pull + publish
echo     6^) Build ANDROID only without git pull + publish
echo     7^) Build BOTH locally only ^(no CDN / no GitHub^)
echo     8^) Discover tools / leftover files only
echo     9^) Exit
echo.
set /p CHOICE=  Enter number [1-9]: 

if "%CHOICE%"=="1" set "EXTRA=-Target Both" & goto RUN
if "%CHOICE%"=="2" set "EXTRA=-Target Windows" & goto RUN
if "%CHOICE%"=="3" set "EXTRA=-Target Android" & goto RUN
if "%CHOICE%"=="4" set "EXTRA=-Target Both -SkipGit" & goto RUN
if "%CHOICE%"=="5" set "EXTRA=-Target Windows -SkipGit" & goto RUN
if "%CHOICE%"=="6" set "EXTRA=-Target Android -SkipGit" & goto RUN
if "%CHOICE%"=="7" set "EXTRA=-Target Both -SkipGit -SkipPublish" & goto RUN
if "%CHOICE%"=="8" set "EXTRA=-DiscoverOnly" & goto RUN
if "%CHOICE%"=="9" echo Cancelled. & exit /b 0

echo.
echo  Invalid choice. Try again.
pause
goto MENU

:RUN_DIRECT
set "EXTRA=%*"
goto RUN

:RUN
echo.
echo  Running: powershell ... build-and-publish.ps1 %EXTRA%
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" %EXTRA%
set ERR=%ERRORLEVEL%

echo.
if %ERR% neq 0 (
  echo FAILED with exit code %ERR%.
  echo.
  echo Scroll up for the real ERROR line from PowerShell.
  echo Common causes: dirty git tree, missing Flutter / Inno / Android SDK,
  echo missing scripts\windows\publish.env ^(RELEASES_HOST / SSH^), scp/pscp auth,
  echo git merge conflict, or gh not logged in for the private GitHub backup.
  echo.
  echo Setup guide: docs\ops\windows-operator-setup.md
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
