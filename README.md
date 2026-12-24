# bloodmap

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

A structural index of your codebase for AI coding agents. Instead of grepping and reading whole
files, an agent asks for a ranked map, a symbol, its exact source, or everything that uses it.

One native binary. No daemon, no server, no embeddings, no API keys. Every command first syncs the
index with what changed on disk, then answers.

```console
$ npx bloodmap sym htpexc --limit 2
src/http-exception.ts:46-78 | class | class HTTPException extends Error
src/http-exception.ts:14-18 | type | type HTTPExceptionOptions = { res?: Response message?: string cause?: unknown }

$ bloodmap refs UnsupportedPathError --limit 3
src/router/common.case.test.ts:3 | import { UnsupportedPathError } from '../router'
src/router/common.case.test.ts:1707 | new UnsupportedPathError(route)
src/router/linear-router/router.test.ts:1 | import { UnsupportedPathError } from '../../router'
... 47 more
```

## Commands

| | |
|---|---|
| `bloodmap map [--budget 4000] [--pkg <dir>]` | The most depended-upon exported signatures, grouped by file, cut to a token budget (4 bytes a token) |
| `bloodmap sym <query> [--pkg <dir>] [--limit 20]` | Fuzzy symbol search: `path:start-end \| kind \| signature`. `Class.method` works too |
| `bloodmap read <file:symbol>` or `<symbol>` | One symbol's source and its file's imports. If the name is ambiguous, lists the candidates |
| `bloodmap refs <symbol> [--pkg <dir>] [--limit N]` | Every line that imports, calls or mentions the name |
| `bloodmap diff-ctx [--staged]` | Symbols touched since `HEAD` (or staged), and who uses them |
| `bloodmap init --agent` | Adds ten lines to `AGENTS.md` (or an existing `CLAUDE.md`) teaching agents these commands |
| `bloodmap index [--force]` | Only sync, and say what was done |

`--json` works on every command. The exit status is 0 when something was found, 1 when nothing was,
and 2 on an error.

## Languages

TypeScript, JavaScript (with JSX), Python, Go, Rust and Blood get functions, classes, types and
methods with exact line ranges, plus import, call and reference edges. C, C++, C# and Java get a
simpler version of the same. Markdown headings and SQL definitions are indexed as symbols, and every
other text file by path, line count and size.

Against the TypeScript compiler on hono, and Python's own parser on its standard library, bloodmap
finds every definition and at least 99.9% of calls. Go, Rust and Blood have tests but have not been
measured against a reference parser. See [BENCHMARKS.md](BENCHMARKS.md).

## Speed

On a shared 6-core VPS, a generated 10,000-file monorepo takes about 0.4 s to index and 35 MB of
memory. After that a command takes about 25 ms in all: 15 ms to check every file for changes, a few
to answer, and the rest to start and stop. Smaller repositories are faster. The original goal of a
10 ms sync at 10,000 files is **not met**; [BENCHMARKS.md](BENCHMARKS.md) says why.

## What to know before relying on it

- **References match by name, not by type.** `refs save` lists every `save`, whichever class it
  belongs to.
- **Ignored:** whatever `.gitignore` and `.bloodmapignore` say, hidden files, binary files, and
  `node_modules`, `target`, `dist`, `build` and `vendor`. A line such as `!build/` in
  `.bloodmapignore` brings one back.
- Files over 2 MB are listed but not parsed.
- A package is the nearest directory with a `package.json`, `Cargo.toml`, `go.mod`,
  `pyproject.toml` or `package.blood`.
- Ranks are recomputed on a full build, which happens by itself after about a tenth of the files
  have changed. Until then, new symbols rank last.
- Through npm, each call also pays Node's start-up time, which is longer than the query. For the
  full speed, call the binary directly; `BLOODMAP_BINARY` points the npm wrapper at another one.

## Platforms

Linux x64 and arm64 (static binaries), and macOS 15 or later on Apple silicon and Intel. The macOS
binaries are cross-compiled and **have not been run on a Mac yet**. Windows is not supported; use
WSL. Details are in [PLATFORM_SUPPORT.md](PLATFORM_SUPPORT.md).

## How it works

The index lives in `.bloodmap/`, which ignores itself in git. `index.db` is an ordinary WAL-mode
SQLite database with `files`, `symbols` and `edges` tables, so you can query it with any SQLite
tool. Deleting the directory is always safe.

A sync compares every file's time and size with `stat.bin`, and opens only files that differ. Small
changes are one SQL transaction. A first index, or a change to more than a few percent of the files,
writes the database file directly instead, which is many times faster than inserting rows.

| Source | |
|---|---|
| `src/walker.blood`, `src/snapshot.blood` | finding files, and noticing changes |
| `src/lex.blood`, `src/parser.blood` | tokens to symbols and edges |
| `src/indexer.blood`, `src/rank.blood` | the parallel full build, and PageRank |
| `src/bulk.blood` | the SQLite file writer |
| `src/db.blood` | locking, sync and incremental updates |
| `src/search.blood`, `src/commands.blood`, `src/main.blood` | fuzzy search and the CLI |

## Development

Needs [Blood](https://github.com/anomalyco/blood) 0.0.20 and clang on `PATH`.

```sh
blood check && blood test
blood build --release -o bloodmap
python3 bench/run.py ./bloodmap                       # speed, memory, size
python3 bench/consistency.py ./bloodmap <generated>   # updates give the same index as a rebuild
python3 bench/determinism.py <repo> ./bloodmap        # every rebuild gives the same answers
scripts/build-release.sh                              # npm binaries for all four platforms
node --test npm/shim.test.mjs
```

## Licence

[MIT](LICENSE)
