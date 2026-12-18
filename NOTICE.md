# Notice

The course's own code and text (`web/`, `scripts/`, `tests/`,
`tracks/`, including the Go lessons) are MIT-licensed: see
[LICENSE](LICENSE).

The built sites (`dist/<track>/`) also ship other people's software, each under its
own license. Distributing the site distributes these binaries too.

## In the page

| Component | Version | License | Source |
| --- | --- | --- | --- |
| unkernel JavaScript SDK (`vendor/unkernel/*.mjs`, Go track) | 0.3.0-261202-b033dc7 | MIT | https://github.com/pithings/unkernel/tree/v0.3.0-261202-b033dc7 |
| unkernel kernel bundle (`vendor/unkernel/unkernel.wasm`): Linux 7.3.4 with unkernel's `arch/wasm` patches, the kwemu aarch64 emulator, and a small base system (Alpine's static busybox, unkernel's tools) | 0.3.0-261202-b033dc7 | GPL-2.0-only (Linux, busybox); GPL-2.0-or-later (unkernel's own code) | same tag; kernel patches in `kernel/patches/linux`, build with `./setup.sh` |
| ghostty-web (`vendor/ghostty-web/`), including Ghostty's VT parser compiled to wasm | 0.4.0 | MIT | https://github.com/coder/ghostty-web, https://github.com/ghostty-org/ghostty |
| Monaco Editor (`vendor/monaco/`, Go track only; its AMD build without the TypeScript, CSS, HTML and JSON language services) | 0.58.0 | MIT (`vendor/monaco/LICENSE`); bundled third-party code in `vendor/monaco/ThirdPartyNotices.txt` | https://github.com/microsoft/monaco-editor |
| JetBrainsMono Nerd Font Mono (`fonts/`, subset to woff2 by `scripts/build-font.nu`): JetBrains Mono with the Nerd Fonts glyph set | Nerd Fonts 3.5.1 | SIL Open Font License 1.1 (`fonts/OFL.txt`) | https://github.com/ryanoasis/nerd-fonts, https://github.com/JetBrains/JetBrainsMono |

unkernel's own notices for third-party code are in
`vendor/unkernel/THIRD-PARTY.md`, and its licenses in
`vendor/unkernel/LICENSE` (GPL-2.0) and `vendor/unkernel/LICENSE-MIT`.

## In the Go course image (`distros/course-<h>.erofs`, through v0.5.0)

