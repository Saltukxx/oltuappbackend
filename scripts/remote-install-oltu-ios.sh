#!/bin/bash
set -euo pipefail

REMOTE_DIR="/opt/oltu-ios"
TARBALL="/tmp/oltu-ios-deploy.tgz"
NGINX="/opt/oltu-platform/nginx/nginx.conf"

echo "==> Extract files"
mkdir -p "$REMOTE_DIR/backups" "$REMOTE_DIR/uploads"
tar xzf "$TARBALL" -C "$REMOTE_DIR"

echo "==> Create .env if missing"
if [ ! -f "$REMOTE_DIR/.env" ]; then
  JWT=$(openssl rand -base64 48)
  JWT2=$(openssl rand -base64 48)
  DBPASS=$(openssl rand -base64 24 | tr -d '/+=')
  ADMIN=$(openssl rand -base64 16 | tr -d '/+=' | cut -c1-16)
  cat > "$REMOTE_DIR/.env" <<ENV
POSTGRES_USER=oltu_ios
POSTGRES_PASSWORD=${DBPASS}
POSTGRES_DB=oltu_ios
JWT_SECRET=${JWT}
JWT_REFRESH_SECRET=${JWT2}
ADMIN_PASSWORD=${ADMIN}
CORS_ORIGINS=https://gbsoftt.com,https://oltu.bel.tr
SMS_PROVIDER=mock
SEED_ON_START=true
ENV
  echo "ADMIN_PASSWORD=${ADMIN}" > /root/oltu-ios-admin-password.txt
  chmod 600 /root/oltu-ios-admin-password.txt
  echo "Created .env — admin password saved to /root/oltu-ios-admin-password.txt"
fi

echo "==> Start oltu-ios stack"
cd "$REMOTE_DIR"
docker compose -f docker-compose.oltu-ios.yml up -d --build

echo "==> Wait for API"
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:3010/health >/dev/null 2>&1; then
    echo "API healthy"
    break
  fi
  sleep 2
done

curl -sf http://127.0.0.1:3010/health
echo
curl -sf "http://127.0.0.1:3010/v1/haberler?limit=1" | head -c 300
echo

echo "==> Patch nginx (additive only)"
cp "$NGINX" "${NGINX}.backup.oltu-ios-$(date +%F-%H%M)"
python3 "$REMOTE_DIR/scripts/patch-oltu-ios-nginx.py"

docker cp "$NGINX" oltu-platform-nginx-1:/etc/nginx/templates/nginx.conf.template
docker exec oltu-platform-nginx-1 sh -c "envsubst '\$DOMAIN' < /etc/nginx/templates/nginx.conf.template > /etc/nginx/conf.d/default.conf && nginx -t && nginx -s reload"

echo "==> Public test"
curl -sk "https://127.0.0.1/oltu-ios-api/v1/haberler?limit=1" -H "Host: gbsoftt.com" | head -c 300
echo

echo "==> Containers"
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep -E "oltu-ios|oltu-platform-nginx|oltu-new-api|yakutiye-platform-nginx" || true

echo "DONE"
