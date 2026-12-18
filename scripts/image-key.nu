#!/usr/bin/env nu
# Print a hash of everything a track's image (build/<track>.erofs) is built
# from, for the release workflow's image cache (and to check locally what
# busts it).
#
#   nu scripts/image-key.nu --track go           # the hash
#   nu scripts/image-key.nu --track go --list    # the inputs it covers
#
# Inputs: scripts/build-image.nu itself; the pins build-image.nu reads
# (alpine, nushell, builder: the container image digest and its package
# versions, erofs_opts, source_date_epoch; go and warm for a track with Go; not the
# font, which the image does not use); the track's track.nuon apart from
# its site texts; and every file under tracks/common/rootfs/ and
# tracks/<track>/rootfs/ (and lessons/, scripts/warm-go-cache.sh and
# image/gopls-deterministic.patch, for
# a track with Go), hidden ones included, by path, mode and content. The
# build is reproducible, so the same key means the same image bytes; for
# a track with Go, the same apart from gopls's cache (~/.cache/gopls),
# whose entries vary between builds of the same inputs (a cached image is
# as valid as a fresh one; scripts/compare-images.nu checks the rest).

def inputs [root: path, track: string] {
    let t = (open ($root | path join tracks $track track.nuon))
    let keys = [alpine nushell builder erofs_opts source_date_epoch] | append (if $t.go { [go warm] } else { [] })
    let pins = (open ($root | path join image pins.nuon) | select ...$keys)
    let dirs = [tracks/common/rootfs $"tracks/($track)/rootfs"] | append (if $t.go { [$"tracks/($track)/lessons"] } else { [] })
    let tree = (
        $dirs
        | each {|d| glob ($root | path join $d "**" "*") --no-dir }
        | flatten
        | each {|f| ls --all --long $f | first }
        | where type == file
        | each {|f| { path: ($f.name | path relative-to $root), mode: $f.mode, sha256: (open --raw $f.name | hash sha256) } }
        | sort-by path
    )
    let scripts = [scripts/build-image.nu] | append (if $t.go { [scripts/warm-go-cache.sh image/gopls-deterministic.patch] } else { [] })
    [
        { path: "image/pins.nuon (image keys)", mode: "", sha256: ($pins | to nuon | hash sha256) }
        { path: $"tracks/($track)/track.nuon \(image keys\)", mode: "", sha256: ($t | reject site | to nuon | hash sha256) }
        ...($scripts | each {|s| { path: $s, mode: "", sha256: (open --raw ($root | path join $s) | hash sha256) } })
        ...$tree
    ]
}

def main [--track: string = "go", --list] {
    let root = ($env.FILE_PWD | path dirname)
    let all = (inputs $root $track)
    if $list { return ($all | select path sha256 | update sha256 { str substring 0..11 }) }
    $all | each {|i| $"($i.path)\t($i.mode)\t($i.sha256)" } | str join "\n" | hash sha256
}
