# Guide

## Install

bloodmap is not on npm yet. Build it with [Blood](https://github.com/anomalyco/blood) 0.0.20 and clang:

```sh
git clone https://github.com/codeatspeed/bloodmap && cd bloodmap
blood pkg fetch
blood build --release -o bloodmap
```

Put the `bloodmap` file somewhere on your `PATH`, then run it in any project:

```sh
cd ../your-project
bloodmap map
```

The first command builds the index. Every later one looks for changed files, updates what it has to, and
answers. There is no server to start and nothing to rebuild by hand.

## Teach your agent

```sh
bloodmap init --agent
```

This adds ten lines to `AGENTS.md`, or to `CLAUDE.md` if you have that one. They tell an agent to use these
commands before it reaches for `grep` or opens whole files. Commit the file and everyone's agent knows.

## See the whole codebase

`bloodmap map` prints the exported signatures that the rest of the code depends on most, grouped by file.
`--budget` says how many tokens the answer may take, counted as four bytes each. The default is 4,000.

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

## Read one symbol

`bloodmap read` prints the lines of one definition and the imports of its file.

```sh
bloodmap read Context.redirect
bloodmap read src/context.ts:Context
```

If several files define the name, it lists them and prints no source. Put the path in front to pick one. The
end of a path is enough: `context.ts:Context`.

## See who uses it

`bloodmap refs` lists each line that imports, calls or mentions a name. It shows the first 100, and says how
many more there are. `--limit 0` lists them all.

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
| C, C++, C#, Java | a simpler version of the same |
| Markdown, SQL | headings and definitions |
| Every other text file | its path, line count and size |

## Limits

- bloodmap is written in Blood, a language in pre-alpha. Expect rough edges.
- Ranks are recomputed on a full build, which happens by itself after about a tenth of the files have
  changed. Until then, new symbols rank last.
- It runs on Linux (x64 and arm64) and on Apple silicon Macs with macOS 15 or later. The Intel Mac build has
  never been run. On Windows, use WSL. [PLATFORM_SUPPORT.md](../PLATFORM_SUPPORT.md) has the details.
