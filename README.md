# Tech course

Interactive developer courses that run entirely in your browser. The page
boots a real Linux kernel compiled to WebAssembly (Linux for wasm with our
[wali-runtime](https://github.com/stormlantern-dev/wali-runtime), where
every program is a wasm module: no emulator), starts [Nushell](https://www.nushell.sh/) in it, and draws the terminal with
[ghostty-web](https://github.com/coder/ghostty-web). There is no server
behind it: the host only serves static files, and nothing you type leaves
the tab.

Three tracks, each its own site and image:

| Track | Layout | What runs in the guest |
| --- | --- | --- |
| [Nushell](tracks/nushell/) (11 lessons) | the terminal fills the page; `lesson` and `check { pipeline }` in Nushell | Nushell 0.117 compiled to WebAssembly (`wasm32-wali-linux-musl`), on Linux for wasm like the Rust track |
| [Go](tracks/go/) (28 lessons) | lesson pane, Monaco editor, terminal | Go 1.27 (`go run`, `go test`, `go vet`, `gofmt`, gopls), Go's own compiler built for WebAssembly (`GOOS=wasip1`, with a patch), with Nushell as the shell |
| [Rust](tracks/rust/) (24 lessons) | lesson pane, Monaco editor, terminal | Rust nightly (`cargo run`, `cargo test`, `cargo fmt`, clippy) compiled to WebAssembly, on Linux for wasm instead of unkernel, with Nushell as the shell |

```
keypress → ghostty-web → pty.write() ─┐
                                      ▼
            Web Workers: wali-runtime (Linux 7.1 in wasm, wasm32 user space)
                                      │  nu (+ the Rust or Go toolchain) on a disk loaded in chunks
                                      ▼
ghostty-web renders ← term.write() ← pty.output

Go, Rust:  Monaco ── save ──▶ ~/course (a CourseFS on the page, over virtio-fs) ──▶ localStorage
Go:        Monaco ◀── LSP over a second console (/dev/hvc1) ──▶ gopls serve (in the guest)
```

In the Nushell track you end your pipeline with `| check 1`, which
compares its *structured* result with the expected one. A step that fails
before it shows Nushell's own error. In the Go track
you edit files in the editor; **Run** types `go run .` into the terminal,
and **Check** (`check`) runs the lesson's hidden tests on your code with
`go test -json` and shows which pass. Your Go files are kept in the
browser, so they survive a reload. The editor completes code, shows
documentation on hover and marks errors as you type, from
[gopls](https://go.dev/gopls) running in the guest.

With a mouse, the keyboard follows the pointer: over the editor you type
code, over the terminal commands. In the terminal, selecting text copies
it (also Ctrl+Shift+C or Ctrl+Insert); Ctrl+V, Ctrl+Shift+V or
Shift+Insert pastes, and Ctrl+C stays the interrupt.

[NOTES.md](NOTES.md) has what was measured and verified, the failure
modes, and why things are built the way they are.

### The machine

Every track runs on Linux compiled to WebAssembly (the Nushell track
since v0.5.0, the Go track after v0.5.0; before, both ran on
[unkernel](https://github.com/pithings/unkernel), which emulates aarch64): Linux compiled to WebAssembly
(tombl/distro's runtime with our WALI system-call bridge,
[web/wali.js](web/wali.js)), where every program is a wasm32 module. The
whole Rust toolchain (rustc, cargo, clippy, rustfmt) and Nushell are built
for `wasm32-wali-linux-musl`; no emulator. The Nushell track's system is
our init, in a 19 kB initramfs, and nu on a disk the page fetches in 1 MiB
chunks as the guest reads it (NOTES.md, "Nushell on wali"). The lessons' crates (rand, serde,
serde_json) are in the system, so nothing leaves the tab here either.
`~/course` is a file system on the page (a virtio-fs share,
[web/course-fs.js](web/course-fs.js)), kept in localStorage like the Go
track's; the editor writes into it directly.

The machine needs SharedArrayBuffer, so the page must be cross-origin
isolated. GitHub Pages cannot send those headers, so the Service Worker adds
them (`ISOLATE` in [web/sw.js](web/sw.js)); a first visit reloads once when
it takes control. It runs in Chrome/Edge, Firefox and Safari with
cross-origin isolation (no JSPI needed).

Its system is not built here: `nu scripts/build-site.nu --track rust` takes
four inputs from the toolchain build in `build/wali/` (the runtime and
kernel, the initramfs, and the toolchain disk in chunks; see
`build-wali-track` in [scripts/build-site.nu](scripts/build-site.nu)), adds
the track's own archive (trainer, lessons, shell setup) and Monaco.
`node tests/rust.mjs` drives every lesson in a real browser. The site is
about 170 MB; a first visit downloads about 77 MB before the prompt, and the
rest of the toolchain in the background.

## Requirements

To run it: a browser with JSPI (WebAssembly JavaScript Promise
Integration): Chrome/Edge 137+, Firefox 153+, Safari 27+. Other browsers
get a page that says what is missing.

To build it: Node 24+, [Nushell](https://www.nushell.sh/) (the build
scripts are Nushell; the tests expect the same version as the image,
0.117.0). The tracks' systems are pinned archives
(`nu scripts/wali-inputs.nu fetch [--inputs wali_nushell|wali_go]`); the
Go one is built by `scripts/build-wali-go.sh` (Go's release with
`image/go-wali.patch`, built for wasip1, and its caches filled on the host;
needs bwrap, mke2fs and debugfs; NOTES.md, "Go on wali").

## Build and run

```nu
npm ci                                      # ghostty-web, monaco-editor, playwright-core (tests)
nu scripts/wali-inputs.nu fetch --inputs wali_nushell   # build/wali-nushell/ (Nushell's system, 13 MB)
nu scripts/wali-inputs.nu fetch             # build/wali/ (Rust's system, 155 MB)
scripts/build-wali-go.sh WALI_RUNTIME       # build/wali-go/ (Go's system; or fetch --inputs wali_go once published)
nu scripts/build-site.nu                    # dist/<track>/ for every track
node scripts/serve.mjs dist/go              # http://localhost:8080/
```

`scripts/build-image.nu` (unused since the Go track left unkernel) downloads unkernel's Alpine image, Nushell's
static aarch64 build and, for the Go track, Go's linux/arm64 release (all
pinned by SHA-256 in [image/pins.nuon](image/pins.nuon), cached in
`build/cache/`), extracts the image in a throwaway Debian container, adds
Nushell, [tracks/common/rootfs/](tracks/common/rootfs/) and the track's
`rootfs/`, and repacks it. For Go it also adds the toolchain (without its
own sources, tests and cgo), gopls, the lessons, and Go's and gopls's
caches: it builds, vets and tests every lesson's solution with the
image's own linux/arm64 toolchain in an arm64 container
(`scripts/warm-go-cache.sh`; on an x86-64 machine this needs qemu-user
registered in binfmt_misc, e.g. Arch's `qemu-user-static` and
`qemu-user-static-binfmt`), so a learner's `go run` takes seconds instead
of minutes. The builds are reproducible: the same inputs give the same
image bytes, except the Go image's gopls cache (`~/.cache/gopls`), whose
entries vary from build to build (`nu scripts/compare-images.nu a.erofs
b.erofs` compares two images without it; NOTES.md, "Go in the guest").

The terminal's font (JetBrainsMono Nerd Font Mono, subset to woff2) is
committed in `web/fonts/`; `nu scripts/build-font.nu` rebuilds it from the
pinned Nerd Fonts release.

`dist/<track>/` is a whole site. Apart from `index.html`, `og-image.jpg`,
`LICENSE` and `NOTICE.md`, every file sits in a directory named by a hash
of its contents (`app-<h>/`, `fonts-<h>/`, `vendor/unkernel-<h>/`,
`vendor/ghostty-web-<h>/`, `vendor/monaco-<h>/`,
`distros/course-<h>.erofs`), and `index.html` names exactly that set, so a
browser never runs files of two deploys together; `build.json` lists the
names. `--out` and `--image` build elsewhere or from another image. Copy
`dist/<track>/` to any static host. It needs HTTP Range support for the
image (every common static host has it) and no special headers (see
Hosting).

Page parameters, for testing: `?shell=sh` (a POSIX shell instead of nu),
`?worker=0` (kernel on the page's thread), `?mem=512` (guest MiB),
`?distro=URL` (another image), `?keys=1` (the touch key bar on any screen),
`?sw=0` (no Service Worker).

## Tests

```nu
nu tracks/nushell/test-lessons.nu            # every Nushell lesson's solution passes, wrong answers don't (host nu)
nu tracks/go/test-lessons.nu                 # every Go lesson: solution passes, starter builds and fails, mutants caught (host Go, downloaded once)
nu tracks/rust/test-lessons.nu               # every Rust lesson: the same, plus rustfmt and clippy (host cargo)
node tests/go.mjs [--browser firefox]        # the Go page: every lesson's starter fails and solution passes, a reload
node tests/ide.mjs [--browser firefox]       # the Go page: editor, Run, Check, gopls, files kept across a reload
node tests/nushell.mjs [--browser firefox]   # the Nushell page: every lesson in both check forms, every trainer case, a reload
node tests/nushell-memory.mjs --mem 256      # what the guest's memory limits: big tables, files in /tmp, page cache
node tests/browser.mjs --browser chromium    # the Nushell page in a real browser, with timings (also --dir for another build)
node tests/browser.mjs --browser firefox --isolate
node tests/deploy.mjs --a <old site> --b <new site>   # a deploy while the old one is cached
node tests/sw.mjs --track go [--browser firefox]      # the Service Worker: second visit and offline need no downloads
node tests/screenshots.mjs --label now      # build/look-now-*.png, desktop and 390 px
node tests/render-check.mjs                  # what the terminal draws: build/render-now.png
node tests/resize.mjs [--browser firefox]    # resizing (also during output) keeps the terminal alive and fitted
node tests/touch.mjs                         # swipe scrolling and the key bar, mobile emulation
```

The browser tests use the system's `/usr/bin/chromium` or
`/usr/bin/firefox` (Firefox over WebDriver BiDi); `--exe` picks another.

## Layout

| Path | What |
| --- | --- |
| `web/` | the page, shared by every track: `index.html`, `main.js` (boot + terminal), `ide.js` (lesson pane + editor), `lsp.js` (gopls for the editor), `style.css` |
| `image/pins.nuon` | pinned inputs of the images |
| `tracks/<track>/track.nuon` | a track: title, layout, guest memory, image identity, storage keys, link-card texts |
| `tracks/common/rootfs/opt/course/look.nu` | the terminal's look, shared: colours, Powerline prompt, `with-icons` |
| `tracks/nushell/rootfs/` | Nushell trainer and lessons (`opt/training/`), data files, config |
| `tracks/go/rootfs/` | Go trainer (`opt/training/trainer.nu`), config |
| `tracks/go/lessons/<nn>-<slug>/` | Go lessons: text, starter, solution, hidden checks ([LESSONS.md](tracks/go/LESSONS.md)) |
| `tracks/rust/lessons/<nn>-<slug>/` | Rust lessons, the same layout ([LESSONS.md](tracks/rust/LESSONS.md), with what each lesson introduces) |
| `tracks/<track>/test-lessons.nu` | the track's lesson tests |
| `web/fonts/` | the terminal's Nerd Font (woff2 subsets, OFL) |
| `scripts/` | image, cache, font and site builds, the dev server, a Node smoke test |
| `tests/` | guest and browser tests |

## Writing lessons

**Nushell:** each lesson in `tracks/nushell/rootfs/opt/training/lessons.nuon`
is a record:

```nu
{
  id: 3
  title: "Filtering rows with where"
  explanation: r#'Text. `code` is coloured, *word* is bold, and a line
starting with "> " is an example command, syntax-highlighted.'#
  assignment: "What to return."
  hint: "Shown by `lesson 3 --hint`."
  setup: "def ..."                 # optional: run before `check` in tests
  solution: "open data/services.csv | where language == \"Rust\" | get name"
  check: {
    expected: [auth, gateway, search]
    compare: exact                # exact | unordered | json | csv
    requires: some-command        # optional: a custom command that must exist
  }
}
```

`json` and `csv` lessons expect text and parse it before comparing, so
formatting does not matter.

**Go:** each lesson is a directory with `lesson.nuon`, `lesson.md`,
`starter/`, `solution/` and `check/`; three kinds of check (hidden tests,
expected output, or tests the learner writes, run against mutants). See
[tracks/go/LESSONS.md](tracks/go/LESSONS.md).

**Rust:** the same layout and check kinds, with cargo; see
[tracks/rust/LESSONS.md](tracks/rust/LESSONS.md). Its ledger says what
each lesson introduces: an exercise may only need what its lesson or an
earlier one taught.

Run the track's `test-lessons.nu` after any change, and rebuild the image.

## Progress and files

What a learner did is kept across reloads, in their own browser and
nowhere else:

- **Progress:** `{"v": 1, "passed": [1, 2], "current": 3}` in
  `localStorage` under `lessons/<track>/progress` (the course shares its
  origin with the blog, so each track uses only keys under
  `lessons/<track>/`). Inside the guest, the trainer keeps the same record
  in `~/.local/share/<track>-course/progress.json`. When a `check` passes,
  when a lesson is opened and on `lesson reset`, it prints the record as a
  private escape sequence, `ESC ] 7737 ; <track>-course ; <json> BEL`. The
  page (`web/main.js`) takes that sequence out of the terminal output
  before the terminal sees it and stores the JSON. At the next visit the
  page writes the stored record into the guest before Nushell starts.
- **Go files:** `~/course` in the guest, where each lesson's files are, is
  a `MemoryFs` on the page, mounted over 9p before the shell starts. The
  page keeps its text files (at most 64 kB each, 1 MB in all; binaries
  from `go build` are left out) in `localStorage` under `lessons/go/files`
  and puts them back at the next visit. The editor saves through the guest
  (see NOTES.md, "Files", for why), and what the guest changes
  (`lesson 3 --restart`, `gofmt -w`) shows up in the editor.
- **Bad data:** the page accepts only those shapes; the trainer drops
  lesson ids that no longer exist. Corrupt or unknown data means a clean
  start, without an error. If `localStorage` is blocked, the course works,
  without saving.
- **Forgetting:** `lesson reset` asks for confirmation, then clears the
  progress in the guest and in the browser (Go files stay;
  `lesson <nr> --restart` puts one lesson's starter files back). Clearing
  the site's data in the browser removes everything.

## Hosting

GitHub Pages cannot send COOP/COEP headers, and that is enough. unkernel
(Go) works without cross-origin isolation: it runs in a Web Worker and talks
to the page with `postMessage` instead of shared memory. wali-runtime
(Nushell, Rust) needs SharedArrayBuffer: the Service Worker adds the
headers, which takes one reload on a first visit.
Measured boot times with and without isolation are in NOTES.md. The
course needs no network inside the guest, so no Wisp proxy.

A site works under any path: every URL the page, the worker and the SDK
fetch is relative to the page, and the page adds the trailing slash when it
is opened as `.../nushell` without one. Test it locally the way the blog
serves it:

```nu
node scripts/serve.mjs dist/nushell --prefix /lessons/nushell    # http://localhost:8080/lessons/nushell/
node tests/browser.mjs --base /lessons/nushell/
node tests/browser.mjs --base /lessons/nushell
```

### Caching: the Service Worker

`web/sw.js` keeps a build's files in the browser (Cache Storage), so a
returning visitor downloads only `index.html` (a few kB) instead of the
whole course again: about 20 MB for Nushell, 90 MB for Go. It also lets a
course that was visited once start without a network. Every other file's
name changes with its content, so cached files never go stale; after a
deploy, the new `index.html` names new files, which come down once, and
the old build's are dropped after the next boot. `?sw=0` turns it off.
Details and measurements in NOTES.md, "Service Worker cache";
`node tests/sw.mjs --track go` tests it.

### Link previews

`tracks/<track>/og-image.jpg` (1200×630) is a track's card when it is
shared. `node scripts/og-image.mjs --track nushell|go` makes it from the
real course: it boots the built site (`dist/<track>/`), runs a Nushell
pipeline (Nushell) or a small program with the Run button (Go),
screenshots it and renders `tracks/<track>/og/card.html` around it, with
the blog's storm picture as background. A track with `site.og_image: null`
gets a text-only card.

Link previews need absolute URLs, but the sites are path-independent, so
the Open Graph and Twitter tags are added at build time from where a site
will be served:

```nu
nu scripts/build-site.nu --track nushell --site-url https://blog.stormlantern.nl/lessons/nushell/
nu scripts/build-site.nu --site-url-from-track     # every track, at its track.nuon site.url
```

### Page views

With a site URL, the build also adds the blog's GoatCounter loader
(`analytics` in `scripts/build-site.nu`), so the course is counted like any
other page on the blog: once per page load, under its path without the
query (`?r=`, `?sw=0` and `?distro=` are not pages of their own), and not at
all when the browser sends Do Not Track or Global Privacy Control. Local
builds, without a site URL, have no loader.

### Releases, and how the blog uses them

Pushing a tag `v*` runs [.github/workflows/release.yml](.github/workflows/release.yml),
once per track: it tests the lessons, builds the image, boots it, builds
the site, and attaches two files per track to the GitHub release of that
tag:

- `<track>-course-site.tar.gz`: the contents of `dist/<track>/` at the
  archive root (`index.html`, `app-<h>/`, `vendor/`, `distros/`, …)
- `<track>-course-site.tar.gz.sha256`: its SHA-256

The blog ([stormlantern-dev/blog](https://github.com/stormlantern-dev/blog))
serves the Nushell course at https://blog.stormlantern.nl/lessons/nushell/.
Its deploy workflow pins a release tag and the archive's SHA-256,
downloads the asset, checks it, and unpacks it into its own output; the Go
track goes to `lessons/go/` the same way:

```sh
curl -fsSLO https://github.com/stormlantern-dev/tech-course/releases/download/v0.2.0/nushell-course-site.tar.gz
echo "<sha256>  nushell-course-site.tar.gz" | sha256sum -c -
mkdir -p dist/lessons/nushell
tar -xzf nushell-course-site.tar.gz -C dist/lessons/nushell
```

(`sh`, because it runs in the blog's CI.)

### Image cache

The images only change with their inputs, so the workflow caches
`build/<track>.erofs` under a key made by
`nu scripts/image-key.nu --track <track>`: a hash of the build scripts,
the image's pins in `image/pins.nuon` (not the font), the track's
`track.nuon` (apart from its site texts) and every file under
`tracks/common/rootfs/`, the track's `rootfs/` and, for Go, its
`lessons/`. `--list` shows what it covers. A release that changes only
the page, the font or a link card restores the images instead of
building them. The builds are reproducible, so a restored image is the
same bytes a build would give (for Go: the same apart from gopls's cache,
which is equally valid either way).

The workflow also runs on pushes to `main` that touch the images' inputs,
which builds them and saves the cache there: GitHub only lets a run
restore caches from its own ref or the default branch, so a cache saved
by one tag's run would not reach the next tag.

To force a fresh build, bump `IMAGE_CACHE_VERSION` (`v1` → `v2`) in the
workflow; it prefixes the key. Updating a course on the blog means tagging
a new release here and bumping the tag and hash there.

## License

The course's own code and text: MIT ([LICENSE](LICENSE)). The sites ship
a GPL-2.0 Linux kernel, Alpine Linux packages (Go track), Nushell, Go (Go track),
Monaco Editor (Go track) and ghostty-web under their own licenses: see
[NOTICE.md](NOTICE.md).
