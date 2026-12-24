# Benchmarks

Every speed on this page was printed by [`bench/run.sh`](bench/run.sh) on 2026-12-24.

## The machine

Everything but the [macOS](#macos) section was measured on this one:

| | |
|---|---|
| Processor | 6 virtual CPUs of a shared server (`lscpu`: AMD EPYC Processor (with IBPB)) |
| Memory | 12 GB |
| Disk | 200 GB virtual disk, ext4. All files were in memory before the clock started, except for the Linux kernel |
| System | Ubuntu 24.04.5 LTS, Linux 6.8.0-155, x86_64 |
| Compiler | Blood 0.0.20 (#46d1449e), clang 20.1.2 |
| Database | Blood's own `bsqlite`; no SQLite library is linked |
| Binary | bloodmap 0.1.0 for `linux-x64`, static and stripped: **4,929,248 bytes** |

## Six repositories

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,372 | 6,244 | 67,866 | 290 ms | 36 ms | 61 ms | 17 MB | 6.2 MB |
| shadcn-ui/ui | 6,434 | 939,333 | 18,537 | 360,365 | 270 ms | 51 ms | 49 ms | 32 MB | 29.0 MB |
| django/django | 6,983 | 1,102,535 | 42,455 | 323,506 | 550 ms | 40 ms | 52 ms | 34 MB | 33.2 MB |
| home-assistant/core | 31,887 | 7,537,645 | 219,680 | 2,971,318 | 2.82 s | 78 ms | 85 ms | 165 MB | 296.9 MB |
| rust-lang/cargo | 2,798 | 431,499 | 14,647 | 202,139 | 590 ms | 40 ms | 59 ms | 23 MB | 17.6 MB |
| anomalyco/blood | 7,158 | 4,181,509 | 175,189 | 4,251,569 | 2.83 s | 50 ms | 51 ms | 196 MB | 308.7 MB |

- **Cold index:** `bloodmap map --budget 2000` with no `.bloodmap/`. Median of 5 runs, as is peak memory (RSS).
- **Touch 3 files:** the same command after `touch` on three source files. Their contents are the same,
  so nothing is parsed again. Median of 9 runs.
- **Edit 3 files:** the same, after adding a line to three source files. These are parsed again and the
  database updated. Median of 9 runs, taking turns with the ones above.

Times are for the whole process, from start to exit, with the files already in the page cache.

**Why the database is this large.** It holds a row for every import, call and mention of a name. Those rows and
their two indexes are 83% of the file on `home-assistant/core` and 90% on `anomalyco/blood`. Git ignores `.bloodmap/`, and you can delete it at any time.

### Queries

The median of 11 runs. The first four columns time the whole command. Every command checks each file for
changes before it answers; "answer" is what is left after that check, as `--time` reports it. The symbol
is one that the repository defines once, exports, and depends on more than any other like it.

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | `defineConfig` | 31 ms | 48 ms | 40 ms | 30 ms | 0.8 ms | 2.4 ms | 0.8 ms | 2.4 ms |
| shadcn-ui/ui | `IconPlaceholder` | 32 ms | 59 ms | 25 ms | 41 ms | 0.8 ms | 3.2 ms | 0.5 ms | 2.6 ms |
| django/django | `SimpleTestCase` | 42 ms | 53 ms | 43 ms | 46 ms | 2.9 ms | 4.8 ms | 0.9 ms | 2.6 ms |
| home-assistant/core | `HomeAssistant` | 67 ms | 125 ms | 59 ms | 62 ms | 6.8 ms | 18 ms | 0.8 ms | 1.9 ms |
| rust-lang/cargo | `assert_ui` | 42 ms | 43 ms | 38 ms | 28 ms | 2.8 ms | 2.3 ms | 0.5 ms | 2.0 ms |
| anomalyco/blood | `Option` | 37 ms | 62 ms | 40 ms | 31 ms | 6.5 ms | 13 ms | 0.6 ms | 3.2 ms |

## Four very large ones

The same script, on the Kubernetes, VS Code, LLVM and Linux sources. The kernel and its index did not quite fit
in memory: about 240 MB of each cold run came from disk, so 28 seconds is on the slow side.

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | 26,459 | 5,998,363 | 175,168 | 3,218,260 | 2.69 s | 112 ms | 112 ms | 162 MB | 299.7 MB |
| microsoft/vscode | 20,484 | 7,409,527 | 221,346 | 4,401,583 | 4.19 s | 63 ms | 108 ms | 214 MB | 364.1 MB |
| llvm/llvm-project | 194,664 | 52,342,966 | 885,620 | 14,490,888 | 18.45 s | 376 ms | 400 ms | 707 MB | 1300.9 MB |
| torvalds/linux | 98,046 | 45,214,850 | 963,411 | 18,972,482 | 27.62 s | 170 ms | 185 ms | 952 MB | 1843.4 MB |

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | `Duration` | 59 ms | 62 ms | 54 ms | 68 ms | 6.4 ms | 3.4 ms | 0.6 ms | 2.6 ms |
| microsoft/vscode | `types` | 61 ms | 71 ms | 75 ms | 61 ms | 6.7 ms | 8.9 ms | 0.6 ms | 2.5 ms |
| llvm/llvm-project | `uint8_t` | 252 ms | 253 ms | 263 ms | 192 ms | 9.2 ms | 7.6 ms | 0.5 ms | 3.1 ms |
| torvalds/linux | `MODULE_DESCRIPTION` | 176 ms | 200 ms | 140 ms | 146 ms | 15 ms | 11 ms | 0.6 ms | 3.5 ms |

## Against the targets

The 5 ms query target is judged on the answer alone. Whole commands take 25 to 125 ms on the six, so none
of them would meet it.

| Target | |
|---|---|
| Binary under 5 MB | **Met** |
| Re-index 3 files in home-assistant within 15 ms | **Missed**: 78 ms touched, 85 ms edited |
| Answer a query within 5 ms, home-assistant | `read` and `map` **met**; `sym` (6.8 ms) and `refs` (18 ms) **missed** |
| Answer a query within 5 ms, the other five | `read` and `map` **met** on all; `sym` and `refs` missed on one, `anomalyco/blood` |

**Why re-indexing misses.** There is no daemon watching the files, so each command asks the system about
every one of them. The table shows it: on home-assistant, `read` takes 59 ms in all and 0.8 ms of that is
the answer. Most of the rest is that check, over 31,887 files.

**Why `refs` misses.** `HomeAssistant` is used all over that repository. `refs` prints the first 100 lines
that use a name, then counts every other one.

## Reading one symbol

How many tokens does it take to read one symbol, against opening the whole file it is in? These are the 200
symbols that `map` ranks highest in each repository, not ones picked by hand:

| Repository | Symbols | The whole file, median | `bloodmap read`, median | Smaller than the file | Median saving |
|---|--:|--:|--:|--:|--:|
| honojs/hono | 200 | 1,397 | 132 | 195 of 200 | 91% |
| django/django | 200 | 3,314 | 236 | 193 of 200 | 94% |
| rust-lang/cargo | 200 | 13,853 | 232 | 198 of 200 | 98% |

Counted by [`bench/tokens.py`](bench/tokens.py) with OpenAI's o200k_base tokenizer. Claude's counts differ a
little. An agent seldom opens a whole large file, though, so this is not what a session saves.

## With a real agent

We gave Claude Code five tasks, with and without bloodmap. Each figure is the median of three attempts.

| Task | Cost without | Cost with | | Tool calls | Time |
|---|--:|--:|--:|--:|--:|
| cargo: how does it decide what to rebuild? | $0.272 | $0.171 | −37% | 14 → 6 | 37 → 31 s |
| Django: how does `migrate` choose and order migrations? | $0.159 | $0.176 | +11% | 9 → 6 | 27 → 34 s |
| hono: how does it find and run handlers? | $0.105 | $0.133 | +27% | 3 → 5 | 20 → 24 s |
| Django: who is affected by a new parameter? | $0.060 | $0.062 | +3% | 3 → 4 | 17 → 21 s |
| hono: reject an empty redirect, with a test | $0.054 | $0.058 | +7% | 6 → 4 | 14 → 13 s |

**It clearly helped on one task of five.** That was the biggest exploration, in a file of over 2,000 lines, where the
agent read less source to give the same kind of answer. On the others, `grep` and reading a few ranges of lines
cost the same or less. The agent used bloodmap in every attempt that had it, but sometimes printed more than it needed.

Three attempts at five tasks with one model is a small test. Expect other results with other models, and
measure your own. [`bench/agents.py`](bench/agents.py) has the exact questions and method, and
[`bench/agents.json`](bench/agents.json) the results. The agent was Claude Code 2.1.354 with Sonnet 5.6, on 2026-12-24. The
tasks were chosen before any result was seen. An earlier set of attempts was thrown out because the agent had not been
shown the bloodmap instructions. Costs are at API prices.

## macOS

An earlier version of the script on a Mac, on the same six repositories. It took the mean of 3 runs for touched and
edited files, the median of 3 for a cold index and of 5 for queries:

- **Hardware:** MacBook Air, Apple M2 (4 fast and 4 efficient cores), 16 GB of RAM, on mains power
- **System:** macOS 27.0.1, APFS
- **Compiler:** Blood 0.0.20 (#9858feae)
- **Binary:** bloodmap 0.1.0, the `darwin-arm64` release build: **4,570,581 bytes**

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,367 | 6,244 | 67,808 | 80 ms | 10 ms | 15 ms | 22 MB | 6.2 MB |
| shadcn-ui/ui | 6,434 | 939,333 | 18,537 | 360,365 | 160 ms | 12 ms | 21 ms | 43 MB | 29.0 MB |
| django/django | 6,983 | 1,102,535 | 42,455 | 323,506 | 210 ms | 17 ms | 23 ms | 43 MB | 33.2 MB |
| home-assistant/core | 31,887 | 7,537,645 | 219,680 | 2,971,318 | 1.05 s | 50 ms | 59 ms | 214 MB | 296.9 MB |
| rust-lang/cargo | 2,798 | 431,499 | 14,647 | 202,139 | 100 ms | 9.2 ms | 16 ms | 30 MB | 17.6 MB |
| anomalyco/blood | 7,167 | 4,196,668 | 175,886 | 4,266,168 | 870 ms | 14 ms | 24 ms | 262 MB | 309.8 MB |

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | `defineConfig` | 9.5 ms | 10 ms | 9.4 ms | 9.5 ms | 0.2 ms | 0.9 ms | 0.3 ms | 0.5 ms |
| shadcn-ui/ui | `IconPlaceholder` | 11 ms | 11 ms | 11 ms | 11 ms | 0.2 ms | 0.8 ms | 0.2 ms | 0.5 ms |
| django/django | `SimpleTestCase` | 17 ms | 18 ms | 17 ms | 17 ms | 0.6 ms | 1.6 ms | 0.2 ms | 0.6 ms |
| home-assistant/core | `HomeAssistant` | 50 ms | 52 ms | 48 ms | 49 ms | 1.6 ms | 4.2 ms | 0.3 ms | 0.5 ms |
| rust-lang/cargo | `assert_ui` | 9.2 ms | 9.7 ms | 8.7 ms | 9.1 ms | 0.5 ms | 1.1 ms | 0.2 ms | 0.5 ms |
| anomalyco/blood | `Option` | 15 ms | 16 ms | 14 ms | 14 ms | 1.4 ms | 3.0 ms | 0.2 ms | 0.6 ms |

| Target | |
|---|---|
| Binary under 5 MB | **Met** |
| Re-index 3 files in home-assistant within 15 ms | **Missed**: 50 ms touched, 59 ms edited |
| Answer a query within 5 ms | **Met** by all four queries on all six |

The last target is judged on the answer alone, as above. Whole commands take 8.7 to 52 ms.

The CPU was over 90% idle just before and after the run. vite and blood are at later commits than in the
tables above, and the two machines differ in much more than their system, so this does not compare macOS
with Linux. The four very large repositories, a cold disk cache and Intel Macs were not measured. Results are in
[`bench/results-macos/`](bench/results-macos).

## How far to trust these

The Linux machine is shared and noisy. The same command can take twice as long from one minute to the next, so
read small differences between rows as noise. A cold disk cache was not
measured, and neither was the speed of the `linux-arm64` and `darwin-x64` binaries.

[Accuracy, and other checks](bench/README.md), are on a page of their own.

## Repeating this

```sh
git clone https://github.com/codeatspeed/bloodmap && cd bloodmap
scripts/build-release.sh linux-x64                    # its header lists what it needs
bench/run.sh npm/linux-x64/bin/bloodmap               # clones the six into bench-repos/, then runs

# the large ones: any clone can be given
git clone --depth 1 https://github.com/torvalds/linux /tmp/linux
bench/run.sh npm/linux-x64/bin/bloodmap /tmp/linux

# on a Mac, with Apple silicon
MACOS_SDK=$(xcrun --show-sdk-path) scripts/build-release.sh darwin-arm64
bench/run.sh npm/darwin-arm64/bin/bloodmap            # writes to bench/results-macos/
```

Clones follow each project's latest commit. The commits measured here are in
[`bench/results/`](bench/results), one file for each repository. The script briefly edits source files in
the repositories it is given, so use clones you do not work in.
