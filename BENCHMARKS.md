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
| Binary | bloodmap 0.2.0 for `linux-x64`, static and stripped: **5,141,984 bytes** |

## Six repositories

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,372 | 7,390 | 67,835 | 240 ms | 74 ms | 70 ms | 18 MB | 6.2 MB |
| shadcn-ui/ui | 6,434 | 939,333 | 19,307 | 360,414 | 820 ms | 148 ms | 91 ms | 33 MB | 29.2 MB |
| django/django | 6,983 | 1,102,535 | 42,569 | 323,485 | 560 ms | 76 ms | 54 ms | 34 MB | 33.2 MB |
| home-assistant/core | 31,887 | 7,537,645 | 219,680 | 2,971,318 | 3.82 s | 126 ms | 175 ms | 164 MB | 296.9 MB |
| rust-lang/cargo | 2,798 | 431,499 | 14,650 | 202,139 | 330 ms | 66 ms | 58 ms | 23 MB | 17.6 MB |
| anomalyco/blood | 7,158 | 4,181,503 | 175,526 | 4,250,270 | 4.29 s | 45 ms | 50 ms | 196 MB | 308.7 MB |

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
| vitejs/vite | `defineConfig` | 53 ms | 54 ms | 55 ms | 48 ms | 0.9 ms | 2.9 ms | 0.9 ms | 2.4 ms |
| shadcn-ui/ui | `IconPlaceholder` | 53 ms | 53 ms | 64 ms | 59 ms | 0.8 ms | 3.9 ms | 0.6 ms | 2.3 ms |
| django/django | `SimpleTestCase` | 40 ms | 75 ms | 82 ms | 56 ms | 3.4 ms | 6.0 ms | 3.1 ms | 2.8 ms |
| home-assistant/core | `HomeAssistant` | 111 ms | 97 ms | 104 ms | 162 ms | 8.9 ms | 21 ms | 4.1 ms | 2.3 ms |
| rust-lang/cargo | `assert_ui` | 32 ms | 61 ms | 44 ms | 38 ms | 2.3 ms | 2.7 ms | 0.7 ms | 2.2 ms |
| anomalyco/blood | `Option` | 74 ms | 48 ms | 61 ms | 53 ms | 7.9 ms | 16 ms | 0.6 ms | 3.0 ms |

## Four very large ones

The same script, on the Kubernetes, VS Code, LLVM and Linux sources. The kernel and its index did not quite fit
in memory: about 300 MB of each cold run came from disk, so 23 seconds is on the slow side.

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | 26,459 | 5,998,363 | 175,168 | 3,218,260 | 3.35 s | 95 ms | 124 ms | 161 MB | 299.7 MB |
| microsoft/vscode | 20,484 | 7,409,521 | 254,032 | 4,413,707 | 7.93 s | 72 ms | 99 ms | 218 MB | 371.9 MB |
| llvm/llvm-project | 194,664 | 52,342,958 | 885,732 | 14,488,899 | 16.52 s | 522 ms | 380 ms | 705 MB | 1300.8 MB |
| torvalds/linux | 98,046 | 45,214,850 | 963,411 | 18,972,482 | 23.05 s | 195 ms | 240 ms | 944 MB | 1843.4 MB |

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | `Duration` | 90 ms | 121 ms | 90 ms | 89 ms | 8.9 ms | 4.6 ms | 0.7 ms | 3.0 ms |
| microsoft/vscode | `types` | 109 ms | 58 ms | 58 ms | 71 ms | 8.4 ms | 10 ms | 0.6 ms | 2.4 ms |
| llvm/llvm-project | `uint8_t` | 320 ms | 354 ms | 224 ms | 365 ms | 9.8 ms | 7.9 ms | 0.6 ms | 4.0 ms |
| torvalds/linux | `MODULE_DESCRIPTION` | 164 ms | 122 ms | 146 ms | 148 ms | 18 ms | 10 ms | 0.6 ms | 3.1 ms |

