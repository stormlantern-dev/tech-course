#!/usr/bin/env nu
# Build a track's course image, build/<track>.erofs: unkernel's stock
# Alpine image plus Nushell, the shared course files (tracks/common/rootfs/)
# and the track's own (tracks/<track>/rootfs/), repacked as a zstd erofs
# image with unkernel's distro header. The Go track also gets the Go
# toolchain, gopls, its lessons, and Go's and gopls's caches made by
# building every lesson with the image's own toolchain in an arm64
# container (scripts/warm-go-cache.sh).
#
#   nu scripts/build-image.nu --track go
#
# Only the unkernel tracks (Go) have an image. The Nushell and Rust tracks
# run on the wali runtime, whose inputs are pinned archives
# (scripts/wali-inputs.nu); until v0.4.0 the Nushell track was built here.
#
# Needs podman (rootless is fine) and network access for the first run;
# for the Go track also arm64 containers: native on an arm64 host,
# elsewhere qemu-user registered in binfmt_misc (Arch: qemu-user-static
# and qemu-user-static-binfmt; Debian/Ubuntu: qemu-user-static).
# Inputs are pinned in image/pins.nuon and checked by SHA-256; the build is
# reproducible (same inputs → same image bytes), except the Go image's
# gopls cache (~/.cache/gopls), which varies from build to build
# (scripts/compare-images.nu compares two images without it). Downloads
# are cached in build/cache/.

def sha256-of [path: path] { open --raw $path | hash sha256 }

def fetch-pinned [url: string, dest: path, sha: string] {
    if not ($dest | path exists) or (sha256-of $dest) != $sha {
        print $"downloading ($url)"
        http get --raw $url | save --raw --force $dest
    }
    let got = (sha256-of $dest)
    if $got != $sha {
        error make { msg: $"($dest): SHA-256 ($got), pinned ($sha)" }
    }
}

# gopls for linux/arm64, cross-compiled with the pinned host Go (the same
# release as the guest's) from the pinned module, with
# image/gopls-deterministic.patch applied (its file cache encodes maps in
# a fixed order, so most of the warmed cache is reproducible; NOTES.md,
# "Go in the guest"). -trimpath, no VCS stamp and an empty build id give the same
# bytes on every machine. Module downloads go to build/cache/gomod; the
# module's sum must be the pinned one.
def build-gopls [root: path, go: record, patch: path, dest: path] {
    if ($dest | path exists) { return }
    let hostgo = ($root | path join build cache $"host-go($go.version)")
    if not ($hostgo | path join bin go | path exists) {
        # The host's own release: linux/amd64, or on an arm64 host (CI's
        # arm64 runner) the image's linux/arm64 one.
        let rel = if $nu.os-info.arch == "aarch64" { { url: $go.url, sha256: $go.sha256 } } else { { url: $go.host_url, sha256: $go.host_sha256 } }
        let tgz = $"build/cache/($rel.url | url parse | get path | path basename)"
        fetch-pinned $rel.url $tgz $rel.sha256
        rm -rf $hostgo
        mkdir $hostgo
        ^tar -xzf $tgz -C $hostgo --strip-components=1
    }
    let gobin = ($hostgo | path join bin go)
    let tmp = ($root | path join build cache gopls-build)
    if ($tmp | path exists) { chmod -R u+w $tmp }
    rm -rf $tmp
    mkdir $tmp
    let src = ($tmp | path join src)
    with-env {
        GOPATH: $tmp, GOMODCACHE: ($root | path join build cache gomod), GOCACHE: ($tmp | path join cache),
        GOOS: linux, GOARCH: arm64, CGO_ENABLED: "0", GOTOOLCHAIN: local, GOFLAGS: "-trimpath -buildvcs=false -mod=readonly", GOPROXY: "https://proxy.golang.org", GOSUMDB: "sum.golang.org",
    } {
        let mod = (^$gobin mod download -json $"golang.org/x/tools/gopls@($go.gopls)" | from json)
        if $mod.Sum != $go.gopls_sum {
            error make { msg: $"gopls ($go.gopls): module sum ($mod.Sum) is not the pinned ($go.gopls_sum)" }
        }
        ^cp -r $mod.Dir $src
        ^chmod -R u+w $src
        ^patch --quiet -p1 -d $src -i $patch
        cd $src
        ^$gobin build -ldflags "-s -w -buildid=" -o ($tmp | path join gopls) .
    }
    cp ($tmp | path join gopls) $dest
    chmod -R u+w $tmp
    rm -rf $tmp
}