Through v0.5.0 the Go track ran on unkernel (since then it runs on Linux
for wasm: "The Go track", below). Its image was unkernel's Alpine Linux 3.24.4 image
(`alpine-3.24.4-aa1e8647561e5a49`) with Nushell, the course files, the Go
toolchain and a Go build cache made from it (compiled standard library
packages, Go's own code). Until v0.4.0 the Nushell track had such an image
too (without Go); since v0.5.0 it runs on the Rust track's system, below. No Alpine
packages are added or removed.

| Component | Version | License |
| --- | --- | --- |
| Nushell (`/usr/bin/nu`, the official static `aarch64-unknown-linux-musl` release build, symbol table stripped) | 0.117.0 | MIT (`/usr/share/licenses/nushell/LICENSE`); its Rust dependencies keep their own licenses |
| Go (`/usr/local/go`, Go track only: the official `linux/arm64` release with `api/`, `doc/`, `misc/`, `test/`, `src/cmd/`, test files, testdata and the cgo, fix and preprofile tools removed, binaries stripped) | 1.27.4 | BSD-3-Clause (`/usr/local/go/LICENSE`, `/usr/local/go/PATENTS`) |
| gopls (`/usr/local/bin/gopls`, Go track only), built from source for linux/arm64; its module dependencies (golang.org/x/*, BurntSushi/toml, fatih/*, segmentio/*, mvdan.cc/*, honnef.co/go/tools, modelcontextprotocol/go-sdk and others: `go version -m /usr/local/bin/gopls` lists them) are linked in | v0.24.0 | BSD-3-Clause (gopls and golang.org/x/*); the dependencies MIT, BSD-3-Clause or Apache-2.0, each under its own license; source: https://proxy.golang.org/golang.org/x/tools/gopls/@v/v0.24.0.zip and the versions `go version -m` lists |
| alpine-baselayout, alpine-baselayout-data | 3.7.2-r1 | GPL-2.0-only |
| alpine-keys | 2.6-r0 | MIT |
| alpine-release | 3.24.4-r0 | MIT |
| apk-tools, libapk | 3.0.9-r0 | GPL-2.0-only |
| busybox, busybox-binsh, ssl_client | 1.37.0-r31 | GPL-2.0-only |
| ca-certificates-bundle | 20261020-r0 | MPL-2.0 AND MIT |
| doas | 6.8.2-r8 | ISC |
| doas-sudo-shim | 0.2.0-r0 | ISC |
| libcrypto3, libssl3 (OpenSSL) | 3.5.9-r0 | Apache-2.0 |
| musl | 1.2.6-r3 | MIT |
| musl-utils | 1.2.6-r3 | MIT AND BSD-2-Clause AND GPL-2.0-or-later |
| scanelf | 1.3.9-r1 | GPL-2.0-only |
| zlib | 1.3.2-r1 | Zlib |
| unkernel's guest files in the image (`/usr/lib/kw*`, `/etc/profile.d/kw-*`) | 0.3.0-261202-b033dc7 | GPL-2.0-or-later |

Package versions and licenses are read from the image's
`/lib/apk/db/installed`. Alpine's sources for these packages are in
[aports](https://gitlab.alpinelinux.org/alpine/aports) (branch `3.24-stable`)
and on Alpine's distfiles mirrors; Nushell's at
https://github.com/nushell/nushell/tree/0.117.0; Go's at
https://go.dev/dl/go1.27.4.src.tar.gz.

## GPL source code

The kernel, busybox, apk-tools and other GPL-2.0 components above are
distributed in binary form. Their complete corresponding source is
available from the upstream locations listed above (unkernel at tag
`v0.3.0-261202-b033dc7`, Alpine aports `3.24-stable`).

## The Rust and Nushell tracks (`dist/rust/`, `dist/nushell/`)

These tracks run on another system than the Go track did through v0.5.0: Linux compiled to
WebAssembly, where every guest program is a wasm32 module. Nothing of
unkernel or Alpine is in them. The table is the Rust track's; the Nushell
track ships the same runtime and kernel, and instead of the initramfs and
toolchain below:

| Component | Version | License | Source |
| --- | --- | --- | --- |
| The guest's root (`distros/initramfs-<h>.cpio.gz`): only our init (PID 1) | | MIT | wali-runtime (`guest/init.c`, `guest/pack-initramfs.py`) |
| The Nushell disk (`disk/`, mounted at `/opt/wali/nu`): Nushell for `wasm32-wali-linux-musl` (the same file as on the Rust toolchain disk) and its licence (`share/licenses/nushell/LICENSE`) | 0.117.0 | MIT; its crates keep their own licences (a few MPL-2.0: colored, cssparser, cssparser-macros, dtoa-short, nucleo-matcher, option-ext, selectors) | https://github.com/nushell/nushell/tree/0.117.0, built with the toolchain recipe (stormlantern-dev/wali-toolchain); disk made by wali-runtime's `guest/mk-disk.sh` |
| The course archive (`distros/course-<h>.cpio`): the trainer, the lessons, the shell configuration and the data files | | MIT | this repository (`tracks/nushell/`, `tracks/common/`) |

The Rust track:

| Component | Version | License | Source |
| --- | --- | --- | --- |
| wali-runtime (`vendor/wali-runtime/dist/`): the page side of the machine, our WALI system-call bridge, and tombl/distro's `@lowland/kernel`, `@lowland/bytes` and `linux-guest/network.ts` | see `SOURCES.md` in that directory | MIT (`LICENSE`; tombl's: `LICENSE-tombl`) | wali-runtime; tombl/distro at `7627e66` (https://github.com/tombl/distro) |
| Linux for wasm (`vendor/wali-runtime/vmlinux.wasm`) | 7.1 | GPL-2.0-only WITH Linux-syscall-note | https://github.com/kilian-ai/linux, branch `wasm-linuxontab-7.1`, commit `f11cdab81c6436625f8be5e9dc0f70c7215fd04c`, unmodified; built with `make LLVM=1 linuxontab_defconfig vmlinux.wasm` (clang 19.1.7). The binary names this commit in its `.wali.source` section |
| The guest's root (`distros/initramfs-<h>.cpio.gz`): our init (PID 1), the cargo configuration, `lld` (the linker), the CA bundle and the crates the lessons use | | ours: MIT; lld: Apache-2.0 WITH LLVM-exception; CA bundle: MPL-2.0 (Mozilla's, unmodified); crates: MIT, Apache-2.0, Unicode-3.0, Zlib | wali-runtime (`guest/`); LLVM from the rustc source tarball below; the crates' versions in their `.cargo-checksum.json`, from crates.io |
| The toolchain (`rustdisk/`): rustc, cargo, clippy, rustfmt, rust-analyzer and Rust's standard library for `wasm32-wali-linux-musl`, Nushell, and `rust-lld` (ours) | rustc nightly 2026-12-11 (`cb1dc3302`); Nushell 0.117.0 | Rust: MIT OR Apache-2.0; LLVM: Apache-2.0 WITH LLVM-exception; Nushell: MIT; libgit2 (in cargo): GPL-2.0 with the linking exception; a few crates MPL-2.0 (colored, option-ext, im-rc, bitmaps, sized-chunks; in Nushell also cssparser, cssparser-macros, dtoa-short, nucleo-matcher, selectors) | the official `rustc-nightly-src` tarball of that date (with LLVM and every crate), with the patches in the toolchain build's `PATCHES.md`; https://github.com/nushell/nushell/tree/0.117.0; the C library: https://github.com/dlouwers/wali-musl-libc, branch `course` |
| The course archive (`distros/course-<h>.cpio`): the trainer, the lessons, the shell setup | | MIT | this repository (`tracks/rust/`, `tracks/common/`) |

The Go track (`dist/go/`, after v0.5.0) ships the same runtime pieces
as the Rust track (the wali-runtime build from its branch `go/wasip1`,
which adds WASI for Go's programs, and the same kernel), and instead of
the Rust initramfs and toolchain:

| Component | Version | License | Source |
| --- | --- | --- | --- |
| The guest's root (`distros/initramfs-<h>.cpio.gz`): only our init (PID 1) | | MIT | wali-runtime (`guest/init.c`, `guest/pack-initramfs.py`) |
| Go (`disk/`, mounted at `/usr/local/go`): the go command, gofmt and the compile, link, asm, vet, cover, test2json and buildid tools built for `wasip1/wasm`, Go's standard library sources (without `src/cmd`, tests and testdata), `pkg/include`, and a build cache of compiled standard library and lesson packages | 1.27.4 with `image/go-wali.patch` (reports `go1.27.4-wali1`) | BSD-3-Clause (`/usr/local/go/LICENSE`, `/usr/local/go/PATENTS`); the patch: BSD-3-Clause, as Go | https://go.dev/dl/go1.27.4.src.tar.gz (the source in the linux/amd64 release is the same) and `image/go-wali.patch` in this repository; built by `scripts/build-wali-go.sh` |
| gopls (`disk/`, `/usr/local/go/bin/gopls`) built for `wasip1/wasm`, with its module dependencies linked in, and its cache | v0.24.0 with `image/gopls-deterministic.patch` | as in the Go image above | as above |
| Nushell (`disk/`, `/usr/local/go/bin/nu`): the same file as on the Nushell disk | 0.117.0 | as above | as above |
| The course archive (`distros/course-<h>.cpio`): the trainer, the lessons, the shell setup | | MIT | this repository (`tracks/go/`, `tracks/common/`) |

ghostty-web, Monaco and the font are the same as for the other tracks.

The kernel is the only GPL-2.0 program in the Rust track. Its complete
corresponding source is the commit above.
