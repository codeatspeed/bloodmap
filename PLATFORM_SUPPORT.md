# Platform support

Audited with Blood 0.0.20: on 2026-12-23 on x86-64 Linux (6-core EPYC, glibc host, clang/lld 20), and on
2026-12-24 on a Mac (MacBook Air, Apple M2, 16 GB, macOS 27.0.1, Apple clang 21). "Ran" means the binary
was executed on one of them.

| npm package | Blood target | Status | Evidence |
|---|---|---|---|
| `@bloodmap/linux-x64` | `x86_64-unknown-linux-musl` | **Go** | static binary, ran |
| `@bloodmap/linux-arm64` | `aarch64-unknown-linux-musl` | **Go** | static binary, ran under qemu-user |
| `@bloodmap/darwin-arm64` | `aarch64-apple-darwin` | **Go** | built on the Mac, signed ad hoc, 4,570,581 bytes, ran |
| `@bloodmap/darwin-x64` | `x86_64-apple-darwin` | **Builds with a workaround, never run** | `blood build` fails ([REPRO.md](REPRO.md)); the workaround links a valid Mach-O of 4,127,424 bytes |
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
  runs. lld does the same, but a binary linked by lld has not been tried on a Mac. The x64 binary is
  not signed.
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
- Not tried: Intel, Rosetta, macOS versions other than 27.0.1, case-sensitive APFS, and external or
  network disks.

## Windows: No-Go for npm

1. Blood calls its `x86_64-pc-windows-msvc` target experimental.
2. `bsqlite` on Windows refuses a shared WAL and takes exclusive locks, so two agents querying one
   repository would block or fail. The index depends on WAL.
3. It can't be built here: linking needs the Windows SDK libraries, and the `-gnu` triple fails
   with "cannot resolve native inputs".

The npm shim therefore reports Windows as unsupported and suggests WSL, where the Linux build works.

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
