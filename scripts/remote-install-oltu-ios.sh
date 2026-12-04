#!/bin/bash
# First-time install ON the VPS (tarball at /tmp/oltu-ios-deploy.tgz).
# Creates .env with random secrets if missing. Never loads sample data.
set -euo pipefail

REMOTE_DIR="/opt/oltu-ios"
TARBALL="/tmp/oltu-ios-deploy.tgz"
NGINX="/opt/oltu-platform/nginx/nginx.conf"

echo "==> Extract files"
mkdir -p "$REMOTE_DIR/backups" "$REMOTE_DIR/uploads" "$REMOTE_DIR/secrets" "$REMOTE_DIR/config"
tar xzf "$TARBALL" -C "$REMOTE_DIR"

echo "==> Create .env if missing"
if [ ! -f "$REMOTE_DIR/.env" ]; then
  umask 077
  JWT=$(openssl rand -base64 48)
  DBPASS=$(openssl rand -base64 24 | tr -d '/+=')
  ADMIN=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-20)
  cat > "$REMOTE_DIR/.env" <<ENV
POSTGRES_USER=oltu_ios
POSTGRES_PASSWORD=${DBPASS}
POSTGRES_DB=oltu_ios
JWT_SECRET=${JWT}
ADMIN_PASSWORD=${ADMIN}
CORS_ORIGINS=https://gbsoftt.com,https://oltu.bel.tr
API_BIND_ADDR=172.17.0.1
TRUST_PROXY=loopback, uniquelocal
PUBLIC_ASSET_BASE_URL=https://gbsoftt.com/oltu-ios-api
ENV
  echo "Created .env (mode 600). Read the admin password from it once, store it in a password manager,"
  echo "then replace ADMIN_PASSWORD with ADMIN_PASSWORD_HASH (npm run hash-password)."
fi

echo "==> Start oltu-ios stack"
cd "$REMOTE_DIR"
docker compose -f docker-compose.oltu-ios.yml up -d --build

BIND=$(grep -E '^API_BIND_ADDR=' .env | cut -d= -f2 || true)
BIND=${BIND:-127.0.0.1}
echo "==> Wait for API"
for i in $(seq 1 30); do
  if curl -sf "http://${BIND}:3010/health" >/dev/null 2>&1; then
    echo "API healthy"
    break
  fi
  sleep 2
done
curl -sf "http://${BIND}:3010/health"; echo

echo "==> Patch nginx (additive only)"
cp "$NGINX" "${NGINX}.backup.oltu-ios-$(date +%F-%H%M)"
python3 "$REMOTE_DIR/scripts/patch-oltu-ios-nginx.py"
docker cp "$NGINX" oltu-platform-nginx-1:/etc/nginx/templates/nginx.conf.template
docker exec oltu-platform-nginx-1 sh -c "envsubst '\$DOMAIN' < /etc/nginx/templates/nginx.conf.template > /etc/nginx/conf.d/default.conf && nginx -t && nginx -s reload"

echo "==> Install nightly backup (cron)"
"$REMOTE_DIR/scripts/backup-oltu-ios.sh" --install-cron

echo "==> Public test"
curl -sk "https://127.0.0.1/oltu-ios-api/v1/haberler?limit=1" -H "Host: gbsoftt.com" | head -c 300
echo
echo "DONE"
