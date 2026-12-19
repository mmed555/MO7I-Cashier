@echo off
chcp 65001 >nul
title CASHER - Starting Servers & Syncing main

echo ===================================================
echo           MUQTAREN Cashier Full-Stack System
echo ===================================================
echo.

:: 1. Sync latest code from main
echo [0/3] Updating local repository from main...
git fetch origin main
git checkout main 2>nul || git checkout -B main origin/main
git pull origin main
echo.

:: Add Laragon PHP to PATH if present
if exist "D:\programming\laragon\bin\php\php-8.3.30-Win32-vs16-x64" (
    set "PATH=D:\programming\laragon\bin\php\php-8.3.30-Win32-vs16-x64;%PATH%"
)

:: 2. Launch Laravel Backend
echo [1/2] Launching Laravel Backend (Port 8001)...
start "CASHER Backend (Laravel)" cmd /k "cd /d %~dp0apps\backend && php artisan serve --port=8001"

:: 3. Launch Next.js Web Frontend
echo [2/2] Launching Next.js Frontend (Port 3000)...
start "CASHER Frontend (Next.js)" cmd /k "cd /d %~dp0 && npm --workspace=@mo7i/web run dev"

echo.
echo ===================================================
echo Servers are launching in separate windows:
echo - Frontend: http://localhost:3000
echo - Backend:  http://127.0.0.1:8001
echo ===================================================
echo You can close this window now.
pause
