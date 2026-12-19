#!/usr/bin/env bash
set -e

echo "==================================================="
echo "         MUQTAREN Cashier Full-Stack System"
echo "==================================================="
echo ""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "[0/3] Updating local repository from main..."
git fetch origin main
git checkout main 2>/dev/null || git checkout -B main origin/main
git pull origin main
echo ""

echo "[1/2] Launching Laravel Backend (Port 8001)..."
(cd "$SCRIPT_DIR/apps/backend" && php artisan serve --port=8001) &
BACKEND_PID=$!

echo "[2/2] Launching Next.js Frontend (Port 3000)..."
(cd "$SCRIPT_DIR" && npm --workspace=@mo7i/web run dev) &
FRONTEND_PID=$!

echo ""
echo "==================================================="
echo "Servers running:"
echo "- Frontend: http://localhost:3000"
echo "- Backend:  http://127.0.0.1:8001"
echo "Press Ctrl+C to terminate both servers."
echo "==================================================="

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT INT TERM
wait
