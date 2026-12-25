# How it works

bloodmap is about 7,000 lines of [Blood](https://github.com/anomalyco/blood). It has two jobs: keep a small
database in step with the files on disk, and answer a few kinds of question from it.

## One command, start to finish

There is no background process, so every command does the same three things:

1. **Check.** It compares the time and size of each file with what it saw last time. That list is
   `.bloodmap/stat.bin`, which is read in place and not parsed.
2. **Update.** It opens the files that differ. One whose contents turn out to be the same is left alone. The
   others are parsed again, and their rows replaced in one SQL transaction.
3. **Answer.** It queries the database, prints and exits.

In a large repository the check takes most of the time. That is the price of having no daemon.

## Parsing

A tokenizer goes over a file once and matches its brackets. The parser then looks for declarations: a class, a
function, an import. It does not know the whole grammar of any language. What it doesn't recognise is
searched for names and passed over, so a syntax error costs you a symbol or two and never the file.

This is why it needs no compiler, language server or project setup. It is also why it knows names and not
types. The [accuracy checks](../bench/README.md#accuracy) compare it with the TypeScript compiler and with
Python's own parser.

## The database

`.bloodmap/index.db` is an ordinary SQLite file with three tables:

```sql
CREATE TABLE files(id INTEGER PRIMARY KEY, path TEXT, mtime_ns INTEGER, size INTEGER,
                   lang TEXT, token_count INTEGER, pkg_root TEXT, line_count INTEGER);
CREATE TABLE symbols(id INTEGER PRIMARY KEY, file_id INTEGER, name TEXT, kind TEXT, signature TEXT,
                     start_line INTEGER, end_line INTEGER, exported INTEGER, rank_score REAL);
CREATE TABLE edges(src_file_id INTEGER, src_sym TEXT, dst_name TEXT, edge_kind TEXT, line INTEGER);
```

An edge says that a line of a file imports, calls or mentions a name. Most code is made of those, so
**the edges and their two indexes are 80 to 90% of a large database**. Home Assistant has 7.5 million
lines, 3 million edges and a 297 MB index. Nothing in it is precious: git ignores the directory, and if you
delete it the next command builds it again.

A first index would take far too long as SQL inserts. bloodmap writes the pages of the database file
itself, B-trees included, and uses SQL only for small updates. SQLite's own integrity check passes on
the result.

## Ranking

`map` has to choose what to show first. bloodmap runs PageRank over the files: a file passes its weight on to
the files that define the names it uses. Each symbol then collects what flows through it.

- A name with many definitions is weak evidence for any one of them, so it counts for less.
- Names such as `get`, `push` and `toString` are left out. A call to one says nothing about your code.
- In TypeScript and Python, a name that was never imported counts for little. It is probably a method or a global.

The sums are done in whole numbers, so the same files always get the same ranks, whichever order the
threads read them in.

## Tracing

`trace` answers "how does this work" in one call, so that an agent doesn't have to search, read, and search again.

1. **Where to start.** For a name, its definition. For a question, the functions whose names, files and code have the most of
   its words, with rare words counting for more. From there it climbs to whoever calls several of them.
2. **What it calls.** Names are matched without types, so one call can have many possible targets. Imports, the file, and what is
   known about the variable in front of the dot decide between them. If nothing does, the call is left out.
3. **What to print.** The tree comes first. Then, until the budget is spent, the lines of each function that call, branch,
   return or fail, best match first.

This is guesswork with good odds, not a compiler's call graph. It can miss a call made through an interface or a table of
functions, and a question in words can lead to the wrong part of the code.

## Nothing leaves your machine

bloodmap has no code that opens a network connection. There is no telemetry, account or API key. It writes
to `.bloodmap/`, and to `AGENTS.md` or `CLAUDE.md` when you run `init --agent`. It never changes your source.

## Why Blood

Blood is a young language that compiles to native code through LLVM. It gave this project a small static
binary, cheap threads, and a type system in which each function declares whether it touches files, threads or
the clock. bloodmap was also a way to find out what the language is like for a real tool.

These are the rough edges it met in Blood 0.0.20, and 0.0.22 still has them:

- Building for Intel Macs fails at the link step. [REPRO.md](../REPRO.md) has a small example and a way round it.
- Release builds assume a processor with AVX2 unless told otherwise, and crash on older ones. The binaries
  here are built for any x86-64.
- `--emit ir` cannot optimise. 0.0.20 ignored the level, and 0.0.22 refuses `--opt` beside it.
- The static Linux build was about 1.5 times slower at answering until it got
  [its own `malloc`](../bench/README.md#why-the-static-linux-builds-replace-malloc). musl's was the cause, not Blood.

[PLATFORM_SUPPORT.md](../PLATFORM_SUPPORT.md) has the rest.
