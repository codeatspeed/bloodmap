# Platform support

| Platform | Status | Notes |
|---|---|---|
| Linux, x64 and arm64 | **Supported** | One static binary for each, for any distribution |
| macOS 15 or later, Apple silicon | **Supported** | |
| macOS 15 or later, Intel | **Supported** | Tested only on GitHub's Intel Macs |
| macOS 14 or older | **Not supported** | |
| Windows, through WSL 2 | **Supported** | Install and run it inside WSL 2, and keep the repository on its Linux disk, not under `/mnt/c` |
| Windows without WSL, or WSL 1 | **Not supported** | There is no native Windows version yet |

The rest of this page is the evidence.

## Release targets

Audited with Blood 0.0.20: on 2026-12-23 on x86-64 Linux (6-core EPYC, glibc host, clang/lld 20), and on
2026-12-24 on a Mac (MacBook Air, Apple M2, 16 GB, macOS 27.0.1, Apple clang 21). "Ran" means the binary
was executed on one of them.

On 2026-12-25 the source moved to Blood 0.0.22, and [the Mac checks were repeated](#blood-0022). The released
0.2.0 binaries were built with 0.0.20, and the sizes in this table are from that audit.

| npm package | Blood target | Status | Evidence |
|---|---|---|---|
| `@bloodmap/linux-x64` | `x86_64-unknown-linux-musl` | **Go** | static binary, ran |
| `@bloodmap/linux-arm64` | `aarch64-unknown-linux-musl` | **Go** | static binary, ran under qemu-user and on a GitHub `ubuntu-24.04-arm` machine |
| `@bloodmap/darwin-arm64` | `aarch64-apple-darwin` | **Go** | built on the Mac, signed ad hoc, 4,570,581 bytes, ran |
| `@bloodmap/darwin-x64` | `x86_64-apple-darwin` | **Go, with a workaround** | `blood build` fails ([REPRO.md](REPRO.md)); the workaround links a binary of 4,217,672 bytes, which ran on a GitHub `macos-15-intel` machine |
| `@bloodmap/win32-x64` | `x86_64-pc-windows-msvc` | **No-Go** | see below |

## Build flags

`scripts/build-release.sh` does all of this.

- Every target: `blood build --release --opt z --lto full --target <triple>`, with `BLOOD_CPU=generic`. The default
  x86-64 baseline is `x86-64-v3` (AVX2), which would crash with SIGILL on older CPUs.
- Linux uses musl so that one static binary covers glibc and Alpine. It needs
  `BLOOD_MUSL_SYSROOT=<sysroot>`; cross-building arm64 also needs aarch64 `libgcc`, passed through
  a `BLOOD_CC` wrapper around clang.
- The Linux builds link `scripts/musl-fast.c`, which replaces musl's `malloc` and, on x86-64, its
  memory copying. Without it, queries take about 1.5 times as long as with glibc.
- `linux-x64` also outlines repeated code, folds identical functions and aligns functions to 16
  bytes instead of 64, to stay under 5 MB. `darwin-x64` is compiled for size through its IR.
- macOS from Linux needs `BLOOD_CC` wrapping clang with `-isysroot <sdk> -fuse-ld=lld`. On a Mac the
  script uses Apple's linker, since Xcode has no lld:
  `MACOS_SDK=$(xcrun --show-sdk-path) scripts/build-release.sh darwin-arm64 darwin-x64`.
- Blood targets macOS 15.0 or later. Intel Macs are a cross-compile target only: there is no Blood
  toolchain that runs on them.
- macOS arm64 refuses to run unsigned code. Apple's linker signs its arm64 output ad hoc, and that
  runs. lld does the same, and the release binary, linked by lld on Linux, runs on a GitHub `macos-15` machine. The x64
  binary is not signed.
- `clang` must be on `PATH`; Blood shells out to it.

## What was checked on macOS

On the Mac above, on APFS in its default, case-insensitive form:

| | |
|---|---|
| `blood test` | all 21 tests pass |
| Commands | `map`, `sym`, `read`, `refs`, `diff-ctx`, `init --agent` and `index` on Django; `map`, `sym`, `refs`, `diff-ctx` and `index` on Cargo |
| `bench/consistency.py`, `bench/determinism.py` | all steps consistent; 6 builds gave identical answers |
| Finding files | 5,302 of 5,302 in a test tree with 5,000 files in one directory, names up to 188 bytes, a FIFO and symbolic links, which are skipped |
| File times | APFS gave 200 different times for 200 writes in a row. 300 edits that kept a file's size, each made straight after a sync, were all noticed |
| Several processes at once | thousands of queries from four processes in 12 seconds, while others edited files and forced rebuilds: no errors, and the index matched a fresh one |
| SQLite | `PRAGMA integrity_check` passes with Apple's `sqlite3`; another program can hold the database open during an update |
| npm | the packed packages install and run through the shim, and with `BLOODMAP_BINARY` |
| Quarantine | a binary marked as downloaded is blocked by Gatekeeper, because it is not notarized. Without the mark it runs. npm does not add the mark |

**Fixed:** git on macOS composes accented names that the disk may hold decomposed, and keeps a file's old
name when only its case changed. `diff-ctx` then found no symbols in such a file, and `read` and `--pkg`
did not accept the other spelling. The index now asks the system how the disk spells the name.

**Known gaps**

- A `.gitignore` rule with a composed accent does not match a name the disk holds decomposed, though git
  says it does. The file is indexed. Such names come mostly from old HFS+ disks and archives.
- `SKIPPED` directories such as `build` are matched exactly, so `Build/` is indexed.
- `read` takes the end of a path, but there the spelling has to be the disk's.
- `walk.DarwinBulkSys`, the macOS bulk directory call, is required by the types and never used. The `walk`
  library calls it only for listings that ask for file times, and bloodmap reads those itself.
- Not tried: Rosetta, macOS versions other than 27.0.1, case-sensitive APFS, and external or
  network disks.

## Blood 0.0.22

Checked on the same Mac on 2026-12-25, with no change to the source:

- `blood check` passes, and so do all 26 tests, `bench/smoke.sh`, `bench/consistency.py` and `bench/determinism.py`.
- Four processes made 322 queries in 12 seconds while files changed and rebuilds were forced: no errors, and the
  index matched a fresh one.
- On Django, `sym`, `refs` and `map` answer the same as a 0.0.20 build and take as long. A forced rebuild took 182 ms
  instead of 170 ms.
- On all six benchmark repositories, the 0.0.20 and 0.0.22 builds write the same rows, ids and ranks, and give the same
  792 answers. Either build can use and update an index the other made.
- Closing a database now also folds its `-wal` file into `index.db` and deletes it, when no other process has it open.
  0.0.20 left the file there. A query straight after an edit to one Django file takes 31 ms instead of 26 ms.
  With 46 syncs killed midway, by both builds in turn, the index still matched a fresh one.
- The same source gives a larger `darwin-arm64` binary: 5,118,405 bytes, where 0.0.20 gave 4,769,893. That is over
  the 5 MB target. `darwin-x64` is 4,689,936 bytes and still needs the workaround.
- [`build-check.yml`](.github/workflows/build-check.yml) builds the source on GitHub's machines. All four release
  binaries passed `bench/smoke.sh`, `bench/consistency.py` and `bench/determinism.py`, `darwin-x64` on an Intel Mac. The
  tests passed on x64 and arm64 Linux and on Apple silicon. There, with clang 18 on Linux, `linux-x64` was 5,636,536
  bytes and `linux-arm64` 5,189,008, so only `darwin-x64` is under 5 MB.

## Each release

[`release-check.yml`](.github/workflows/release-check.yml) installs a release with the script from the website on
x64 and arm64 Linux, an Apple silicon Mac and an Intel Mac. On each it runs [`bench/smoke.sh`](bench/smoke.sh): every
command on Django 5.2, and SQLite's integrity check on the index. Versions 0.1.0 and 0.2.0 passed on all four.

The first Intel build did not: it failed on its first index. On x86-64 macOS, the plain names `fstat`, `lstat` and `fstatat`
belong to an old interface with a different struct. `scripts/build-release.sh` now names the current ones.

## WSL

Checked on 2026-12-25 on GitHub's `windows-2025` machine (x64), with Ubuntu 24.04 and the released 0.2.0, installed by
`install.sh`:

| | Repository on the Linux disk | Repository under `/mnt/c` |
|---|---|---|
| WSL 2 | `bench/smoke.sh` passes. 661 queries from four processes while files changed: no errors | `bench/smoke.sh` passes, but the first index of Django took 9.6 s instead of 0.2 s, and several processes at once fail with "cannot lock the index" |
| WSL 1 | fails: "index error: i/o error" | fails the same way |

`release-check.yml` repeats the one that works for each release. WSL on arm64 Windows has not been tried.

## Native Windows: No-Go for npm

Since 0.0.21 there is a Blood compiler for Windows x64, still marked experimental. With 0.0.22, bloodmap
builds on GitHub's `windows-2025` machine, but does not work: `bloodmap map` hangs on its first index. 19 of the 26 tests
pass, and the 7 that open an index time out. The hang fits the first of these reasons; the other two are from reading the source:

1. A sync takes the index lock shared, then asks for it exclusively on the same descriptor. On Windows, Blood adds a
   second lock instead of upgrading the first, so the first index would hang
   ([blood#4297](https://github.com/anomalyco/blood/issues/4297)).
2. `bsqlite` on Windows has no shared WAL: whoever opens the database to write locks it until they close it, and
   bloodmap opens it that way even to answer a query. Two agents querying one repository would block or fail
   ([blood#1423](https://github.com/anomalyco/blood/issues/1423)).
3. bloodmap looks for the repository's root by splitting the current directory at `/`, and takes only paths that start
   with `/` as absolute. Neither works with `C:\repo\src`.

The first two may be fixed in Blood or worked around here, and the third is ours. After that it needs to pass
the Windows job of `build-check.yml`, which may fail for now, and a `win32-x64` npm package and an installer, since `install.sh` is for POSIX shells.

The npm shim therefore has no Windows binary, and tells people to use WSL 2.

## Package audit

| Package | Finding | Used for |
|---|---|---|
| `bsqlite` | Reads, writes and WAL work; stock SQLite 3.53 `integrity_check` passes on its files. Inserting 100k symbols and 300k edges with indexes took 2.6 s. | queries and incremental updates |
| `walk` | Parallel raw directory listing, full gitignore semantics | walker |
| `fuzzy` | fzf-style scorer | `sym` |
| `syntax` | A highlighter: no symbols, no line ranges, no Go | not used; bloodmap has its own scanner |
| `cli` | Derive-based argument parser | not used; six small commands don't justify the size |
| `std.sys.Fs`, `std.tasks`, `std.sync` | Files, `run_workers`, `Atomic`, `Mutex`, `Channel` | throughout |

The insert rate rules out a sub-500 ms cold index through SQL, so a cold index writes the SQLite
file format directly (`src/bulk.blood`) and everything afterwards goes through `bsqlite`.
