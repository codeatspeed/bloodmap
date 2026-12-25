#!/bin/sh
# Builds release binaries into npm/<package>/bin/.
#
#   scripts/build-release.sh [linux-x64] [linux-arm64] [darwin-arm64] [darwin-x64]
#
# With no arguments it builds all four. `blood` and clang/lld 18 or later must be on PATH. On a Mac
# the darwin targets need only the Xcode command line tools, and use Apple's linker. Also set:
#   MUSL_X64     a musl sysroot for x86-64          (linux-x64)
#   MUSL_ARM64   a musl sysroot for arm64           (linux-arm64)
#   GCC_ARM64    the directory of aarch64 libgcc.a  (linux-arm64)
#   MACOS_SDK    a macOS SDK                        (darwin-*)
# Optimised for size with full LTO: about five minutes a target, and as fast as -O3 here.
set -eu
cd "$(dirname "$0")/.."
root=$PWD
export BLOOD_CC="$root/scripts/link-cc.sh" BLOOD_CPU=generic
flags="--release --opt z"

# macOS has no lld, and Apple's linker also signs what it links.
if [ "$(uname -s)" = Darwin ]; then darwin_ld=; else darwin_ld=-fuse-ld=lld; fi

# Compiles musl-fast.c, or its test, for a target: musl_cc <arch> <sysroot> <source> <output> [flags]
musl_cc() {
  arch=$1 sysroot=$2 source=$3 output=$4
  shift 4
  clang --target="$arch-unknown-linux-musl" --sysroot="$sysroot" -isystem "$sysroot/usr/include/$arch-linux-musl" \
    -O2 -fno-builtin -Wall -c "$root/scripts/$source" -o "$output" "$@"
}

for t in ${*:-linux-x64 linux-arm64 darwin-arm64 darwin-x64}; do
  # A source tree of its own, so targets can build at the same time.
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cp -r src package.blood package.lock "$work"
  out="$root/npm/$t/bin/bloodmap"
  mkdir -p "$(dirname "$out")"
  cd "$work"
  case $t in
    linux-x64)
      # x86 code is larger: without BLOODMAP_SMALL and folding it is 5.25 MB.
      musl_cc x86_64 "$MUSL_X64" musl-fast.c "$work/fast.o"
      musl_cc x86_64 "$MUSL_X64" musl-fast.test.c "$work/test.o"
      lib="$MUSL_X64/usr/lib/x86_64-linux-musl"
      clang --target=x86_64-unknown-linux-musl --sysroot="$MUSL_X64" --gcc-toolchain=/usr -B"$lib/" -L"$lib" -fuse-ld=lld -static \
        "$work/fast.o" "$work/test.o" -o "$work/test"
      "$work/test"
      BLOODMAP_SMALL=1 BLOODMAP_LINK_FLAGS="$work/fast.o -Wl,--icf=all" BLOOD_MUSL_SYSROOT=$MUSL_X64 \
        blood build $flags --lto full --target x86_64-unknown-linux-musl -o "$out" ;;
    linux-arm64)
      musl_cc aarch64 "$MUSL_ARM64" musl-fast.c "$work/fast.o"
      BLOODMAP_LINK_FLAGS="$work/fast.o -B$GCC_ARM64 -L$GCC_ARM64" BLOOD_MUSL_SYSROOT=$MUSL_ARM64 \
        blood build $flags --lto full --target aarch64-unknown-linux-musl -o "$out" ;;
    darwin-arm64)
      BLOODMAP_LD=$darwin_ld BLOODMAP_LINK_FLAGS="-isysroot $MACOS_SDK" \
        blood build $flags --lto full --target aarch64-apple-darwin -o "$out" ;;
    darwin-x64)
      # `blood build` cannot link this target; see REPRO.md.
      blood build --release --target x86_64-apple-darwin --emit ir -o ir
      # `--emit ir` does not take `--opt z`, so ask for small code in the IR itself. And on Intel Macs, plain
      # `fstat` and its kin are kept for old programs and fill in another struct: name the current ones.
      find ir -name '*.ll' -exec sed -E -i.orig \
        -e 's/@(stat|lstat|fstat|fstatat)\(/@"\\01_\1$INODE64"(/g' \
        -e '/^define/s/ align 64/ align 16/' \
        -e '/^attributes/{/cold/!s/nounwind/nounwind minsize optsize/;}' {} +
      find ir -name '*.ll' -print | xargs -P "$(getconf _NPROCESSORS_ONLN)" -I{} \
        clang --target=x86_64-apple-macosx15 -Wno-override-module -flto=full -Oz -march=x86-64-v2 -c -x ir {} -o {}.o
      find ir -name '*.o' >objects
      clang --target=x86_64-apple-macosx15 -isysroot "$MACOS_SDK" $darwin_ld -flto=full -Oz -Wl,-dead_strip -Wl,-x @objects -o "$out" ;;
    *) echo "unknown target: $t" >&2; exit 2 ;;
  esac
  cd "$root"
  rm -rf "$work"
  chmod +x "$out"
  echo "$t: $(wc -c <"$out") bytes"
done
