<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="bloodmap" width="420">
</picture>

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

A structural index of your codebase for AI coding agents. Instead of grepping and reading whole
files, an agent asks for a ranked map, a symbol, its exact source, or everything that uses it.

One native binary. No daemon, no server, no embeddings, no API keys. Every command first syncs the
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

**[Website](https://codeatspeed.github.io/bloodmap/)** · **[Playground](https://codeatspeed.github.io/bloodmap/playground/)** · **[Guide](docs/guide.md)** · **[Benchmarks](BENCHMARKS.md)**

## Install

It is not on npm yet. Build it with [Blood](https://github.com/anomalyco/blood) 0.0.20 and clang:

```sh
git clone https://github.com/codeatspeed/bloodmap && cd bloodmap
blood pkg fetch                      # once, for the libraries it uses
blood build --release -o bloodmap
```

### On a Mac

You need Apple silicon and macOS 15 or later. Install Apple's command line tools and Blood first:

```sh
xcode-select --install               # clang, if you don't have it
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.20       # installs into ~/.blood
export PATH="$HOME/.blood/bin:$PATH"
```

Then clone and build as above, and put the result on your `PATH`, for example with
`sudo cp bloodmap /usr/local/bin/`. A binary you build yourself runs without any security prompt. One
that you download in a browser is blocked, because it is not notarized by Apple; if you trust it, run
`xattr -d com.apple.quarantine bloodmap` before you first start it.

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
methods with exact line ranges, plus import, call and reference edges. C, C++, C# and Java get a
simpler version of the same. Markdown headings and SQL definitions are indexed as symbols, and every
other text file by path, line count and size.

Checked against the TypeScript compiler on hono, and Python's own parser on its standard library and
Django, bloodmap finds every definition and nearly every call. Go, Rust and Blood have tests but have not
been measured against a reference parser. The counts are in [bench/README.md](bench/README.md).

## Speed

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

| Repository | Files | Lines | First index | After editing 3 files | A whole `refs` command | Of that, the answer | Peak memory |
|---|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,372 | 160 ms | 90 ms | 41 ms | 3.2 ms | 17 MB |
| django/django | 6,983 | 1,102,535 | 970 ms | 120 ms | 47 ms | 4.9 ms | 34 MB |
| home-assistant/core | 31,887 | 7,537,645 | 3.87 s | 115 ms | 99 ms | 22 ms | 165 MB |
| torvalds/linux | 97,978 | 45,172,379 | 24.93 s | 191 ms | 144 ms | 12 ms | 946 MB |

Measured on a shared 6-CPU VPS running Linux. There are [figures for a Mac](BENCHMARKS.md#macos) too.
Every command first checks each file for changes, which is most of its time in a large repository. The goal of re-indexing home-assistant within 15 ms is **not met**.
[BENCHMARKS.md](BENCHMARKS.md) has all ten repositories, the method and the misses.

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
- **macOS on Apple silicon**, 15 or later. Tested on an M2 with macOS 27.0.1.
- **macOS on Intel**: a binary can be built, but **it has never been run**. Blood itself does not run on
  Intel Macs, so it has to be built on another machine.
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

Needs [Blood](https://github.com/anomalyco/blood) 0.0.20 and clang on `PATH`.

```sh
blood check && blood test
blood build --release -o bloodmap
bench/run.sh ./bloodmap                               # speed and memory on six real repositories
python3 bench/consistency.py ./bloodmap <generated>   # updates give the same index as a rebuild
python3 bench/determinism.py <repo> ./bloodmap        # every rebuild gives the same answers
scripts/build-release.sh                              # npm binaries for all four platforms
node --test npm/shim.test.mjs
```

## Licence

[MIT](LICENSE)
