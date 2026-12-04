#!/bin/bash
# Deploy oltu-ios backend to shared VPS (isolated stack)
set -euo pipefail

HOST="${DEPLOY_HOST:-128.140.12.74}"
REMOTE_DIR="/opt/oltu-ios"
LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "→ Syncing backend to ${HOST}:${REMOTE_DIR}"
ssh -o StrictHostKeyChecking=no "root@${HOST}" "mkdir -p ${REMOTE_DIR}/backups ${REMOTE_DIR}/uploads"

rsync -avz --delete \
  --exclude node_modules \
  --exclude dist \
  --exclude .env \
  --exclude dev.db \
  --exclude '*.tar' \
  "${LOCAL_DIR}/" "root@${HOST}:${REMOTE_DIR}/"

echo "→ Ensuring .env exists"
ssh "root@${HOST}" "test -f ${REMOTE_DIR}/.env || cp ${REMOTE_DIR}/.env.oltu-ios.example ${REMOTE_DIR}/.env"

echo "→ Building and starting oltu-ios stack (port 3010)"
ssh "root@${HOST}" "cd ${REMOTE_DIR} && docker compose -f docker-compose.oltu-ios.yml up -d --build"

echo "→ Health check (localhost on server)"
ssh "root@${HOST}" "sleep 8 && curl -sf http://127.0.0.1:3010/health && echo && curl -sf 'http://127.0.0.1:3010/v1/haberler?limit=1' | head -c 200"

echo ""
echo "Done. If nginx snippet not yet applied, run on server:"
echo "  See nginx/oltu-ios-nginx-snippet.conf and reload oltu-platform-nginx-1"
echo "  Public URL: https://gbsoftt.com/oltu-ios-api/v1/..."
