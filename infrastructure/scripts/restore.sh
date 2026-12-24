#!/bin/sh
# Restore a database backup made by backup.sh into an EMPTY database.
# It refuses to run against a database that already has Learnova tables, so
# existing data is never overwritten by accident.
#
#   sh infrastructure/scripts/restore.sh backups/learnova-db-20261224T000000Z.dump
#   DATABASE_URL=postgresql://... sh infrastructure/scripts/restore.sh <file>
set -eu
file="${1:?Usage: restore.sh <backup.dump>}"
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }

check="SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users'"
if [ -n "${DATABASE_URL:-}" ]; then
  existing="$(psql "$DATABASE_URL" -tAc "$check")"
else
  existing="$(docker compose exec -T postgres psql -U learnova -d learnova -tAc "$check")"
fi
if [ "${existing:-0}" != "0" ]; then
  echo "The target database already contains Learnova data. Restore into a new, empty database instead." >&2
  exit 1
fi

if [ -n "${DATABASE_URL:-}" ]; then
  pg_restore --no-owner --exit-on-error --dbname "$DATABASE_URL" "$file"
else
  docker compose exec -T postgres pg_restore -U learnova --no-owner --exit-on-error -d learnova < "$file"
fi
echo "Restored $file"
