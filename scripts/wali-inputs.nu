#!/usr/bin/env nu
# The system inputs of a track on the wali runtime (build/wali/ for Rust,
# build/wali-nushell/ for Nushell; see build-wali-track in
# scripts/build-site.nu) as one archive, so CI can build the site without
# building the toolchain (hours, and outside this repository).
#
#   nu scripts/wali-inputs.nu pack                         # build/wali/ → build/wali-inputs.tar.gz
#   nu scripts/wali-inputs.nu fetch                        # the archive pinned as `wali` → build/wali/
#   nu scripts/wali-inputs.nu pack --inputs wali_nushell   # build/wali-nushell/ → build/wali-nushell-inputs.tar.gz
#   nu scripts/wali-inputs.nu fetch --inputs wali_nushell  # the archive pinned as `wali_nushell` → build/wali-nushell/
#
# --inputs names the pin in image/pins.nuon; the directory and archive are
# named after it (underscores become dashes). After a new toolchain,
# runtime or guest: pack, upload the archive where the pin's url points (a
# release asset), and pin its SHA-256 and size.

def main [] { help main }

def dir-of [inputs: string] { $"build/($inputs | str replace --all '_' '-')" }

# Pack the inputs directory reproducibly: sorted names, owner root, mtime 0.
def "main pack" [--inputs: string = "wali", --out: path] {
    cd ($env.FILE_PWD | path dirname)
    let dir = (dir-of $inputs)
    let out = ($out | default $"($dir)-inputs.tar.gz")
    if not ($"($dir)/runtime/vmlinux.wasm" | path exists) { error make { msg: $"($dir)/ is incomplete" } }
    let tar = ($out | str replace --regex '\.gz$' '')
    ^tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C $dir -cf $tar .
    ^gzip -n -f $tar
    let sha = (open --raw $out | hash sha256)
    print $"($out): (ls $out | get 0.size) \((ls $out | get 0.size | into int) bytes\), sha256 ($sha)"
}

# Download the pinned archive, check it, and unpack it into the inputs directory.
def "main fetch" [--inputs: string = "wali"] {
    cd ($env.FILE_PWD | path dirname)
    let pin = (open image/pins.nuon | get $inputs)
    let dir = (dir-of $inputs)
    if $pin.url == null { error make { msg: $"image/pins.nuon: ($inputs).url is not set \(the inputs are not published yet\)" } }
    mkdir build/cache
    let file = $"build/cache/($dir | path basename)-inputs-($pin.sha256 | str substring 0..11).tar.gz"
    if not ($file | path exists) or (open --raw $file | hash sha256) != $pin.sha256 {
        http get --raw $pin.url | save --raw --force $file
    }
    let got = (open --raw $file | hash sha256)
    if $got != $pin.sha256 { error make { msg: $"($pin.url): sha256 ($got), pinned ($pin.sha256)" } }
    rm -rf $dir
    mkdir $dir
    ^tar -xzf $file -C $dir
    print $"($dir)/ from ($file)"
}
