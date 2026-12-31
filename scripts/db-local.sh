#!/usr/bin/env bash
# Sobe um Postgres local descartável para os testes de banco (pnpm test:db).
# Uso: eval "$(bash scripts/db-local.sh)"   → exporta TEST_DATABASE_URL
#      bash scripts/db-local.sh stop
set -euo pipefail

PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
BASE_DIR="${PG_LOCAL_DIR:-/tmp/triply-pg}"
DATA_DIR="$BASE_DIR/data"
PORT="${PG_PORT:-54329}"

if [ -z "$PG_BIN" ] || [ ! -x "$PG_BIN/pg_ctl" ]; then
  echo "Postgres não encontrado. Instale o servidor ou defina PG_BIN." >&2
  exit 1
fi

# O initdb não roda como root: usa o usuário do sistema "postgres" quando preciso.
run() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

if [ "${1:-start}" = "stop" ]; then
  run "$PG_BIN/pg_ctl" -D "$DATA_DIR" stop -m fast >/dev/null 2>&1 || true
  echo "Postgres local parado." >&2
  exit 0
fi

mkdir -p "$BASE_DIR"
if [ "$(id -u)" = "0" ]; then chown -R postgres:postgres "$BASE_DIR"; fi

if [ ! -f "$DATA_DIR/PG_VERSION" ]; then
  run "$PG_BIN/initdb" -D "$DATA_DIR" -U postgres --auth=trust --encoding=UTF8 --locale=C >/dev/null
fi

if ! run "$PG_BIN/pg_ctl" -D "$DATA_DIR" status >/dev/null 2>&1; then
  run "$PG_BIN/pg_ctl" -D "$DATA_DIR" -l "$BASE_DIR/postgres.log" -w \
    -o "-p $PORT -k /tmp -c listen_addresses=localhost" start >/dev/null
fi

echo "export TEST_DATABASE_URL=postgres://postgres@localhost:$PORT/postgres"
