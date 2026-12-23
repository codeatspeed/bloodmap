#!/bin/sh
# clang, with $BLOODMAP_LINK_FLAGS added when linking. Blood runs it through BLOOD_CC, which takes a
# program and no arguments, and cross-linking needs a sysroot and lld.
for a in "$@"; do
  case $a in -E | --version | -dumpmachine | -c | -S) exec clang "$@" ;; esac
done
# shellcheck disable=SC2086 # the flags are meant to split
exec clang -fuse-ld=lld $BLOODMAP_LINK_FLAGS "$@" -fuse-ld=lld
