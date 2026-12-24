#!/bin/sh
# clang with a few more flags. Blood runs it through BLOOD_CC, which takes a program and no
# arguments. BLOODMAP_LINK_FLAGS go to the link, where cross-building needs a sysroot and lld.
# With BLOODMAP_SMALL=1, repeated code is outlined, and functions, which Blood aligns to 64 bytes in
# the IR it passes here, are aligned to 16.
for a in "$@"; do
  case $a in
    -E | --version | -dumpmachine) exec clang "$@" ;;
    -c | -S)
      if [ "${BLOODMAP_SMALL:-}" = 1 ]; then
        for in in "$@"; do :; done # the input is the last argument
        case $in in
          *.ll) sed '/^define/s/ align 64/ align 16/' "$in" >"$in.small" && mv "$in.small" "$in" ;;
        esac
        set -- -mllvm -enable-machine-outliner=always "$@"
      fi
      exec clang "$@"
      ;;
  esac
done
# lld, unless BLOODMAP_LD names another way: empty means clang's own linker, which is what Macs have.
ld=${BLOODMAP_LD--fuse-ld=lld}
# shellcheck disable=SC2086 # the flags are meant to split
exec clang $ld ${BLOODMAP_LINK_FLAGS:-} "$@" $ld
