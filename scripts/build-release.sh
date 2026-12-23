#!/bin/sh
# Builds release binaries into npm/<package>/bin/.
#
#   scripts/build-release.sh [linux-x64] [linux-arm64] [darwin-arm64] [darwin-x64]
#
# With no arguments it builds all four. `blood` and clang/lld 18 or later must be on PATH, and:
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
      BLOODMAP_SMALL=1 BLOODMAP_LINK_FLAGS="-Wl,--icf=all" BLOOD_MUSL_SYSROOT=$MUSL_X64 \
        blood build $flags --lto full --target x86_64-unknown-linux-musl -o "$out" ;;
    linux-arm64)
      BLOODMAP_LINK_FLAGS="-B$GCC_ARM64 -L$GCC_ARM64" BLOOD_MUSL_SYSROOT=$MUSL_ARM64 \
        blood build $flags --lto full --target aarch64-unknown-linux-musl -o "$out" ;;
    darwin-arm64)
      BLOODMAP_LINK_FLAGS="-isysroot $MACOS_SDK" blood build $flags --lto full --target aarch64-apple-darwin -o "$out" ;;
    darwin-x64)
      # `blood build` cannot link this target; see REPRO.md.
      blood build --release --target x86_64-apple-darwin --emit ir -o ir
      # `--emit ir` ignores `--opt z`, so ask for small code in the IR itself.
      find ir -name '*.ll' -exec sed -i.orig \
        -e '/^define/s/ align 64/ align 16/' \
        -e '/^attributes/{/cold/!s/nounwind/nounwind minsize optsize/;}' {} +
      find ir -name '*.ll' -print | xargs -P "$(getconf _NPROCESSORS_ONLN)" -I{} \
        clang --target=x86_64-apple-macosx15 -Wno-override-module -flto=full -Oz -march=x86-64-v2 -c -x ir {} -o {}.o
      find ir -name '*.o' >objects
      clang --target=x86_64-apple-macosx15 -isysroot "$MACOS_SDK" -fuse-ld=lld -flto=full -Oz -Wl,-dead_strip -Wl,-x @objects -o "$out" ;;
    *) echo "unknown target: $t" >&2; exit 2 ;;
  esac
  cd "$root"
  rm -rf "$work"
  chmod +x "$out"
  echo "$t: $(wc -c <"$out") bytes"
done
