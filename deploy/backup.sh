#!/usr/bin/env bash
# MOBILBAGUS Padang — Daily PostgreSQL & Vehicle Photos Backup Script
#
# Recommended daily cron (runs at 02:00 local time):
#   0 2 * * * /var/www/mobilbagus/deploy/backup.sh >> /var/log/mobilbagus-backup.log 2>&1
#
# Authentication:
#   Provide PostgreSQL credentials via ~/.pgpass (chmod 600) or standard PG* environment
#   variables (PGHOST, PGPORT, PGUSER, PGPASSWORD). Never hardcode passwords in this script.

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/mobilbagus}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/mobilbagus}"
DB_NAME="${DB_NAME:-${PGDATABASE:-mobilbagus}}"
DB_USER="${DB_USER:-${PGUSER:-postgres}}"
DB_HOST="${DB_HOST:-${PGHOST:-127.0.0.1}}"
DB_PORT="${DB_PORT:-${PGPORT:-5432}}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

DB_BACKUP_DIR="$BACKUP_DIR/db"
PHOTOS_BACKUP_DIR="$BACKUP_DIR/photos"
PHOTOS_SRC="$APP_DIR/storage/app/public/vehicles"

mkdir -p "$DB_BACKUP_DIR" "$PHOTOS_BACKUP_DIR"

echo "[$(date -Iseconds)] Starting MOBILBAGUS backup..."

# 1. PostgreSQL custom-format dump (supports selective & parallel pg_restore)
DB_DUMP_FILE="$DB_BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.dump"
pg_dump \
    --host="$DB_HOST" \
    --port="$DB_PORT" \
    --username="$DB_USER" \
    --format=custom \
    --no-owner \
    --file="$DB_DUMP_FILE" \
    "$DB_NAME"
echo "[$(date -Iseconds)] Database dump saved: $DB_DUMP_FILE"

# 2. Vehicle photos archive (gracefully handle empty/missing folder on day 1)
PHOTOS_ARCHIVE_FILE="$PHOTOS_BACKUP_DIR/vehicles_${TIMESTAMP}.tar.gz"
if [ -d "$PHOTOS_SRC" ] && [ -n "$(ls -A "$PHOTOS_SRC" 2>/dev/null)" ]; then
    tar -czf "$PHOTOS_ARCHIVE_FILE" -C "$APP_DIR/storage/app/public" vehicles
    echo "[$(date -Iseconds)] Vehicle photos archive saved: $PHOTOS_ARCHIVE_FILE"
else
    echo "[$(date -Iseconds)] No uploaded vehicle photos found at $PHOTOS_SRC; skipping photo archive."
fi

# 3. Prune local backups older than RETENTION_DAYS
find "$DB_BACKUP_DIR" -type f -name '*.dump' -mtime +"$RETENTION_DAYS" -delete
find "$PHOTOS_BACKUP_DIR" -type f -name '*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Pruned backups older than ${RETENTION_DAYS} days."

# 4. Optional offsite sync via rclone (e.g. RCLONE_REMOTE="gdrive:mobilbagus-backups")
if command -v rclone >/dev/null && [ -n "${RCLONE_REMOTE:-}" ]; then
    rclone copy "$BACKUP_DIR" "$RCLONE_REMOTE"
    echo "[$(date -Iseconds)] Offsite rclone sync completed to $RCLONE_REMOTE."
fi

echo "[$(date -Iseconds)] MOBILBAGUS backup completed successfully."
