#!/usr/bin/env bash
# Runs every command of an installed bloodmap on a clone of django and checks what it says.
#
#   bench/smoke.sh <bloodmap> <django clone>
#
# It edits the clone.
set -euo pipefail
bin=$1; cd "$2"
expect() { local want=$1 got; shift; got=$("$@"); grep -qF -- "$want" <<<"$got" || { printf 'FAILED: %s\nwanted: %s\ngot:\n%s\n' "$*" "$want" "$(head -20 <<<"$got")" >&2; exit 1; }; echo "ok: ${*##*/}"; }
uname -sm
rm -rf .bloodmap
time "$bin" map --budget 2000 >/dev/null
expect "class Model" "$bin" sym Model --limit 20
expect "def get_deleted_objects" "$bin" read admin/utils.py:get_deleted_objects
expect "get_deleted_objects django/contrib/admin/utils.py" "$bin" trace get_deleted_objects
expect "get_deleted_objects" "$bin" find get deleted objects
expect "django/contrib/admin/options.py" "$bin" refs get_deleted_objects
expect '"path"' "$bin" sym QuerySet --json
sed -i.orig 's/^def get_deleted_objects(objs/def get_deleted_objects(things/' django/contrib/admin/utils.py; rm django/contrib/admin/utils.py.orig
expect "get_deleted_objects" "$bin" diff-ctx
expect "things" "$bin" read admin/utils.py:get_deleted_objects
"$bin" init --agent >/dev/null
expect "bloodmap refs" cat AGENTS.md
python3 - <<'PY'
import sqlite3
db = sqlite3.connect(".bloodmap/index.db")
assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
files, symbols, edges = (db.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in ("files", "symbols", "edges"))
print(f"ok: SQLite finds the index sound: {files} files, {symbols} symbols, {edges} edges")
assert symbols > 30000 and edges > 200000
PY
