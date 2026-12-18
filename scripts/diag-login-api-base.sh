#!/usr/bin/env bash
# Red-capable loop: release default base (localhost) must fail; production must reach auth.
set -euo pipefail
BAD_BASE='http://127.0.0.1:8000/api'
GOOD_BASE='https://cashier.muqtaren.com/api'
EMAIL='diag-unreachable@example.com'
PASS='wrong-password'
BODY='{"email":"'"$EMAIL"'","password":"'"$PASS"'","device_name":"diag"}'

echo "=== CASE A: default release base (localhost) ==="
if curl -sS -m 3 -o /tmp/a.json -w 'http=%{http_code}\n' -X POST "$BAD_BASE/auth/login" \
  -H 'Accept: application/json' -H 'Content-Type: application/json' -d "$BODY"; then
  echo "UNEXPECTED: localhost responded"
  exit 2
else
  echo "RED_OK: connection failed (maps to تعذر الاتصال بالخادم)"
fi

echo "=== CASE B: production API ==="
code=$(curl -sS -m 12 -o /tmp/b.json -w '%{http_code}' -X POST "$GOOD_BASE/auth/login" \
  -H 'Accept: application/json' -H 'Content-Type: application/json' -d "$BODY")
echo "http=$code body=$(head -c 160 /tmp/b.json)"
if [[ "$code" == "401" || "$code" == "422" || "$code" == "403" ]]; then
  echo "GREEN_PATH: server reachable (auth rejected credentials — expected)"
  exit 0
fi
echo "UNEXPECTED status $code"; exit 3
