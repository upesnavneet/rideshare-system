@echo off
echo ============================================
echo  RideShare System - Startup
echo ============================================
echo.
echo Step 1: Set your Mapbox token in:
echo   rider-app\.env
echo   driver-app\.env
echo.
echo Step 2: Make sure Java 17+ and Maven are installed
echo.
echo Step 3: Run this script OR start manually:
echo.

:: Start backend
echo [1/3] Starting Spring Boot backend on port 8080...
start "RideShare Backend" cmd /k "cd /d %~dp0backend && .\mvnw.cmd spring-boot:run"

timeout /t 8 /nobreak

:: Start rider app
echo [2/3] Starting Rider App on port 3000...
start "Rider App :3000" cmd /k "cd /d %~dp0rider-app && npm start"

timeout /t 3 /nobreak

:: Start driver app
echo [3/3] Starting Driver App on port 3001...
start "Driver App :3001" cmd /k "cd /d %~dp0driver-app && npm start"

echo.
echo ============================================
echo  All services starting!
echo  Rider App  -> http://localhost:3000
echo  Driver App -> http://localhost:3001
echo  Backend    -> http://localhost:8080
echo ============================================
