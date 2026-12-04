@echo off
chcp 65001 >nul
title Peek Web Mode - Server & Browser
cd /d "%~dp0"

set "PATH=C:\Program Files\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
    echo [LOI] Khong tim thay Node.js tren may. Vui long cai Node.js LTS tai https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    call npm.cmd install --foreground-scripts --no-audit --no-fund
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

if not exist "apps\server\.env" (
    if exist "apps\server\.env.example" (
        copy /y "apps\server\.env.example" "apps\server\.env" >nul
    )
)

if not exist "apps\server\prisma\dev.db" (
    call npm.cmd run db:generate
    call npm.cmd run db:deploy --workspace=@pulsechat/server
    call npm.cmd run db:seed
)

echo.
echo ==================================================
echo   Peek Web Mode dang khoi dong:
echo   - Backend:  http://localhost:4000
echo   - Frontend: http://localhost:5173
echo ==================================================
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173"
call npm.cmd run dev
