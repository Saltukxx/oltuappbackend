#!/bin/bash
# Deploy the oltu-ios backend to the shared VPS (isolated stack in /opt/oltu-ios).
#
# Safety rules:
#   - Only code is copied: an explicit allow-list (src, prisma, scripts, nginx, config
#     example, build files). uploads/, backups/, secrets/, config/contact.json, .env*
#     and *.local.txt are never sent and never deleted on the server.
#   - Deletion of stale files happens only inside the code directories src/ and
#     prisma/migrations/ (so removed source files do not get compiled), never at the root.
#   - The SSH host key must already be in ~/.ssh/known_hosts (StrictHostKeyChecking=yes).
#     First time: compare `ssh-keyscan -t ed25519 HOST | ssh-keygen -lf -` with the
#     fingerprint shown in the hosting provider's console, then add it.
#   - A database + uploads backup is taken on the server before the new build starts.
#   - The server .env must already exist; it is never created from an example.
#
# Usage: DEPLOY_HOST=1.2.3.4 [DEPLOY_USER=root] scripts/deploy-oltu-ios.sh
set -euo pipefail

HOST="${DEPLOY_HOST:?Set DEPLOY_HOST (server address)}"
USER_AT_HOST="${DEPLOY_USER:-root}@${HOST}"
REMOTE_DIR="/opt/oltu-ios"
LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SSH_OPTS=(-o StrictHostKeyChecking=yes -o BatchMode=yes)

ssh_run() { ssh "${SSH_OPTS[@]}" "$USER_AT_HOST" "$@"; }

echo "→ Checking server prerequisites"
ssh_run "test -f ${REMOTE_DIR}/.env" || {
  echo "ERROR: ${REMOTE_DIR}/.env is missing on the server. Create it from .env.oltu-ios.example first (see DEPLOY.md)." >&2
  exit 1
}
ssh_run "mkdir -p ${REMOTE_DIR}/backups ${REMOTE_DIR}/uploads ${REMOTE_DIR}/secrets ${REMOTE_DIR}/config"

echo "→ Pre-deploy backup on the server"
ssh_run "test ! -x ${REMOTE_DIR}/scripts/backup-oltu-ios.sh || ${REMOTE_DIR}/scripts/backup-oltu-ios.sh" || {
  echo "ERROR: pre-deploy backup failed; not deploying." >&2
  exit 1
}

RSYNC=(rsync -az --rsh "ssh ${SSH_OPTS[*]}"
  --exclude '.DS_Store' --exclude '*.local.txt' --exclude '.env*' --exclude '*.p8')

echo "→ Syncing code directories (stale files removed only inside them)"
"${RSYNC[@]}" --delete "${LOCAL_DIR}/src/" "${USER_AT_HOST}:${REMOTE_DIR}/src/"
"${RSYNC[@]}" --delete --exclude 'dev.db' "${LOCAL_DIR}/prisma/" "${USER_AT_HOST}:${REMOTE_DIR}/prisma/"

echo "→ Syncing build files (no --delete)"
"${RSYNC[@]}" --relative \
  "${LOCAL_DIR}/./package.json" \
  "${LOCAL_DIR}/./package-lock.json" \
  "${LOCAL_DIR}/./tsconfig.json" \
  "${LOCAL_DIR}/./Dockerfile" \
  "${LOCAL_DIR}/./.dockerignore" \
  "${LOCAL_DIR}/./docker-compose.oltu-ios.yml" \
  "${LOCAL_DIR}/./.env.oltu-ios.example" \
  "${LOCAL_DIR}/./scripts/" \
  "${LOCAL_DIR}/./nginx/oltu-ios-nginx-snippet.conf" \
  "${LOCAL_DIR}/./config/contact.example.json" \
  "${USER_AT_HOST}:${REMOTE_DIR}/"

echo "→ Building and starting the oltu-ios stack (migrations run on start)"
ssh_run "cd ${REMOTE_DIR} && docker compose -f docker-compose.oltu-ios.yml up -d --build"

echo "→ Health check"
ssh_run "for i in \$(seq 1 30); do curl -sf http://\$(grep -E '^API_BIND_ADDR=' ${REMOTE_DIR}/.env | cut -d= -f2 || echo 127.0.0.1):3010/health && exit 0; sleep 2; done; docker logs --tail 50 oltu-ios-api; exit 1"
echo
echo "Done. Public URL: https://gbsoftt.com/oltu-ios-api/v1/..."
