# Other measurements

Speed on real repositories is in [BENCHMARKS.md](../BENCHMARKS.md), and comes from `run.sh`. This page
has what that script does not cover.

## Accuracy

Against the TypeScript compiler on hono (418 files), and Python's `ast` on its standard library (567
files):

| | found | | extra |
|---|---|---|---|
| TS symbols | 1700 / 1700 | 100% | 521 |
| TS line ranges | 1727 / 1736 | 99.5% | |
| TS exports | 782 / 782 | 100% | 89 |
| TS imports | 3399 / 3409 | 99.7% | 0 |
| TS calls | 47861 / 47861 | 100% | 64 |
| Python definitions | 15760 / 15760 | 100% | 0 |
| Python line ranges | 15760 / 15760 | 100% | 0 |
| Python calls | 52923 / 52973 | 99.9% | 12 |

Of the extra TypeScript symbols, 408 are functions inside other functions and objects, which `trace` needs. The other
113 are abstract and `declare`d members and types inside namespaces. The extra exports are members of exported
classes. bloodmap lists all of these on purpose. The nine line ranges are overloads,
which it joins into one symbol. Go, Rust and Blood have tests, but nothing here to compare with.

On Django (2,940 Python files) it found all 39,545 definitions with their exact line ranges, and 189,808
of 189,831 calls, with 19 extra.

## Correctness of updates

- `bench/consistency.py` edits, empties, adds, renames, deletes and ignores files in the generated
  repository. After each step the updated index has the same contents as one built from scratch.
- `bench/determinism.py` rebuilds an index 12 times, half with the x64 binary and half with the
  arm64 one under qemu. Every answer is byte-identical.
- SQLite's `PRAGMA integrity_check` passes on indexes that bloodmap wrote directly and then updated, and
  `quick_check` on the Linux kernel's and LLVM's, which are over 1 GB.

## Why the static Linux builds replace `malloc`

`scripts/musl-fast.c` replaces musl's `malloc` and memory copying to win back most of the difference:

| medians, alternating runs | cold index | `map` | `sym` | `refs` |
|---|---|---|---|---|
| static, plain musl | 466 ms | 7.3 ms | 5.8 ms | 2.2 ms |
| static, with `musl-fast.c` | 334 ms | 5.2 ms | 5.7 ms | 1.7 ms |
| glibc | 366 ms | 4.6 ms | 4.4 ms | 1.4 ms |

Measured on 2026-12-23 on a generated 10,000-file repository. Later changes to the binary made these
figures out of date, but the order is the point.

## Repeating this

```sh
bench/run.sh <binary> [repo ...]                      # speed, memory and size on real repositories
node bench/generate.mjs <directory>                   # a generated 10,000-file repository
python3 bench/run.py <binary> [repo ...]              # speed on that one
python3 bench/consistency.py <binary> <generated repo>
python3 bench/determinism.py <repo> <binary> [other binary ...]
node bench/accuracy_ts.mjs <binary> <repo> <path to typescript.js>
python3 bench/accuracy_py.py <binary> <directory>
```
