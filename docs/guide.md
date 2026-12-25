# Guide

## Install

```sh
curl -fsSL https://codeatspeed.github.io/bloodmap/install.sh | sh
```

For Linux and macOS 15 or later. On Windows, run it inside [WSL 2](#platforms).

This downloads the binary for your machine from the
[latest release](https://github.com/codeatspeed/bloodmap/releases/latest), compares its checksum, and puts it
in `~/.local/bin`. It is one file and needs no `sudo`. You can
[read the script](https://github.com/codeatspeed/bloodmap/blob/main/site/public/install.sh) first. To uninstall, delete the file.

Then, in any project:

```sh
bloodmap map
```

The first command builds the index. Every later one looks for changed files, updates what it has to, and
answers. There is no server to start and nothing to rebuild by hand.

To build it yourself, you need [Blood](https://github.com/anomalyco/blood) 0.0.22 and clang:

```sh
git clone https://github.com/codeatspeed/bloodmap && cd bloodmap
blood pkg fetch
blood build --release -o bloodmap
```

## Platforms

| Platform | Status | Notes |
|---|---|---|
| Linux, x64 and arm64 | **Supported** | One static binary for each, for any distribution |
| macOS 15 or later, Apple silicon | **Supported** | |
| macOS 15 or later, Intel | **Supported** | Tested only on GitHub's Intel Macs |
| macOS 14 or older | **Not supported** | |
| Windows, through WSL 2 | **Supported** | Install and run it inside WSL 2, and keep the repository on its Linux disk, not under `/mnt/c` |
| Windows without WSL, or WSL 1 | **Not supported** | There is no native Windows version yet |

[PLATFORM_SUPPORT.md](../PLATFORM_SUPPORT.md) says what was tested, and what a native Windows version still needs.

## Teach your agent

```sh
bloodmap init --agent
```

This adds the lines below to `AGENTS.md`, or to `CLAUDE.md` if that is the one you have. Running it again
changes nothing. You can also paste them into any other file your agent reads, such as `.cursorrules`.

```markdown
## Code navigation: use `bloodmap` before grep, cat, sed or find
`bloodmap` knows every symbol in this repository and what calls it.
- `bloodmap trace "<question>"` or `bloodmap trace <symbol>... [topic words]`: start here for "how does X work". Prints the call tree with file and line of every function, then the lines in each that call, branch, return or fail.
- `bloodmap find <words>`: only the files and functions a question is about.
- `bloodmap read <symbol|file:symbol|file:10-40|file>...`: exact numbered source of several at once; a file alone lists its functions.
- `bloodmap refs <symbol>...`: its definitions, every import, call and mention, and other text that names it. Complete: no grep needed after it.
- `bloodmap diff-ctx`: symbols touched by the current diff, and who calls them.
Answers are already cut to what matters, so do not pipe them through `head`, `grep` or `sed`, and run one bloodmap command per shell call. Line numbers are exact: do not look them up again. When a trace has the answer, stop there. If a step is missing, `trace` or `read` just that symbol; if a question started at the wrong place, trace a name from its `also about this` line.
```

Commit the file and everyone's agent knows.

## Ask how something works

`bloodmap trace` is the command to start with. Give it a name, or a question in words. It prints the functions
involved as a tree, with the file and lines of each, and then the lines in them that call, branch, return or fail.

```sh
bloodmap trace Context.redirect
bloodmap trace "how does a request reach its handler"
bloodmap trace dispatch compose errors     # names first, then words that say what you are after
```

`--budget` says how many tokens the answer may take, counted as four bytes each. The default is 3,500. What
didn't fit is still in the tree, so you can `read` it. `--full` prints whole functions instead of the lines that matter.

**A question can start at the wrong place.** bloodmap matches its words to names, files and comments, and does not
understand the sentence. The answer names other places it considered. If the tree looks unrelated, trace one of those,
or a name you know.

`bloodmap find` stops one step earlier. It lists the files and functions that some words are about:

```sh
bloodmap find cors preflight
```

## See the whole codebase

`bloodmap map` prints the exported signatures that the rest of the code depends on most, grouped by file.
The default budget is 4,000 tokens.

```sh
bloodmap map --budget 2000
bloodmap map --pkg packages/core
```

## Find a symbol

`bloodmap sym` searches every definition. The letters only have to appear in order, so `htpexc` finds
`HTTPException`. Each answer is one line: `path:start-end | kind | signature`.

```sh
bloodmap sym htpexc
bloodmap sym UserStore.save      # a method of one class
```

Exact names come first, then names that start with your query, then names that contain it, then the rest.

## Read exactly what you need

`bloodmap read` prints source with its line numbers: definitions, ranges of lines, or several of either at once.

```sh
bloodmap read Context.redirect
bloodmap read src/context.ts:Context
bloodmap read compose src/hono-base.ts:341-406
bloodmap read src/context.ts               # a file alone lists what it defines
```

`--imports` adds the imports of the file.

If several files define the name, it lists them and prints no source. Put the path in front to pick one. The
end of a path is enough: `context.ts:Context`.

## See who uses it

`bloodmap refs` says where a name is defined, then lists each line that imports, calls or mentions it, grouped by
file. It shows the first 100, and says how many more there are. `--limit 0` lists them all. You can ask for
several names at once, though not with `--json`.

```sh
bloodmap refs HTTPException --limit 0
```

**References match by name, not by type.** `refs save` lists every `save`, whichever class it belongs to.

## Check a change

`bloodmap diff-ctx` reads your git diff against `HEAD`. It prints the symbols you touched, and under each
one the places that use it. `--staged` looks at what you have staged.

```sh
bloodmap diff-ctx --staged
```

## Work in a monorepo

One index covers the whole repository, so `refs` finds uses in every package. `--pkg` takes a directory and
keeps only what is under it. It is a plain path prefix: any directory will do, and nothing needs to be set up.

```sh
bloodmap map --pkg packages/core
bloodmap refs createApp --pkg packages/web
```

You can run bloodmap from any subdirectory. It goes up to the nearest `.git`. Without one, it goes to the
outermost workspace: a `pnpm-workspace.yaml`, a `go.work`, or a `package.json` or `Cargo.toml` that declares one.

## Use it in a script

`--json` works on every command. The exit status is 0 when something was found, 1 when nothing was, and 2
on an error. Warnings go to stderr, so the JSON stays clean.

`--root <dir>` picks the repository. Without it, bloodmap starts from the current directory and looks
upwards. `--time` prints how long the check for changes and the answer took.

## Query the index yourself

`.bloodmap/index.db` is an ordinary SQLite database with three tables: `files`, `symbols` and `edges`. Any
SQLite tool can read it. This asks which files use a name most:

```sql
SELECT f.path, count(*) AS uses
FROM edges e JOIN files f ON f.id = e.src_file_id
WHERE e.dst_name = 'HTTPException'
GROUP BY f.path ORDER BY uses DESC LIMIT 10;
```

Read it, don't write to it. The directory ignores itself in git, and deleting it is always safe.

## What it leaves out

- Whatever `.gitignore` says, and `.bloodmapignore`, which has the same syntax.
- Hidden files and binary files.
- `node_modules`, `target`, `dist`, `build` and `vendor`. A line such as `!build/` in `.bloodmapignore`
  brings one back.
- The contents of files over 2 MB. They are listed but not parsed.

## Languages

| | |
|---|---|
| TypeScript, JavaScript, Python, Go, Rust, Blood | functions, classes, types and methods with exact line ranges, and the imports, calls and mentions between them |
| C, C++, C#, Java | types and functions that have a body, and the uses of a name. Not macros, typedefs, fields, properties or prototypes |
| Markdown, SQL | headings and definitions |
| Every other text file | its path, line count and size |

## What it can touch

Nothing leaves your machine. bloodmap opens no network connections, and there is no telemetry, account or API
key. It writes to `.bloodmap/`, and to `AGENTS.md` or `CLAUDE.md` when you run `init --agent`. It never
changes your source. [How it works](how-it-works.md) has the details.

## Limits

- bloodmap is written in Blood, a language in pre-alpha. Expect rough edges.
- Ranks are recomputed on a full build, which happens by itself after about a tenth of the files have
  changed. Until then, new symbols rank last.
- On Windows it runs only inside WSL 2, and it does not run on macOS 14 or older. The Intel Mac and arm64 Linux builds get less use than
  the others. See [Platforms](#platforms).
