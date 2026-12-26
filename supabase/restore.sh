#!/usr/bin/env bash
# Puts a copy into a database that has the migrations and no accounts. All or nothing.
#   DATABASE_URL=… BACKUP_PASSWORD=… supabase/restore.sh file.copia
set -euo pipefail
: "${DATABASE_URL:?Falta DATABASE_URL}" "${BACKUP_PASSWORD:?Falta BACKUP_PASSWORD}"
file="${1:?Di qué copia recupero}"; pg="${PG_BIN:+$PG_BIN/}"; whole="$(mktemp)"; trap 'rm -f "$whole" "$whole.sql"' EXIT; umask 077
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSWORD -in "$file" -out "$whole"
[ "$("${pg}psql" "$DATABASE_URL" -Atc 'select count(*) from auth.users')" = 0 ] || { echo "Esa base de datos ya tiene cuentas. Recupera en una vacía: así no se pisa nada." >&2; exit 1; }
"${pg}pg_restore" --data-only --no-owner --file="$whole.sql" "$whole"
# The user names come in the copy, so they are not made again from each account.
sed -i.antes '1i set nexto.restoring = on;' "$whole.sql" && rm -f "$whole.sql.antes"
# The devices may hold things newer than the copy. This tells them to give them back, instead of taking them as deleted.
echo 'update public.accounts set epoch = pg_catalog.gen_random_uuid(), recovered = version;' >> "$whole.sql"
"${pg}psql" "$DATABASE_URL" --quiet --single-transaction -v ON_ERROR_STOP=1 -o /dev/null -f "$whole.sql"
"${pg}psql" "$DATABASE_URL" -Atc "select 'Recuperadas ' || (select count(*) from auth.users) || ' cuentas y ' || (select count(*) from public.records) || ' registros.'"
