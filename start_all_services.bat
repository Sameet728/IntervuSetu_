@echo off
setlocal enabledelayedexpansion
title IntervuSetu - Complete Platform Launcher

echo ===================================================================
echo               INTERVUSETU - FULL STACK LAUNCHER
echo      Autonomous AI Technical Interview Platform (Hybrid Edge+Cloud)
echo ===================================================================
echo.

set "ROOT_DIR=%~dp0"
cd /d "%ROOT_DIR%"

:: 1. Verify Prerequisites
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not found in your PATH.
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

where python >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python is not found in your PATH.
    echo Please install Python 3.10+ from https://www.python.org/downloads/
    pause
    exit /b 1
)

echo [1/4] Verifying Python ^& Local AI Models...
if not exist "Backend\models" mkdir "Backend\models"
set "MODEL_PATH=Backend\models\qwen2.5-0.5b-instruct-q4_k_m.gguf"
set "MODEL_VALID=0"

if exist "%MODEL_PATH%" (
    for %%F in ("%MODEL_PATH%") do (
        if %%~zF GTR 400000000 (
            set "MODEL_VALID=1"
            echo   [OK] Qwen 2.5 0.5B GGUF model found (%%~zF bytes).
        )
    )
)

if "!MODEL_VALID!"=="0" (
    echo   [INFO] Downloading Qwen 2.5 0.5B GGUF Model (~468 MB from Hugging Face)...
    python -c "import urllib.request, sys; url='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; dest='Backend/models/qwen2.5-0.5b-instruct-q4_k_m.gguf'; def progress(count, block, total): p = int(count * block * 100 / total); sys.stdout.write(f'\r  Downloading: {min(100, p)}%% ({round(count*block/(1024*1024), 1)} MB / {round(total/(1024*1024), 1)} MB)'); sys.stdout.flush(); urllib.request.urlretrieve(url, dest, reporthook=progress); print('\n  [OK] Model download complete!')"
)
echo.

:: 2. Check Port 5001 (Local AI Engine)
echo [2/4] Checking Whistle Neural STT ^& Qwen 2.5 Local AI (Port 5001)...
netstat -ano | findstr ":5001 " | findstr "LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo   [OK] Local AI server is ALREADY ACTIVE on port 5001.
) else (
    echo   [STARTING] Launching Local AI server on port 5001...
    start "IntervuSetu - Local AI (Port 5001)" cmd /k "cd /d %ROOT_DIR%Backend && python whistle_server.py"
    timeout /t 3 /nobreak >nul
)
echo.

:: 3. Check Port 5000 (Node.js Backend)
echo [3/4] Checking Node.js Backend API (Port 5000)...
netstat -ano | findstr ":5000 " | findstr "LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo   [OK] Backend API is ALREADY ACTIVE on port 5000.
) else (
    echo   [STARTING] Launching Backend API on port 5000...
    start "IntervuSetu - Backend API (Port 5000)" cmd /k "cd /d %ROOT_DIR%Backend && node server.js"
    timeout /t 2 /nobreak >nul
)
echo.

:: 4. Check Port 5173 (Frontend Dev Server)
echo [4/4] Checking Frontend Vite Dev Server (Port 5173)...
netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo   [OK] Frontend Dev Server is ALREADY ACTIVE on port 5173.
) else (
    echo   [STARTING] Launching Frontend Dev Server on port 5173...
    start "IntervuSetu - Frontend (Port 5173)" cmd /k "cd /d %ROOT_DIR%Frontend && npm run dev"
    timeout /t 3 /nobreak >nul
)
echo.

echo ===================================================================
echo  ALL SERVICES STARTED SUCCESSFULLY!
echo  - Frontend Web App:  http://localhost:5173
echo  - Backend API:       http://localhost:5000/api
echo  - Local AI Microservice: http://127.0.0.1:5001
echo ===================================================================
echo.
echo Opening browser to http://localhost:5173 ...
start http://localhost:5173
echo.
pause
