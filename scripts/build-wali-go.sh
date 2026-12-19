#!/bin/bash
# The Go track's system on wali (build/wali-go/, pinned as wali_go in
# image/pins.nuon; scripts/wali-inputs.nu packs it): the runtime and
# kernel, an initramfs with only init, and disk/, a read-only ext4 in
# chunks that init mounts at /usr/local/go:
#
#   bin/        go, gofmt, gopls (GOOS=wasip1 GOARCH=wasm) and nu
#   pkg/tool/wasip1_wasm/   compile, link, asm, vet, cover, test2json, buildid
#   pkg/include, src/       what the go command needs to build the standard
#                           library (src without cmd/, tests and testdata)
#   cache/go-build, cache/gopls   the build and gopls caches, filled on
#                           the host (init lays a writable overlay over them
#                           at ~/.cache/go-build and ~/.cache/gopls)
#
# Go is Go's own release with image/go-wali.patch: wasip1 programs that
# import the kernel's memory and start other programs (NOTES.md, "Go on
# wali"). Linux and amd64 host; needs bwrap, mke2fs and debugfs.
#
#   scripts/build-wali-go.sh WALI_RUNTIME
#
# WALI_RUNTIME is a built checkout of stormlantern-dev/wali-runtime
# (main, from 2bab289 on): dist/, vmlinux.wasm and guest/init. nu comes from
# build/wali-nushell/ (scripts/wali-inputs.nu fetch --inputs wali_nushell).
set -euo pipefail
RT=$(realpath "${1:?WALI_RUNTIME}")
cd "$(dirname "$0")/.."
ROOT=$PWD
pin() { nu -c "open image/pins.nuon | get $1"; }
VER=$(pin go.version)
GOPLS=$(pin go.gopls)
EPOCH=$(pin source_date_epoch)
OUT=$ROOT/build/wali-go
W=$ROOT/build/cache/wali-go-work
mkdir -p build/cache
rm -rf "$W" && mkdir -p "$W"

# 1. Go's release for the host, and from its source the patched toolchain.
TGZ=build/cache/go$VER.linux-amd64.tar.gz
if [ ! -f "$TGZ" ]; then curl -fsSL -o "$TGZ.tmp" "$(pin go.host_url)" && mv "$TGZ.tmp" "$TGZ"; fi
echo "$(pin go.host_sha256)  $TGZ" | sha256sum -c --quiet
mkdir "$W/boot" "$W/go"
tar -xzf "$TGZ" -C "$W/boot" --strip-components=1
tar -xzf "$TGZ" -C "$W/go" --strip-components=1
patch -s -p1 -d "$W/go" < image/go-wali.patch
# The version names the patch: the tools' IDs (cache keys) differ from
# stock Go's.
sed -i "1s/.*/go$VER-wali1/" "$W/go/VERSION"
(cd "$W/go/src" && GOROOT_BOOTSTRAP=$W/boot GOCACHE=$W/cache-make ./make.bash >/dev/null)
rm -rf "$W/boot"

# 2. The guest's GOROOT: the go command and tools built for wasip1.
D=$W/disk
mkdir -p "$D/bin" "$D/pkg/tool/wasip1_wasm" "$D/cache"
G=$W/go/bin/go
export GOCACHE=$W/cache-build GOTOOLCHAIN=local GOFLAGS= GOTELEMETRY=off
for t in compile link asm vet cover test2json buildid; do
  GOOS=wasip1 GOARCH=wasm "$G" build -trimpath -ldflags=-s -o "$D/pkg/tool/wasip1_wasm/$t" "cmd/$t"
done
for t in go gofmt; do
  GOOS=wasip1 GOARCH=wasm "$G" build -trimpath -ldflags=-s -o "$D/bin/$t" "cmd/$t"
done
cp -a "$W/go/VERSION" "$W/go/go.env" "$W/go/LICENSE" "$W/go/PATENTS" "$D/"
# The course's settings for every Go program: no cgo (there is no C
# toolchain), this Go only, no network (as the arm64 image's go.env).
printf '\n# Go course\nCGO_ENABLED=0\nGOTOOLCHAIN=local\nGOPROXY=off\nGOSUMDB=off\n' >> "$D/go.env"
cp -a "$W/go/pkg/include" "$D/pkg/"
(cd "$W/go" && find src -path src/cmd -prune -o -name testdata -prune -o -type f ! -name '*_test.go' -print) \
  | (cd "$W/go" && cpio -pdm --quiet "$D")

