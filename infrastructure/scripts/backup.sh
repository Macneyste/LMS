#!/bin/sh
# Back up the Learnova database (custom-format pg_dump) and, when MinIO is
# used, the uploaded files. Nothing is deleted here; old backups are pruned
# only when KEEP_DAYS is set.
#
#   sh infrastructure/scripts/backup.sh                 # Docker Compose stack
#   DATABASE_URL=postgresql://... sh infrastructure/scripts/backup.sh   # any server
set -eu
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="${BACKUP_DIR:-./backups}"
mkdir -p "$out"

db_file="$out/learnova-db-$stamp.dump"
if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump --format=custom --no-owner --file "$db_file" "$DATABASE_URL"
else
  docker compose exec -T postgres pg_dump -U learnova --format=custom --no-owner learnova > "$db_file"
fi
echo "Database: $db_file ($(wc -c < "$db_file") bytes)"

if [ -z "${DATABASE_URL:-}" ] && docker compose ps --status running minio >/dev/null 2>&1; then
  files="$out/learnova-files-$stamp.tar.gz"
  docker compose exec -T minio sh -c 'tar -czf - -C /data .' > "$files"
  echo "Files:    $files"
fi

if [ -n "${KEEP_DAYS:-}" ]; then
  find "$out" -name 'learnova-*' -type f -mtime +"$KEEP_DAYS" -print -delete
fi
