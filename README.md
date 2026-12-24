<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="bloodmap" width="420">
</picture>

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

A structural index of your codebase for AI coding agents. Instead of grepping and reading whole
files, an agent asks for a ranked map, a symbol, its exact source, or everything that uses it.

One native binary. No daemon, no server, no embeddings, no API keys, and nothing leaves your machine. Every command first syncs the
index with what changed on disk, then answers.

```console
$ bloodmap sym htpexc --limit 2
src/http-exception.ts:46-78 | class | class HTTPException extends Error
src/http-exception.ts:14-18 | type | type HTTPExceptionOptions = { res?: Response message?: string cause?: unknown }

$ bloodmap refs UnsupportedPathError --limit 3
src/router/common.case.test.ts:3 | import { UnsupportedPathError } from '../router'
src/router/common.case.test.ts:1707 | new UnsupportedPathError(route)
src/router/linear-router/router.test.ts:1 | import { UnsupportedPathError } from '../../router'
... 47 more
```

**[Website](https://codeatspeed.github.io/bloodmap/)** · **[Playground](https://codeatspeed.github.io/bloodmap/playground/)** · **[Guide](docs/guide.md)** · **[How it works](docs/how-it-works.md)** · **[Benchmarks](BENCHMARKS.md)**

## Install

```sh
curl -fsSL https://codeatspeed.github.io/bloodmap/install.sh | sh
```

For Linux (x64 and arm64) and macOS 15 or later. [The script](site/public/install.sh) downloads one file from the
[latest release](https://github.com/codeatspeed/bloodmap/releases/latest), compares its checksum, and puts it in
`~/.local/bin`. It is not on npm yet.

Then run `bloodmap init --agent` in your project to teach your agents the commands.

## Commands

| | |
|---|---|
| `bloodmap map [--budget 4000] [--pkg <dir>]` | The most depended-upon exported signatures, grouped by file, cut to a token budget (4 bytes a token) |
| `bloodmap sym <query> [--pkg <dir>] [--limit 20]` | Fuzzy symbol search: `path:start-end \| kind \| signature`. `Class.method` works too |
| `bloodmap read <file:symbol>` or `<symbol>` | One symbol's source and its file's imports. If the name is ambiguous, lists the candidates |
| `bloodmap refs <symbol> [--pkg <dir>] [--limit 100]` | The lines that import, call or mention the name, and how many more there are. `--limit 0` lists them all |
| `bloodmap diff-ctx [--staged]` | Symbols touched since `HEAD` (or staged), and who uses them |
| `bloodmap init --agent` | Adds ten lines to `AGENTS.md` (or an existing `CLAUDE.md`) teaching agents these commands |
| `bloodmap index [--force]` | Only sync, and say what was done |

`--json` works on every command. The exit status is 0 when something was found, 1 when nothing was,
and 2 on an error.

## Languages

TypeScript, JavaScript (with JSX), Python, Go, Rust and Blood get functions, classes, types and
methods with exact line ranges, plus import, call and reference edges. In C, C++, C# and Java it finds
types and functions that have a body, but not macros, typedefs, fields, properties or prototypes. Markdown headings and SQL definitions are indexed as symbols, and every
other text file by path, line count and size.

Checked against the TypeScript compiler on hono, and Python's own parser on its standard library and
Django, bloodmap finds every definition and nearly every call. Go, Rust and Blood have tests but have not
been measured against a reference parser. The counts are in [bench/README.md](bench/README.md).

## Speed

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

| Repository | Files | Lines | First index | After editing 3 files | A whole `refs` command | Of that, the answer | Peak memory |
|---|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,372 | 290 ms | 61 ms | 48 ms | 2.4 ms | 17 MB |
| django/django | 6,983 | 1,102,535 | 550 ms | 52 ms | 53 ms | 4.8 ms | 34 MB |
| home-assistant/core | 31,887 | 7,537,645 | 2.82 s | 85 ms | 125 ms | 18 ms | 165 MB |
| torvalds/linux | 98,046 | 45,214,850 | 27.62 s | 185 ms | 200 ms | 11 ms | 952 MB |

Measured on a shared 6-CPU VPS running Linux. There are [figures for a Mac](BENCHMARKS.md#macos) too.
Every command first checks each file for changes, which is most of its time in a large repository. The goal of re-indexing home-assistant within 15 ms is **not met**.
[BENCHMARKS.md](BENCHMARKS.md) has all ten repositories, the method and the misses.

**Does it make an agent cheaper?** Sometimes. We gave Claude Code five tasks with and without bloodmap. It cost 37%
less on one, a big exploration of Cargo, and about the same or more on the other four.
[See all five](BENCHMARKS.md#with-a-real-agent).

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

- **Linux** x64 and arm64, as static binaries.
- **macOS 15 or later**, on Apple silicon and Intel. The Intel build is only checked on GitHub's test machines.
- **Windows** is not supported; use WSL.

Details are in [PLATFORM_SUPPORT.md](PLATFORM_SUPPORT.md).

## How it works

The index lives in `.bloodmap/`, which ignores itself in git. `index.db` is an ordinary WAL-mode
SQLite database with `files`, `symbols` and `edges` tables, so you can query it with any SQLite
tool. Deleting the directory is always safe.

A sync compares every file's time and size with `stat.bin`, and opens only files that differ. One whose
contents turn out to be the same is not parsed again. Small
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

Needs [Blood](https://github.com/anomalyco/blood) 0.0.20 and clang on `PATH`. On a Mac, `xcode-select --install`
gives you clang.

```sh
git clone https://github.com/codeatspeed/bloodmap && cd bloodmap
blood pkg fetch                                       # once, for the libraries it uses
blood check && blood test
blood build --release -o bloodmap
bench/run.sh ./bloodmap                               # speed and memory on six real repositories
python3 bench/consistency.py ./bloodmap <generated>   # updates give the same index as a rebuild
python3 bench/determinism.py <repo> ./bloodmap        # every rebuild gives the same answers
scripts/build-release.sh                              # the binaries for all four platforms
scripts/package-release.sh dist                       # the archives and checksums of a release
node --test npm/shim.test.mjs
```

## License

[MIT](LICENSE)
