# Platform support

Audited 2026-12-23 with Blood 0.0.20 on x86-64 Linux (6-core EPYC, glibc host, clang/lld 20).
"Ran" means the binary was executed here; nothing in this table has been run on a real Mac.

| npm package | Blood target | Status | Evidence |
|---|---|---|---|
| `@bloodmap/linux-x64` | `x86_64-unknown-linux-musl` | **Go** | static binary, ran |
| `@bloodmap/linux-arm64` | `aarch64-unknown-linux-musl` | **Go** | static binary, ran under qemu-user |
| `@bloodmap/darwin-arm64` | `aarch64-apple-darwin` | **Go, untested** | links to a valid arm64 Mach-O; not run |
| `@bloodmap/darwin-x64` | `x86_64-apple-darwin` | **Go with a workaround, untested** | `blood build` fails ([REPRO.md](REPRO.md)); the workaround links a valid Mach-O; not run |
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
- macOS from Linux needs `BLOOD_CC` wrapping clang with `-isysroot <sdk> -fuse-ld=lld`. Blood
  targets macOS 15.0 or later. Intel Macs are a cross-compile target only: there is no Blood
  toolchain that runs on them.
- macOS arm64 refuses to run unsigned code. lld ad-hoc signs arm64 output, but this has not been
  checked on a Mac.
- `clang` must be on `PATH`; Blood shells out to it.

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
