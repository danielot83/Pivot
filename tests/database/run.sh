#!/bin/bash
# tests/database/run.sh: builds an empty copy of the database with every script of database/migrations
# and attacks it with invented accounts (permissions.sql). It never touches Supabase.
# Needs PostgreSQL 16 on this computer. Use: bash tests/database/run.sh   (it fails if an attack works)
set -u; cd "$(dirname "$0")/../.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1); [ -n "$BIN" ] || { echo "PostgreSQL is not installed: test skipped"; exit 0; }
T=$(mktemp -d /var/tmp/pivot-db.XXXX); AS=(); [ "$(id -u)" = 0 ] && { chown postgres "$T"; AS=(runuser -u postgres --); }
trap '"${AS[@]}" "$BIN/pg_ctl" -D "$T/data" -m immediate stop >/dev/null 2>&1; rm -rf "$T"' EXIT
"${AS[@]}" "$BIN/initdb" -D "$T/data" -U postgres -A trust >/dev/null && "${AS[@]}" "$BIN/pg_ctl" -D "$T/data" -o "-k $T -c listen_addresses=" -l "$T/log" -w start >/dev/null || exit 1
sql() { "$BIN/psql" -h "$T" -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
sql -f tests/database/supabase-stub.sql 2>/dev/null || exit 1
# By number; the table of events needs a function of step22, so it goes after it.
FILES=$(ls database/migrations/*.sql | grep -v crear_tabla_events | sed -E 's/.*step([0-9]+)(_schema)?.*/\1 \2 &/' | sed -E 's/^([0-9]+)  /\1 z /; s/^([0-9]+) _schema /\1 a /' | sort -k1,1n -k2,2 -k3,3 | awk '{print $3} /step22_/{print "database/migrations/crear_tabla_events.sql"}')
for f in $FILES; do
  # step73 needs a column whose script was never saved in this folder
  out=$(sql -1 -f "$f" 2>&1 | grep ERROR | head -1); [ -n "$out" ] && [[ $f != *step73_* ]] && { echo "FAIL $f: $out"; bad=1; }
done
# step102 must stop, changing nothing, when a rule that replaces an old one is missing; and it can be run twice
S102=database/migrations/step102_close_old_permissions.sql
out=$(sql -c "create database guard template postgres" 2>&1; sql -d guard -c "drop policy \"coaches remove their team's players\" on public.players" 2>&1; sql -d guard -f $S102 2>&1)
[[ $out == *"Nothing was changed"* ]] && echo "ok   | step102 stops if a rule is missing" || { echo "FAIL step102 guard: $out"; bad=1; }
sql -f $S102 >/dev/null 2>&1 && echo "ok   | step102 can be run twice" || { echo "FAIL step102 twice"; bad=1; }
sql -f database/migrations/step103_personal_data_and_layout.sql >/dev/null 2>&1 && echo "ok   | step103 can be run twice" || { echo "FAIL step103 twice"; bad=1; }
sql -f database/migrations/step104_personal_data_only_some_clubs.sql >/dev/null 2>&1 && echo "ok   | step104 can be run twice" || { echo "FAIL step104 twice"; bad=1; }
sql -f database/migrations/step105_phone_code_for_personal_data.sql >/dev/null 2>&1 && echo "ok   | step105 can be run twice" || { echo "FAIL step105 twice"; bad=1; }
sql -f database/migrations/step107_own_player_data.sql >/dev/null 2>&1 && echo "ok   | step107 can be run twice" || { echo "FAIL step107 twice"; bad=1; }
sql -f tests/database/permissions.sql > "$T/out" 2>&1; cat "$T/out"
# The check that the owner runs in the real database: all OK, and it sees doors opened on purpose
C=database/diagnostics/security_check.sql; out=$(sql -t -f $C 2>&1)
[ "$(grep -c '^ ok' <<<"$out")" -ge 8 ] && ! grep -qE 'LOOK|ERROR' <<<"$out" && echo "ok   | security_check: nothing to look at" || { echo "FAIL security_check: $out"; bad=1; }
sql -c "create table public.door(a int); create view public.door2 as select 1 x; create policy door3 on public.players for select using (true); create policy door4 on public.players for delete using (true); insert into storage.buckets (id, name, public) values ('door5', 'door5', true)" >/dev/null 2>&1
sql -f database/migrations/step104_personal_data_only_some_clubs.sql >/dev/null 2>&1   # takes the code from the phone away
out=$(sql -t -f $C 2>&1); for d in 'protection: door' door2 door3 door4 door5 step105; do grep -q "LOOK.*$d" <<<"$out" || { echo "FAIL security_check does not see $d"; bad=1; }; done; echo "ok   | security_check: looked for 6 open doors"
[ -z "${bad:-}" ] && ! grep -qE 'FAIL|ERROR' "$T/out" && [ "$(grep -c '^ok' "$T/out")" -ge 83 ] && echo "ALL OK" || { echo "THERE ARE FAILURES"; exit 1; }
