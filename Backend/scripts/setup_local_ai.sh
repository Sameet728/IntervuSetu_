#!/usr/bin/env bash
set -e

echo "==================================================="
echo "    IntervuSetu - Local AI Setup Assistant"
echo "    (Whistle Neural STT + Qwen 2.5 0.5B Instruct)"
echo "==================================================="
echo ""

PYTHON_BIN="python3"
if ! command -v python3 &> /dev/null; then
    if command -v python &> /dev/null; then
        PYTHON_BIN="python"
    else
        echo "[ERROR] Python is not installed. Please install Python 3.10+."
        exit 1
    fi
fi

echo "[1/4] Checking Python environment..."
$PYTHON_BIN -c "import sys; print('Using Python', sys.version)"
echo ""

echo "[2/4] Installing required packages..."
$PYTHON_BIN -m pip install --quiet flask flask-cors needle llama-cpp-python requests huggingface-hub || true
echo ""

echo "[3/4] Checking model directory..."
mkdir -p models
MODEL_PATH="models/qwen2.5-0.5b-instruct-q4_k_m.gguf"
if [ ! -f "$MODEL_PATH" ]; then
    echo "[INFO] Downloading Qwen 2.5 0.5B GGUF (~468 MB)..."
    $PYTHON_BIN -c "import urllib.request; url='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; urllib.request.urlretrieve(url, '$MODEL_PATH')"
else
    echo "[OK] Qwen 2.5 GGUF model already present!"
fi
echo ""

echo "[4/4] Starting Whistle Server on http://127.0.0.1:5001..."
$PYTHON_BIN whistle_server.py
