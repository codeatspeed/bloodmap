# Benchmarks

Every figure on this page was printed by [`bench/run.sh`](bench/run.sh) on 2026-12-24. All but those under
[macOS](#macos) come from this machine:

- **Hardware:** a shared VPS with 6 virtual CPUs (`lscpu`: AMD EPYC Processor (with IBPB)) and 12 GB of RAM
- **System:** Ubuntu 24.04.5 LTS, Linux 6.8.0-155, x86_64
- **Compiler:** Blood 0.0.20 (#46d1449e)
- **Binary:** bloodmap 0.1.0, the static `linux-x64` release build, stripped: **4,928,288 bytes**

## Six repositories

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | 2,971 | 178,372 | 6,244 | 67,866 | 160 ms | 28 ms | 90 ms | 17 MB | 6.2 MB |
| shadcn-ui/ui | 6,434 | 939,333 | 18,537 | 360,365 | 370 ms | 36 ms | 64 ms | 32 MB | 29.0 MB |
| django/django | 6,983 | 1,102,535 | 42,455 | 323,506 | 970 ms | 52 ms | 120 ms | 34 MB | 33.2 MB |
| home-assistant/core | 31,887 | 7,537,645 | 219,680 | 2,971,318 | 3.87 s | 205 ms | 115 ms | 165 MB | 296.9 MB |
| rust-lang/cargo | 2,798 | 431,499 | 14,647 | 202,139 | 380 ms | 84 ms | 49 ms | 23 MB | 17.6 MB |
| anomalyco/blood | 7,158 | 4,181,509 | 175,189 | 4,251,569 | 3.16 s | 40 ms | 76 ms | 195 MB | 308.7 MB |

- **Cold index:** `bloodmap map --budget 2000` with no `.bloodmap/`. Median of 3 runs, as is peak memory (RSS).
- **Touch 3 files:** the same command after `touch` on three source files. Their contents are the same,
  so nothing is parsed again. Mean of 3 runs, with different files each time.
- **Edit 3 files:** the same, after adding a line to three source files. These are parsed again and the
  database updated.

Times are for the whole process, from start to exit, with the files already in the page cache.

### Queries

The median of 5 runs. The first four columns time the whole command. Every command checks each file for
changes before it answers; "answer" is what is left after that check, as `--time` reports it. The symbol
is one that the repository defines once, exports, and depends on more than any other like it.

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| vitejs/vite | `defineConfig` | 28 ms | 41 ms | 30 ms | 33 ms | 0.7 ms | 3.2 ms | 0.9 ms | 2.2 ms |
| shadcn-ui/ui | `IconPlaceholder` | 36 ms | 27 ms | 37 ms | 30 ms | 0.8 ms | 3.1 ms | 0.6 ms | 2.7 ms |
| django/django | `SimpleTestCase` | 49 ms | 47 ms | 29 ms | 35 ms | 3.7 ms | 4.9 ms | 0.8 ms | 3.2 ms |
| home-assistant/core | `HomeAssistant` | 108 ms | 99 ms | 73 ms | 75 ms | 8.5 ms | 22 ms | 0.9 ms | 2.1 ms |
| rust-lang/cargo | `assert_ui` | 30 ms | 27 ms | 37 ms | 27 ms | 2.7 ms | 2.1 ms | 0.6 ms | 2.1 ms |
| anomalyco/blood | `Option` | 76 ms | 127 ms | 55 ms | 60 ms | 7.6 ms | 18 ms | 0.7 ms | 3.0 ms |

## Four very large ones

The same script, on the Kubernetes, VS Code, LLVM and Linux sources.

| Repository | Files | Lines | Symbols | Edges | Cold index | Touch 3 files | Edit 3 files | Peak RSS | DB size |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | 26,459 | 5,998,317 | 175,167 | 3,218,201 | 3.29 s | 95 ms | 95 ms | 160 MB | 299.7 MB |
| microsoft/vscode | 20,483 | 7,409,290 | 221,345 | 4,401,306 | 4.46 s | 60 ms | 73 ms | 213 MB | 364.1 MB |
| llvm/llvm-project | 194,651 | 52,338,774 | 885,594 | 14,490,217 | 20.49 s | 452 ms | 364 ms | 715 MB | 1300.9 MB |
| torvalds/linux | 97,978 | 45,172,379 | 963,063 | 18,944,195 | 24.93 s | 173 ms | 191 ms | 946 MB | 1841.0 MB |

| Repository | Symbol | `sym` | `refs` | `read` | `map` | `sym` answer | `refs` answer | `read` answer | `map` answer |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|
| kubernetes/kubernetes | `Duration` | 67 ms | 57 ms | 76 ms | 72 ms | 6.6 ms | 4.0 ms | 0.6 ms | 2.3 ms |
| microsoft/vscode | `types` | 58 ms | 71 ms | 54 ms | 52 ms | 6.4 ms | 9.4 ms | 0.6 ms | 3.2 ms |
| llvm/llvm-project | `uint8_t` | 206 ms | 258 ms | 193 ms | 339 ms | 9.1 ms | 7.8 ms | 0.5 ms | 3.9 ms |
| torvalds/linux | `MODULE_DESCRIPTION` | 159 ms | 144 ms | 164 ms | 141 ms | 18 ms | 12 ms | 0.7 ms | 3.9 ms |

## Against the targets

The 5 ms query target is judged on the answer alone. Whole commands take 27 to 127 ms on the six, so none
of them would meet it.

| Target | |
|---|---|
| Binary under 5 MB | **Met** |
| Re-index 3 files in home-assistant within 15 ms | **Missed**: 205 ms touched, 115 ms edited |
| Answer a query within 5 ms, home-assistant | `read` and `map` **met**; `sym` (8.5 ms) and `refs` (22 ms) **missed** |
| Answer a query within 5 ms, the other five | `read` and `map` **met** on all; `sym` and `refs` missed on one, `anomalyco/blood` |

**Why re-indexing misses.** There is no daemon watching the files, so each command asks the system about
every one of them. The table shows it: on home-assistant, `read` takes 73 ms in all and 0.9 ms of that is
the answer. Most of the rest is that check, over 31,887 files.

**Why `refs` misses.** `HomeAssistant` is used all over that repository. `refs` prints the first 100 lines
that use a name, then counts every other one.

## macOS

The same script on a Mac, on the same six repositories:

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
read small differences between rows as noise. It shows in the table: touching three home-assistant files
came out slower than editing three, which does more work. A cold disk cache was not measured. The `linux-arm64` binary has only run under emulation.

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
