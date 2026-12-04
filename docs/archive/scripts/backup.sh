#!/bin/bash

# Oltu Belediyesi Database Backup Script
# This script creates automated PostgreSQL backups

set -e

BACKUP_DIR="/backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/oltu_backup_${TIMESTAMP}.sql.gz"
RETENTION_DAYS=7

echo "Starting backup at $(date)"

# Create backup directory if it doesn't exist
mkdir -p ${BACKUP_DIR}

# Perform the backup
PGPASSWORD=${POSTGRES_PASSWORD} pg_dump \
    -h db \
    -U ${POSTGRES_USER} \
    -d ${POSTGRES_DB} \
    --format=plain \
    --no-owner \
    --no-acl \
    | gzip > ${BACKUP_FILE}

# Check if backup was successful
if [ $? -eq 0 ]; then
    echo "Backup successful: ${BACKUP_FILE}"
    BACKUP_SIZE=$(du -h ${BACKUP_FILE} | cut -f1)
    echo "Backup size: ${BACKUP_SIZE}"
else
    echo "Backup failed!"
    exit 1
fi

# Remove old backups (keep last N days)
echo "Cleaning up old backups (keeping last ${RETENTION_DAYS} days)..."
find ${BACKUP_DIR} -name "oltu_backup_*.sql.gz" -type f -mtime +${RETENTION_DAYS} -delete

# List remaining backups
echo "Current backups:"
ls -lh ${BACKUP_DIR}/oltu_backup_*.sql.gz 2>/dev/null || echo "No backups found"

echo "Backup completed at $(date)"