## Against the targets

The 5 ms query target is judged on the answer alone. Whole commands take 32 to 162 ms on the six, so none
of them would meet it.

| Target | |
|---|---|
| Binary under 5 MB | **Missed** by 3% on `linux-x64` (5.14 MB). **Met** on the other three, 4.4 to 4.8 MB |
| Re-index 3 files in home-assistant within 15 ms | **Missed**: 126 ms touched, 175 ms edited |
| Answer a query within 5 ms, home-assistant | `read` and `map` **met**; `sym` (8.9 ms) and `refs` (21 ms) **missed** |
| Answer a query within 5 ms, the other five | `read` and `map` **met** on all; `sym` missed on `anomalyco/blood`, `refs` on that and on `django/django` |

**Why re-indexing misses.** There is no daemon watching the files, so each command asks the system about
every one of them. The table shows it: on home-assistant, `read` takes 104 ms in all and 4.1 ms of that is
the answer. Most of the rest is that check, over 31,887 files.

**Why `refs` misses.** `HomeAssistant` is used all over that repository. `refs` prints the first 100 lines
that use a name, then counts every other one.

## Reading one symbol

How many tokens does it take to read one symbol, against opening the whole file it is in? These are the 200
symbols that `map` ranks highest in each repository, not ones picked by hand:

| Repository | Symbols | The whole file, median | `bloodmap read`, median | Smaller than the file | Median saving |
|---|--:|--:|--:|--:|--:|
| honojs/hono | 200 | 1,420 | 68 | 192 of 200 | 93% |
| django/django | 200 | 3,314 | 98 | 192 of 200 | 96% |
| rust-lang/cargo | 200 | 13,853 | 74 | 199 of 200 | 99% |

Counted by [`bench/tokens.py`](bench/tokens.py) with OpenAI's o200k_base tokenizer. Claude's counts differ a
little. An agent seldom opens a whole large file, though, so this is not what a session saves.

## With a real agent

We asked Claude Code and Codex six questions about three repositories, with bloodmap, with three other code-search
tools, and with none. bloodmap had never been tuned on these questions or repositories. We wrote the questions, and the places a good
answer names, before the first attempt. Costs, calls and times are the sum of six medians of three attempts.

**Claude Code**

| | Cost | Tool calls | Time | Key places named |
|---|--:|--:|--:|--:|
| **bloodmap** | $0.59 | 22 | 207 s | 90% |
| No tool | $0.86 | 43 | 240 s | 93% |
| Serena | $1.02 | 53 | 323 s | 92% |
| CodeGraph | $1.20 | 41 | 197 s | 91% |
| codebase-memory-mcp | $1.22 | 47 | 234 s | 94% |

**Codex**

| | Cost | Tool calls | Time | Key places named |
|---|--:|--:|--:|--:|
| **bloodmap** | $0.89 | 38 | 321 s | 85% |
| No tool | $0.84 | 33 | 250 s | 85% |
| Serena | $0.96 | 39 | 328 s | 82% |
| CodeGraph | $1.00 | 27 | 351 s | 86% |
| codebase-memory-mcp | $1.18 | 69 | 431 s | 86% |

- **With Claude, bloodmap costs 31% less than no tool,** and 42 to 51% less than the other three, with half the tool calls.
- **With Codex, no tool is cheapest.** bloodmap costs 7% more than that, and 7 to 24% less than the other three. Codex
  searches and reads several things in each command by itself, which leaves less to save.
- **bloodmap did not give fuller answers.** With Claude it named the fewest key places, by 1 to 4 points. Every attempt at the question about
  undo, with both agents, missed the same one of five places.
- **This is a small test.** With three attempts at six questions, read a difference of a few points or cents as a tie.

Each question: the median cost, and the share of its key places that the answers named.

