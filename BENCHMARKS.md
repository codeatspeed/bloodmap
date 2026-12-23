# Benchmarks

Measured 2026-12-23 with the binary that ships in `@bloodmap/linux-x64` (static musl, size-optimised,
generic x86-64), on a shared 6-core AMD EPYC VPS with 11 GB of memory, Linux 6.8, files in the page
cache. The machine is noisy, so there are two full runs of `bench/run.py`, one after the other.

## Against the targets

A generated monorepo of 10,000 files (27 MB): TypeScript, Python, Go, Rust, Blood and Markdown, in
67,632 symbols and 235,463 edges.

| | target | run 1 median | run 2 median | best | |
|---|---|---|---|---|---|
| Cold index | < 500 ms | 411 ms | 489 ms | 306 ms | **met**, narrowly in run 2 |
| Sync after touching 3 files | < 10 ms | 24 ms | 26 ms | 17 ms | **missed** |
| Sync after editing 3 files | < 10 ms | 29 ms | 31 ms | 22 ms | **missed** |
| `sym`, exact name | < 5 ms | 4.9 ms | 5.9 ms | 3.9 ms | **borderline** |
| `sym`, fuzzy | < 5 ms | 5.5 ms | 6.0 ms | 4.2 ms | **missed**, by up to 1 ms |
| `map` | < 5 ms | 6.4 ms | 6.3 ms | 5.2 ms | **missed**, by about 1.4 ms |
| `refs` | < 5 ms | 2.3 ms | 2.5 ms | 1.8 ms | **met** |
| `read` | < 5 ms | 0.5 ms | 0.4 ms | 0.3 ms | **met** |
| Peak memory | < 50 MB | 35 MB | 35 MB | | **met** |
| Binary | < 5 MB | 4.92 MB | | | **met** |

Query times leave out the sync that comes first. With nothing changed, the sync takes 15 to 17 ms
(best 11), so a whole `refs` command takes 22 to 25 ms from start to exit.

### Why the sync misses

There is no daemon, so every command asks the system about all 10,000 files. A bare C program that
only calls `fstatat` on them, with 5 threads, takes 10.9 ms here (median of 40 runs; best 7.2). That
uses up the target before bloodmap reads or writes anything. Updating the database for three
changed files adds roughly 10 ms.

The time follows the number of files, so smaller repositories sync proportionally faster. Getting
under 10 ms at this size would take fewer system calls, which means a file watcher and so a daemon,
or a machine with faster ones. macOS has not been measured.

### Why `sym` and `map` are over

The static binary is what costs them the target. The same source built against glibc answers `map`
in 4.9 ms and `sym` in 4.7 to 4.8 ms, where the static one took 6.1 and 5.7 in the same alternating
runs. Static linking stays because one file then runs on any distribution, Alpine included.

`scripts/musl-fast.c` replaces musl's `malloc` and memory copying to win back most of the difference:

| medians, alternating runs | cold index | `map` | `sym` | `refs` |
|---|---|---|---|---|
| static, plain musl | 466 ms | 7.3 ms | 5.8 ms | 2.2 ms |
| static, with `musl-fast.c` | 334 ms | 5.2 ms | 5.7 ms | 1.7 ms |
| glibc | 366 ms | 4.6 ms | 4.4 ms | 1.4 ms |

These three were measured before outlining, which costs another 0.2 to 0.5 ms a query and is what
keeps the binary under 5 MB.

## Real repositories

| | files | cold index, median | peak memory | index size |
|---|---|---|---|---|
| `honojs/hono` | 513 | 71 to 79 ms | 17 MB | 5 MB |
| `anomalyco/blood` (189 MB of source) | 6,835 | 3.3 s | 185 MB | 287 MB |

The Blood repository has seven times the text of the generated one in fewer files. **The 500 ms and
50 MB targets do not hold there**: both grow with the amount of code, not the number of files.

## Accuracy

Against the TypeScript compiler on hono (418 files), and Python's `ast` on its standard library (567
files):

| | found | | extra |
|---|---|---|---|
| TS symbols | 1700 / 1700 | 100% | 120 |
| TS line ranges | 1727 / 1736 | 99.5% | |
| TS exports | 782 / 782 | 100% | 89 |
| TS imports | 3399 / 3409 | 99.7% | 0 |
| TS calls | 47861 / 47861 | 100% | 64 |
| Python definitions | 15760 / 15760 | 100% | 0 |
| Python line ranges | 15760 / 15760 | 100% | 0 |
| Python calls | 52923 / 52973 | 99.9% | 12 |

The extra TypeScript symbols are abstract, overloaded and `declare`d members, and the extra exports
are members of exported classes; bloodmap lists both on purpose. The nine line ranges are overloads,
which it joins into one symbol. Go, Rust and Blood have tests, but nothing here to compare with.

## Correctness of updates

- `bench/consistency.py` edits, empties, adds, renames, deletes and ignores files in the generated
  repository. After each step the updated index has the same contents as one built from scratch.
- `bench/determinism.py` rebuilds an index 12 times, half with the x64 binary and half with the
  arm64 one under qemu. Every answer is byte-identical.
- SQLite's `PRAGMA integrity_check` passes on indexes that bloodmap wrote directly and then updated.

## Not measured

The macOS binaries have never been run. The arm64 Linux binary has only run under emulation, so it
has no timings. A truly cold disk cache needs root to test.

## Repeating this

```sh
python3 bench/run.py <binary> [repo ...]
python3 bench/consistency.py <binary> <generated repo>
python3 bench/determinism.py <repo> <binary> [other binary ...]
node bench/accuracy_ts.mjs <binary> <repo> <path to typescript.js>
python3 bench/accuracy_py.py <binary> <directory>
```