# 3. gopls, for the guest (wasip1) and for warming its cache on the host.
GM=build/cache/gomod
GSRC=$W/gopls-src
mod=$(GOMODCACHE=$ROOT/$GM GOPROXY=https://proxy.golang.org "$G" mod download -json "golang.org/x/tools/gopls@$GOPLS")
sum=$(echo "$mod" | nu --stdin -c 'from json | get Sum')
[ "$sum" = "$(pin go.gopls_sum)" ] || { echo "gopls: module sum $sum is not the pinned one" >&2; exit 1; }
cp -r "$(echo "$mod" | nu --stdin -c 'from json | get Dir')" "$GSRC" && chmod -R u+w "$GSRC"
patch -s -p1 -d "$GSRC" < image/gopls-deterministic.patch
(cd "$GSRC" && GOMODCACHE=$ROOT/$GM GOPROXY=off GOFLAGS="-trimpath -buildvcs=false -mod=readonly" \
  GOOS=wasip1 GOARCH=wasm "$G" build -ldflags "-s -w -buildid=" -o "$D/bin/gopls" .)
(cd "$GSRC" && GOMODCACHE=$ROOT/$GM GOPROXY=off GOFLAGS="-trimpath -buildvcs=false -mod=readonly" \
  "$G" build -ldflags "-s -w -buildid=" -o "$W/gopls-host" .)

# 4. nu: the very file on the Nushell track's disk.
NU=build/wali-nushell/disk
python3 -I - "$NU" "$W/nushell.img" <<'EOF'
import gzip, json, os, sys
d, out = sys.argv[1], sys.argv[2]
m = json.load(open(os.path.join(d, "manifest.json")))
with open(out, "wb") as f:
    for c in m["chunks"]:
        f.write(gzip.open(os.path.join(d, "c", c + ".gz")).read() if c else bytes(m["chunk"]))
    f.truncate(m["size"])
EOF
debugfs -R "dump /bin/nu $D/bin/nu" "$W/nushell.img" 2>/dev/null
chmod 755 "$D/bin/nu"
rm "$W/nushell.img"

# 5. The caches: the host's patched go (the same compiler version, so the
# same cache keys) with GOOS=wasip1, at the guest's paths (/usr/local/go,
# HOME=/root, the lessons in /opt/training/lessons), as
# scripts/warm-go-cache.sh does for the arm64 image.
mkdir -p "$W/home"
bwrap --dev-bind / / --tmpfs /usr/local --bind "$W/go" /usr/local/go \
  --tmpfs /root --bind "$W/home" /root \
  --tmpfs /opt --ro-bind "$ROOT/tracks/go/lessons" /opt/training/lessons \
  --ro-bind "$W/gopls-host" /usr/local/bin/gopls \
  --setenv GOOS wasip1 --setenv GOARCH wasm --setenv GOROOT /usr/local/go \
  --setenv GOCACHE /root/.cache/go-build --setenv GOFLAGS "" --setenv GOPROXY off \
  --setenv WARM_HOME /root --setenv WARM_TEST_EXEC true --setenv TMPDIR /tmp \
  sh "$ROOT/scripts/warm-go-cache.sh" "$EPOCH"
cp -a "$W/home/.cache/go-build" "$D/cache/go-build"
cp -a "$W/home/.cache/gopls" "$D/cache/gopls"
# gopls keeps its cache in a directory named by its executable's SHA-256
# (internal/filecache): the host's gopls filled it, the guest's (the same
# source, built for wasip1) is another file. Rename it for the guest's.
sha=$(sha256sum "$D/bin/gopls" | cut -c1-64)
for g in "$D"/cache/gopls/*/; do
  [ -f "$g/exe.sha256" ] || continue
  printf '%s' "$sha" | xxd -r -p > "$g/exe.sha256"
  mv "$g" "$D/cache/gopls/${sha:0:8}"
done
rm -f "$D/cache/go-build/trim.txt"
# A cache entry that is read gets its mtime set to now when it is older
# than an hour, and the overlay would copy it up to do that: entries from
# the future are never touched (Go's own and gopls's caches).
find "$D/cache" -exec touch -h -d @4102444800 {} +
find "$D" -path "$D/cache" -prune -o -exec touch -h -d "@$EPOCH" {} +

# 6. The system: runtime and kernel, the initramfs with init, the disk.
rm -rf "$OUT" && mkdir -p "$OUT/runtime/dist"
cp -a build/wali-nushell/runtime/. "$OUT/runtime/"
cp "$RT/dist/index.js" "$RT/dist/worker.js" "$OUT/runtime/dist/"
python3 -I "$RT/guest/pack-initramfs.py" empty-payload "$OUT/initramfs.cpio.gz"
bash "$RT/guest/mk-disk.sh" "$D" "$OUT/disk" gocourse "6e75636f-7572-7365-0000-000000000003"
du -sh "$D" "$OUT/disk"
