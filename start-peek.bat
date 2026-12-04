@echo off
chcp 65001 >nul
title Peek Desktop App - DACS4
cd /d "%~dp0"

set "PATH=C:\Program Files\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
    echo [LOI] Khong tim thay Node.js tren may. Vui long cai Node.js LTS tai https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [Peek] Dang cai dat thu vien lan dau...
    call npm.cmd install --foreground-scripts --no-audit --no-fund
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien that bai!
        pause
        exit /b 1
    )
)

if not exist "node_modules\electron\dist\electron.exe" (
    echo [Peek] Dang chuan bi trinh chay Peek Desktop...
    call node "apps\desktop\src\ensure-electron.cjs"
)

if not exist "apps\server\.env" (
    if exist "apps\server\.env.example" (
        copy /y "apps\server\.env.example" "apps\server\.env" >nul
    )
)

if not exist "apps\server\prisma\dev.db" (
    echo [Peek] Dang khoi tao co so du lieu SQLite va nap du lieu mau...
    call npm.cmd run db:generate
    call npm.cmd run db:deploy --workspace=@pulsechat/server
    call npm.cmd run db:seed
)

echo.
echo ==================================================
echo   Peek Desktop App dang khoi dong:
echo   - Cua so App Desktop se tu mo sau vai giay.
echo   - Dong cua so App Peek (hoac nhan Ctrl+C) de thoat.
echo ==================================================
echo.

node -e "fetch('http://127.0.0.1:4000/api/v1/health',{signal:AbortSignal.timeout(1000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >nul 2>nul
if errorlevel 1 (
    call npm.cmd run desktop
) else (
    echo [Peek] Phat hien may chu dang chay san tai :4000, dang mo cua so Peek Desktop...
    call npm.cmd run start --workspace=@pulsechat/desktop
)

if errorlevel 1 (
    echo.
    echo [LOI] Ung dung dung dot ngot. Kiem tra thong bao phia tren.
    pause
)
