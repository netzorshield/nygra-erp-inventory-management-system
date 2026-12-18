@echo off
title NYGRA Smart ERP System (Backend API :3001 + Frontend :5173)
cd /d "%~dp0"
echo ================================================================
echo   Starting NYGRA Smart Unified ERP System
echo   Backend API Server: http://localhost:3001
echo   Frontend Web App:   http://localhost:5173
echo ================================================================
start "" "http://localhost:5173"
npm run dev
pause