# Run a command in the build container; fail loudly.
def --wrapped in-box [box: string, ...cmd: string] {
    let r = (podman exec $box ...$cmd | complete)
    if $r.exit_code != 0 {
        error make { msg: $"in container: ($cmd | str join ' ')\n($r.stdout)($r.stderr)" }
    }
    $r.stdout
}

# The 136-byte KWDISTRO header unkernel's SDK reads from the first bytes of
# an image (guest/README.md upstream: magic, version 1, header length, u64
# size, u64 prefetch, 32-byte distro name, 64-byte image id, u64
# background). The erofs superblock starts at 1024, so bytes 0..1023 are free.
def distro-header [size: int, prefetch: int, distro: string, image: string] {
    let le = {|n, width|
        let b = ($n | into binary)          # 8 bytes, little-endian
        $b | bytes at 0..<($width)
    }
    let pad = {|s, width|
        let b = ($s | into binary)
        if ($b | bytes length) >= $width { error make { msg: $"($s) longer than ($width) bytes" } }
        $b | bytes add --end (1..($width - ($b | bytes length)) | each { 0x[00] } | bytes collect)
    }
    bytes build ("KWDISTRO" | into binary) (do $le 1 4) (do $le 136 4) (do $le $size 8) (do $le $prefetch 8) (do $pad $distro 32) (do $pad $image 64) (do $le 0 8)
}

# Hash of every file under `dirs` (path relative to the repo and content).
def tree-hash [root: path, dirs: list<path>] {
    $dirs
    | each {|d| glob ($d | path join "**" "*") --no-dir }
    | flatten
    | sort
    | each {|f| $"($f | path relative-to $root)\n(sha256-of $f)\n" }
    | str join
    | hash sha256
}

# Pack /stage into /out/<name> in the container, then add the distro header
# and copy the image to `dest`.
# With --packed-time, the inode of mkfs.erofs's packed file (the shared
# tail fragments, -Efragments) gets that mtime: with --mkfs-time and
# --preserve-mtime, mkfs gives it the wall-clock time of the build (files
# keep theirs), so two builds differed in those 12 bytes.
def pack [box: string, opts: list<string>, track: record, image_id: string, dest: path, --packed-time: int] {
    (in-box $box mkfs.erofs --quiet ...$opts -L kwroot $"-U($track.uuid)" /out/image.erofs /stage) | ignore
    rm -f $dest
    podman cp $"($box):/out/image.erofs" $dest
    mut body = (open --raw $dest)
    if $packed_time != null {
        let sb = (in-box $box dump.erofs -s /out/image.erofs | lines)
        let field = {|name| $sb | where ($it | str starts-with $name) | first | split row ":" | get 1 | str trim | into int }
        let nid = (do $field "Filesystem packed nid")
        let off = ((do $field "Filesystem inode metadata start block") * 4096 + $nid * 32)
        # An extended (64-byte) inode: i_format bit 0; i_mtime (u64) and
        # i_mtime_nsec (u32) at bytes 32..43.
        if (($body | bytes at $off..<($off + 2) | into int --endian little) mod 2) != 1 {
            error make { msg: $"packed inode ($nid) is not an extended inode" }
        }
        $body = (bytes build ($body | bytes at ..<($off + 32)) ($packed_time | into binary) 0x[00000000] ($body | bytes at ($off + 44)..))
    }
    # The distro header. The whole image is the prefetch: a boot reads most
    # of it anyway, and one request beats hundreds of range reads.
    let size = ($body | bytes length)
    let header = (distro-header $size $size $track.distro $image_id)
    $header | bytes add --end ($body | bytes at 136..) | save --raw --force $"($dest).tmp"
    mv -f $"($dest).tmp" $dest
    $size
}

