@echo off
setlocal enabledelayedexpansion

echo ===================================================
echo     IntervuSetu - Local AI Setup Assistant
echo     (Whistle Neural STT + Qwen 2.5 0.5B Instruct)
echo ===================================================
echo.

where python >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python is not found in your PATH.
    echo Please install Python 3.10 or newer from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    pause
    exit /b 1
)

echo [1/4] Checking Python environment...
python -c "import sys; print('Using Python', sys.version)"
echo.

echo [2/4] Installing / Verifying required Python packages...
pip install --quiet flask flask-cors needle llama-cpp-python requests huggingface-hub
if %ERRORLEVEL% neq 0 (
    echo [WARN] Some packages had installation warnings. Continuing...
)
echo.

echo [3/4] Ensuring model directory exists...
if not exist "models" mkdir models
echo.

set MODEL_PATH=models\qwen2.5-0.5b-instruct-q4_k_m.gguf
if not exist "%MODEL_PATH%" (
    echo [INFO] Downloading Qwen 2.5 0.5B GGUF Model (~468 MB)...
    python -c "import urllib.request; url='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; print('Downloading to %MODEL_PATH%...'); urllib.request.urlretrieve(url, 'models/qwen2.5-0.5b-instruct-q4_k_m.gguf')"
) else (
    echo [OK] Qwen 2.5 GGUF model already present!
)
echo.

echo [4/4] Starting Whistle Neural STT & Qwen 2.5 Local AI Server on port 5001...
echo.
echo ==============================================================
echo  Server is running at http://127.0.0.1:5001
echo  Keep this window open while practicing offline mock interviews.
echo ==============================================================
echo.

python whistle_server.py
pause
