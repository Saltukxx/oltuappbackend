#!/bin/bash
# Nightly backup of the oltu-ios stack, run on the HOST (not in a container).
#
#   backups/db/oltu_ios_<UTC timestamp>.dump         pg_dump custom format (pg_restore)
#   backups/uploads/uploads_<UTC timestamp>.tar.gz    admin-uploaded images
#
# Each dump is verified with `pg_restore --list` before it counts. Files older than
# BACKUP_RETENTION_DAYS (default 14) are removed — only files this script created.
# If BACKUP_OFFSITE_TARGET is set (rsync destination such as
# backup@host:/srv/oltu-ios or /mnt/storagebox/oltu-ios) the backups are copied
# there without --delete. A backup that stays on the same disk is not a backup:
# configure the off-site target.
#
# Usage:
#   scripts/backup-oltu-ios.sh                 run one backup now
#   scripts/backup-oltu-ios.sh --install-cron  install /etc/cron.d/oltu-ios-backup (02:30 UTC daily)
#
# Env overrides: OLTU_IOS_DIR (/opt/oltu-ios), BACKUP_DIR ($OLTU_IOS_DIR/backups),
# DB_CONTAINER (oltu-ios-db), BACKUP_RETENTION_DAYS (14), BACKUP_OFFSITE_TARGET.
set -euo pipefail

BASE="${OLTU_IOS_DIR:-/opt/oltu-ios}"
DEST="${BACKUP_DIR:-$BASE/backups}"
DB_CONTAINER="${DB_CONTAINER:-oltu-ios-db}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
OFFSITE="${BACKUP_OFFSITE_TARGET:-}"
SELF="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"

if [ "${1:-}" = "--install-cron" ]; then
  cat > /etc/cron.d/oltu-ios-backup <<CRON
# Installed by $SELF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 2 * * * root $SELF >> /var/log/oltu-ios-backup.log 2>&1
CRON
  chmod 644 /etc/cron.d/oltu-ios-backup
  echo "Installed /etc/cron.d/oltu-ios-backup (daily 02:30, log /var/log/oltu-ios-backup.log)"
  exit 0
fi

umask 077
mkdir -p "$DEST/db" "$DEST/uploads"

# One run at a time (flock exists on Linux; skipped where it does not).
if command -v flock >/dev/null 2>&1; then
  exec 9>"$DEST/.backup.lock"
  flock -n 9 || { echo "Another backup is running; exiting."; exit 1; }
fi

TS="$(date -u +%Y%m%dT%H%M%SZ)"
echo "[$(date -u +%FT%TZ)] backup $TS start"

# --- Database ---
DB_FILE="$DEST/db/oltu_ios_${TS}.dump"
docker exec "$DB_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' > "$DB_FILE.partial"
if ! docker exec -i "$DB_CONTAINER" pg_restore --list < "$DB_FILE.partial" > /dev/null; then
  echo "ERROR: dump failed verification; keeping $DB_FILE.partial for inspection" >&2
  exit 1
fi
mv "$DB_FILE.partial" "$DB_FILE"
echo "db:      $DB_FILE ($(du -h "$DB_FILE" | cut -f1))"

# --- Uploads ---
if [ -d "$BASE/uploads" ]; then
  UP_FILE="$DEST/uploads/uploads_${TS}.tar.gz"
  tar -czf "$UP_FILE.partial" -C "$BASE" uploads
  mv "$UP_FILE.partial" "$UP_FILE"
  echo "uploads: $UP_FILE ($(du -h "$UP_FILE" | cut -f1))"
else
  echo "uploads: $BASE/uploads not found, skipped"
fi

# --- Retention (only our own file names) ---
find "$DEST/db" -maxdepth 1 -type f -name 'oltu_ios_*.dump' -mtime +"$RETENTION_DAYS" -print -delete
find "$DEST/uploads" -maxdepth 1 -type f -name 'uploads_*.tar.gz' -mtime +"$RETENTION_DAYS" -print -delete

# --- Off-site copy ---
if [ -n "$OFFSITE" ]; then
  rsync -a "$DEST/db" "$DEST/uploads" "$OFFSITE/"
  echo "offsite: copied to $OFFSITE"
else
  echo "WARNING: BACKUP_OFFSITE_TARGET not set — backups exist only on this server." >&2
fi

echo "[$(date -u +%FT%TZ)] backup $TS done"