def main [
    --track: string = "go"
    --lessons: path   # another lessons directory (trying the build with a few lessons)
] {
    let root = ($env.FILE_PWD | path dirname)
    cd $root
    let pins = (open image/pins.nuon)
    let tdir = ($root | path join tracks $track)
    if not ($tdir | path join track.nuon | path exists) { error make { msg: $"no track ($track) in tracks/" } }
    let t = (open ($tdir | path join track.nuon))
    if ($t.runtime? | default "unkernel") != "unkernel" {
        error make { msg: $"track ($track) runs on ($t.runtime), which has no image: see scripts/wali-inputs.nu" }
    }
    # One container per build (pid): two checkouts can build at once.
    let box = $"course-image-build-($track)-($nu.pid)"
    mkdir build/cache

    # 1. Inputs, verified against the pins.
    let alpine = $"build/cache/($pins.alpine.image).erofs"
    fetch-pinned $"https://github.com/pithings/unkernel/releases/download/v($pins.alpine.unkernel_version)/($pins.alpine.file)" $alpine $pins.alpine.sha256
    let nu_tgz = $"build/cache/nu-($pins.nushell.version)-aarch64-unknown-linux-musl.tar.gz"
    fetch-pinned $pins.nushell.url $nu_tgz $pins.nushell.sha256
    let go_tgz = $"build/cache/go($pins.go.version).linux-arm64.tar.gz"
    if $t.go { fetch-pinned $pins.go.url $go_tgz $pins.go.sha256 }
    let gopls_patch = ($root | path join image gopls-deterministic.patch)
    let gopls_bin = $"build/cache/gopls-($pins.go.gopls)-go($pins.go.version)-(sha256-of $gopls_patch | str substring 0..11)-linux-arm64"
    if $t.go { build-gopls $root $pins.go $gopls_patch $gopls_bin }

    # The image id names the inputs: Alpine image, Nushell (and Go), the
    # course trees, the build scripts, and how it is packed.
    let lessons_dir = ($lessons | default $"tracks/($track)/lessons")
    let trees = [tracks/common/rootfs $"tracks/($track)/rootfs"] | append (if $t.go { [$lessons_dir] } else { [] })
    let parts = [
        $pins.alpine.sha256 $pins.nushell.sha256 (tree-hash $root $trees) ($pins.erofs_opts | to nuon) ($pins.builder | to nuon)
        ($t | reject site | to nuon)
    ] | append (if $t.go { [$pins.go.sha256 $pins.go.gopls_sum (sha256-of image/gopls-deterministic.patch) ($pins.warm | to nuon) (sha256-of scripts/warm-go-cache.sh)] } else { [] })
    let id_hash = ($parts | str join "\n" | hash sha256 | str substring 0..15)
    let image_id = $"($t.distro)-($pins.nushell.version)-($id_hash)"
    print $"image id: ($image_id)"
    let dest = $"build/($track).erofs"

    # 2. A throwaway container with erofs-utils (zstd) and an aarch64 strip.
    podman rm --force $box | complete | ignore
    # The host's own platform: the pin is a multi-arch index, and without
    # --platform podman runs whichever variant it pulled last (an arm64
    # one under qemu packs for hours).
    let platform = if $nu.os-info.arch == "aarch64" { "linux/arm64" } else { "linux/amd64" }
    podman run --detach --platform $platform --name $box --network host $pins.builder.image sleep infinity | ignore
    try {
        in-box $box sh -c "apt-get update -qq" | ignore
        in-box $box env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ...$pins.builder.packages | ignore
        in-box $box mkdir -p /in /out | ignore
        podman cp $alpine $"($box):/in/alpine.erofs"
        podman cp $nu_tgz $"($box):/in/nu.tar.gz"
        podman cp tracks/common/rootfs $"($box):/in/common"
        podman cp $"tracks/($track)/rootfs" $"($box):/in/rootfs"

        # 3. The stock tree, as root inside the container so that owners
        # (root, and uid 1000 for /home/user) survive.
        in-box $box fsck.erofs --extract=/stage /in/alpine.erofs | ignore

        # 4. Nushell, stripped of its symbol table (82 → 47 MB).
        in-box $box tar -xzf /in/nu.tar.gz -C /in --strip-components=1 $"nu-($pins.nushell.version)-aarch64-unknown-linux-musl/nu" $"nu-($pins.nushell.version)-aarch64-unknown-linux-musl/LICENSE" | ignore
        in-box $box aarch64-linux-gnu-strip -o /stage/usr/bin/nu /in/nu | ignore
        in-box $box chmod 755 /stage/usr/bin/nu | ignore
        in-box $box mkdir -p /stage/usr/share/licenses/nushell | ignore
        in-box $box cp /in/LICENSE /stage/usr/share/licenses/nushell/LICENSE | ignore
        in-box $box sh -c "grep -qx /usr/bin/nu /stage/etc/shells || echo /usr/bin/nu >> /stage/etc/shells" | ignore

        # 5. The course files: root-owned, read-only for the learner, except
        # the user's own home directory.
        for src in [/in/common /in/rootfs] {
            in-box $box chown -R 0:0 $src | ignore
            in-box $box chmod -R u=rwX,go=rX $src | ignore
            in-box $box cp -a $"($src)/." /stage/ | ignore
        }

        # 6. Go: the toolchain without what the course never runs (the
        # compiler's own sources, tests, cgo, API lists), stripped, and the
        # lessons.
        if $t.go {
            podman cp $go_tgz $"($box):/in/go.tar.gz"
            in-box $box tar -xzf /in/go.tar.gz -C /stage/usr/local | ignore
            let prune = "cd /stage/usr/local/go && rm -rf api doc misc test src/cmd pkg/tool/linux_arm64/cgo pkg/tool/linux_arm64/fix pkg/tool/linux_arm64/preprofile && find src -name testdata -type d -prune -exec rm -rf {} + && find src -name '*_test.go' -delete"
            in-box $box sh -c $prune | ignore
            in-box $box sh -c "for f in /stage/usr/local/go/bin/* /stage/usr/local/go/pkg/tool/linux_arm64/*; do aarch64-linux-gnu-strip $f; done" | ignore
            # Settings for every go command, not only the course shell: no
            # cgo (no C compiler here), no toolchain or module downloads (no
            # network), no telemetry.
            in-box $box sh -c "printf '\\n# Go course image\\nCGO_ENABLED=0\\nGOTOOLCHAIN=local\\nGOPROXY=off\\nGOSUMDB=off\\n' >> /stage/usr/local/go/go.env" | ignore
            in-box $box sh -c "ln -sf ../local/go/bin/go /stage/usr/bin/go && ln -sf ../local/go/bin/gofmt /stage/usr/bin/gofmt" | ignore
            podman cp $gopls_bin $"($box):/stage/usr/local/bin/gopls"
            in-box $box sh -c "chown 0:0 /stage/usr/local/bin/gopls && chmod 755 /stage/usr/local/bin/gopls" | ignore
            podman cp $lessons_dir $"($box):/stage/opt/training/lessons"
            in-box $box sh -c "chown -R 0:0 /stage/opt/training/lessons && chmod -R u=rwX,go=rX /stage/opt/training/lessons" | ignore
        }
        in-box $box chown -R 1000:1000 /stage/home/user | ignore

        # 7. Identity: a distro name of its own keeps a data disk's changes
        # apart from other images, and the image id names this build.
        in-box $box sh -c $"printf '%s\\n' ($t.distro) > /stage/usr/lib/kw-distro" | ignore
        in-box $box sh -c $"printf '%s\\n' ($image_id) > /stage/usr/lib/kw-image" | ignore

        let epoch = $pins.source_date_epoch
        if not $t.go {
            # 8. Pack. zstd with 1 MiB physical clusters compresses the nu
            # binary close to plain zstd; fixed time and UUID make it
            # reproducible.
            let size = (pack $box [...$pins.erofs_opts $"-T($epoch)" --all-time] $t $image_id $dest)
            print $"packed ($size | into filesize)"
        } else {
            # 8a. Fill the build caches (Go's and gopls's) with every package
            # the lessons build, in an arm64 container (native on an arm64
            # host, qemu-user elsewhere) running the image's own toolchain,
            # gopls and lessons at the image's paths, with the image's file
            # times: the cache entries are keyed by exactly those
            # (scripts/warm-go-cache.sh).
            in-box $box sh -c $"find /stage -exec touch -h -d @($epoch) {} +" | ignore
            let warm = ($root | path join build $"($track)-warm")
            let out = ($root | path join build $"($track)-cache")
            rm -rf $warm $out
            mkdir $warm ($warm | path join home) $out
            podman cp $"($box):/stage/usr/local/go" $"($warm)/go"
            podman cp $"($box):/stage/usr/local/bin/gopls" $"($warm)/gopls"
            podman cp $"($box):/stage/opt/training/lessons" $"($warm)/lessons"
            (podman run --rm --platform linux/arm64 --network none
                --userns=keep-id:uid=1000,gid=1000 --user 1000:1000
                -v $"($warm)/go:/usr/local/go:ro" -v $"($warm)/gopls:/usr/local/bin/gopls:ro"
                -v $"($warm)/lessons:/opt/training/lessons:ro"
                -v $"($root)/scripts/warm-go-cache.sh:/warm-go-cache.sh:ro"
                -v $"($warm)/home:/home/user" -v $"($out):/home/user/.cache" -w /tmp
                $pins.warm.image sh /warm-go-cache.sh $"($epoch)")
            podman cp $"($out)/." $"($box):/stage/home/user/.cache"
            in-box $box sh -c "rm -f /stage/home/user/.cache/go-build/trim.txt && chown -R 1000:1000 /stage/home/user/.cache" | ignore
            rm -rf $warm
            # Reproducible entries: each index entry ends in the time it was
            # written (Go's cache.go: "v1 <id> <out> %20d %20d\n"); fix it.
            let fixed = ($"($epoch)000000000" | fill --alignment right --width 20)
            in-box $box sh -c $"find /stage/home/user/.cache/go-build -name '*-a' -exec sed -i -E 's/^\(v1 [0-9a-f]{64} [0-9a-f]{64} +[0-9]+ \).{20}$/\\1($fixed)/' {} +" | ignore
            # Every file at the fixed time, the caches' in 2100: Go (and
            # gopls's file cache, the same way) touches a cache entry when
            # it is older than an hour and trims entries unused for 5 days.
            # In the future, an entry is never touched (which on the
            # image's overlay would copy it into memory) nor trimmed.
            in-box $box sh -c $"find /stage -exec touch -h -d @($epoch) {} + && find /stage/home/user/.cache/go-build /stage/home/user/.cache/gopls -exec touch -h -d @4102444800 {} +" | ignore
            # 8b. The pack, keeping those times.
            let size = (pack $box [...$pins.erofs_opts $"-T($epoch)" --mkfs-time --preserve-mtime] $t $image_id $dest --packed-time $epoch)
            print $"packed ($size | into filesize)"
        }
    } catch {|e|
        podman rm --force $box | complete | ignore
        error make { msg: $e.msg }
    }
    podman rm --force $box | complete | ignore

    let size = (ls $dest | get 0.size | into int)
    let sha = (sha256-of $dest)
    { track: $track, file: $dest, size: $size, sha256: $sha, image: $image_id } | to json | save --force $"build/($track).json"
    print $"($dest) ($size | into filesize) sha256 ($sha)"
}
