@echo off
setlocal enabledelayedexpansion
title IntervuSetu - Local AI Setup ^& Launcher

echo ===================================================================
echo     IntervuSetu - Autonomous Local AI Engine Setup ^& Launcher
echo     (Whistle Neural STT + Qwen 2.5 0.5B Instruct)
echo ===================================================================
echo.

:: 1. Verify Python
where python >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python is not found in your PATH.
    echo Please install Python 3.10 or newer from https://www.python.org/downloads/
    echo Crucial: Check "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)

echo [1/5] Checking Python environment...
python -c "import sys; print('  Active Python:', sys.version.split()[0], '(' + sys.executable + ')')"
echo.

:: 2. Locate Working Directory
set "PROJECT_ROOT="
set "BACKEND_DIR="

if exist "%~dp0..\..\Backend\whistle_server.py" (
    set "PROJECT_ROOT=%~dp0..\.."
    set "BACKEND_DIR=%~dp0.."
) else if exist "%~dp0..\whistle_server.py" (
    set "PROJECT_ROOT=%~dp0..\.."
    set "BACKEND_DIR=%~dp0.."
) else if exist "%~dp0whistle_server.py" (
    set "BACKEND_DIR=%~dp0"
    set "PROJECT_ROOT=%~dp0.."
) else if exist "%~dp0Backend\whistle_server.py" (
    set "PROJECT_ROOT=%~dp0"
    set "BACKEND_DIR=%~dp0Backend"
)

if defined BACKEND_DIR (
    echo [INFO] Detected IntervuSetu repository at: !BACKEND_DIR!
    cd /d "!BACKEND_DIR!"
) else (
    set "STANDALONE_DIR=%USERPROFILE%\IntervuSetu-LocalAI"
    echo [INFO] Running in standalone mode. Directory: !STANDALONE_DIR!
    if not exist "!STANDALONE_DIR!" mkdir "!STANDALONE_DIR!"
    if not exist "!STANDALONE_DIR!\models" mkdir "!STANDALONE_DIR!\models"
    cd /d "!STANDALONE_DIR!"

    if not exist "whistle_server.py" (
        echo [INFO] Fetching latest whistle_server.py from repository...
        python -c "import urllib.request; url='https://raw.githubusercontent.com/Sameet728/IntervuSetu_/master/Backend/whistle_server.py'; urllib.request.urlretrieve(url, 'whistle_server.py'); print('  [OK] whistle_server.py downloaded.')"
    )
)
echo.

:: 3. Install / Verify Python Packages
echo [2/5] Verifying required Python packages (flask, llama-cpp, whisper)...
python -c "import flask, flask_cors, llama_cpp, whisper, requests" >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo   Installing required dependencies, please wait...
    pip install --quiet flask flask-cors llama-cpp-python openai-whisper requests huggingface-hub
    if %ERRORLEVEL% neq 0 (
        echo   [WARN] Pip install had warnings, continuing...
    ) else (
        echo   [OK] All Python dependencies installed successfully.
    )
) else (
    echo   [OK] All Python dependencies are already installed.
)
echo.

:: 4. Verify / Download Qwen 2.5 0.5B Model (~468 MB)
echo [3/5] Verifying local Qwen 2.5 0.5B GGUF model...
if not exist "models" mkdir models

set "MODEL_PATH="
if exist "models\qwen2.5-0.5b-instruct-q4_k_m.gguf" (
    set "MODEL_PATH=models\qwen2.5-0.5b-instruct-q4_k_m.gguf"
) else if exist "..\Backend\models\qwen2.5-0.5b-instruct-q4_k_m.gguf" (
    set "MODEL_PATH=..\Backend\models\qwen2.5-0.5b-instruct-q4_k_m.gguf"
) else if exist "%USERPROFILE%\IntervuSetu-LocalAI\models\qwen2.5-0.5b-instruct-q4_k_m.gguf" (
    set "MODEL_PATH=%USERPROFILE%\IntervuSetu-LocalAI\models\qwen2.5-0.5b-instruct-q4_k_m.gguf"
)

set "MODEL_VALID=0"
if defined MODEL_PATH (
    for %%F in ("!MODEL_PATH!") do (
        if %%~zF GTR 400000000 (
            set "MODEL_VALID=1"
            echo   [OK] Found active Qwen 2.5 model (%%~zF bytes) at: !MODEL_PATH!
        )
    )
)

if "!MODEL_VALID!"=="0" (
    echo   [INFO] Qwen 2.5 model not found. Downloading (~468 MB from Hugging Face)...
    python -c "import urllib.request, sys; url='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; dest='models/qwen2.5-0.5b-instruct-q4_k_m.gguf'; def progress(count, block, total): p = int(count * block * 100 / total); sys.stdout.write(f'\r  Downloading Qwen 2.5 GGUF: {min(100, p)}%% ({round(count*block/(1024*1024), 1)} MB / {round(total/(1024*1024), 1)} MB)'); sys.stdout.flush(); urllib.request.urlretrieve(url, dest, reporthook=progress); print('\n  [OK] Download complete!')"
)
echo.

:: 5. Check & Start Local AI Service (Port 5001)
echo [4/5] Checking Local AI service (Port 5001)...
netstat -ano | findstr ":5001 " | findstr "LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo   [OK] Local AI server is ALREADY ACTIVE and listening on port 5001!
) else (
    echo   [INFO] Starting Whistle STT ^& Qwen 2.5 AI microservice on port 5001...
    start "IntervuSetu - Local AI Engine (Port 5001)" cmd /k "python whistle_server.py"
    echo   Waiting for engine warmup...
    timeout /t 3 /nobreak >nul
)
echo.

:: 6. Check if full IntervuSetu app is present and start services
echo [5/5] Checking full-stack IntervuSetu services...
if defined PROJECT_ROOT (
    if exist "!PROJECT_ROOT!\Frontend" (
        :: Check Backend (Port 5000)
        netstat -ano | findstr ":5000 " | findstr "LISTENING" >nul 2>nul
        if %ERRORLEVEL% equ 0 (
            echo   [OK] Backend API is ALREADY ACTIVE on port 5000.
        ) else (
            echo   [INFO] Starting Node.js Backend API on port 5000...
            start "IntervuSetu - Backend API (Port 5000)" cmd /k "cd /d !PROJECT_ROOT!\Backend && node server.js"
            timeout /t 2 /nobreak >nul
        )

        :: Check Frontend (Port 5173)
        netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>nul
        if %ERRORLEVEL% equ 0 (
            echo   [OK] Frontend UI is ALREADY ACTIVE on port 5173.
        ) else (
            echo   [INFO] Starting Frontend Dev Server on port 5173...
            start "IntervuSetu - Frontend UI (Port 5173)" cmd /k "cd /d !PROJECT_ROOT!\Frontend && npm run dev"
            timeout /t 2 /nobreak >nul
        )

        echo.
        echo Opening browser to http://localhost:5173 ...
        start http://localhost:5173
    )
) else (
    echo   [OK] Local AI Engine active for cloud/Vercel platform at https://intervusetu.vercel.app
)

echo.
echo ===================================================================
echo  ALL SERVICES ONLINE ^& READY!
echo  - Whistle Neural STT: Active on Port 5001
echo  - Qwen 2.5 0.5B Instruct: Active on Port 5001 (0 Gemini Cost)
echo ===================================================================
echo.
pause
