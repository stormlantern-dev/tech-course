#!/bin/bash
# Puts the prototype together in one folder of symlinks and serves it
# cross-origin isolated (LinuxOnTab 2.0 needs SharedArrayBuffer):
#   proto/lot/stage.sh [port]      then open http://localhost:8090/
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../.." && pwd)
B=/mnt/games2/rust-wali-build; A=$B/proto-assets/lot; F=$B/src/linuxontab-fork/shell/linux-dist-7.1
GW=${GHOSTTY_WEB:-/home/dirk/Documents/projects/tech-course/node_modules/ghostty-web}
S=$B/proto-site
rm -rf $S; mkdir -p $S/lot/dist $S/vendor/ghostty-web
ln -s $HERE/index.html $HERE/main.js $REPO/web/style.css $S/
ln -s $REPO/web/fonts $S/fonts
ln -s $GW/dist/ghostty-web.js $GW/dist/ghostty-vt.wasm $GW/dist/__vite-browser-external-2447137e.js $S/vendor/ghostty-web/
ln -s $F/dist/index.js $F/dist/worker.js $S/lot/dist/      # worker.js with the PR #23 fixes
ln -s $F/vmlinux.wasm $S/lot/
ln -s $A/rootfs-lean.manifest.json $A/rootfs-lean.data $A/wisp-transport.js $A/wisp-slirp.mjs $S/lot/
ln -s $B/payload/initramfs.cpio $B/payload/initramfs-lean.cpio.gz $S/lot/
ln -s $B/proto-assets/rustdisk $S/rustdisk      # tools/mk-rustdisk.sh
exec node $REPO/scripts/serve.mjs $S --isolate --port ${1:-8090}
