<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="bloodmap" width="420">
</picture>

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

A structural index of your codebase for AI coding agents. Instead of grepping and reading whole
files, an agent asks how something works, for a symbol's exact source, or for everything that uses it.

One native binary. No daemon, no server, no embeddings, no API keys, and nothing leaves your machine. Every command first syncs the
index with what changed on disk, then answers.

```console
$ bloodmap trace getCookie --budget 300
getCookie src/helper/cookie/index.ts:27-48
  CookiePrefixOptions src/utils/cookie.ts:29-29
  parse src/utils/cookie.ts:123-158
    Cookie 8-8
    trimCookieWhitespace 100-121
    tryDecodeURIComponent src/utils/url.ts:184-185
      tryDecode 83-95
called by: deleteCookie src/helper/cookie/index.ts:142, jwk src/middleware/jwk/jwk.ts:101, jwt src/middleware/jwt/jwt.ts:101, ...
in the tree only (`read` them if needed): Cookie
--- src/helper/cookie/index.ts
27	export const getCookie: GetCookie = (c, key?, prefix?: CookiePrefixOptions) => {
29	  if (typeof key === 'string') {
39	    const obj = parse(cookie, finalKey)
45	  const obj = parse(cookie)
--- src/utils/cookie.ts
29	export type CookiePrefixOptions = 'host' | 'secure'
100	const trimCookieWhitespace = (value: string): string => {
123	export const parse = (cookie: string, name?: string): Cookie => {
130	  for (const pairStr of pairs) {
136	    const cookieName = trimCookieWhitespace(pairStr.substring(0, valueStartPos))
...

$ bloodmap refs UnsupportedPathError --limit 3
defined src/router.ts:103-103 class UnsupportedPathError extends Error
src/router/common.case.test.ts
  3 import | import { UnsupportedPathError } from '../router'
  1707 in runTest | new UnsupportedPathError(route)
src/router/linear-router/router.test.ts
  1 import | import { UnsupportedPathError } from '../../router'
... 47 more
```

**[Website](https://codeatspeed.github.io/bloodmap/)** · **[Playground](https://codeatspeed.github.io/bloodmap/playground/)** · **[Guide](docs/guide.md)** · **[How it works](docs/how-it-works.md)** · **[Benchmarks](BENCHMARKS.md)**

## Install

```sh
curl -fsSL https://codeatspeed.github.io/bloodmap/install.sh | sh
```

For Linux (x64 and arm64) and macOS 15 or later. On Windows, run it inside [WSL 2](#platforms). [The script](site/public/install.sh) downloads one file from the
[latest release](https://github.com/codeatspeed/bloodmap/releases/latest), compares its checksum, and puts it in
`~/.local/bin`. It is not on npm yet.

Then run `bloodmap init --agent` in your project to teach your agents the commands.

## Commands

| | |
|---|---|
| `bloodmap trace <symbol>...` or `"<question>"` | How something works: the functions involved as a tree, then the lines in each that call, branch, return or fail. `--budget 3500` tokens, at 4 bytes each |
| `bloodmap find <words>` | The files and functions that some words are about |
| `bloodmap read <target>...` | Exact source with line numbers, by `symbol`, `file:symbol` or `file:10-40`, several at once. A file alone lists what it defines |
| `bloodmap refs <symbol>...` | Where a name is defined, the lines that import, call or mention it, and how many more there are. `--limit 0` lists them all |
| `bloodmap sym <query>` | Fuzzy symbol search: `path:start-end \| kind \| signature`. `Class.method` works too |
| `bloodmap map [--budget 4000]` | The most depended-upon exported signatures, grouped by file, cut to a token budget |
| `bloodmap diff-ctx [--staged]` | Symbols touched since `HEAD` (or staged), and who uses them |
| `bloodmap init --agent` | Adds eight lines to `AGENTS.md` (or an existing `CLAUDE.md`) teaching agents these commands |
| `bloodmap index [--force]` | Only sync, and say what was done |

`--pkg <dir>` keeps to one directory, and `--json` works on every command. The exit status is 0 when something was found, 1 when nothing was,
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
| vitejs/vite | 2,971 | 178,372 | 240 ms | 70 ms | 54 ms | 2.9 ms | 18 MB |
| django/django | 6,983 | 1,102,535 | 560 ms | 54 ms | 75 ms | 6.0 ms | 34 MB |
| home-assistant/core | 31,887 | 7,537,645 | 3.82 s | 175 ms | 97 ms | 21 ms | 164 MB |
| torvalds/linux | 98,046 | 45,214,850 | 23.05 s | 240 ms | 122 ms | 10 ms | 944 MB |

Measured on a shared 6-CPU VPS running Linux. There are [figures for a Mac](BENCHMARKS.md#macos) too.
Every command first checks each file for changes, which is most of its time in a large repository. The goal of re-indexing home-assistant within 15 ms is **not met**.
[BENCHMARKS.md](BENCHMARKS.md) has all ten repositories, the method and the misses.

## With a real agent

Six questions about code that bloodmap was not tuned on, three attempts each, with every tool in its default setup:

| | Claude Code | Key places named | Codex | Key places named |
|---|--:|--:|--:|--:|
| **bloodmap** | $0.59 | 90% | $0.89 | 85% |
| No tool | $0.86 | 93% | $0.84 | 85% |
| Serena | $1.02 | 92% | $0.96 | 82% |
| CodeGraph | $1.20 | 91% | $1.00 | 86% |
| codebase-memory-mcp | $1.22 | 94% | $1.18 | 86% |

It cost less than the other three tools with both agents. With Codex, using no tool cost less still, and with Claude its answers were
slightly less complete. [Every question, and how we asked](BENCHMARKS.md#with-a-real-agent).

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

| Platform | Status | Notes |
|---|---|---|
| Linux, x64 and arm64 | **Supported** | One static binary for each, for any distribution |
| macOS 15 or later, Apple silicon | **Supported** | |
| macOS 15 or later, Intel | **Supported** | Tested only on GitHub's Intel Macs |
| macOS 14 or older | **Not supported** | |
| Windows, through WSL 2 | **Supported** | Install and run it inside WSL 2, and keep the repository on its Linux disk, not under `/mnt/c` |
| Windows without WSL, or WSL 1 | **Not supported** | There is no native Windows version yet |

[PLATFORM_SUPPORT.md](PLATFORM_SUPPORT.md) says what was tested, and what a native Windows version still needs.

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
| `src/trace.blood`, `src/receiver.blood`, `src/find.blood` | call trees, and finding code from a question |
| `src/search.blood`, `src/commands.blood`, `src/main.blood` | fuzzy search and the CLI |

## Development

Needs [Blood](https://github.com/anomalyco/blood) 0.0.22 and clang on `PATH`. On a Mac, `xcode-select --install`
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
