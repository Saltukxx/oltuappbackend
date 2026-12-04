#!/bin/bash
# Run on VPS after tarball is at /tmp/oltu-ios-deploy.tgz
set -euo pipefail

REMOTE_DIR="/opt/oltu-ios"
mkdir -p "$REMOTE_DIR/backups" "$REMOTE_DIR/uploads" "$REMOTE_DIR/secrets"
rm -rf "$REMOTE_DIR/src" "$REMOTE_DIR/dist"
tar xzf /tmp/oltu-ios-deploy.tgz -C "$REMOTE_DIR"
cd "$REMOTE_DIR"
docker compose -f docker-compose.oltu-ios.yml up -d --build

echo "==> Waiting for API..."
for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:3010/health >/dev/null 2>&1; then
    echo "API healthy after ${i} attempt(s)"
    break
  fi
  sleep 3
done

echo "==> Local health"
curl -sf http://127.0.0.1:3010/health && echo
curl -sf "http://127.0.0.1:3010/v1/haberler?limit=1" | head -c 300 && echo

echo "==> Public health"
curl -sk "https://127.0.0.1/oltu-ios-api/health" -H "Host: gbsoftt.com" && echo
curl -sk "https://127.0.0.1/oltu-ios-api/v1/haberler?limit=1" -H "Host: gbsoftt.com" | head -c 300 && echo

docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep oltu-ios || true
echo "REDEPLOY_DONE"
