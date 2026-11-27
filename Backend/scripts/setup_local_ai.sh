#!/usr/bin/env bash
set -e

echo "==================================================================="
echo "    IntervuSetu - Autonomous Local AI Engine Setup & Launcher"
echo "    (Whistle Neural STT + Qwen 2.5 0.5B Instruct)"
echo "==================================================================="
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
$PYTHON_BIN -c "import sys; print('  Active Python:', sys.version.split()[0])"
echo ""

# Locate directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
if [ -f "$SCRIPT_DIR/../../Backend/whistle_server.py" ]; then
    cd "$SCRIPT_DIR/../../Backend"
elif [ -f "$SCRIPT_DIR/../whistle_server.py" ]; then
    cd "$SCRIPT_DIR/.."
elif [ -f "$SCRIPT_DIR/whistle_server.py" ]; then
    cd "$SCRIPT_DIR"
else
    STANDALONE_DIR="$HOME/IntervuSetu-LocalAI"
    mkdir -p "$STANDALONE_DIR/models"
    cd "$STANDALONE_DIR"
    if [ ! -f "whistle_server.py" ]; then
        echo "[INFO] Fetching whistle_server.py..."
        $PYTHON_BIN -c "import urllib.request; urllib.request.urlretrieve('https://raw.githubusercontent.com/Sameet728/IntervuSetu_/master/Backend/whistle_server.py', 'whistle_server.py')"
    fi
fi

echo "[2/4] Verifying required Python packages..."
$PYTHON_BIN -m pip install --quiet flask flask-cors llama-cpp-python openai-whisper requests huggingface-hub || true
echo ""

echo "[3/4] Checking Qwen 2.5 GGUF model..."
mkdir -p models
MODEL_PATH="models/qwen2.5-0.5b-instruct-q4_k_m.gguf"
if [ ! -f "$MODEL_PATH" ] || [ $(wc -c <"$MODEL_PATH" 2>/dev/null || stat -f%z "$MODEL_PATH" 2>/dev/null || echo 0) -lt 400000000 ]; then
    echo "[INFO] Downloading Qwen 2.5 0.5B GGUF (~468 MB from Hugging Face)..."
    $PYTHON_BIN -c "import urllib.request; url='https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; urllib.request.urlretrieve(url, '$MODEL_PATH')"
else
    echo "[OK] Qwen 2.5 GGUF model already present!"
fi
echo ""

echo "[4/4] Starting Whistle Neural STT & Qwen 2.5 Server on port 5001..."
$PYTHON_BIN whistle_server.py
