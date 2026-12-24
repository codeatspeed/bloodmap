#!/bin/sh
# Packs the binaries that build-release.sh made into the archives of a GitHub release, with checksums.
#
#   scripts/package-release.sh <directory>
set -eu
[ $# -eq 1 ] || { sed -n 2,4p "$0"; exit 2; }
root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$1"
cd "$1"
for t in linux-x64 linux-arm64 darwin-arm64 darwin-x64; do
  tar --owner=0 --group=0 --sort=name --mtime="@$(git -C "$root" log -1 --format=%ct)" -C "$root/npm/$t" -cf - LICENSE -C bin bloodmap | gzip -n9 >"bloodmap-$t.tar.gz"
done
sha256sum bloodmap-*.tar.gz >SHA256SUMS
cat SHA256SUMS
