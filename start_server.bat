@echo off
title CASHER - Starting Servers

:: Add Laragon PHP to PATH if not already present
set "PATH=D:\programming\laragon\bin\php\php-8.3.30-Win32-vs16-x64;%PATH%"

echo ===================================================
echo           Starting CASHER Full-Stack App
echo ===================================================

echo [1/2] Launching Laravel Backend (Port 8001)...
start "CASHER Backend (Laravel)" cmd /k "set PATH=D:\programming\laragon\bin\php\php-8.3.30-Win32-vs16-x64;%%PATH%% && cd /d %~dp0backend && php artisan serve --port=8001"

echo [2/2] Launching Next.js Frontend (Port 3000)...
start "CASHER Frontend (Next.js)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo ===================================================
echo Servers are launching in separate windows:
echo - Frontend: http://localhost:3000
echo - Backend:  http://127.0.0.1:8001
echo ===================================================
echo You can close this window now.
pause

