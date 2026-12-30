#!/usr/bin/env bash
# Saves a consistent copy of the database in ./backups and keeps the newest 14.
# Daily at 3:00:  crontab -e  ->  0 3 * * * /path/to/backend/backup.sh
set -euo pipefail
cd "$(dirname "$0")"
umask 077
mkdir -p backups
file="tutor-$(date +%Y%m%d-%H%M%S).db"
docker compose exec -T api node --no-warnings -e "
  const fs = require('fs'); fs.rmSync('/data/backup.db', { force: true });
  new (require('node:sqlite').DatabaseSync)('/data/tutor.db').exec(\"VACUUM INTO '/data/backup.db'\")"
docker compose cp api:/data/backup.db "backups/$file"
docker compose exec -T api rm /data/backup.db
ls -1t backups/tutor-*.db | tail -n +15 | xargs -r rm --
echo "Saved backups/$file"
