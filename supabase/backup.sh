#!/usr/bin/env bash
# An encrypted copy of the accounts and their data, as one file. It is made and kept outside the project: this repository is public.
#   DATABASE_URL=… BACKUP_PASSWORD=… supabase/backup.sh folder
set -euo pipefail
: "${DATABASE_URL:?Falta DATABASE_URL}" "${BACKUP_PASSWORD:?Falta BACKUP_PASSWORD}"
folder="${1:?Di en qué carpeta la guardo}"; mkdir -p "$folder"
here="$(cd "$(dirname "$0")/.." && pwd)"; case "$(cd "$folder" && pwd)/" in "$here"/*) echo "Esa carpeta está dentro del proyecto, que es público. Elige otra." >&2; exit 1;; esac
umask 077; file="$folder/nexto-$(date -u +%Y%m%d-%H%M%S).copia"
"${PG_BIN:+$PG_BIN/}pg_dump" "$DATABASE_URL" --data-only --format=custom --no-owner --table=auth.users --table=auth.identities --table=public.accounts --table=public.records --table=private.reports --table=private.handles \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSWORD -out "$file.a-medias"
mv "$file.a-medias" "$file"; echo "$file"
