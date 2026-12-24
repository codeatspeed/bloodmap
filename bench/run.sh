#!/usr/bin/env bash
# Benchmarks a release bloodmap binary on real repositories. Every published number comes from here.
#
#   bench/run.sh <bloodmap binary> [repo directory ...]
#
# It appends a blank line to nine source files in each repository and puts them back, so give it
# clones you do not work in.
#
# With no repositories it uses the six in bench-repos/, cloning any that are missing. Writes
# bench/results/<repo>.json for each, or bench/results-macos/ on a Mac, and prints the table. Stops with an error if a repository
# gives no symbols, no edges or no readable source.
#
# All times are wall-clock for a whole process, start to exit, unless a column says "answer".
# Needs bash, git and python3, and on Linux GNU time.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
[ $# -ge 1 ] || { sed -n 2,15p "$0"; exit 2; }
bin=$(realpath "$1"); shift
mac=; [ "$(uname -s)" != Darwin ] || mac=1
if [ "$mac" ]; then out=$here/results-macos; else out=$here/results; fi
results=()
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out"

if [ $# -eq 0 ]; then
  repos=$here/../bench-repos; mkdir -p "$repos"
  while read -r slug name; do
    [ -d "$repos/$name" ] || git clone --quiet --depth 1 "https://github.com/$slug.git" "$repos/$name"
    set -- "$@" "$repos/$name"
  done <<'LIST'
vitejs/vite vite
shadcn-ui/ui ui
django/django django
home-assistant/core home-assistant
rust-lang/cargo cargo
anomalyco/blood blood
LIST
fi

if [ "$mac" ]; then
  # Not every macOS `date` has nanoseconds, so Python runs the command and holds the clock.
  wall() { python3 -c 'import subprocess as s, sys, time; a = time.perf_counter(); s.run(sys.argv[1:], stdout=s.DEVNULL, check=True); print((time.perf_counter() - a) * 1e3)' "$@"; }
  # peak <command ...>: runs it, and leaves its wall time in ms and its peak memory in MB in $tmp/cost.
  peak() {
    /usr/bin/time -l -o "$tmp/time" "$@" || return
    awk '$2 == "real" {t = $1 * 1000} /maximum resident/ {m = $1 / 1e6} END {print t, m}' "$tmp/time" >"$tmp/cost"
  }
else
  now() { date +%s%N; }
  # wall <command ...>: runs it quietly and prints its wall time in ms.
  wall() { local a b; a=$(now); "$@" >/dev/null; b=$(now); python3 -c "print(($b - $a) / 1e6)"; }
  peak() {
    "$(command -v gtime || echo /usr/bin/time)" -v -o "$tmp/time" "$@" || return
    awk '/Elapsed/ {n = split($NF, t, ":"); s = 0; for (i = 1; i <= n; i++) s = s * 60 + t[i]} /Maximum resident/ {m = $NF / 1000} END {print s * 1000, m}' "$tmp/time" >"$tmp/cost"
  }
fi
median() { python3 -c 'import statistics as s, sys; print(round(s.median(map(float, sys.argv[1:])), 1))' "$@"; }
# How many MB the machine has read from disk so far. Not known on a Mac.
disk() { if [ -r /proc/vmstat ]; then awk '$1 == "pgpgin" {printf "%d", $2 / 1024}' /proc/vmstat; else echo 0; fi; }
# Reads every file of the repository until all of them are in memory, so that the disk is not what gets
# measured. One pass is not enough on Linux when other files fill the cache: it drops what was read only once.
warm() {
  local before
  for _ in 1 2 3 4 5 6 7 8; do
    before=$(disk)
    git ls-files -z | xargs -0 cat -- >/dev/null 2>&1 || true
    [ $(($(disk) - before)) -gt 20 ] || break
  done
}
die() { echo "FAILED: $*" >&2; exit 1; }
# query <command ...>: the median of 11 runs, as whole-process ms and as the answer alone in ms.
query() {
  local walls=() answers=() i
  for i in 1 2 3 4 5 6 7 8 9 10 11; do
    walls+=("$(wall "$bin" "$@")")
    answers+=("$("$bin" "$@" --time 2>&1 >/dev/null | sed -n 's/.*answer \([0-9]*\) us.*/\1/p' | awk '{print $1 / 1000}')")
  done
  echo "$(median "${walls[@]}") $(median "${answers[@]}")"
}

for repo in "$@"; do
  repo=$(realpath "$repo"); name=$(basename "$repo"); cd "$repo"
  # Cold: no index at all. The median of 5 runs.
  warm
  colds=() peaks=() from_disk=0
  for _ in 1 2 3 4 5; do
    rm -rf .bloodmap
    warm
    before=$(disk)
    peak "$bin" map --budget 2000 >"$tmp/map" || die "$name: map"
    from_disk=$((from_disk + $(disk) - before))
    read -r ms mb <"$tmp/cost"
    colds+=("$ms"); peaks+=("$mb")
  done
  [ -s "$tmp/map" ] || die "$name: empty map"
  [ "$from_disk" -le 200 ] || echo "WARNING: $name: $from_disk MB came from disk during the cold runs" >&2

  python3 - "$repo" >"$tmp/facts" <<'PY'
import os, re, sqlite3, sys
db = sqlite3.connect(".bloodmap/index.db")
one = lambda q: db.execute(q).fetchone()[0]
print(one("SELECT count(*) FROM files"), one("SELECT count(*) FROM symbols"), one("SELECT count(*) FROM edges"),
      one("SELECT coalesce(sum(line_count), 0) FROM files"), round(os.path.getsize(".bloodmap/index.db") / 1e6, 1))
# Something this repository defines once, exports, and depends on more than anything else like it.
print(next(n for n, in db.execute("SELECT name FROM symbols WHERE kind != 'heading' GROUP BY name HAVING count(*) = 1 AND max(exported) = 1 ORDER BY max(rank_score) DESC") if re.fullmatch(r"\w{5,}", n)))
code = "('typescript','javascript','python','go','rust','blood','c','cpp','java')"
rows = [p for p, in db.execute(f"SELECT path FROM files WHERE lang IN {code} AND size BETWEEN 500 AND 50000 ORDER BY id")]
for k in range(9): print(rows[(2 * k + 1) * len(rows) // 18])
PY
  read -r files symbols edges lines db < <(sed -n 1p "$tmp/facts"); symbol=$(sed -n 2p "$tmp/facts")
  # Not mapfile: the bash that macOS comes with is 3.2.
  sources=(); while IFS= read -r line; do sources+=("$line"); done < <(tail -n +3 "$tmp/facts")
  [ "$symbols" -gt 0 ] && [ "$edges" -gt 0 ] || die "$name: $symbols symbols, $edges edges"
  for q in sym refs read; do
    "$bin" "$q" "$symbol" >"$tmp/$q" || die "$name: $q $symbol"
    [ -s "$tmp/$q" ] || die "$name: $q $symbol printed nothing"
  done
  grep -q -- "$symbol" "$tmp/read" || die "$name: read $symbol returned something else"

  sleep 0.1; "$bin" index >/dev/null; "$bin" index >/dev/null
  # Warm: `touch` three source files, then edit three. The two take turns, so that a busy moment on
  # the machine does not fall on one of them alone. The median of 9 runs of each.
  touched=() edited=()
  for k in 0 3 6 0 3 6 0 3 6; do
    three=("${sources[@]:k:3}")
    touch -- "${three[@]}"; sleep 0.05
    touched+=("$(wall "$bin" map --budget 2000)")
    for i in 0 1 2; do cp -- "${three[i]}" "$tmp/saved.$i"; printf '\n' >>"${three[i]}"; done
    sleep 0.05
    edited+=("$(wall "$bin" map --budget 2000)")
    for i in 0 1 2; do cat "$tmp/saved.$i" >"${three[i]}"; done
    sleep 0.05; "$bin" index >/dev/null; sleep 0.05; "$bin" index >/dev/null
  done
  read -r map_wall map_answer < <(query map --budget 2000)
  read -r sym_wall sym_answer < <(query sym "$symbol")
  read -r refs_wall refs_answer < <(query refs "$symbol")
  read -r read_wall read_answer < <(query read "$symbol")
  python3 - "$out/$name.json" <<PY
import json, sys
json.dump({"name": "$name", "commit": "$(git rev-parse --short HEAD)", "origin": "$(git remote get-url origin | sed 's/.*github.com.//; s/\.git$//')",
  "files": $files, "symbols": $symbols, "edges": $edges, "lines": $lines, "db_mb": $db, "symbol": "$symbol",
  "cold_ms": $(median "${colds[@]}"), "rss_mb": $(median "${peaks[@]}"),
  "touch_ms": $(median "${touched[@]}"), "edit_ms": $(median "${edited[@]}"),
  "map_ms": $map_wall, "sym_ms": $sym_wall, "refs_ms": $refs_wall, "read_ms": $read_wall,
  "map_answer_ms": $map_answer, "sym_answer_ms": $sym_answer, "refs_answer_ms": $refs_answer, "read_answer_ms": $read_answer}, open(sys.argv[1], "w"), indent=1)
PY
  echo "$name done" >&2
  results+=("$out/$name.json")
done

if [ "$mac" ]; then
  echo "$(uname -sm), $(sysctl -n hw.ncpu) x $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.memsize | awk '{printf "%.0f GB", $1 / 2^30}') RAM, macOS $(sw_vers -productVersion)"
else
  echo "$(uname -sm), $(nproc) x $(lscpu | sed -n 's/^Model name: *//p' | head -1), $(awk '/MemTotal/ {printf "%.0f GB", $2 / 1e6}' /proc/meminfo) RAM, $(. /etc/os-release; echo "$PRETTY_NAME")"
fi
echo "binary: $(($(wc -c <"$bin"))) bytes; $("$bin" --version); compiler: $(blood --version 2>/dev/null || echo unknown)"
echo
python3 - "${results[@]}" <<'PY'
import json, sys
n = lambda x: f"{x:,}"
ms = lambda x: f"{x / 1000:.2f} s" if x >= 1000 else f"{x:.0f} ms" if x >= 10 else f"{x:.1f} ms"
rows = [json.load(open(p)) for p in sys.argv[1:]]
print("| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |\n|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|")
for r in rows: print(f"| {r['origin']} | {n(r['files'])} | {n(r['lines'])} | {n(r['symbols'])} | {n(r['edges'])} | {ms(r['cold_ms'])} | {ms(r['touch_ms'])} | {ms(r['edit_ms'])} | {r['rss_mb']:.0f} MB | {r['db_mb']} MB |")
print("\n| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |\n|---|---|--:|--:|--:|--:|--:|--:|--:|--:|")
for r in rows: print(f"| {r['origin']} | `{r['symbol']}` | " + " | ".join(ms(r[q + "_ms"]) for q in ("sym", "refs", "read", "map")) + " | " + " | ".join(ms(r[q + "_answer_ms"]) for q in ("sym", "refs", "read", "map")) + " |")
PY
