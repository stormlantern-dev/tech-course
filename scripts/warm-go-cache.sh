#!/bin/sh
# Fill the Go course image's caches: Go's build cache ($HOME/.cache/go-build)
# and gopls's ($HOME/.cache/gopls). scripts/build-image.nu runs this in an
# arm64 container (native on an arm64 host, qemu-user elsewhere) with the
# image's own /usr/local/go (pruned, stripped, its go.env), its gopls, and
# the lessons at /opt/training/lessons, as uid 1000 with HOME=/home/user:
# the same compiler, paths and settings as the guest, so the guest finds
# these entries (cache keys depend on them; NOTES.md, "Go in the guest").
#
#   warm-go-cache.sh <epoch>
#
# Reproducible: Go's module index keys its per-package entries by the
# names, sizes and mtimes of the files in the package's directory, and
# leaves out a directory with a file changed in the last few seconds. So
# every work directory's files are set to <epoch> before the go command
# sees them, and nothing is written into them (go build -o /dev/null);
# otherwise both the keys and the set of entries vary from build to build.
set -eu
epoch=$1
# WARM_HOME: the guest's home, when it is not /home/user (the Go track
# on wali: /root, its caches made for GOOS=wasip1; scripts/build-wali-go.sh).
export HOME=${WARM_HOME:-/home/user} PATH=/usr/local/go/bin:/usr/local/bin:/usr/bin:/bin
# Packages a learner may import (tracks/go/LESSONS.md): built even when no
# lesson does, so experiments stay fast too.
EXTRA="fmt strings strconv unicode unicode/utf8 errors math sort slices maps cmp iter bytes bufio io os time sync sync/atomic context encoding/json testing flag regexp log net/http net/http/httptest"

fix_times() { find "$1" -exec touch -h -d "@$epoch" {} +; }

go version
mkdir -p /tmp/warm/extra
cd /tmp/warm/extra
printf 'module extra\n\ngo 1.27\n' > go.mod
fix_times /tmp/warm/extra
echo "== std packages"
go build $EXTRA
for d in /opt/training/lessons/*/; do
  slug=$(basename "$d")
  w=/tmp/warm/$slug
  rm -rf "$w"; mkdir -p "$w"
  cp -r "$d"solution/. "$w"/
  if [ -d "$d"check/impl ]; then cp -r "$d"check/impl/. "$w"/; fi
  if [ -d "$d"check ]; then
    find "$d"check -name '*_test.go' -not -path '*/mutants/*' -not -path '*/impl/*' | while read -r f; do
      rel=${f#"$d"check/}; mkdir -p "$w/$(dirname "$rel")"; cp "$f" "$w/$rel"; done
  fi
  fix_times "$w"
  cd "$w"
  # -o /dev/null: with one main package, `go build ./...` writes the
  # executable into the directory, and the module index entries of the
  # vet and test runs after it then hash that file's fresh mtime.
  go build -o /dev/null ./...
  go vet ./... || true
  # WARM_TEST_EXEC: a program that runs the test binaries (true where
  # they cannot run, wasip1 on the host: built and cached all the same).
  go test -count=1 ${WARM_TEST_EXEC:+-exec=$WARM_TEST_EXEC} ./... >/dev/null || echo "   ($slug: tests failed)"
  echo "== $slug"
done
du -sh "$HOME/.cache/go-build"

# gopls's cache (web/lsp.js): every lesson's solution type-checked where
# the page has its files (~/course/<lesson>), so the editor's first
# completion loads the standard library's facts instead of computing them.
echo "== gopls"
for d in /opt/training/lessons/*/; do
  slug=$(basename "$d")
  w=$HOME/course/$slug
  mkdir -p "$w"
  cp -r "$d"solution/. "$w"/
  fix_times "$w"
  cd "$w"
  gopls check $(find . -name '*.go' -not -name '*_test.go') >/dev/null 2>&1 || true
  echo "== gopls $slug"
done
cd /tmp
rm -rf "$HOME/course"

# Reproducible: gopls's file cache (internal/filecache) keeps each value
# once under its SHA-256 (<hash>-cas) and an index entry per key
# (<key>-<kind>) holding that hash. Stock gopls writes its "typerefs" and
# "analysis" values with Go maps in random iteration order;
# image/gopls-deterministic.patch fixes that. The set of analysis facts
# still varies with the order gopls analyses packages in (e.g. a
# ptrtoerror fact for crypto/internal/fips140/aes present or not), and an
# analysis key covers its dependencies' results, so it varies too. Leave
# the "analysis" entries out, with the values only they used, and
# goimports's index (a random number in its name, a time inside): gopls
# computes them in the guest when needed. The rest is kept although it is
# not fully reproducible either: which packages gopls type-checks, and the
# keys of some, vary from build to build (NOTES.md, "Go in the guest";
# scripts/compare-images.nu leaves ~/.cache/gopls out).
rm -rf "$HOME/.cache/goimports"
for g in "$HOME"/.cache/gopls/*/; do
  find "$g" -type f -name '*-analysis' -delete
  find "$g" -type f -name '*-*' ! -name '*-cas' -exec sh -c 'for f; do od -An -v -tx1 "$f" | tr -d " \n"; echo; done' sh {} + | sort -u > /tmp/used
  find "$g" -type f -name '*-cas' | while read -r f; do
    h=$(basename "$f" -cas); grep -qx "$h" /tmp/used || rm -f "$f"; done
  find "$g" -type d -empty -delete
done
du -sh "$HOME/.cache/gopls"
