#!/usr/bin/env bash
set -e

ROOT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$ROOT_DIR"

echo "==================================================================="
echo "              INTERVUSETU - FULL STACK LAUNCHER"
echo "==================================================================="
echo ""

# 1. Start Local AI if not running
if ! lsof -i :5001 >/dev/null 2>&1; then
    echo "[STARTING] Launching Local AI on port 5001..."
    (cd "$ROOT_DIR/Backend" && python3 whistle_server.py) &
    sleep 3
else
    echo "[OK] Local AI already active on port 5001."
fi

# 2. Start Backend API if not running
if ! lsof -i :5000 >/dev/null 2>&1; then
    echo "[STARTING] Launching Backend API on port 5000..."
    (cd "$ROOT_DIR/Backend" && node server.js) &
    sleep 2
else
    echo "[OK] Backend API already active on port 5000."
fi

# 3. Start Frontend if not running
if ! lsof -i :5173 >/dev/null 2>&1; then
    echo "[STARTING] Launching Frontend on port 5173..."
    (cd "$ROOT_DIR/Frontend" && npm run dev) &
    sleep 2
else
    echo "[OK] Frontend already active on port 5173."
fi

echo ""
echo "All services running! Access the app at http://localhost:5173"