| Question | Agent | bloodmap | No tool | Serena | CodeGraph | codebase-memory |
|---|---|--:|--:|--:|--:|--:|
| freehand: how is a long conversation shortened? | Claude | $0.084, 100% | $0.108, 95% | $0.147, 95% | $0.157, 95% | $0.194, 100% |
|  | Codex | $0.139, 86% | $0.116, 86% | $0.139, 86% | $0.157, 86% | $0.173, 86% |
| freehand: how does undo restore files? | Claude | $0.071, 80% | $0.168, 100% | $0.160, 100% | $0.164, 93% | $0.192, 100% |
|  | Codex | $0.114, 80% | $0.139, 100% | $0.154, 87% | $0.171, 93% | $0.200, 100% |
| loopforge: how does a schedule start a run? | Claude | $0.190, 67% | $0.180, 71% | $0.222, 71% | $0.298, 58% | $0.267, 67% |
|  | Codex | $0.215, 67% | $0.171, 62% | $0.174, 62% | $0.201, 67% | $0.236, 71% |
| loopforge: who is affected by a new parameter? | Claude | $0.065, 100% | $0.066, 100% | $0.114, 100% | $0.139, 100% | $0.150, 100% |
|  | Codex | $0.085, 100% | $0.085, 100% | $0.107, 100% | $0.117, 100% | $0.137, 100% |
| deepseek-harness: how does an MCP call reach its server? | Claude | $0.109, 100% | $0.191, 94% | $0.193, 89% | $0.217, 100% | $0.221, 94% |
|  | Codex | $0.170, 78% | $0.158, 67% | $0.188, 67% | $0.165, 72% | $0.201, 67% |
| deepseek-harness: what happens when a task is delegated? | Claude | $0.075, 96% | $0.148, 100% | $0.184, 100% | $0.222, 100% | $0.194, 100% |
|  | Codex | $0.172, 100% | $0.171, 96% | $0.201, 92% | $0.193, 100% | $0.238, 92% |

| First index | bloodmap | codebase-memory-mcp | Serena | CodeGraph |
|---|--:|--:|--:|--:|
| freehand (Python) | 0.4 s | 9.1 s | 22 s | 19 s |
| loopforge (Go) | 2.2 s | 78 s | 232 s | 567 s |
| deepseek-harness (TypeScript) | 7.7 s | 155 s | 125 s | 401 s |

### How it was done

- **Each tool had its full default setup:** what its installer turns on, or its documentation recommends, including hooks, skills
  and instructions. Our first attempts left some of those out for the other three. We threw those attempts away and ran them again.
- **A place counts** when the answer has its name, and its line within two. Names and lines are matched by a script, so
  this says nothing about how well an answer explains. After seeing the answers we changed one rule for every tool: a name that the question itself gives need not
  be repeated.
- **Agents:** Claude Code 2.1.354 with Sonnet 5.6, and Codex 0.179.0 with gpt-6.3-astra at low effort, on 2026-12-24. Other models and
  settings may well turn out differently.
- **Costs** are at API prices. Claude Code reports its own. Codex reports tokens, which we priced at $8, $0.40 and $40 for a
  million input, cached and output tokens. Those prices are from third-party lists, not from OpenAI's own page.
- **Tools:** bloodmap built from the source of 0.2.0, CodeGraph 1.6.7, codebase-memory-mcp 0.13.0 and Serena 2.1.0. Indexes were built beforehand and
  are not part of the cost or time. Several attempts ran at once, so times are rough.
- **We make one of these tools.** The [script](bench/agents.py), the [questions](bench/agent_tasks.py) with their key places, and [every
  attempt's figures](bench/agents.json) are here to check. The script also has seven questions we used while improving bloodmap. They are not counted here.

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
read small differences between rows as noise. It was slower during these runs than when 0.1.0 was
measured. With the two versions taking turns on six of the repositories, neither was clearly faster, except that a first index of `microsoft/vscode`
took a third longer with 0.2.0 in one comparison and the same in another. Its 7.93 s above is from a slow moment: those comparisons had 4.9 to 5.1 s. A cold disk cache was not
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
