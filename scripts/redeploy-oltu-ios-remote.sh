#!/bin/bash
# Run ON the VPS after a code tarball was copied to /tmp/oltu-ios-deploy.tgz
# (created from the backend folder WITHOUT uploads/, backups/, secrets/, .env*).
# Replaces only code directories; uploads, backups, secrets, config and .env stay.
set -euo pipefail

REMOTE_DIR="/opt/oltu-ios"
TARBALL="${1:-/tmp/oltu-ios-deploy.tgz}"
cd "$REMOTE_DIR"

test -f .env || { echo "ERROR: $REMOTE_DIR/.env missing" >&2; exit 1; }

# Refuse tarballs that carry data or secrets.
if tar tzf "$TARBALL" | grep -Eq '^(\./)?(uploads|backups|secrets)/|(^|/)\.env|\.local\.txt$|\.p8$|config/contact\.json$'; then
  echo "ERROR: tarball contains uploads/backups/secrets/.env files; rebuild it." >&2
  exit 1
fi

echo "==> Pre-deploy backup"
"$REMOTE_DIR/scripts/backup-oltu-ios.sh"

mkdir -p backups uploads secrets config
rm -rf "$REMOTE_DIR/src" "$REMOTE_DIR/prisma/migrations"
tar xzf "$TARBALL" -C "$REMOTE_DIR"
docker compose -f docker-compose.oltu-ios.yml up -d --build

BIND=$(grep -E '^API_BIND_ADDR=' .env | cut -d= -f2 || true)
BIND=${BIND:-127.0.0.1}
echo "==> Waiting for API on ${BIND}:3010..."
for i in $(seq 1 40); do
  if curl -sf "http://${BIND}:3010/health" >/dev/null 2>&1; then
    echo "API healthy after ${i} attempt(s)"
    break
  fi
  sleep 3
done

curl -sf "http://${BIND}:3010/health" && echo
curl -sf "http://${BIND}:3010/v1/haberler?limit=1" | head -c 300 && echo
curl -sk "https://127.0.0.1/oltu-ios-api/health" -H "Host: gbsoftt.com" && echo

docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep oltu-ios || true
echo "REDEPLOY_DONE"
