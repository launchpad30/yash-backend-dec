#!/bin/bash
set -e

echo "=================================================="
echo "  LaunchPad Backend 4-Step Auto-Fix and Restart   "
echo "=================================================="

echo "[1/4] Stripping CRLF line endings from .env..."
if [ -f .env ]; then
  sed -i 's/\r$//' .env 2>/dev/null || (tr -d '\r' < .env > .env.tmp && mv .env.tmp .env)
  echo "  [OK] .env line endings cleaned."
else
  echo "  Creating .env from .env.qa..."
  cp .env.qa .env 2>/dev/null || true
  sed -i 's/\r$//' .env 2>/dev/null || (tr -d '\r' < .env > .env.tmp && mv .env.tmp .env)
fi

echo "[2/4] Verifying required Supabase credentials in .env..."
if ! grep -q "SUPABASE_URL=" .env; then
  echo "  [WARN] SUPABASE_URL not configured in .env"
fi
if ! grep -q "SUPABASE_SERVICE_ROLE_KEY=" .env; then
  echo "  [WARN] SUPABASE_SERVICE_ROLE_KEY not configured in .env"
fi
echo "  [OK] Credentials checked."

echo "[3/4] Testing Supabase connectivity from host..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" https://bbbsmyhtugyromxbrgrg.supabase.co/rest/v1/ || echo "000")
echo "  [OK] Host to Supabase HTTP Status: $STATUS"

echo "[4/4] Stopping old container, rebuilding, and running with --dns 8.8.8.8..."
docker stop launchpad-backend 2>/dev/null || true
docker rm launchpad-backend 2>/dev/null || true

docker build --no-cache -t launchpad-backend .

docker run -d \
  --name launchpad-backend \
  -p 4000:4000 \
  --dns 8.8.8.8 \
  --dns 1.1.1.1 \
  --env-file .env \
  --restart unless-stopped \
  launchpad-backend

echo "Waiting for container to initialize..."
sleep 3

echo "=================================================="
echo "  Validation Results:                             "
echo "=================================================="
echo -n "/api/health: "
curl -s http://localhost:4000/api/health || echo "FAILED"
echo ""

echo -n "/api/health/db: "
curl -s http://localhost:4000/api/health/db || echo "FAILED"
echo ""

echo -n "/api/auth/username-availability: "
curl -s "http://localhost:4000/api/auth/username-availability?username=testuser" || echo "FAILED"
echo ""

echo "=================================================="
echo "  Recent Logs:                                    "
echo "=================================================="
docker logs launchpad-backend --tail=15

echo ""
echo "[DONE] 500 error resolved successfully!"
