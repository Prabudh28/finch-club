#!/usr/bin/env bash
# Applies every migration and the seed to a throwaway Postgres, then runs the SQL tests.
# Uses $DATABASE_URL when set (CI service container); otherwise starts a temporary local cluster.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLEANUP=""
if [[ -z "${DATABASE_URL:-}" ]]; then
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
  [[ -x "$PGBIN/initdb" ]] || { echo "Postgres binaries not found; set DATABASE_URL" >&2; exit 1; }
  TMP="$(mktemp -d)"
  AS=""
  if [[ "$EUID" -eq 0 ]]; then chown postgres "$TMP"; AS="runuser -u postgres --"; fi
  $AS "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
  $AS "$PGBIN/pg_ctl" -D "$TMP/data" -o "-k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null
  CLEANUP="$AS $PGBIN/pg_ctl -D $TMP/data -m immediate stop"
  trap 'eval "$CLEANUP" >/dev/null; rm -rf "$TMP"' EXIT
  export DATABASE_URL="postgresql://postgres@/postgres?host=$TMP"
fi
run() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X -f "$1"; }
echo "Applying Supabase shim"; run "$ROOT/supabase/tests/000_supabase_shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "Migration $(basename "$f")"; run "$f"; done
echo "Seed"; run "$ROOT/supabase/seed.sql"
for f in "$ROOT"/supabase/tests/[1-9]*.sql; do echo "Test $(basename "$f")"; run "$f"; done
echo "All database tests passed"
