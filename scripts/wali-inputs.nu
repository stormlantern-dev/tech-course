#!/usr/bin/env nu
# The Rust track's system inputs (build/wali/, see build-wali-track in
# scripts/build-site.nu) as one archive, so CI can build the site without
# building the toolchain (hours, and outside this repository).
#
#   nu scripts/wali-inputs.nu pack    # build/wali/ → build/wali-inputs.tar.gz, prints its SHA-256
#   nu scripts/wali-inputs.nu fetch   # the archive pinned in image/pins.nuon (wali) → build/wali/
#
# After a new toolchain or runtime: pack, upload the archive where
# image/pins.nuon's wali.url points (a release asset), and pin its SHA-256.

def main [] { help main }

# Pack build/wali/ reproducibly: sorted names, owner root, mtime 0.
def "main pack" [--out: path = "build/wali-inputs.tar.gz"] {
    cd ($env.FILE_PWD | path dirname)
    if not ("build/wali/runtime/vmlinux.wasm" | path exists) { error make { msg: "build/wali/ is incomplete" } }
    ^tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C build/wali -cf build/wali-inputs.tar .
    ^gzip -n -f build/wali-inputs.tar
    if ($out | path expand) != ("build/wali-inputs.tar.gz" | path expand) { mv -f build/wali-inputs.tar.gz $out }
    let sha = (open --raw $out | hash sha256)
    print $"($out): (ls $out | get 0.size), sha256 ($sha)"
}

# Download the pinned archive, check it, and unpack it into build/wali/.
def "main fetch" [] {
    cd ($env.FILE_PWD | path dirname)
    let pin = (open image/pins.nuon | get wali)
    if $pin.url == null { error make { msg: "image/pins.nuon: wali.url is not set (the inputs are not published yet)" } }
    mkdir build/cache
    let file = $"build/cache/wali-inputs-($pin.sha256 | str substring 0..11).tar.gz"
    if not ($file | path exists) or (open --raw $file | hash sha256) != $pin.sha256 {
        http get --raw $pin.url | save --raw --force $file
    }
    let got = (open --raw $file | hash sha256)
    if $got != $pin.sha256 { error make { msg: $"($pin.url): sha256 ($got), pinned ($pin.sha256)" } }
    rm -rf build/wali
    mkdir build/wali
    ^tar -xzf $file -C build/wali
    print $"build/wali/ from ($file)"
}
