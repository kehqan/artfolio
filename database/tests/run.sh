#!/usr/bin/env bash
# Builds a throwaway database from the repo's SQL and runs the access-rule
# tests in database/tests/*.test.sql against it.
#
#   PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres database/tests/run.sh
#
# Needs a plain Postgres 15+ you don't mind writing to (it creates the
# roles anon, authenticated, service_role). Never point it at Supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-artomango_test}
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
PSQL="psql -X -q -v ON_ERROR_STOP=1"

psql -X -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
$PSQL -d "$DB" -f database/tests/supabase_stub.sql
log=$(mktemp)
while read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  lenient=false; f=$line
  [[ "$line" == ~* ]] && { lenient=true; f=${line#\~}; }
  # pg_cron and pg_net are stubbed in supabase_stub.sql.
  if $lenient; then
    sed -E '/create extension if not exists (pg_cron|pg_net)/Id' "$f" | psql -X -q -d "$DB" >"$log" 2>&1 || true
  elif ! sed -E '/create extension if not exists (pg_cron|pg_net)/Id' "$f" | $PSQL -d "$DB" >"$log" 2>&1; then
    echo "Loading $f failed:"; grep -m5 ERROR "$log" || tail -5 "$log"; exit 1
  fi
done < database/tests/load_order.txt
$PSQL -d "$DB" -f database/tests/helpers.sql
$PSQL -d "$DB" -f database/tests/seed.sql >/dev/null

fail=0
for t in database/tests/*.test.sql; do
  if out=$($PSQL -d "$DB" -At -f "$t" 2>&1); then
    echo "$out" | { grep '^ok ' || true; } | sed "s|^|$(basename "$t" .test.sql): |"
  else
    echo "$out" | { grep '^ok ' || true; } | sed "s|^|$(basename "$t" .test.sql): |"
    echo "$(basename "$t" .test.sql): $(echo "$out" | grep -m1 -E 'FAIL|ERROR')"; fail=1
  fi
done
[[ $fail == 0 ]] && echo "All database tests passed." || { echo "Some database tests failed."; exit 1; }
