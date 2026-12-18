# Notes: what was measured and verified

(The repository was the Nushell course until 2026-12-05; it is now the
tech course, with Nushell and Go tracks. Sections before "Go in the
guest" were measured on the Nushell course, when its image was
`build/course.erofs`, its lesson test `tests/lessons.nu`, its site
`dist/`; now `build/nushell.erofs`, `tracks/nushell/test-lessons.nu`,
`dist/nushell/`.)

Facts for the README and the blog posts. Every number here was measured on
the date given, on the setup described; nothing is estimated unless it
says so. Where something was *not* verified, it says that too.

Measuring machine: x86-64 Linux (CachyOS, kernel 7.3), local server
(`scripts/serve.mjs`, no compression, no network latency). Browser numbers
are headless, driven by Playwright 1.65.2 (`tests/browser.mjs`), each run
in a fresh browser context (nothing cached).

## Versions

| Part | Version |
| --- | --- |
| unkernel (npm, kernel + SDK) | 0.3.0-261202-b033dc7 (Linux 7.3.4) |
| Guest distro | unkernel's Alpine Linux 3.24.4 image (`alpine-3.24.4-aa1e8647561e5a49`) |
| Nushell in the guest | 0.117.0, official `aarch64-unknown-linux-musl` static build |
| Go in the guest (Go track) | 1.27.4, official `linux/arm64` release |
| Monaco Editor (Go track) | 0.58.0, its AMD build |
| gopls (Go track) | v0.24.0, built from source with Go 1.27.4 for linux/arm64 |
| ghostty-web | 0.4.0 |

The task brief named unkernel v0.2.0; by 2026-12-04 npm's latest was
0.3.0-261202-b033dc7, which this uses.

## Browsers tested (2026-12-04)

| Browser | Engine version | Result |
| --- | --- | --- |
| Chromium (Arch Linux package), headless | 158.0.8127.88 | boots, `lesson 1`, right and wrong `check` work; isolated and not |
| Firefox (Arch Linux package), headless over WebDriver BiDi | 161.0 | same |
| Claude desktop app's built-in browser (Electron) | Chrome/156.0.8078.100 | boots; typed by hand: `lesson 1`, lesson rendering, `sh` spike |

No console errors in any of the 20 measured runs.

Not tested: Safari (no macOS/iOS device here), Edge, any phone, any
browser over a real network.

## Boot time

Time from navigation to nu's welcome text on screen, localhost, 5 runs
each in a fresh browser context, 2026-12-04 (`tests/browser.mjs`, results
in `build/measure-*.json` when the tests have run):

| Browser | Cross-origin isolated | Transport | Median | Runs (ms) |
| --- | --- | --- | --- | --- |
| Chromium 158 | no (GitHub Pages case) | `messages` | 862 ms | 896 871 862 806 840 |
| Chromium 158 | yes (COOP/COEP) | `shared` | 807 ms | 831 816 801 805 807 |
| Firefox 161 | no | `messages` | 897 ms | 1025 897 905 890 891 |
| Firefox 161 | yes | `shared` | 894 ms | 1065 894 889 893 898 |

Where the time goes (median page marks, Chromium 158, not isolated, ms
since the module started): ghostty-web ready 21, kernel compiled 105,
`createKernel()` resolved 138, nu spawned on its pty 412, nu's first
output 747. Firefox 161 not isolated: 12, 95, 114, 348, 731.

After the welcome text, `lesson 1` drew in about 60 ms (Chromium) and 85–105
ms (Firefox, earlier 3-run measurement); a `check` that opens the CSV took
180–186 ms in Chromium and 195–259 ms in Firefox, with one first-run
outlier of 1416 ms in Firefox.

These are localhost numbers: no network latency, no bandwidth limit, so
they measure the boot itself, not the download. Over a real connection
the download (below) dominates; not measured.

## Download size

What the server sent per boot (counted by `scripts/serve.mjs --log`,
worker requests included, identical in all 20 runs, 2026-12-04):

| File | Bytes sent | gzip -9 | brotli -q 11 |
| --- | --- | --- | --- |
| `vendor/unkernel/unkernel.wasm` (kernel) | 12,781,839 | 4,821,344 | 3,879,335 |
| `distros/course.erofs` (2 requests) | 17,924,096 | (zstd inside, does not shrink: 19.83 MB gzip for the earlier 19.9 MB image) | |
| `vendor/unkernel/_chunks/core.mjs` | 1,084,312 | 292,549 | 237,497 |
| `vendor/unkernel/web.mjs` | 688,971 | 222,549 | 178,609 |
| `vendor/ghostty-web/ghostty-web.js` (ghostty's wasm is inlined) | 681,918 | 192,901 | 156,481 |
| page (`index.html`, `main.js`, `style.css`, a 41-byte stub) | 7,216 | not measured | |
| **total** | **33,168,352** | | |

The image's 17,924,096 bytes are the 17,661,952-byte image plus a
262,144-byte head read (see The image). A host that gzips JS and wasm
would send about 23.5 MB (sum of the gzip column, the image as is, and the
page uncompressed); that is arithmetic from the table, not an observed
transfer. Whether GitHub Pages compresses `application/wasm` is not
verified.

## Hosting: cross-origin isolation is not needed

- unkernel runs in a Web Worker without `SharedArrayBuffer`: with
  `worker: true` on a page that is *not* cross-origin isolated, the SDK
  falls back to `postMessage` (`vm.transport` is `"messages"`); on an
  isolated page it uses shared memory (`"shared"`). Both boot and run the
  course (measured above, Chromium and Firefox).
- The kernel also runs on the page's own thread (`?worker=0`, transport
  `"inline"`): Chromium 158, welcome text after a median of 880 ms over 3
  runs (2026-12-04). The worker is the default so that a busy guest does not
  freeze the page.
- What isolation would add: several guest CPUs (`cpus` > 1 needs a
  cross-origin isolated page and a worker, per unkernel's README). The
  course runs one CPU.
- So GitHub Pages, which cannot set COOP/COEP headers, is enough. Not
  verified yet: an actual deployment to Pages (whether Pages compresses
  `application/wasm`, and its caching).
- The guest needs no network, so no Wisp proxy. The page passes no `net`
  option, and unkernel's networking is off unless one is passed.

## Hosting under a subpath (the blog: /lessons/nushell/)

- Every URL the page fetches is relative to the page: the import map and
  assets (`./…`), unkernel's kernel (resolved from its own module URL), its
  workers (inlined as blob URLs), and the image (`new URL("./distros/…",
  location.href)`). ghostty-web's wasm is inlined as a data URL; its
  fallback `/ghostty-vt.wasm` is absolute but was never requested.
- Opened without the trailing slash (`/lessons/nushell`), relative URLs
  resolve one level up. The page adds the slash itself (`location.replace`)
  and only then adds its stylesheet and module, so the preload scanner
  cannot fetch them from the wrong place: before that change the server
  logged 404s for `/lessons/style.css` and `/lessons/main.js`.
- Verified 2026-12-04 with `scripts/serve.mjs --prefix /lessons/nushell`
  (which, like a host without directory redirects, also answers the
  no-slash path) and `tests/browser.mjs --base ...`, which fails on any
  404: Chromium 158 at `/lessons/nushell/`, `/lessons/nushell` and `/`,
  Firefox 161 at `/lessons/nushell`; all booted, ran the lesson checks and
  the narrow-viewport check, with no 404s and no console errors.
- Largest file in `dist/`: the course image, 17.6 MB, so far below GitHub's
  100 MB per-file limit. The release archive (`tar | gzip -9` of `dist/`)
  is 23.5 MB and byte-identical between two packings.

## Image cache in CI (2026-12-04)

- Key: `course-image-<IMAGE_CACHE_VERSION>-<nu scripts/image-key.nu>`.
  Checked locally: the key stays the same after editing `web/main.js`,
  `web/style.css`, `web/index.html`, `README.md`, or the font pin; it
  changes after editing `lessons.nuon`, the hidden
  `.config/nushell/config.nu`, `data/services.csv`,
  `scripts/build-image.nu`, the mkfs options in `pins.nuon`, or adding a
  file under `image/rootfs/`.
- Same inputs, same bytes: two local builds were identical (`cmp`), and
  the image the v0.1.1 release workflow built on GitHub's runner was
  byte-identical to the local build of the same commit (SHA-256
  `bfd35d016a4fb499f3dd890e904140233fd4327a309fcdec90241a2a63cebae6`).
  So a cache hit gives the image a build would. (The Go image: apart from
  gopls's cache, see "Go in the guest".)
- Not yet verified: a real cache hit in CI (needs a push).
- The Go leg runs on GitHub's arm64 runner (`ubuntu-24.04-arm`, free
  for public repositories), where the cache warm-up container runs
  natively; the Nushell leg stays on x86-64. The builder container is
  pinned by its multi-arch index digest, so it is the same Debian release
  and packages on both.

## Deploys and cached files (2026-12-04)

- **Seen live** (after v0.1.2 went out, in Claude's in-app Chromium, on a
  browser that had loaded v0.1.1): the first reload failed with "distro:
  …/distros/course.erofs … server does not support Range requests" (under
  `astro preview`: "range 0-262143: longer than asked"); a second reload
  booted but showed 0/11 although localStorage held
  `{"v":1,"passed":[1,2],"current":3}`. The `main.js` that ran came from
  the browser cache (transferSize 0) and was v0.1.1's, without progress
  code; a no-store fetch returned the new one; `unkernel.wasm` revalidated
  (304).
- **Cause:** Pages sends `Cache-Control: max-age=600` and an ETag that
  changes with every deploy. For 10 minutes after a deploy a returning
  browser mixes cached old files with new ones. The image changed size
  (17,661,952 → 17,657,856 bytes), so cached and new range reads of the
  same `distros/course.erofs` disagreed, and an old `main.js` ran against
  the new image. Not specific to v0.1.2: every deploy could do this.
- **Fix:** every file the page loads, apart from `index.html`, has a name
  that changes with its content. `scripts/build-site.nu` puts each
  component in a directory named by a hash of its files, so relative
  imports inside keep working (unkernel loads its wasm and chunks from
  next to its own module): `app-<h>/` (`main.js`, `style.css`),
  `fonts-<h>/`, `vendor/unkernel-<h>/`, `vendor/ghostty-web-<h>/`, and
  the image as `distros/course-<h>.erofs`. `index.html` names exactly one
  such set: the importmap entries, the stylesheet and module its loader
  adds, and `<meta name="course-distro">`, which `main.js` boots from;
  `<meta name="course-build">` and `build.json` carry the build id.
  `og-image.jpg`, `LICENSE` and `NOTICE.md` keep their names. A browser
  can now only run one build's files together: an old cached
  `index.html` names old files, which either all come from its cache or
  are missing.
- **Recovery:** when the page's script fails to load, or the boot fails
  with a missing file or a range or size error, the page reloads once
  from the server with a one-off `?r=<time>` (which also gets past a
  cached `index.html`); with `?r=` present it does not reload again, and
  after a good boot the marker is removed from the address bar. A URL
  marker instead of sessionStorage, so it also works where storage is
  blocked.
- **Tests** (`tests/deploy.mjs`; `scripts/serve.mjs --pages-cache` sends
  `max-age=600`, an mtime-size ETag, `Last-Modified`, and 304), each
  serving A under `/lessons/nushell/`, then swapping to B in the same
  browser context, with progress stored:
  - A = a hashed build with the v0.1.1 image (17,657,856 bytes) and a
    changed `main.js`, B = this build (image 17,661,952 bytes). Reload:
    boots B, 2/11 restored, no console errors. Navigating again (cached A
    `index.html`): A's image is gone (404), exactly one recovery reload,
    boots B, 2/11. Chromium 158 and Firefox 161: passed.
  - A = the real v0.1.1 release (unhashed). Reload: boots B, 2/11, no
    console errors, Chromium 158 and Firefox 161.
  - A deploy whose own `index.html` names a missing file: one reload,
    then "could not load the course's files; reload the page to try
    again", no loop (Chromium 158 and Firefox 161).
- **Not covered:** a browser that cached v0.1.2's or an older
  `index.html` less than 10 minutes before the first deploy with this
  fix can still fail once when it navigates there: that old page has no
  recovery code (in the test, navigating with the v0.1.1 `index.html`
  cached showed the old error). It clears when the cache expires, or with
  a hard reload. Not tested: Safari, a deploy landing while a page is
  loading, and an HTTP cache that keeps parts of an image (range
  responses) longer than the rest.

## Lesson progress across reloads (2026-12-04)

- Stored: `{"v": 1, "passed": [ids], "current": id or null}` in
  `localStorage` under `lessons/nushell/progress` (the course shares the
  blog's origin, so it uses only this key). Nothing else, and it never
  leaves the browser.
- Guest to page: the trainer prints `ESC ] 7737 ; nushell-course ; <json>
  BEL` when a check passes, when a lesson is opened (so `current` follows
  the learner, not only passes: a small change to the brief, so that
  coming back resumes where they were reading) and on `lesson reset`. The
  page strips these sequences from the pty bytes (tested at every split
  point and byte by byte) before ghostty-web sees them. ghostty-web 0.4.0
  would ignore them anyway: written to the terminal directly, `A` +
  OSC 7737 + `B` showed `AB`, with BEL and with ST.
- Page to guest: at boot, before nu starts, the page writes the stored
  record to `~/.local/share/nushell-course/progress.json` with `vm.exec`.
  A file, not the read-only 9p mount from the split research, because the
  trainer updates it.
- Validation: the page accepts only the shape above (positive integer
  ids); the trainer drops ids of lessons that no longer exist. Bad data
  means a clean start without a message.
- Tests (`tests/browser.mjs`, Chromium 158 and Firefox 161, all passed):
  passing lessons 1 and 2 stores `{"v":1,"passed":[1,2],"current":3}`;
  after a reload the prompt shows `2/11` and `lesson` says "Continue with
  lesson 3"; `lesson reset` (confirmed) gives `0/11`, also after a
  reload; seeded corrupt JSON, version 2 and wrong types boot to `0/11`,
  and `passed: [1, 99], current: 42` to `1/11`; with `localStorage`
  throwing, the course boots and a check passes (`1/11`), with no page
  errors; the OSC never appears as text; no console errors. Also passed
  under `/lessons/nushell/` in Chromium.
- Boot time after the change, 3 runs each: Chromium 158 921–1,004 ms,
  Firefox 161 1,062–1,247 ms to the welcome text (single runs while the
  machine was busy measured up to 4.1 s; not representative).
- Not verified: Safari, private-browsing modes with real quota limits,
  and two tabs open at once (the last tab to save wins).

## Research: course content apart from the image (2026-12-04, not built)

Goal: a base image (Alpine + Nushell, changes only with its pins) and a
small course bundle (trainer, lessons, config, data) that changes often,
so a returning visitor does not download the image again after a lesson
update. Sources: unkernel 0.3.0's README and type declarations
(`node_modules/unkernel/dist/*.d.mts`), and tests in a scratch page.

| Option in unkernel 0.3.0 | Works? | Evidence |
| --- | --- | --- |
| `mounts` (host file system over 9p on vsock; plain object tree or `MemoryFs`) | **yes** | Scratch page, Chromium 158, worker mode, not cross-origin isolated: a 27.6 kB JSON bundle turned into an object tree and mounted read-only at `/opt/course`; `mount` shows `kw9p:fs1 on /opt/course type 9p (ro,…)`; the course user reads it; `check 1` passes when run from the mounted trainer and data; writes fail; `createKernel` resolved in 178 ms with the mount in place |
| Writing files after boot (`vm.exec("sh", ["-c", "cat > f"], { input })`) | yes | used for the Kitty graphics test; files land in the in-memory overlay; needs one exec per file (or a tar), before nu is spawned |
| A second block device (`disks`, e.g. `{ kind: "http", url }`) | possible, not tried | `CreateKernelOptions.disks` takes HTTP disks; the guest must mount it as root (`vm.exec(..., { user: "root" })`), and the bundle would need its own file system image build: more moving parts than `mounts` |
| Another initramfs (`initrd`) | no | the bundled initramfs is unkernel's base system that boots the distro (`initrd` doc: "Default: the one bundled into the kernel"); replacing it replaces the base |
| Kernel command line / environment | no (for files) | `cmdline` and spawn `env` carry short strings, not tens of kB of files |
| Distro as bytes or a `BlockDevice` | possible, not tried | `DistroSource = string \| URL \| DiskSpec \| BlockDevice`; would let the page feed the image from its own cache, but in worker mode disks are passed as specs the worker builds |

**How GitHub Pages caches** (blog.stormlantern.nl, measured 2026-12-04
with curl): every file gets `Cache-Control: max-age=600`; the ETag is
`"<mtime hex>-<size hex>"` (e.g. `6b129628-10d8000`: mtime 2026-12-04
10:30:00, the deploy time, not the archive's fixed mtime); a request with
`If-None-Match` gets `304`; Range requests get `206`; `unkernel.wasm` is
sent gzipped (4,888,508 bytes). Inferred, to be confirmed after the next
blog deploy: since the ETag is the deploy time, every redeploy changes
every ETag, unchanged files included. A lesson update needs a blog deploy
(a new pin), so after it a returning visitor re-downloads every file whose
10-minute cache expired, whatever its name. A content-hashed name alone
buys nothing on Pages: the HTTP cache still expires after 600 s and
revalidates by ETag.

**Bytes for a returning visitor after a lesson-only update** (gzip where
Pages compresses; image and kernel are what the release ships):

| Setup | Downloaded | Notes |
| --- | --- | --- |
| Today (one image) | about 24 MB | image 17.9 MB (incl. a 256 KiB head read), kernel 4.9 MB, JS 0.7 MB, fonts 0.44 MB |
| Split, Pages HTTP cache only | about 24 MB | the redeploy changes all ETags (inferred), so nothing revalidates to 304 |
| Split, plus an app-level cache of hashed files (a Service Worker serving image, kernel, vendored JS and fonts cache-first from Cache Storage, with Range support) | about 15 kB | page, `main.js`, CSS and the 8.8 kB gzipped bundle |

**Recommendation:** base image plus a course bundle mounted with
`mounts` (it works today, read-only, no guest changes beyond a stub
`config.nu` that sources `/opt/course/config.nu` and a `~/data` symlink),
and a Service Worker that caches content-hashed files forever. The split
alone gains nothing on Pages; the Service Worker is what turns the hashed
names into a saving.

**Risks:** whether unkernel's workers (created from blob URLs) have their
fetches intercepted by the page's Service Worker is not verified, and the
image is read with Range requests, which the Service Worker must answer
from the cached file. A broken or stale Service Worker can pin visitors to
an old version (needs a versioned cache and a clear update path). The
bundle must match the base (Nushell version): carry the base image's hash
in the bundle's manifest and refuse a mismatch. The 9p mount reuses
metadata for up to 1 s (read-only here, so harmless). Mounts add a vsock
round trip per file open (not measured for the course's few files).

## Go in the guest (2026-12-05)

The Go track runs the official Go 1.27.4 `linux/arm64` release in the
same emulated aarch64 user space as Nushell (unkernel's kwemu, with its
JIT tier). Measured in Node (unkernel's SDK, one CPU), x86-64 host.

**Timings in this section are single runs on a machine that was busy at
the time (it is also a CI build agent, and image builds ran alongside):
they show the order of magnitude, not a benchmark.** What is verified is
function: what works, and that it does with no errors.

**First spike** (toolchain mounted from the host over 9p into the stock
course image, 1024 MiB, empty build cache; `build/spike/`):

| Step | Time |
| --- | --- |
| `go version` | 94 ms |
| `go run .` (hello world, cold cache: compiles `fmt` and its dependencies, runtime included) | 215.7 s |
| `go run .` again, unchanged | 1.1 s |
| `go test ./...` (cold for `testing`) | 225.9 s |
| `go test -count=1` again | 3.6 s |
| `go vet ./...` (cold) | 30.1 s |
| `gofmt -l .` | 38 ms |

So the compiler works, and the cost is building the standard library:
about 70x slower than native here. With a warm cache, an edit costs only
the learner's own package. Second spike, a fresh VM with the saved cache
restored (512 MiB is enough): `go run .` after an edit 2.0–2.3 s,
`go build` 2.5–2.7 s, `go test -count=1` after an edit 3.9–5.2 s, the
binary itself 5 ms. The cache is portable between VMs: same toolchain,
same paths, same settings.

**So the image carries a build cache.** `scripts/warm-go-cache.sh`
builds the allowed standard library packages (tracks/go/LESSONS.md) and
builds, vets and tests every lesson's solution with its hidden checks,
then runs `gopls check` on every solution. Until 2026-12-06 this ran
inside the guest (a first pack of the image booted in Node); it now runs
in an arm64 container (native on CI's `ubuntu-24.04-arm` runner,
qemu-user on a PC) with the image's own `/usr/local/go` (pruned,
stripped, its go.env), its gopls and its lessons, at the image's paths
and file times, as uid 1000 with `HOME=/home/user`: what the cache keys
depend on. Checked in the guest on the result: `go build -x` in a fresh
`~/course/<lesson>` compiles only the lesson's own package (lessons 1, 6
and 27), `go vet -x` compiles nothing, and `tests/guest.mjs --track go`
passes. Warming took about 12 min under qemu on a busy machine (about
20 min in the guest). Cache keys depend on the exact settings, so they
are fixed for every go command in `/usr/local/go/go.env`
(`CGO_ENABLED=0`, `GOTOOLCHAIN=local`, `GOPROXY=off`, `GOSUMDB=off`), not
only in the shell. (The spike showed
the cost of a mismatch: switching on `-trimpath` rebuilt everything,
230 s.) Measured with lessons 1–2 only: warming 864 s (std packages
including `net/http`, then 53 s and 66 s for the two lessons), cache
107 MB.

**Keeping the cache valid.** Go touches a cache entry's mtime when it is
more than an hour old, and trims entries unused for 5 days, once a day,
going by `trim.txt` (`cmd/go/internal/cache/cache.go`). In an image whose
files all date from the build, the first would copy every entry a build
reads from the read-only erofs layer into the in-memory overlay, and the
second would delete most of the cache on first use. The image therefore
keeps per-file times (`mkfs.erofs --mkfs-time --preserve-mtime`): every
file at the build epoch, the cache's at 2100-01-01, which is never "older
than an hour" and never "unused for 5 days"; and `config.nu` writes the
current time into `trim.txt` at startup. For reproducible bytes the time
field at the end of each index entry (`v1 <id> <out> <size> <time>`) is
set to the build epoch, and `trim.txt` is left out.

**Reproducible entries (2026-12-06).** That was not enough: the same
inputs gave different Go images on GitHub's runner and locally (image
`gocourse-0.117.0-be14a178d3614a51`, SHA-256 `4dd1f006…` vs
`ebb464a2…`), and two local builds differed too, while the Nushell image
matched. Diffing the caches of two builds: every shared entry was
identical apart from that time field, but about 17 small entries had
different keys or existed in only one build. They were the go command's
module index (`go index v2`) for the lessons' work directories
(`/tmp/warm/<lesson>`), whose key hashes the name, size and mtime of
every file in the directory (`GODEBUG=gocachehash=1` shows it), and
which skips a directory with a file changed in the last ~2 s. Two things
varied: the copied lesson files carried the copy time, and in a lesson
with one main package `go build ./...` writes the executable (`hello`)
into the directory, so the `go vet` and `go test` runs after it indexed
a fresh mtime, or skipped the directory. Now `warm-go-cache.sh` sets
every work file to the build epoch and builds with `go build -o
/dev/null ./...`, so nothing is written there. gopls's work directories
(`~/course/<lesson>`) get the same epoch times.

With that, two builds gave identical Go build caches, but gopls's file
cache still differed. Its `analysis` (facts) and `typerefs` values
encoded Go maps in random iteration order (same size, same names,
different order): `typerefs`' `encode()` ranges over a map (upstream's
comment there: "move sort to encoder. Determinism is good"), and the
analysis summary's `actionMap` is written by gopls's frob codec in map
order. goimports's index has a random number in its name and a time
inside. The other kinds (export data, xrefs, method sets, tests,
diagnostics; 231 entries each) were identical. Dropping `analysis` and
`typerefs` made the image reproducible but cost the editor 2.5–3.5 s on
the first completion (`tests/ide.mjs`, Chromium, back to back: 2.8 s
with them, 5.3 s without; issue #3).

So the image's gopls is built from the pinned module source with
`image/gopls-deterministic.patch`: frob writes map entries sorted by
their encoded key, and typerefs encodes its classes sorted by name (the
decoder sorts anyway, so the order carries no meaning). Two warm runs of
the patched gopls then gave identical `typerefs`; `analysis` still
differed, and not only in order: the set of facts depends on the order
gopls analyses packages in (one run had a `ptrtoerror` fact for
`crypto/internal/fips140/aes.KeySizeError`, the other not), and an
analysis key covers its dependencies' results. The warm step therefore
leaves out the `analysis` entries (and the values only they used) and
`~/.cache/goimports`; gopls computes them in the guest when needed.
Everything else in gopls's cache, `typerefs` included, was identical
across the two runs (11 MB).

The last difference was mkfs.erofs's own: with `--mkfs-time
--preserve-mtime` every file keeps its time, but the packed file
(`-Efragments`' shared tail fragments, an internal inode) gets the
wall-clock time of the build; two builds with identical caches (c1, c2)
differed in exactly those 12 bytes (`dump.erofs --nid=<packed nid>`).
The Nushell image never had this, since `--all-time` gives every inode the
fixed time. `pack` in `build-image.nu` now sets that inode's mtime to the
build epoch after mkfs (`--packed-time`; the superblock checksum covers
only the superblock). With that, c1 and c2 were byte-identical.

That still left gopls's cache: two full builds of the final branch (d1,
d2) differed only inside `~/.cache/gopls`, where d2 had cached one more
package (`internal/syscall/execenv`). Six more gopls-only warm-ups (three
with `GOMAXPROCS=1`) showed that both the set of packages gopls
type-checks (`internal/syscall/unix`, `internal/syscall/execenv` some of
the time) and the keys of some packages (`crypto/internal/fips140/aes`,
`crypto/elliptic`: the same content under different keys) vary between
runs, single-threaded or not. That is deeper than map order. Without the
cache the first completion is ~11 s; with it (d1) 2.3–2.5 s in Chromium,
3.3 s in Firefox, the same as before (issue #3). Decided 2026-12-06: keep
the cache. **So the Go image is reproducible except `~/.cache/gopls`**:
`nu scripts/compare-images.nu a.erofs b.erofs` compares two images by
every path's type, mode, owner, size, link target, a file's mtime and
SHA-256, and the distro header (apart from its size fields), with that
directory left out; d1 and d2 were the same that way, and differed only in
gopls files with `--with-gopls`. A cached image in CI is as good as a
fresh build: same inputs, and only the selection of gopls's cached
results differs.

Across architectures: the same tree packed by the pinned builder on amd64
and on arm64 (qemu) gave images of the same size that differed only in
one directory's mtime, the extraction time of that test's own tree;
mkfs.erofs itself gives the same bytes on both.

**Toolchain size.** The release unpacks to 271 MB: `src/` 157 MB,
`pkg/tool/` 66 MB, `bin/` 19 MB. The image drops `src/cmd/` (the
toolchain's own sources), test files and `testdata/` (the go command
reads only the non-test sources of a package to compute its cache key),
`api/`, `doc/`, `misc/`, `test/`, and the `cgo`, `fix` and `preprofile`
tools, and strips the binaries (the release's tool ids come from its
version, not the binary, so stripping does not change cache keys).

**The image:** 80.5 MB with all 28 lessons and gopls (2026-12-06, d1;
before gopls 70.6 MB; Nushell's is 17.6 MB): the toolchain, gopls (28 MB)
plus a 119 MB Go build cache and a 10.3 MB gopls cache, zstd level 22.
Until 2026-12-05 (in-guest warming): 70.6 MB; warming took 1,411 s
(69.1 MB and 107 MB with lessons 1–2 only). Every lesson's solution also
passed `check` inside the guest for lessons 17 (four mutants, 19.6 s),
19, 21, 23, 26, 27 (`net/http`) and 28 (5–7 s each). Booted in Node from that
image (`tests/guest.mjs --track go`): `createKernel` 53 ms, welcome text
0.6 s after spawn, `lesson 1` 183 ms, a failing `check` 2.9 s, `go run .`
1.8 s, a passing `check` 2.3 s, `go test` 1.2 s, `check` of lesson 2
4.2 s.

**In the browser** (`tests/ide.mjs`, headless, localhost): passed in
Chromium 158 and Firefox 161 (over WebDriver BiDi), on the trial image
and in Chromium again on the full one. Chromium on the trial image: welcome text 1.8 s after navigation, lesson 1 in the editor
at 2.0 s; a failing Check 4.1 s, Run 3.1 s, a passing Check 4.1 s (the
times include saving through the guest and typing the command); after a
reload, progress and the edited `main.go` back in 2.8 s; no console
errors.

## Files: the Go editor and ~/course (2026-12-05)

- `~/course` is a `MemoryFs` on the page, mounted with `vm.mount()` before
  nu starts; it works with the kernel in a worker (the 9p server runs on
  the page). Files the guest writes appear in the MemoryFs at once
  (`onChange` fires; checked in Node and Chromium).
- **The other way is late:** a file the page writes into the MemoryFs is
  not seen by the guest at first. In Node: after a host write, `cat` in
  the guest still printed the old content (also after a shrink), and
  after 2.5 s the new one. The mount has `metatimeout=1000`, `cache=0x3`
  (`/proc/mounts`): the guest keeps attributes and pages for up to a
  second. A Run right after a save would build the old code.
- So the editor saves *through the guest*: `vm.exec("sh", ["-c",
  'cat > "$1"', ...], { input })`, which the guest's own page cache sees
  at once, and which lands in the MemoryFs over 9p like any guest write.
  Run and Check save every open file first, then type the command.
- The page keeps the MemoryFs's text files in `localStorage`
  (`lessons/go/files`, debounced 0.5 s; files over 64 kB, binary files
  such as `go build` output, and anything past 1 MB in all are left out)
  and fills a new MemoryFs from it before mounting at the next boot.
- Guest changes to an open file (`lesson 3 --restart`, `gofmt -w`) reach
  the editor through `onChange` (debounced 250 ms); a change that is the
  page's own save is recognised by its content and ignored, so typing is
  never overwritten by an echo of an older save.

## gopls in the editor (2026-12-06)

- gopls v0.24.0 cross-compiles for linux/arm64 with the host Go
  (`CGO_ENABLED=0`, 28 MB stripped) and runs in the guest as is. The page
  starts it with `vm.spawn(..., { pty: false })` and speaks LSP over the
  pipes (web/lsp.js); no pty, so no line discipline in the way.
- Probe in Node, cold cache, lesson-1-size module importing fmt:
  initialize 0.5 s; the first completion after `fmt.` 10.7 s (gopls
  type-checks fmt and its dependencies from source under the JIT); the
  next 25 ms; hover 0.6 s; diagnostics arrive. Peak RSS 149 MB of the
  768 MiB guest. Indicative only (busy machine).
- So the image build warms gopls's cache too: scripts/warm-go-cache.sh
  runs `gopls check` on every lesson's solution under ~/course/<slug>
  (where the page has the files) and ships ~/.cache/gopls with the Go
  build cache, mtimes in 2100 for the same reason: gopls's file cache
  also touches entries older than an hour and deletes those unused for 5
  days (internal/filecache).
- Each lesson directory is a module; gopls (rooted at ~/course) makes a
  view per go.mod of the open files. The editor sends the full text on
  every change (files are small), so completion sees unsaved text.
- Completion items carry `additionalTextEdits`: completing `strings.Fields`
  without the import adds `import "strings"`.
- Started 1.5 s after the shell's first prompt, not on touch devices
  (memory; `?lsp=1` forces it), `?lsp=0` turns it off; without gopls in
  the image or when it exits, the editor just has no completion.

## Focus and the clipboard (2026-12-06)

- With a mouse (`(hover: hover) and (pointer: fine)`), entering the editor
  or terminal pane moves the keyboard there (`pointerenter`), except
  while a button is held (a selection dragged across) or the lesson menu
  has the focus. Touch keeps tap-to-focus.
- ghostty-web 0.4.0 already copies a selection on mouse-up and on a
  double click (navigator.clipboard, so a secure context: localhost or
  https), lets Ctrl/Cmd+V (and Ctrl+Shift+V) through to the browser's
  paste, and its right-click menu has Copy and Paste. Added in main.js:
  Ctrl+Shift+C and Ctrl+Insert copy, Shift+Insert pastes
  (`clipboard.readText()`; Firefox asks with a small Paste button).

## Service Worker cache (2026-12-05)

`web/sw.js` keeps a build's files in Cache Storage, as recommended in
"Research: course content apart from the image" above (without the
split: each track still has one image).

- **What it serves:** the content-hashed files (`app-<h>/`, `fonts-<h>/`,
  `vendor/<name>-<h>/`, `distros/course-<h>.erofs`) cache-first; a name
  never means other bytes. `index.html` network-first, asked of the
  server (`cache: "no-cache"`, a 304 when unchanged; a reload stays
  unconditional), with the cached copy when there is no network.
- **Ranges:** the image is read with Range requests. The cache holds the
  whole file and a range is cut from it (206). On a miss the whole file is
  fetched once, without a Range, and every range waits for that download.
- **The kernel worker's fetches go through it:** unkernel's workers are
  blob-URL workers, and the open question in the research was whether the
  page's Service Worker sees their requests. It does (Chromium 158 and
  Firefox 161): with the worker in control, the server saw the kernel and
  the image fetched once on a first visit and not at all on the next.
- **Registration:** `index.html` registers it and waits (at most 3 s) until
  it controls the page before loading `main.js`, so the first visit's
  downloads already fill the cache. A hard reload is never controlled, and
  then the page does not wait. Without Service Workers (`?sw=0`, private
  windows where they are off) the page works as before.
- **Old builds:** after a good boot the page sends the worker its build's
  directories (`<meta name="course-files">`), and the worker drops other
  files in its scope.

Measured with `tests/sw.mjs` (served under `/lessons/<track>/` from a
local server, logged per response, single runs on a busy machine;
2026-12-05):

| Track, browser | First visit | Second visit | Offline | New build (another image) |
| --- | --- | --- | --- | --- |
| Nushell, Chromium 158 | 15 requests, 33.4 MB | 1 request (`index.html`), 7 kB | boots, 0 requests | `index.html` + the new image (17.7 MB); old image dropped |
| Go, Chromium 158 | 23 requests, 89.8 MB | 2 requests (`index.html`, `sw.js`), 12 kB | boots | `index.html` + the new image (70.6 MB); old image dropped |
| Go, Firefox 161 | the same | the same | boots | the same |

`tests/deploy.mjs` (a deploy while the old build is cached, Pages-like
cache headers) passes in both browsers with the worker. Case 2 (navigating
with the old `index.html` in the HTTP cache) now boots the new build
directly, with no recovery reload: the worker asks the server for
`index.html`. Without the `no-cache` the old build kept booting after a
deploy (its files were all in the worker's cache).

Not verified: GitHub Pages itself (the worker needs HTTPS there, which
Pages has), Safari, storage pressure (the browser may evict the cache; the
next visit then downloads again), two tabs of different builds at once.

## Rust on LinuxOnTab 2.0 (2026-12-12, in progress)

**Plan (decided 2026-12-12):** build our own Rust toolchain (rustc with
LLVM, cargo, rust-lld, a sysroot with libtest) for `wasm32-wali-linux-musl`
and run it on LinuxOnTab 2.0. The unkernel measurements below are the
comparison baseline, not the plan.

The question was whether a Rust track can run like the Go track, but on
LinuxOnTab, with rustc and cargo (and ideally rust-analyzer) compiled to
wasm against a musl userland. Measured on the machine above (16 threads,
load average 3–4 from other work, so single runs show the order of
magnitude, not a benchmark), 2026-12-12. Nothing here was built into the
course.

**Answer: not on LinuxOnTab as it is today.** Its published Rust
toolchain compiles, but cannot run any child process, so it can neither
link a program nor be driven by cargo, and it has no `libtest`. The
official Rust toolchain on unkernel, the kernel the course already uses,
does all of it: `cargo run`, `cargo test`, clippy, rustfmt and
rust-analyzer.

### Why spawning fails, and a fix that works (2026-12-12)

Read from the kernel (`kilian-ai/linux`, branch `wasm-linuxontab-7.1`,
`arch/wasm/kernel/fork.c`) and the runtime's worker
(`next.linuxontab.com/linux-dist-7.1/dist/worker.js`, its WALI bridge
`src/lot/wali-bridge.js`), then tested in the live runtime:

- The kernel's `clone` refuses a copy (no `CLONE_VM`) with `-EOPNOTSUPP`
  when another task shares the address space (`mm_users > 1`): it cannot
  snapshot wasm memory while other workers run. A `CLONE_VM` clone is
  allowed: the child runs on a new worker sharing the memory.
- wali-musl's `posix_spawn` clones with `CLONE_VM|CLONE_VFORK|SIGCHLD`,
  and Rust std uses `posix_spawn` on this target (cargo's spawns showed
  up as such). The worker strips `CLONE_VM` from that clone when the
  module is asyncified and does not export `__lot_clone_sets_sp`, which
  turns it into a copy. Traced with `WALI_DEBUG=1`: cargo's spawns
  succeeded (pids 191–197) while it had no other thread alive, and the
  one made while thread 198 ran returned -95. So the published `cargo.wasm`
  is asyncified, and it fails exactly when it is multi-threaded, which
  rustc always is (the compiler runs on a second thread).
- **So asyncify does not help rustc or cargo; it is what breaks them.**
  A non-asyncified module keeps `CLONE_VM`. But the bridge's `__clone`
  ignores the stack argument, and the child's fresh instance starts with
  the module's initial `__stack_pointer` and `__tls_base`. That is the main
  thread's stack (the target links with `--stack-first`) and the main
  thread's TLS, both still in use.
- **The fix, in the libc:** wali-musl's `__clone` becomes a C wrapper
  (`src/thread/wasm32/clone.c`, `__wali_clone_entry.s`) that puts the
  stack pointer and the caller's TLS base on the child stack. Its entry
  point installs both before any C code runs, as tombl's musl
  `clone.c` does, and exports `__lot_clone_sets_sp` so the worker keeps
  `CLONE_VM` even for an asyncified module. (Branch `lot-clone-sp` of a
  local wali-musl clone at WALI's pinned 243ec00; not published.)
- **Test, live LinuxOnTab 2.0** (headless Chromium): a Rust program built
  on the host with nightly 1.102.0 (`cb1dc3302`, 2026-12-11),
  `-Zbuild-std=std,panic_abort --target wasm32-wali-linux-musl`, against
  that libc, WALI's prebuilt `libclang_rt.builtins` (LLVM 23) and an
  empty `libunwind`, linked with `--import-memory --export-table`. Not
  asyncified, 583,601 bytes, pushed into the guest as base64 over the
  terminal (SHA-256 checked). `Command::new("/bin/echo")…current_dir("/tmp")
  .output()` three times each, all with exit status 0 and the child's
  output captured: single-threaded, from the main thread while a second
  thread sleeps in a loop, and from a spawned thread. `sh -c "exit 7"`
  gave `Some(7)`. Each run took 0.8 s.
- **libtest works.** The same crate with two `#[test]`s (one failing on
  purpose), built with `-Zbuild-std=std,panic_abort,test` and cargo's
  `-Zpanic-abort-tests` (needed: without it cargo builds the test harness
  with `panic=unwind` and links two `std`s). 964,031 bytes, not
  asyncified. In the live guest: `test t::ok ... ok`, `test t::fails ...
  FAILED` with the panic message and `left: 4` / `right: 5`, `test result:
  FAILED. 1 passed; 1 failed`, in 0.5 s. With `panic=abort`, libtest runs
  every test as a child process of itself, so this spawns too.
- **Open risk:** a thread that busy-spins without system calls
  (`while !flag { spin_loop() }`) crashed the headless tab, with or
  without spawning. Not investigated yet. Whether a compute-bound compiler
  thread does the same is the next thing to find out.

### Building the toolchain (approved 2026-12-12, in progress)

What the guest toolchain needs, all for `wasm32-wali-linux-musl`, none
of it asyncified, linked against the patched wali-musl:

1. **LLVM with lld**, cross-compiled with the host clang 23 (WALI pins
   LLVM 23.1.4) against wali-musl and a libc++/libc++abi built for it
   (WALI's Makefile has a `libcxx` recipe). Only the WebAssembly backend,
   static, no exceptions. This also gives `rust-lld`.
2. **rustc**, from the nightly source tarball (272 MB, LLVM included),
   with bootstrap's `host = ["wasm32-wali-linux-musl"]` and that LLVM.
   Expected work: the target has no dylibs, so `rustc_driver` must be
   linked statically into one module (LinuxOnTab's `rustc.real.wasm`
   shows it can be done; their patches are not public). Proc macros
   cannot load in the guest (no `dlopen`), which is fine for std-only
   lessons.
3. **The target sysroot**: std, panic_abort and test, already shown
   above.
4. **cargo**, with its C dependencies (libgit2, curl, zlib, sqlite,
   OpenSSL or rustls) through `cc` and the same clang. The course needs
   no registry, so network features can go if they get in the way.
5. Then rustfmt, clippy and rust-analyzer.

Cost estimate (not measured): several hours of machine time for the first
LLVM and rustc builds on this 16-thread machine, plus rebuilds while
porting, and 30–50 GB of build directories, against 50 GB free on
`/home`. Downloads: only the Rust source tarball (272 MB); nightly and
rust-src are already installed.

### Build log (2026-12-12)

Approved: build on `/mnt/games2/rust-wali-build`, not `/home`. That disk is
a SATA SSD (Crucial MX500, `ROTA 0`, btrfs with zstd:1) with 1.8 TB free.
Source, build dirs, `CARGO_HOME`, `CARGO_TARGET_DIR`, `TMPDIR` and caches
all live there (`env.sh`). `/` stayed at 49–50 GB free through the first
LLVM build (checked with `df -B1` before and during).

- **Source**: `rustc-nightly-src.tar.xz` for 1.102.0-nightly (cb1dc3302
  2026-12-11), SHA-256 checked, 4.3 GB unpacked. It is the same commit as
  the installed nightly, so that nightly can build this source directly
  (a local rebuild, no `--cfg bootstrap`).
- **musl**: the patched wali-musl (clone fix above), installed to
  `sysroot/`. Two header fixes were needed for C++:
  - `pthread_t` in C++ was `unsigned long`. On this target `long` is 64
    bits (WALI matches the x86-64 syscall ABI), while in C it is a 32-bit
    pointer. libc++ then called `pthread_self` and `pthread_join` with the
    wrong wasm signature (wasm-ld: "function signature mismatch", i64
    against i32). Fix: `unsigned _Addr` in `include/alltypes.h.in`.
  - `uint64_t` was `unsigned long`, but clang's `__UINT64_TYPE__` and
    musl's own `UINT64_C` are `unsigned long long`, so LLVM's
    `std::max(UINT64_C(1), x)` did not compile. Fix: `_Int64` is
    `long long` in `arch/wasm32/bits/alltypes.h.in`. Same size and same
    C ABI.
- **libc++/libc++abi**: built from the tarball's `llvm-project/runtimes`
  with host clang 23, static, threads on, no exceptions and no
  libunwind, because Rust's wali target is `panic=abort`. 6 s with 16
  threads. A threaded C++ test program links cleanly.
- **LLVM + lld**: cross-built with CMake/Ninja (WebAssembly backend
  only, static, Release, no EH/RTTI, threads on). CMake needed
  `LLVM_TARGET_ARCH=wasm32` and `CMAKE_BUILD_WITH_INSTALL_RPATH=ON`.
- **rustc plan**: not x.py's cross-host flow, which expects a
  `rustc_driver` dylib. Instead, `cargo build -p rustc-main --target
  wasm32-wali-linux-musl -Zbuild-std` in the source tree, with the env
  vars bootstrap would set (`CFG_RELEASE`, `CFG_VERSION`, ...). It uses
  the vendored crates and the cross LLVM (`LLVM_CONFIG`, `LLVM_USE_LIBCXX`).
  `rustc_driver` is patched from `dylib` to `rlib`.

#### LLVM, lld and rustc built and running in the guest (2026-12-12)

All builds on `/mnt/games2/rust-wali-build`; local patches are listed in
`PATCHES.md` there.

- **LLVM 23.1.7 + lld** (the Rust fork in the tarball): about 2,360 ninja
  steps, around 4 min wall time with 15 jobs once the headers were right.
  lld is 63 MB (45 MB stripped). It imports only `env.memory` and `wali.*`,
  is not asyncified, and exports `__lot_clone_sets_sp`.
- **Getting files into the guest**: Playwright serves LinuxOnTab's
  `initramfs.cpio` with a second cpio appended. Its `init` copies
  `/payload` to a tmpfs at `/opt/wali` before `switch_root`. Over 100 MB,
  `route.fulfill` breaks the DevTools pipe (100 MB message cap), so the
  route answers 302 to a local HTTP server. That needs Chromium's local
  network checks off in this headless test browser only. Boot with a
  226 MB initramfs: 7 s.
- **lld in the guest**: `--version` 0.6 s; links a C hello in 1.3 s and a
  threaded C++ program in 1.2 s; both run.
- **rustc** (`cargo build -p rustc-main` for the wasm host, 1 min 50 s to
  2 min 20 s per rebuild with 14 jobs): 130 MB, 103 MB stripped. Needed:
  - `rustc_driver` as an rlib.
  - Vendored fixes for wasm32 in `linux-raw-sys`, `object` and `rustix`.
  - `WASM_MUSL_SYSROOT` for cc-rs.
  - Unwind stubs.
  - A sysroot fallback: rustc finds its sysroot with `dladdr`, which a
    static binary doesn't have, so it now falls back to `current_exe`.
  - A **std fix for spawning**: when a command changes `PATH` and the
    program is a bare name, std skips `posix_spawn` and forks. This
    kernel refuses fork in a multithreaded process (`EOPNOTSUPP`, os
    error 95, "could not exec the linker `rust-lld`"). The patched std
    (a copy of rust-src, used through `__CARGO_TESTS_ONLY_SRC_ROOT`) looks
    the program up in the child's `PATH` and still uses `posix_spawn`.
    It is used for both rustc and the target std.
- **Guest sysroot** `/opt/wali/rust`: `bin/rustc`;
  `lib/rustlib/wasm32-wali-linux-musl/lib` with std, panic_abort and test
  (rlib plus `.rmeta`: the newer cargo splits metadata out); `self-contained/`
  with crt1-command.o, libc.a, wali_rt.o and builtins; `bin/rust-lld`, a
  shell wrapper around lld that adds `--import-memory` and the other
  flags LinuxOnTab needs.
- **Measured in the guest** (LinuxOnTab 2.0, headless Chromium, mem 2048):
  - `rustc -vV`: 0.8 s.
  - `rustc hello.rs` (compile and link), then run: 2.6 s.
  - `rustc --test -Zpanic-abort-tests t.rs`: 2.8 s.
  - Running the test binary: 0.5 s, "1 passed; 1 failed" (left 4, right
    5), exit 101.
- The busy-spin tab crash did not reproduce in these runs: rustc's
  codegen threads ran without trouble.

#### cargo built and running in the guest (2026-12-12)

- **Build**: `cargo build --bin cargo -Zbuild-std` for the wasm host, with
  `vendored-libgit2,curl/static-curl`. TLS, SSH and HTTP/2 are dropped (in
  cargo's `Cargo.toml`, plus `default-features = false` for curl in
  `git2-curl`), so the only C code is curl without TLS, libgit2, zlib
  and sqlite. 28 MB, 23 MB stripped. 33 s from clean deps.
- **Fixes needed** (all in `PATCHES.md`):
  - `rustix` 1.0/1.1 (same as for rustc).
  - `is_executable` and `filetime` chose their wasm stubs over the unix
    code (this target is both `wasm` and `unix`). `filetime` panicked
    with "not implemented" on the first `cargo run`.
  - `gix-pack` gated `gix-tempfile` off on wasm32.
  - git2's `cred` feature.
  - **jobserver**: it hands its pipe to children through `pre_exec`. That
    forces std onto the fork path, and fork fails here with
    `EOPNOTSUPP`. A named fifo was the next idea, but LinuxOnTab's bridge
    has no `mknodat`: about 115 syscalls are mapped, and every other
    `wali.SYS_*` returns ENOSYS, "unbridged" in the WALI debug log. On
    wasm the jobserver pipe is now made without `O_CLOEXEC` and
    `configure()` does nothing.
  - wali-musl `mknod` uses `SYS_mknodat` (the kernel has the asm-generic
    table).
  - A wali-musl debug `printf` on detached thread exit went to stdout.
    It is removed.
- **Cargo config the guest needs** (`~/.cargo/config.toml`): `[unstable]
  panic-abort-tests = true` plus `panic = "abort"` in `profile.dev` and
  `profile.release`. Without the profile setting cargo does not pass
  `-Zpanic-abort-tests`. The harness then runs tests in one process and
  the first failing test aborts it (SIGABRT).
- **Measured in the guest** (LinuxOnTab 2.0, headless Chromium, mem 2048,
  `/opt/wali` on tmpfs):

  | step | time |
  |---|---|
  | `cargo -V` | 0.7 s |
  | `cargo new hello` (with git init through libgit2) | 1.0–1.1 s |
  | `cargo run`, first build | 4.2 s (cargo reports 3.4 s compile) |
  | `cargo run`, nothing changed | 0.9 s |
  | `cargo test`, first build, one passing and one failing test | 5.7 s (4.8 s compile); "1 passed; 1 failed", left 4 / right 5 |
  | `cargo test` again | 1.2 s |
  | `cargo run` after editing `main.rs` | 2.7 s |

- Not yet: rustfmt, clippy, rust-analyzer. The Nushell wasm32 port is
  noted, not started. Registry and git dependencies are untested, and
  proc macros cannot load here (no dlopen).

#### rustfmt, clippy and rust-analyzer in the guest (2026-12-12)

- **Build**: rustfmt and clippy are members of the compiler workspace and
  use `#![feature(rustc_private)]`. They are built with the same cargo
  invocation as rustc (same target dir, so the same std and compiler rlibs),
  plus a `RUSTC_WRAPPER` that adds the compiler's rlibs as `-L crate=` (newest
  `rustc_*` and `thin_vec`) and `-L dependency=` (all of them, plus the host
  proc-macro `.so`s). rust-analyzer is its own workspace, built like cargo.
  Sizes stripped: rustfmt 8.4 MB, cargo-fmt 1 MB, clippy-driver 108 MB (it
  is a whole rustc), cargo-clippy 1.2 MB, rust-analyzer 28 MB. Each builds in
  10–90 s on top of the rustc build.
- **Fixes needed**: mio's wasm `compile_error!` (it has a working epoll
  backend for this unix target); rust-analyzer's `stdx` disables processes on
  every wasm32 target. rust-analyzer also needs the std source in
  `lib/rustlib/src/rust/library`, including `coretests`/`alloctests` (members
  of the library workspace, or `cargo metadata` on it fails): 77 MB.
- **Measured** (same setup as above):

  | step | time |
  |---|---|
  | `cargo fmt` on a badly formatted `main.rs` | 1.3 s |
  | `cargo clippy`, first run (3 lints reported) | 3.9 s |
  | `cargo clippy`, nothing changed / after `touch` | 1.2 s / 2.0 s |
  | `rust-analyzer diagnostics .` (finds E0308 and E0425) | 7.6 s |
  | `rust-analyzer analysis-stats .`, first / second run | 17.3 s / 13.1 s |
  | LSP: first hover with a result, from process start | 27 s |

- **Heap corruption: a LinuxOnTab bug, worked around in musl.**
  rust-analyzer first panicked at random places, then trapped in musl's
  `a_crash` inside `realloc`. A plain Rust stress test reproduces it with no
  threads at all, as soon as buffers grow past musl's mmap threshold (`0 3000
  20`: corrupt; small buffers on 8 threads: clean). A syscall trace replayed
  offline shows no overlapping mappings. The corrupted buffer had just been
  moved by `mremap` from `0x801d0000`: the bridge's `SYS_mremap` copies with
  `u8().copyWithin(b, i32(old), ...)`. Above 2 GiB, `i32(old)` is negative and
  `copyWithin` counts it from the end of the buffer. Work-around: wali-musl's
  `realloc` never uses `mremap` on wasm (malloc + copy + free). After that,
  the stress test and `analysis-stats` pass. Everything is relinked against
  this libc.
- **rust-analyzer aborted on cancellation; fixed with wasm unwinding.**
  salsa cancels stale queries by unwinding (`Cancelled` via
  `resume_unwind`). This target defaults to `panic=abort`, so the first edit
  that arrived during a query killed the server (a burst of edit+hover after
  indexing: 2 answers, then SIGABRT). std's `unwind` crate has a wasm shim on
  the native `throw` instruction, but this target is `unix` and got the
  libunwind branch (our stub). Patched to take the wasm shim and define the
  `__cpp_exception` tag; then `-C panic=unwind -C
  target-feature=+exception-handling -Zbuild-std=std,panic_unwind` works in
  LinuxOnTab (Chromium's wasm exceptions): `catch_unwind`, `resume_unwind`
  with a custom payload, Drop during unwinding, a thread panic through
  `join()`. rust-analyzer built that way: the same burst gives 4 answers and
  4 clean `ContentModified` cancellations, then a normal shutdown (exit 0).
  First hover with a result: 27 s after start, mostly loading the sysroot.
  The rest of the toolchain could move to unwinding too (tests without
  `panic-abort-tests`, panicking proc macros as compile errors); not done yet.
- A process that traps leaves its shell without a prompt (the exit is never
  reported). That made some runs look like hangs.

#### Proc macros: what fails and why (2026-12-12)

Test crate: `serde` with `derive` plus `serde_json` (from a vendored
directory source; at the time the guest's cargo had no TLS for crates.io;
since 2026-12-13 it has, see "cargo with TLS" below).
`cargo build` in the guest stops before any macro is loaded:

    error: cannot produce proc-macro for `serde_derive v1.0.229` as the target
    `wasm32-wali-linux-musl` does not support these crate types

1. **Crate type.** The wasm target specs are `only_cdylib`, and
   `invalid_output_for_target` drops `proc-macro`. `passes.rs` would also
   reject a wasm proc-macro unless `-Zwasm-proc-macros`, an upstream flag
   that compiles macros for `wasm32-wasip2` and only adds the locator; it does
   not run them.
2. **Loading** (the cause you assumed). Past that, rustc calls
   `host_dylib::dlsym_proc_macros`, which `dlopen`s the `.so` and reads the
   `__rustc_proc_macro_decls_<id>__` symbol (`&[bridge::client::Client]`).
   No dynamic loading exists here: one wasm instance cannot load a second
   module into itself, and the kernel's loader does not do `dylink.0`.
3. **Not a problem**: the bridge. `Client` is one `extern "C" fn(BridgeConfig)
   -> Buffer`; every call the macro makes goes through `dispatch` as a byte
   buffer, and handles are integers owned by the server. That is what makes
   out of process work.

Option 1 (out of process) as built:
- `library/proc_macro/src/bridge/wali.rs`: `serve(&DECLS)` in the macro
  executable (frames on stdin and a private dup of stdout; the macro's own
  stdout goes to stderr), `load(path)` in rustc (spawns the executable once,
  asks how many macros it has, hands out `Client`s whose `run` is one of 512
  fixed trampolines). A dead child becomes a compile error naming it.
- rustc: `proc-macro` allowed on wasm+linux, linked as a static executable
  (`StaticNoPicExe`, crt-static kept: otherwise the unwind crate asks for
  `-lgcc_s`), harness adds `#[unsafe(no_mangle)] extern fn __main_void()`,
  `dlsym_proc_macros` calls `load`. Names and kinds still come from metadata.
- Found on the way, not proc-macro specific:
  - cargo ran build scripts as `build_script_build`; rustc names them
    `build_script_build.wasm` here. Patched cargo to add the suffix on this
    host. No crate with a build script could build in the guest before.
  - **Environment values with a newline** killed the process before `main`
    (exit 3, nothing on stderr). LinuxOnTab hands a WALI process its env as
    a file of `KEY=value` lines; musl's `init_env` split memchr's two-line
    `CARGO_PKG_DESCRIPTION`, `putenv` refused the stray line, and init exits
    with `WALI_ENV_READ_FAIL` (259, seen as 3). Fixed in our musl: a line
    without `=` continues the previous value. Proper fix belongs in the
    bridge (a separator that cannot occur in a value).
  - rustc is panic=abort, and rustc raises fatal errors as panics, so any
    fatal error (a link error, say) ends in SIGABRT after the message.
    Harmless but noisy; fixed by building rustc with panic=unwind like
    rust-analyzer.

**Result (LoT 2.0, headless Chromium, mem 2048):** works. Test crate:
`serde` with `derive` + `serde_json`, `#[derive(Serialize, Deserialize)]`
on a struct, round trip through JSON.

| step | time |
|---|---|
| `cargo build`, clean (11 crates incl. syn, serde_derive) | 49.6 s |
| `cargo run` (already built) | 1.0 s, prints the JSON and "round trip ok" |
| `touch src/main.rs && cargo build` (derive re-expanded) | 3.7 s |
| `cargo clippy` on the same crate, deps from scratch | 13.5 s |

rust-analyzer's proc-macro server is done too; see "rust-analyzer: derives
resolve in the editor" below.

Original plan:
- rustc on wali accepts `proc-macro` and links it as a wasm executable; the
  harness adds a `main` that serves the bridge over a pipe.
- `dlsym_proc_macros` on wali spawns that executable and returns `Client`s
  whose `run` is one of a fixed table of trampolines (wasm cannot make
  function pointers at run time). Each trampoline sends the input buffer,
  relays `dispatch` calls both ways, and returns the result buffer. Names and
  kinds already come from crate metadata.
- The bridge code goes in `library/proc_macro`, which rustc uses as
  `rustc_proc_macro`, so it must be the same in the compiler tree and the
  shipped `rust-src`.

### What LinuxOnTab is, next to unkernel

LinuxOnTab (linuxontab.com, `kilian-ai/linuxontab` on GitHub, 152 stars,
no license file in the repository) has two generations:

- **1.0**: an x86 Linux kernel and Alpine running in the v86 CPU
  emulator, with xterm.js.
- **2.0** (next.linuxontab.com): the Linux kernel compiled to wasm32
  (Thomas Bloom's `arch/wasm` port, `tombl/linux`; LinuxOnTab's fork is
  `kilian-ai/linux`; `uname`: `Linux 7.1.5+ wasm`). Programs are native
  wasm32 modules built against musl, one Web Worker per process. The
  page boots it with `@tombl/linux`'s `bootMachine()`. It needs
  `SharedArrayBuffer`, so the page must be cross-origin isolated. On
  GitHub Pages it gets that through `coi-serviceworker`, which reloads the
  page once. Guest memory is 2048 MiB by default, 384 MiB on iOS, and
  `?mem=` sets it. `fork()` works only in modules that went through
  binaryen's asyncify pass. Packages are tarballs that `apk` fetches over a
  virtio block device.

| | unkernel (the course today) | LinuxOnTab 2.0 |
| --- | --- | --- |
| Kernel | Linux 7.3 in wasm | Linux 7.1 in wasm (`arch/wasm`) |
| Programs | unmodified aarch64 (and x86-64) Linux binaries, run by its emulator with a JIT | wasm32 modules, built for it (`wasm32-wali-linux-musl`), asyncified to fork |
| Browser needs | JSPI | `SharedArrayBuffer`, so cross-origin isolation |
| Software | any official aarch64 Linux build: Nushell, Go, Rust as released | what someone ports to wasm32 |

So the two differ in what runs on them more than in the kernel. On
unkernel, official releases work as they are, and that is how the Go
track got Go. On LinuxOnTab every program has to be ported, and the
course's Nushell terminal would need a wasm32 port of Nushell, which does
not exist (it is not among LinuxOnTab's about 80 packages).

### LinuxOnTab's Rust toolchain, measured

Headless Chromium (`/usr/bin/chromium`, Playwright) on the live
next.linuxontab.com, `?autoboot&mem=2048`, driving its xterm:

- Boot to a shell prompt: 2.7 s. The page was cross-origin isolated
  (after its service worker's reload).
- `rustc` and `cargo` are on `PATH` as wrappers. The first use installs
  them. The packages were rustc 1.99.0 (92.7 MB gzip), cargo 0.100.0
  (11.6 MB) and wasm-opt 129 (4.0 MB), fetched from linuxontab.com, and the
  install took about 20 s.
- Versions: `rustc 1.99.0-nightly (1a98b1e13 2026-08-07)`,
  `host: wasm32-wali-linux-musl`, `LLVM version: 23.1.0`;
  `cargo 1.99.0-nightly`.
- Unpacked, `rustc.wasm` is 148 MB (rustc and LLVM in one module),
  `rust-lld.wasm` 62.7 MB and `cargo.wasm` 38.7 MB. The wrappers pass
  `-C panic=abort`. `lot-rust-ld` gives the linker `--threads=1` because of
  a kernel BUG with lld's threads.
- **Linking fails.** `rustc h.rs` (hello world) compiles and then stops
  with exit 134: `error: could not exec the linker
  /usr/local/bin/lot-rust-ld … Not supported (os error 95)`, then
  `Aborted`. The same happens through `lot-rustc`, its "compile and
  asyncify" helper.
- **cargo cannot start rustc.** `cargo run`, `cargo test` and
  `cargo check` in a fresh `cargo new` project all fail in about 3 s with
  `could not execute process /usr/local/bin/rustc -vV (never executed) …
  Not supported (os error 95)`. They fail the same way with `RUSTC`
  pointing at `rustc.wasm` itself, so the shell-script wrapper is not the
  cause. Spawning fails in the Rust programs themselves (`rustc.wasm`,
  `cargo.wasm`). The `lot-rustc` wrapper's notes say that asyncify is what
  lets a program fork. That is the wrong way round for these programs,
  see "Why spawning fails" below.
- **No test harness.** `rustc --test` fails with `can't find crate for
  test`: the sysroot has no `libtest`, so `#[test]` and `cargo test`
  cannot work even once spawning does.
- No rustfmt, clippy or rust-analyzer packages.
- The source of the Rust-in-the-guest build was not found. The public
  `kilian-ai/distro` has a Rust cross toolchain for building guest
  programs on a host, which a browser course cannot use.

Getting this to work would take a rebuild of LinuxOnTab's rustc and cargo
(asyncified, a sysroot with libtest), on a platform without published
build sources or a license, and a wasm32 Nushell port. That is not a
course track. It is a porting project in someone else's code.

### Baseline, not the plan: Rust on unkernel, measured

The official Rust 1.100.1 release for `aarch64-unknown-linux-musl`
(stable, 2026-11-27, `rust-1.100.1-aarch64-unknown-linux-musl.tar.xz`,
282.9 MB, SHA-256 checked against the channel manifest), installed
without docs, mounted read-only at `/opt/rust` over 9p into the course's
stock Alpine image (`unkernel` 0.3.0-261202-b033dc7, Node, one CPU). The
toolchain needs one file Alpine's base image does not have:
`libgcc_s.so.1`, from Alpine 3.24's `libgcc-15.2.0-r5` (aarch64).
musl targets link with `cc` by default and the image has no C compiler,
so cargo uses the toolchain's own linker:

```toml
[target.aarch64-unknown-linux-musl]
linker = "rust-lld"
rustflags = ["-C", "linker-flavor=ld.lld", "-C", "link-self-contained=yes"]
```

| Step (hello world from `cargo new`) | Time |
| --- | --- |
| `rustc -V; cargo -V; rust-analyzer --version` | 0.6–0.7 s |
| `cargo run` (first build) | 3.5–3.7 s |
| `cargo run` again, unchanged | 0.4 s |
| `cargo run` after an edit | 3.3–3.9 s |
| `cargo test` (two tests, one failing: the failure and its `left`/`right` are printed) | 3.4–4.3 s |
| `cargo test` again | 0.4 s |
| `cargo check` | 0.8–0.9 s |
| `cargo clippy` plus `cargo fmt` | 2.7–2.9 s |

The same steps passed at 1024, 512, 384 and 256 MiB of guest memory, with
the times above. (Over 9p the toolchain's files are not in guest memory;
from an image they would be in the page cache, which the kernel can
drop.)

A lesson-sized program (60 lines: an enum, a struct with `Display`, a
trait, `HashMap`, iterator chains and three tests), 512 MiB:

| Step | Time |
| --- | --- |
| `cargo build`, fresh crate, default dev profile | 17.4–18.9 s |
| the same, `debug = 0` | 13.0 s |
| the same, `debug = 0`, `CARGO_INCREMENTAL=0` | 8.0 s (`codegen-units = 1`: the same) |
| `cargo run` after a one-line edit (incremental) | 2.2 s |
| `cargo test`, first build of the test harness | 12.5–12.8 s (8.0 s with `debug = 0`, no incremental) |
| `cargo test` after an edit, a failing assertion | 2.2 s |
| `cargo build` with a type error, to the error | 1.7 s |

A second fresh crate in the same VM cost the same as the first (18.2 s,
then 17.4 s), so this is the cost of each crate's first build, not a warm-up
of the emulator. It is what a learner would wait for when opening each
lesson. A build cache in the image, made the way the Go track makes its
own, would remove it: each lesson's `target/` built from its starter. That
was not tried.

**rust-analyzer** (from the same release, with `rust-src` 1.100.1 added:
5.9 MB xz, 79 MB unpacked), LSP over pipes, completion after `s.` on a
`String`:

| | defaults, 512 MiB | cache priming, check on save, proc macros and build scripts off, 768 MiB |
| --- | --- | --- |
| `initialize` answered | 0.3 s | 0.5 s |
| first completion that lists `String::len` | 198.7 s | 111.4 s |
| later completions | 0.23 s | 0.23 s |
| hover on `HashMap` | 0.17 s | 0.06 s |
| guest memory used afterwards (`free -m`) | 400 of 493 MiB | 497 of 745 MiB |

So rust-analyzer works, but it needs one to three minutes to index std on
every page load (it keeps no cache on disk to put in the image), and
about 0.5 GB of guest memory. The Go track's gopls answers its first
completion in 2.3–2.5 s thanks to its cache. The editor would have to
work without rust-analyzer until it is ready, as it already does when
gopls is off.

**Size.** The toolchain is 840 MB installed. Stripped, without rustdoc,
the debuggers' scripts, `wasm-component-ld`, `rust-objcopy` and
`profiler_builtins`, and with the std rlibs' debug info removed, it is
610 MB: `librustc_driver` 211 MB, `rust-lld` 132 MB, the std rlibs
137 MB, rust-analyzer 33 MB, cargo 31 MB, clippy-driver 12 MB, rustfmt
4.7 MB. The same steps passed on that stripped tree. With `rust-src` for
rust-analyzer it is 695 MB. Packed with the course's mkfs options
(`-Efragments,dedupe`, 1 MiB clusters) in the pinned builder, the toolchain
alone, without Alpine or lessons: 179,310,592 bytes (179 MB) at zstd
level 22, a 40 min build, and 202,215,424 bytes at level 15, 12 min.
The Go image
is 80.5 MB and the Nushell one 17.6 MB. The page downloads the whole image
before boot, then keeps it in the Service Worker cache.

**Not measured:** any of this in a browser (only Node), Firefox, a
build of the image as the course would make it (the toolchain baked into
the erofs rather than mounted), a prebuilt `target/` per lesson, and
rust-analyzer in the browser.

### Recommendation (superseded)

Written before the decision above; kept as the record of what was
recommended.


Build the Rust track on unkernel, like the Go track, with the official
`aarch64-unknown-linux-musl` release. LinuxOnTab would mean porting
rustc, cargo and Nushell to it first. The open costs are the image size
(about 180 MB for the toolchain, against Go's 80.5 MB for the whole image), the first build of each lesson (8–18 s without a cache in the
image), and rust-analyzer's start (one to three minutes, about 0.5 GB).
That is a change from the brief (LinuxOnTab), so it is the user's call.

## Failure modes (what the user sees)

- **No JSPI** (older browsers): the page calls unkernel's
  `checkSupport()` before loading anything large and shows "Your browser
  cannot run this course" with unkernel's reason, e.g.
  "WebAssembly.Suspending and WebAssembly.promising not defined (no JSPI)",
  and which browser versions work. How verified: *simulated*, by deleting
  `WebAssembly.Suspending` and `WebAssembly.promising` before the page's
  scripts ran in Chromium 158 (2026-12-04; screenshot in
  `build/screenshot-no-jspi.png` after running the test). Chromium 158
  ignores `--js-flags=--no-experimental-wasm-jspi` and
  `--disable-features=WebAssemblyJSPromiseIntegration` (JSPI has shipped),
  so a real JSPI-less engine was not tried.
- **The shell exits** (`exit`, or nu crashes): the status line says the
  session ended, and the terminal says to reload the page.
- **Typing before the prompt is back** (typeahead): the tty echoes the
  keys in cooked mode before nu's line editor takes over, so they appear
  twice (once plain, once in the prompt). It is how terminals behave; a
  human rarely hits it, a test driver that types instantly does.

## Terminal (ghostty-web 0.4.0): verified in the browser

- Kitty **keyboard** protocol: *not* active. ghostty-web's VT parser
  accepts the Kitty keyboard sequences, but its input handler never passes
  the flags to its key encoder (it only syncs DECCKM), and it encodes key
  presses only, no releases. Verified 2026-12-04 in the browser: after
  the app pushes Kitty flags (`CSI > 1 u`), Escape still sends `ESC` and
  Ctrl-A `0x01` (Kitty would send `CSI 27 u` and `CSI 97;5 u`), and the
  query `CSI ? u` gets no reply, so programs see no Kitty support and fall
  back. Nushell's `use_kitty_protocol` is off by default, so the course is
  unaffected.
- Kitty **graphics** protocol: *not supported*. The wasm parser has APC
  hooks but no image code (no graphics strings in `ghostty-vt.wasm`), and
  a Kitty graphics query (`ESC _ G a=q ...`) gets no reply.
- Cursor position report (`CSI 6 n`): answered (e.g. `ESC [2;5R`). This
  matters: Nushell's line editor asks for the cursor position before every
  prompt and reads key presses as the answer until one comes. A terminal
  that does not answer loses the first keys typed (seen in the Node test
  harness before it answered the query itself).
- Primary device attributes (`CSI c`): no reply.
- Input: ghostty-web reads `keydown` (plus composition and paste) and
  cancels `beforeinput`. Text that arrives only as an input event, without
  a keydown, is dropped: Claude's in-app browser "type text" action (CDP
  insertText) typed nothing, while key presses worked. **Android keyboards
  do exactly this** (reported 2026-12-04: no typing in Brave on Android,
  while an iPhone worked): Gboard sends keydown with keyCode 229
  ("Unidentified"), which ghostty-web ignores, and the text only in a
  `beforeinput`, which it cancels. First fix (v0.1.4): a capturing
  `beforeinput` listener sent the text and emptied the hidden textarea
  after each letter. Typing then worked on a real Android phone, but the
  keyboard's own edits did not (reported 2026-12-04): Gboard keeps its own
  copy of the word and, when a suggestion is picked, sends only the
  difference, so "lengg" + suggestion "length" became "lenggth".
  Now (`installSoftKeyboardInput`) the textarea is left to the keyboard as
  a normal text field: it holds what was typed on the shell's line since
  the last reset, and after each `input` the difference goes to the shell
  as DELs plus the new text (by code point, from the common prefix).
  ghostty-web's own beforeinput and composition handlers are kept out
  (stopPropagation in the capture phase, which does not cancel the edit).
  The textarea is emptied whenever the line changes outside it: Enter, any
  key ghostty-web handles itself (desktop keys, real Enter/Backspace keys),
  key-bar keys, paste. Backspace on an empty field is sent as a key. A word
  being composed now shows as it is typed. `tests/soft-keyboard.mjs` drives
  the keyboard's edits with trusted CDP IME events (`imeSetComposition`
  with a replacement range, then `insertText`), including the reported
  case: v0.1.5 fails it ("lengglength"), the new code passes, in Chromium
  158; Firefox 161 passes the cases it can drive (no CDP).
  Verified on a real Android phone (v0.1.6, 2026-12-04): typing, and
  picking a suggestion ("lengg" → "length") gives the suggested word.
- Scrollbar bug (found 2026-12-04, worked around in `web/main.js`):
  ghostty-web 0.4.0 draws its scrollbar inside the text area. It first
  fills a 14 px strip at the canvas's right edge with the background, which
  erases the last column of text (cells are 10 px wide), and the rows under
  it are not redrawn when the bar fades. The bar shows whenever the view
  scrolls, including the reflow after a resize, so text at the right edge
  vanished: loaded wide and narrowed to 390 px, the welcome read
  "running in y|ur browser" and "as its she|l.". The terminal's buffer and
  the guest pty (36 columns, checked with `stty size`) were right all along;
  only the drawing was wrong. The page now replaces `renderScrollbar` with
  a no-op (wheel and touch scrolling still work, there is just no bar).
  `tests/browser.mjs` narrows the viewport to 390x844 after boot and checks
  the pixels of every non-blank last-column cell: without the workaround it
  failed (blank "m" and "y"), with it it passes, in Chromium 158.
- Resize (reported 2026-12-04: "the tab can crash when you resize the
  window"). *The crash was not reproduced*: headless Chromium 158 and
  Firefox 161, 150 resizes (down to 60x60 px) with 1500 lines streaming,
  and 1200 drag-like resizes at DPR 2 with 3000 lines of scrollback: no
  crash, no page error, and no growth (ghostty wasm memory 7.4 → 7.6 MiB,
  JS heap flat). What was found: the FitAddon's `fit()` ignores every call
  for 50 ms after a resize, so the last size of a drag could be dropped
  (terminal left at 41 columns in a box with room for 97), and each frame
  of a drag reflowed the scrollback and sent nu a SIGWINCH. `installFit`
  now waits until the size has held for 80 ms and applies it directly.
  `tests/resize.mjs` checks both browsers. If the crash comes back, the
  reporter's browser, OS and device are what is missing.
- Touch (reported 2026-12-04: no scrolling with a finger). ghostty-web
  0.4.0 scrolls on wheel events only. `installTouchScroll` turns a vertical
  swipe into scrollback movement (momentum after release; arrow keys in the
  alternate screen, like the wheel); a touch under 8 px stays a tap, which
  focuses the terminal. `#terminal` has `touch-action: none`. Only a tap
  opens the keyboard (reported 2026-12-05: a swipe opened it too): the
  handler cancels `touchstart` and `touchend`, so neither the browser nor
  ghostty-web's own touchend focuses anything, and focuses the textarea
  itself on a tap (blur first if it has the focus, so a keyboard closed
  with the back gesture comes back). Taps no longer reach ghostty-web as
  clicks; nothing is lost, its links open on Ctrl/Cmd+click only.
  v0.1.7 still opened the keyboard when the finger lifted after a swipe
  (reported 2026-12-05): the textarea had the focus from page load, just
  without a keyboard, and Android shows it on the next touch. Now touch
  screens get no focus at load, and a swipe drops a focus that has no
  keyboard (`keyboardShown()`: the viewport well below the tallest seen
  at this width); with the keyboard up, a swipe keeps it.
- Key bar: on `(pointer: coarse)` screens (or `?keys=1`) two rows that
  share the screen's width: Esc, Tab, sticky Ctrl, ^C, arrows; and
  `| $ { } ( ) [ ] ' "`, which phone keyboards hide past their first
  symbol page. (v0.1.5 had one scrolling row; on a phone the keys on the
  right were cut off, reported 2026-12-04. `tests/touch.mjs` now checks
  every key is in view at 393 and 320 px.) Buttons cancel `pointerdown`, so the textarea
  keeps the focus and the soft keyboard stays open; the viewport's
  `interactive-widget=resizes-content` puts the bar right above the
  keyboard (Chrome on Android; Safari ignores it). Ctrl applies to the next
  input on its way to the pty, so it works for soft-keyboard text too.
  `tests/touch.mjs` (Chromium mobile emulation, CDP touch events) checks
  swipe, momentum, a swipe leaving the focus alone, tap, every kind of
  key, and Ctrl+c stopping `sleep`.
  *Not yet verified on a real phone.*
- Box-drawing characters are drawn from the font, so Nushell's table
  borders show small gaps between lines at the default line height.

## What ghostty-web 0.4.0 draws (verified 2026-12-04)

Each item was written into the page's terminal (`tests/render-check.mjs`,
headless Chromium 158, 2x pixel ratio, screenshots in
`build/render-*.png`) and checked against the renderer's source
(`node_modules/ghostty-web/dist/ghostty-web.js`). A cell carries only a
code point, foreground and background RGB, flags (bold, italic, underline,
strikethrough, inverse, invisible, blink, faint), width, hyperlink id and
grapheme length; each cell is painted on its own with `fillText`.

| Feature | Draws? | Evidence |
| --- | --- | --- |
| True colour (24-bit) and 256 colours | yes | seen |
| Bold, italic, bold italic | yes | seen (the font's faces) |
| Dim (faint) | yes | seen (drawn at 50 % alpha) |
| Strikethrough, inverse | yes | seen |
| Blink | no | seen static; the flag is only exposed through the buffer API |
| Underline styles (double, curly `4:3`, dotted, dashed) | no | all drawn as one plain line; the cell has a single underline flag |
| Underline colour (SGR 58) | no | drawn in the text colour; the cell has no underline colour |
| OSC 8 hyperlinks | partly | hover draws a blue underline (seen); Ctrl/Cmd-click calls `window.open` in the source, but three ways of clicking in headless Chromium did not reach it, so opening is *not* verified |
| Ligatures | no | `->`, `=>`, `!=` stay separate with JetBrains Mono, which has them: cells are drawn one by one |
| Box drawing and block elements as shapes | no | drawn from the font; with JetBrains Mono the joins between rows show small gaps |
| Powerline and Nerd Font glyphs | yes, from the font | seen with the bundled Nerd Font; tofu without it |
| Wide characters, emoji | yes | `日本語` and an emoji take two cells |
| Kitty graphics | no | see Terminal above: no image code, no reply to a query |
| Kitty keyboard protocol | no | see Terminal above |

So the course uses colour, bold/italic/dim, Powerline segments and Nerd
Font icons, and no images, styled underlines or ligatures.

## The look: font and Nushell config (2026-12-04)

- Font: JetBrainsMono Nerd Font **Mono** from Nerd Fonts v3.5.1 (OFL-1.1),
  the "Mono" build so icons fit one cell. `scripts/build-font.nu` subsets
  it with fonttools into woff2 (committed in `web/fonts/`): four text faces
  (Latin, punctuation, arrows, box drawing, blocks, symbols) of 37.7, 38.8,
  40.0 and 41.3 kB, and one icon face (Powerline, Seti, Devicons, Font
  Awesome, Octicons; regular only) of 285.4 kB, which the page lists second
  so the browser falls back to it per character. Together 443 kB, about
  1.3 % of a boot's 33 MB. Before splitting text from icons the four faces
  were 460 kB each (1.85 MB).
- The page waits for all five faces (`document.fonts.load`) before it opens
  the terminal, which measures its cell size once: 38 ms after ghostty-web
  was ready in Chromium 158 on localhost (one run).
- Nushell's config (`image/rootfs/home/user/.config/nushell/config.nu`,
  plain Nushell, no starship): a Powerline prompt (last exit status, cwd,
  lesson progress) with `❯` on its own line, a duration on the right when a
  command took 1 s or more, `rounded` tables, a Catppuccin Mocha
  `color_config` (values and syntax highlighting), a banner with an
  `ansi gradient` rule, and `with-icons`, a pipeline command that adds an
  icon column to `ls` output (`ls data | with-icons`), so `ls` stays a plain
  table.
- Lesson text and the banner are word-wrapped by the trainer to the
  terminal's width (visible width, ANSI codes not counted), so a 390 px
  phone screen (36 columns) breaks between words instead of inside them.
  Nushell truncates wide tables itself (`...`).

## The image

- Built by `scripts/build-image.nu`: unkernel's Alpine erofs image is
  extracted, Nushell and the course files are added, and the tree is
  repacked as erofs (zstd level 22, 1 MiB clusters, fragments, dedupe) with
  unkernel's 136-byte `KWDISTRO` header, prefetch = the whole image (one
  request instead of hundreds of range reads). The server saw two requests
  for the image per boot, totalling the image size plus 262,144 bytes: a
  256 KiB read of the head (header and superblock), then the whole image,
  so the first 256 KiB come down twice.
- Reproducible: two builds from the same inputs gave byte-identical images
  (2026-12-04, `cmp`), image `nucourse-0.117.0-2df54634fa3e669c`, 17,661,952 bytes, SHA-256
  `9a38c601e5059ec8eca82760d0d78a55f05285ab673da93ed28dc00cde6c1158`.
- Why Debian's erofs-utils: unkernel's image is zstd-compressed, and
  Alpine 3.24's erofs-utils 1.9 has no zstd (lz4, lz4hc, deflate only);
  Debian trixie's 1.8.6 has it.
- Why Nushell's own build and not `apk add nushell`: Alpine 3.24 community
  has 0.104.1, which also pulls in OpenSSL and SQLite; the release build is
  static and current.
- Nushell's aarch64 binary is 82 MB as released (not stripped); stripping
  the symbol table makes it 47 MB, about 13 MB with plain `zstd -19`.
- Compression vs size (same tree): zstd level 15 → 19.9 MB image, built in
  1:20; level 22 → 17.6 MB, built in 3:36; `nu -c` startup in the guest
  unchanged (484 ms vs 521 ms, one run each, Node). mkfs.erofs refuses
  clusters above 1 MiB.
- In Node (unkernel's SDK, 2026-12-04): `createKernel()` with the image
  ~40–130 ms, `nu -c 'version'` ~0.5 s, interactive nu's welcome text
  0.35 s after `spawn()`, `lesson 1` ~60 ms, a `check` ~110–170 ms.

## Decisions and reasons

- **No bundler.** The page is three files plus an import map that points at
  the npm packages' ESM files, copied as they are. unkernel finds its
  `unkernel.wasm` next to its entry (`import.meta.url`) and inlines its
  workers as blob URLs, so it needs no bundler support; fewer moving parts
  to explain in a blog post.
- **nu on a pty via `vm.spawn("nu")`**, not on the console: each pty has
  its own size (`resize()` sends SIGWINCH), and kernel log lines never mix
  into the terminal.
- **Lessons compare structured data**, not text: `check` runs the
  learner's closure and compares the value with `==`. JSON/CSV lessons ask
  for text and parse it first, so layout and whitespace do not matter.
  Ranges are normalised to lists. Answers run from `$HOME`, so `data/...`
  works after a `cd`.
- **Course text in English** (Dirk, 2026-12-04). The design's Dutch names
  were renamed too (Dirk, 2026-12-04): the command `les` is now `lesson`
  and `lessen.nuon` is `lessons.nuon`; `check` stays. Measurements above
  that mention `lesson 1` were taken when the command was still called
  `les`; only the name changed.
- **A fictional dataset** (services and HTTP requests), so no lesson can go
  stale or be factually wrong.
- **CSV booleans are strings** in Nushell 0.117 (`healthy: "true"`), and
  `where healthy` then silently returns nothing. Lesson 5 teaches this
  instead of hiding it, and its fix is `into bool healthy`, which makes the
  column real booleans (Dirk, 2026-12-04: comparing with the string
  `"true"` undersells structured data). Lesson 8's solution and the link
  card's pipeline use the same conversion.

#### Nushell built with our toolchain, running in the guest (2026-12-12)

Nushell 0.117.0 (the course's version), default features (`dap lsp mcp
network plugin rustls-tls sqlite trash-support`), cross-compiled for
wasm32-wali-linux-musl with our rustc and musl (`build-nu.sh`). 40.7 MB
stripped; it imports only `env.memory` and `wali.*` (no browser glue).
`version` reports `0.117.0 (wasm32-wali-linux-musl)`.

**What had to change to build** (all in PATCHES.md; local copies under
`src/patched`, wired in with `[patch.crates-io]`):
- WALI is unix *and* wasm, so crates pick their browser-wasm branch:
  duplicate definitions, missing deps, or `compile_error!`. Fixed by
  rewriting each wasm cfg to `all(<cfg>, not(unix))` (`bin/patch-crate
  --unwasm`): tokio, page_size, is_executable, neo_frizbee, dirs (both
  versions), and 37 sites in Nushell's own crates. mio and sysinfo the same
  way by hand. 
- 64-bit `long` with 32-bit pointers: ring's C side picks its word size from
  `__LP64__`/`__ILP32__` and found neither (now 32-bit, matching its Rust
  side); rustix 0.38 and 1.1 `syscall!` lacked `i64`/`u64` arguments;
  linux-raw-sys 0.4 and 0.12 have no wasm32 tables (mapped to x86).
- **Silent stub, found at run time:** `dirs` returned no config dir on wasm,
  so no config, no history file and no plugin registry. Unwasm'd.

**What broke at run time and was fixed:**
- **Every external command in the REPL failed** ("Unsupported"), though
  `nu -c '^ls'` worked. Interactive job control sets the child's process
  group in `Command::pre_exec`, which makes std fork, and LinuxOnTab has no
  fork. On WALI nu now uses `CommandExt::process_group` (posix_spawn); the
  parent still hands over the terminal. Completions/background commands
  used `setsid` in `pre_exec`; now `process_group(0)`.

**What works in the guest** (LoT 2.0, headless Chromium):
- REPL (reedline + crossterm): banner, prompt and right prompt, history,
  Up arrow, Ctrl-R search, Tab completion with the columnar menu (paths and
  commands with descriptions), Ctrl-C interrupting both `sleep` and an
  external `^sleep 30` (SIGINT reaches the child). Startup 137-260 ms as
  nu reports it; `nu -c '1 + 2'` 0.7 s wall including process start.
- `explore` (ratatui TUI) draws and quits with `q`.
- Plugins: `nu_plugin_inc` built the same way; `plugin add` then
  `plugin use inc; "1.2.3" | inc --minor` gives `1.3.0`, so the plugin
  process and its IPC work.
- Tables, JSON, `par-each` (threads), `job spawn`, `sys host/mem`, `ps`,
  `date` with the bundled time-zone database, `random uuid`, external pipes
  and exit codes, sqlite (`into sqlite`/`query db`), HTTPS via rustls.

- **File redirects on externals** (`o>`, `e>`, `o+e>`) failed with
  "Unsupported", while pipes worked. The cause was **our std**:
  `BorrowedFd::try_clone_to_owned` (and `dup2` in `os/unix/io`) return
  `UNSUPPORTED_PLATFORM` for every wasm target except emscripten, so
  `File::try_clone` fails on WALI in *any* Rust program, students' code
  included. Both arms now also exclude `target_os = "linux"`. Guest std
  rebuilt; nu and rust-analyzer rebuilt. All redirect cases pass
  (`payload/test/spawn.nu`).
- Upstream behaviour, not WALI: a nu list piped into an external is
  rendered with `table` first. To stream text into a program, pipe a byte
  stream (e.g. another process's stdout).

**Caveats, not fixed:**
- Children inherit nu's ignored SIGQUIT/SIGTSTP/SIGTERM (the `pre_exec`
  reset is gone). Ctrl-Z / job suspension not tested.
- Local time zone shows UTC; probably the guest has no `/etc/localtime`
  (not checked).
- Needs `HOME` set to a writable dir; the guest's `HOME=/` gives "config
  directory could not be found" on every start.
- Still wasm-gated but untouched: uuid, jiff, chrono, getrandom,
  iana-time-zone, sys-locale, indicatif and others (list from
  `wasmscan.py`); what was tested of them works.
- Typing into the terminal while nu redraws after Ctrl-C dropped a few
  characters in one run (harness typing at 15 ms per key); not seen again
  with a pause, not investigated.

#### rust-analyzer: derives resolve in the editor (2026-12-12)

`rust-analyzer-proc-macro-srv` built for WALI, in-rust-tree (it links
rustc's `rustc_metadata`, so it uses the same `dlsym_proc_macros` → our
out-of-process `wali::load`). Installed as
`/opt/wali/rust/libexec/rust-analyzer-proc-macro-srv` (2.8 MB stripped),
where rust-analyzer finds it from `rustc --print sysroot`.

Test (`payload/test/lsp-pm.nu`, driven by nu; `lsp-emit.nu` emits the LSP
messages): open the serde demo, wait 150 s, then `rust-analyzer/expandMacro`
on `#[derive(Serialize)]` and hover `serde_json::to_string(&l)`.
- rust-analyzer logs `Loaded proc-macros for …/serde_derive-….wasm:
  ["Serialize", "Deserialize"]` and sends `ExpandMacro` while indexing.
- `expandMacro` returns the real 18-line expansion
  (`const _: () = { extern crate serde as _serde; …`).
- The hover shows `to_string<T>(value: &T)` with `T = Lesson`, so the
  generated `impl Serialize for Lesson` is in the crate graph.
- The whole session (start, cargo metadata and build scripts, indexing 32
  crates, the requests, shutdown): 2 min 51 s, with indexing done inside
  the 150 s wait. Not measured more finely.

What it took:
- **Matching std.** Built with `-Zbuild-std`, the server got its own std
  and failed with "found crates `std` and `std` with colliding
  `StableCrateId`": the rustc rlibs were built against a different std
  build. `bin/mk-rustc-sysroot` builds a sysroot from exactly the crates
  `rustc_driver` lists (`rustc -Z ls=all`), and the server builds against
  it with `--sysroot` and no build-std. Host proc macros still come through
  `bin/rustc-wrap` (`WRAP_ALL=1`).
- **`.wasm` is a dylib.** rust-analyzer's `is_dylib` only knew
  dll/dylib/so, and cargo names WALI proc macros `.wasm`; patched.
- **Clean stdout.** WALI musl's raw `syscall()` printed unknown numbers with
  `printf`, into rust-analyzer's LSP stream ("Invalid syscall var call --
  NR 422"). 422 is the 32-bit `futex_time64`, which rustix picks for
  `target_pointer_width = "32"`. musl now maps the 32-bit `*_time64`
  numbers to the base syscalls (`time_t` is 64-bit here) and prints
  unknown ones to stderr.

Caveats:
- `notify error: Function not implemented (os error 38)`: no inotify, so
  rust-analyzer doesn't see files changed outside the editor. Edits sent
  over LSP (didChange) work.
- Whole toolchain rebuilt on the fixed std and libc (same day): rustc 2 min
  15 s on the build host (219 crates), rustfmt 16 s, clippy 40 s, cargo
  63 s, the proc-macro server 16 s; `bin/refresh-rustc-dev` now takes the
  rustc-dev crates from `rustc_driver`'s own dependency list. Verified in
  the guest: a program built by the guest rustc writes through
  `File::try_clone` handles and redirects a child into the file
  (`payload/test/tryclone.rs`); the serde demo builds (54 s clean, 4.6 s
  after touch) and runs; clippy passes; `cargo fmt --check` reports the
  demo's long line as before; the derive expansion still works.
- Build gotcha: `-Zbuild-std` does not notice edits to library sources
  (it took a 38 s no-op build to find out). After a std patch, delete
  `target-*/…/release/build/std` per target dir. Likewise, after a libc
  change, delete the binaries *and* their `build/<pkg>/<hash>/out/*.wasm`,
  or cargo restores the old link. musl's Makefile doesn't track
  `arch/wasm32/syscall_var.h`: `make clean` after editing it.

#### LinuxOnTab upstream PR (2026-12-12)

Opened kilian-ai/linuxontab#23 from the fork dlouwers/linuxontab, branch
`fix/wali-bridge-unsigned-pointers`, against `feature/linux-kernel-integration`
(the 2.0 source; `main` is the old site). It adds `u32()` to `wali-bridge.js`
for every pointer/size the bridge itself indexes memory with (mremap, stat
family, rt_sigaction, gettimeofday, wait4/getrusage, argv/env copy,
select/pselect6), in both bridge copies, plus `dist/worker.js` rebuilt with
`build.sh` (which reproduces `dist/` exactly at the base).

Verified with `tests/hiptr.c` (buffers above 2 GiB, then mremap and raw
SYS_stat / gettimeofday / rt_sigaction / getrusage) and
`lot-inject.mjs --worker <file>`, which serves a local worker.js with the live
headers:
- live worker: "mremap … CONTENTS WRONG", then SYS_stat segfaults (exit 139);
- PR worker: PASS; also rustc + run, nu, `cargo run` of the serde demo.

Second commit on the PR (8ecafa4): `worker.ts`'s asyncify fork paths now use
`ptr >>> 2` (nine sites). The legacy fork scratch comes from `memory.grow`, so
it sits above 2 GiB once a process is that big. Not reproduced from above
2 GiB; ordinary forking (sh pipelines, subshells, rustc → linker, nu
externals) still works on the PR worker.

**Our own bug found along the way:** wali-musl's `crt/crt1-command.c` passes
main's return value straight to `__proc_exit`, skipping `exit()`. So atexit
handlers and the stdio flush never run: a C program whose stdout is a file or
pipe loses everything after the first line (`tests/twolines.c`: only "one").
It happens on the live worker too, so it is not LinuxOnTab's bug. Rust is not
affected (its own stdout flushes), but cc-built C tools are. **Fixed** (PATCHES.md): `_start` now calls `exit(r)`.
In the guest, `twolines > file` gives all three lines plus the atexit line
with rc=3. Rust programs built in the guest with the new crt, `cargo run` of
the serde demo, and nu's exit codes all still work. (The clean `cargo run`
took 120 s once against 55 s before; a rerun took 52 s, so it was host load.)
Upstream PR: Wasm-Thin-Kernel-Interfaces/wali-musl-libc#3 (the repo moved there
from arjunr2/wali-musl; fork dlouwers/wali-musl-libc, branch
`fix/crt-exit-after-main`, clean clone in `src/wali-musl-fork`). It contains
only the crt change; it offers `_Exit` or `atexit` as alternatives if WALI
needs `__deinit` on every exit. Filed kilian-ai/linuxontab#24: a wasm trap in a non-main WALI thread
leaves the process hung (its task ends, the main thread waits in join
forever; SIGTERM still ends it). Main-thread traps give SIGSEGV (139);
abort/panic, in any thread, give SIGABRT (134). Repro: payload
`test/trap.rs` and `test/hang.sh`. Still not filed: the per-worker mmap
free list. The owner
has been quiet since 2026-11-01, so the PR may sit; we don't depend on it
(our musl avoids mremap).

## Later

### Proc macros via dynamic linking in the kernel loader (option 3)

Not started; option 1 (out of process) is the one being built. This is the
version where rustc really `dlopen`s a proc macro into its own address space.

- **What a proc macro would be**: a wasm shared library in the
  [tool-conventions dynamic linking](https://github.com/WebAssembly/tool-conventions/blob/main/DynamicLinking.md)
  form: a `dylink.0` custom section (memory size and alignment, table size,
  needed libraries, export/import info), code built with `-fPIC`/
  `-C relocation-model=pic`, imports `env.memory`, `env.__indirect_function_table`,
  `env.__memory_base`, `env.__table_base`, `env.__stack_pointer`, and
  `GOT.mem.*` / `GOT.func.*` globals for every symbol it takes the address
  of. wasm-ld makes these with `-shared --experimental-pic` (`-pie` for the
  main module).
- **What the main module needs**: rustc and its std rebuilt as PIC with an
  exported table that can grow (`--export-table --growable-table`) and with
  all symbols a library may resolve against exported (`--export-dynamic`).
  Shared memory is already in place (threads).
- **What the loader needs** (LinuxOnTab's JS bridge, `wali-bridge.js` /
  `worker.ts` on the `feature/linux-kernel-integration` branch): a `dlopen`
  that reads the file, parses `dylink.0`, allocates `memory_size` at
  `memory_align` in the process memory (through the bridge's mmap allocator)
  and `table_size` slots by growing the shared table, then instantiates the
  module with `__memory_base`/`__table_base` set and `GOT` globals bound to
  addresses in the main module (or other libraries), runs
  `__wasm_apply_data_relocs` and `__wasm_call_ctors`, and returns a handle;
  `dlsym` returns a data address or a table index. musl's `dlopen`/`dlsym`
  in wali-musl become syscalls (or `wali.*` imports) into that loader.
- **The hard part: threads.** A wasm instance lives in one worker. Every
  thread of the process is its own worker with its own instance of the main
  module, so a library must be instantiated in every existing worker, and in
  every worker created later, with the same memory and table base. That
  needs a per-process registry of loaded libraries that each worker replays
  (Emscripten's `LOAD_ASYNC`/`dynamicLibraries` + `loadDylibs` in pthreads
  is the reference design). rustc runs macro expansion on its main thread,
  but codegen threads would still call into anything in the table.
- **Also needed**: TLS in shared libraries (`__tls_base` per thread,
  `__wasm_init_tls`), `dladdr` for rustc's sysroot lookup (we patched around
  it), and rustc's `proc-macro` output kind on this target set to the shared
  library form instead of option 1's executable.
- **Why later**: it changes LinuxOnTab's loader (a fork or upstream work, ask
  first) and rebuilds the whole toolchain as PIC. Upside: macros run at
  native call speed in rustc's process, as on Linux, and the same loader
  would serve rust-analyzer's proc-macro server and any C `dlopen` user.

#### Trying it by hand

`node /mnt/games2/rust-wali-build/tools/lot-try.mjs` opens next.linuxontab.com
in a visible Chromium and swaps in our initramfs (`--worker FILE` also swaps
the worker, e.g. the PR #23 build). In the guest, `. /opt/wali/rust-env.sh`
sets PATH, HOME, the CA bundle and the cargo config, and creates `/root/pmdemo`.
Cargo uses crates.io by default; `WALI_VENDOR=1` before sourcing switches it to
the vendored crates.
`tools/lot-inject.mjs` (headless, scripted) is kept there too; the scratchpad
copy may be cleared.

#### cargo with TLS (2026-12-13)

The user tried it by hand: cargo run, clippy and nu all worked, but cargo could
not reach crates.io ("Unsupported protocol": curl was built without TLS). Now
rebuilt with the vendored OpenSSL 3.6.3 and HTTP/2 (nghttp2), and libgit2 with
https. Three fixes, all in `PATCHES.md`:

- **openssl-src** did not know the target: mapped to `linux-generic32` with
  `no-asm`. It links `-latomic`, so the sysroot got an empty `libatomic.a`
  (wasm atomics are native).
- **tar** chose its wasm32 stubs over the unix code (as filetime did), so
  unpacking a crate failed with "failed to set permissions … Not implemented".
- **libz-sys** builds zlib with `Z_SOLO` for every wasm32 target. That drops
  the default allocator, so `inflateInit` returned `Z_STREAM_ERROR` and
  libgit2 failed with "failed to init packfile stream". Now `Z_SOLO` only for
  wasm32 without linux. `tests/zinit.c` checks it in the guest.
- The guest has no CA certificates and switches root to ext4, so the host's
  Mozilla bundle ships as `/opt/wali/etc/ca-certificates.crt`; `rust-env.sh`
  sets `SSL_CERT_FILE` and `CARGO_HTTP_CAINFO`.
- Cargo does not rebuild registry crates (or their build scripts) when the
  vendored source changes: delete their dirs under `target-cargo/release/build`
  and `target-cargo/wasm32-wali-linux-musl/release/build`.

Measured in the guest (headless, mem 2048):

| step | time |
|---|---|
| `cargo -vV` | 0.9 s, `ssl: OpenSSL 3.6.3` |
| `cargo add itoa` (index over https) | 3.8 s |
| `cargo search serde` | 2.0 s |
| `/root/pmdemo` `cargo run`, serde + serde_json downloaded from crates.io | 55.8 s, "round trip ok" |
| `cargo add rand` + `cargo build` (8 crates) | 23.4 s |
| git dependency over https (`dtolnay/itoa`) + build | 10.7 s |

cargo.wasm is 31 MB (was 28 MB). Not tried: SSH git, `cargo publish`/login.

#### Prototype on the LinuxOnTab runtime (2026-12-13, in progress)

`proto/lot/` (local only, see its README): the course look (ghostty-web,
`web/style.css`, fonts) on LinuxOnTab 2.0's runtime (`bootMachine` from
tombl/distro, our patched `worker.js`, their `vmlinux.wasm` and lean
rootfs, their WispSlirp cut out of next.linuxontab.com into
`/mnt/games2/rust-wali-build/proto-assets/lot/wisp-slirp.mjs`).
`proto/lot/stage.sh` symlinks it all into `/mnt/games2/rust-wali-build/proto-site`
and serves it isolated on :8090; `proto/lot/try.mjs` drives it headless.

- Our init writes `/tmp/.lot-autorun` when the cmdline has `wali_autorun`
  (the rootfs's `/etc/rc` runs it on the console), so the page opens in nu
  with the Rust env, and blanks LinuxOnTab's `/etc/motd`.
- Measured (headless, local server, warm): prompt after 6.4 s (1.2 s to
  boot). `cd /root/pmdemo; cargo run` (serde from crates.io) 70.8 s.
- After the reboot (2026-12-13): the user saw it work in Firefox too.
  `cargo new` 0.5 s, `cargo add rand` 3.3 s, `cargo build` 13-14 s,
  `cargo run` "Hello, world!", each as its own nu line. The earlier "hangs"
  were not memory: **in the prototype's interactive nu, the second external
  command on one line fails with "Permission denied"** (`^touch a; ^touch b`:
  a is made, b fails at /bin/touch; also `cargo -V; cargo -V`). A built-in
  plus an external is fine. On LinuxOnTab's page, `nu -c` with the same line
  works, and so does hush. So it is tied to interactive nu (job control:
  process groups / controlling tty from `setsid cttyhack`); EACCES fits
  setpgid() on a child that has already exec'd.
- **Fixed** (same day): my own wali patch in nu-system joins the child to the
  pipeline's process group through posix_spawn (no fork, so no `pre_exec`).
  For the second statement the stored group was the first command's, which
  no longer exists; in posix_spawn the failing `setpgid` fails the spawn,
  where upstream's `pre_exec` ignores it. Now nu checks the group with
  `killpg(pgrp, 0)` and starts a new one if it is gone (`PATCHES.md`).
  Verified in the prototype: `^echo a; ^echo b`, `cargo -V; cargo -V`,
  `cargo new … ; cargo add rand …; cargo build …; cargo run` on one line
  (18 s, "Hello, world!"), `^sleep 1 | ^cat; ^echo …`, and Ctrl-C stopping
  `^sleep 30` alone and as the second command.
- try.mjs: nu's redraws make the output noisy; a failing external command
  stops the rest of a nu line, so the marker is lost (write logs to files).

#### The toolchain as a lazy disk (2026-12-13)

The 507 MiB initramfs was fetched whole and stayed in tab memory. Now:

- `tools/mk-rustdisk.sh` (in `/mnt/games2/rust-wali-build`, also run by
  `pack.sh`) puts `payload/rust` in a read-only ext4 without a journal,
  cut into 1 MiB chunks; each non-zero chunk is gzipped and named by its
  sha256 (`rustdisk/c/<hash>.gz`, plus `manifest.json`). Fixed UUID, hash
  seed and `E2FSPROGS_FAKE_TIME`: a rebuild of the same tree changes no
  chunks. 597 MiB image, 470 data chunks, 130 MiB gzipped in total.
- The page's block device fetches a chunk on the first read from it, plus
  the next six ahead; fetched chunks go to Cache Storage; at most 96 stay
  decompressed in memory. The runtime awaits `storage.read`, so a read can
  wait for the network.
- `pack.sh` also writes `initramfs-lean.cpio.gz` (16 MB, without
  `payload/rust`; 44 MB of the rest is `lld`). With `wali_rustdisk` on the
  cmdline, init mounts `/dev/vdb` read-only at `/opt/wali/rust`.
  `?disk=full` still boots the old way.
- The guest's kernel has ext2/3/4, squashfs, erofs and overlay.

Measured (headless Chromium, local server, so no network latency):

| | cold | warm (Cache Storage) | full initramfs |
|---|---|---|---|
| prompt | 2.6 s | 2.3 s | 7.5 s |
| `rustc -V; cargo -V` | 0.97 s | 0.86 s | 1.6 s |
| JS memory of the tab | 1111 MiB | 1111 MiB | 3333 MiB |

Warm: 0 chunks fetched, 192 from the cache. Over a session (rustc -V, the
serde demo, cargo new/add rand/build/run, clippy) 116 MB was fetched. The
serde demo took 42 s (56-71 s with the full initramfs).

With Chromium's network throttling (60 ms latency, 50 Mbit/s, cold):
prompt after 16.7 s with the lazy disk against 98.2 s with the full
initramfs; the first `rustc -V` 5.5 s (0.4 s once all is in memory). The
serde demo did not finish within 300 s in either case. Its marker can also
be lost when cargo fails (nu stops the line), so that result is open.
Before that measurement: real network latency was unknown. `rustc -V` alone reads about 185
chunks, so with six-ahead read-ahead a remote host costs roughly 30 round
trips; larger chunks or a wider read-ahead may be needed. `lld` (44 MB)
could move to the disk too.

#### The serde demo over a slow line: not settled (2026-12-13)

`/mnt/games2/rust-wali-build/tools/proto-bench.mjs` drives the prototype
headless (try/catch around each command, so a failing external still
reports; `--slow LATENCY,MBIT` uses Chromium's DevTools network emulation,
`--url` another server, `REQLOG=1` counts requests).

- At 60 ms / 50 Mbit, `cargo fetch` for the serde demo took 13-15 s and
  `cargo run --offline` after the build 0.8-6 s, but `cargo build
  --offline` did not finish within 150-400 s (about 40-53 s without
  throttling, DevTools emulation on or off).
- During that build the page requested `worker.js` 303-306 times: every
  guest process and thread is a new Web Worker that loads it. With
  `--pages-cache` (max-age=600, as GitHub Pages sends) the count stayed
  the same, but Playwright also counts requests answered from the cache,
  so that does not prove the cache was missed.
- Unreliable: one run had a system suspend in it (16:16:54-16:17:12), and
  the last runs had a host load average of 43 (another session's podman
  build plus a game); 50 process spawns then took anywhere between 3.9 and
  16.8 s with no link to the throttling.
- To do on a quiet host: the same build with only latency, only bandwidth,
  and none; and look at how worker.js reaches each new Worker (if it is a
  network fetch per process, hand it to the runtime as a Blob URL or let
  the Service Worker serve it).

#### Settled: it was the test, not the build; prefetch added (2026-12-13)

On a quiet host (load 1-2) the "stalled" build turned out to be a test
artifact: the page kept only the last 64 kB of output in `window.__out`,
and the bench looked for its marker after an offset into that buffer, so
after a chatty build it never saw it. The buffer now keeps 2-4 MB and the
bench searches the whole buffer for its unique marker. With that fixed the
build finishes under every network setting (the DevTools emulation was
also verified to apply: 3.6 MB took 770 ms throttled, 15 ms without).

worker.js is loaded about 400 times in a session (one Worker per guest
process), but with cache headers it costs nothing measurable: 30 process
spawns take 1.2 s with or without throttling.

New in `main.js`: 3 s after boot the page fetches all toolchain chunks
into Cache Storage in the background (3 at a time, never into memory);
`?prefetch=0` turns it off. 60 ms / 50 Mbit, cold, 30 s idle after the
prompt (someone reading the lesson):

| | prefetch on | prefetch off |
|---|---|---|
| prompt | 10.4 s | 9.8 s |
| first `rustc -V` | 0.9 s | 5.5 s |
| serde demo `cargo build` | 39.7 s | 47.0 s |
| waiting on the network during reads | 3.8 s | 15.2 s |

In 30 s the prefetch had fetched 415 of the 470 chunks. Unthrottled: the
serde build 36 s, `cargo new` + `add rand` + `build` 16 s.

### What the prototype takes from LinuxOnTab, and what could replace it (2026-12-13)

Licences as GitHub reports them: `tombl/distro` MIT; `kilian-ai/linuxontab`
none (so all rights reserved); `kilian-ai/linux` NOASSERTION (a Linux tree,
so GPL-2.0, source public). The runtime package in our fork
(`shell/linux-dist-7.1`) has a `LICENSE.lowland-kernel`: MIT, "contributors",
for "the TypeScript and JavaScript source code in this package". That
package holds tombl's code plus LinuxOnTab's `src/lot/`, so whether the
MIT covers `src/lot/` too is unclear; only the author can say.

| Part | Size | Origin | Licence | What we use of it |
|---|---|---|---|---|
| `dist/index.js`, `dist/worker.js` (tombl's `@lowland/kernel`) | 110 + 88 kB | tombl/distro 7627e66 | MIT | all: boot, virtio, workers |
| `src/lot/wali-bridge.js` (bundled into `worker.js`) | 440 lines | LinuxOnTab (+ my PR kilian-ai/linuxontab#23) | unclear | all: it runs every WALI binary (rustc, cargo, nu) |
| `src/lot/wasi-bridge.js` (bundled) | 484 lines | LinuxOnTab | unclear | nothing |
| `vmlinux.wasm` | 6.3 MB | kilian-ai/linux, branch wasm-linuxontab-7.1 | GPL-2.0 | all; publishing needs a source offer (a link to the exact commit) |
| base initramfs (`tools/base-initramfs.cpio`: `/init` + busybox 1.38.0.git, wasm) | 1 MB | LinuxOnTab | busybox GPL-2.0, init unclear | busybox, the 20-line `/init` |
| lean rootfs (`rootfs-lean.data`, ext4) | 3.6 MB | LinuxOnTab | unclear (busybox GPL) | busybox, `/etc/rc`, passwd/group/profile, terminfo, `cert.pem` |
| `wisp-slirp.mjs` | 104 kB | LinuxOnTab, extracted from their page | none | ARP, TCP via Wisp, DNS via their DoH relay |
| `wisp-transport.js` | 6 kB | LinuxOnTab | none | the WebSocket only |
| Wisp relay `linuxontab-net.fly.dev`, DoH `relay.linuxontab.com` | - | LinuxOnTab's servers | - | all networking |

The lean rootfs holds 108 files with data (2.7 MB): busybox (2.2 MB), a
CA bundle, LinuxOnTab's own tools (`lotfetch`, `apk`, `install-https-tools`),
configs for nginx/httpd/redis/ssh (with SSH host keys), terminfo, and about
80 launcher stubs for packages that are not in the lean image. Of it the
course uses busybox and what `/etc/rc` does: mount proc/sys/dev/devpts, set
the clock from `lot_epoch`, set up eth0/route/resolv.conf from `lot_ip`, set
the tty size from `lot_tty`, print motd, then run `/tmp/.lot-autorun`.
That is about 30 lines of shell.

`wisp-slirp.mjs` also has things the course does not want: `/_v8/eval`
(guest-supplied JavaScript run in the page's engine), `/_pkgdrop/`, an
in-page TLS terminator (`lot-tls.wasm`) and fixed `/etc/hosts` entries.

#### Open replacements

- **Runtime**: keep tombl's MIT code; it is already the bulk of `dist/`.
- **Rootfs and init**: tombl/distro has MIT build recipes (Nix) for busybox,
  musl, ncurses (terminfo), ca-certificates and an image builder
  (`distro/busybox`, `distro/image`, `distro/basic-init`). Our own rootfs is
  busybox, our own `/etc/rc` (the 30 lines above, rewritten), passwd/group,
  terminfo and the CA bundle we already ship. It could also go straight in
  the initramfs: no `vda` at all.
- **Network**: tombl/distro's `packages/linux-guest/src/network.ts` (MIT) is
  a userspace TCP/IP stack on `ethernetDevice` with per-connection
  `TcpSession` callbacks, i.e. the SLIRP part. What is missing is a small
  Wisp client that maps a `TcpSession` to a Wisp stream (Wisp's protocol is
  documented and small). DNS can avoid DoH: answer each name with a fake
  address and CONNECT to the name over Wisp, so the relay resolves it. That
  also lets the relay allow by hostname (crates.io, static.crates.io,
  index.crates.io, github.com, codeload.github.com).
- **WALI bridge**: two ways.
  1. Our own WALI bridge for tombl's worker. The job is known (number and
     struct translation, mmap via memory.grow, argv/env); I know this code
     from the PR, which is exactly why a clean rewrite has to be done from
     the WALI spec and the kernel's ABI, not from theirs.
  2. No bridge: tombl/distro builds Rust for `wasm32-unknown-linux-musl` on
     its own ILP32 ABI, syscalls through musl, no WALI
     (`distro/rust-toolchain`, `distro/rustc`, `distro/rust-cli-matrix`). Our
     toolchain would be rebuilt for that target. Bigger, but then nothing of
     LinuxOnTab remains, and the course runs on an MIT stack that is tested
     upstream.
- **Relay**: our own Wisp server with a host allowlist (still to choose an
  implementation and check its licence).

Asking the author (one question: may `src/lot/`, the rootfs and
`wisp-slirp.mjs` be used under MIT?) could make all of this unnecessary,
but leaves the course depending on their servers and their choices.

### Our own WALI bridge (clean room, 2026-12-13)

Written by a fresh agent that was barred from LinuxOnTab's code, site and
these NOTES; sources: the WALI spec and repo, wali-musl, the asm-generic
syscall ABI, the libc crate's wali code, tombl/distro at 7627e66. It did
read our own wali-musl changes and PATCHES.md (our code; some comments there
describe LinuxOnTab bugs, not their code).

- Repo `/mnt/games2/rust-wali-build/src/wali-runtime` (local git, not
  pushed): tombl's `packages/kernel` + `packages/bytes` vendored under
  `tombl/`, the bridge in `src/wali/bridge.ts` + `memory.ts`,
  `src/extension.ts`, `src/lowland-args.ts` (about 1400 lines, MIT,
  Copyright Dirk Louwers). `build.sh` → `dist/index.js`, `dist/worker.js`.
- Changes to tombl's files: hooks in `worker.ts` (extension imports, entry,
  siginfo handler) and `wasm.ts` (accept extra imports; refresh the memory
  view after growth). 67 changed lines.
- All 171 `SYS_*` imports the binaries use, plus the wali-musl helpers
  (`__init`, argv, env file via memfd, `__clone` with our clone entry,
  `__wasm_thread_spawn`). mmap/munmap/mremap on a page bitmap after
  `__heap_base`. ENOSYS: fork, shm*. No-ops: mprotect, set_robust_list,
  fadvise; brk never moves; longjmp ends the process (134).
- Served from `/mnt/games2/rust-wali-build/proto-site-clean` on :8092
  (`stage-clean.sh` in the repo). It still loads LinuxOnTab's rootfs and
  network files by symlink; those are being replaced separately.

Bench (s, old runtime / new): prompt 3.2 / 2.0; `rustc -V` 1.0-1.3 /
0.8-0.9; serde demo `cargo build` 52-55 / 47-51; cargo new + add rand +
build 21 / 18; clippy 16 / 14. Ctrl-C works for externals and a cargo
build. A guest stress test (threads, ~1 GiB of 64 MiB blocks, high-address
I/O, spawning from a thread, a pipe between children) passes. My own check
on :8092: rustc -V, cargo new/add rand/run, clippy and a two-external pipe
all ok.

### Our own init, tombl's rootfs (2026-12-13)

`?root=clean` boots without LinuxOnTab's initramfs or rootfs:

- `/init` is our own WALI program (`src/wali-runtime/guest/init.c`, MIT,
  built by `guest/build.sh` with the toolchain binaries' link flags:
  `--import-memory --shared-memory --export-table --export=__heap_base
  --export=__data_end`; without them the kernel answers ENOEXEC). It mounts
  tombl/distro's rootfs (`/dev/vda`, erofs, read-only) under a tmpfs
  overlay, bind-mounts the initramfs's `/payload` at `/opt/wali` (no copy),
  mounts the toolchain disk at `/opt/wali/rust`, moves the root and runs
  `/opt/wali/rc.sh` (ours) with the rootfs's busybox.
- The bridge needed `SYS_mount`, `SYS_umount2`, `SYS_pivot_root` (added by
  the clean-room agent; mount's flags arrive as i64).
- `guest/pack-initramfs.py` writes the initramfs reproducibly (newc, mtime
  0, `/dev/console` node included): 15 MiB gzipped, from
  `payload/root/payload` without `rust/`.
- The rootfs is low.land's published image, `rootfs-02d02ea8….erofs`
  (6.6 MiB, busybox 1.38.0.git built by tombl/distro), kept in
  `/mnt/games2/rust-wali-build/dl/lowland/`. tombl's busybox (native ABI)
  runs unchanged on this kernel. It has no `/etc/os-release`. For the
  GPL source offer we still need the tombl/distro commit that built it;
  building it ourselves from `distro/busybox` (tombl/busybox 7a7adb6) would
  settle that, but needs Nix.

Bench, `?root=clean` vs the old root on the clean runtime (s): prompt 1.5 /
2.0; `rustc -V` 0.8 / 0.8; serde demo build 38.5 / 47-51; cargo new + add
rand + build 14.7 / 18; clippy 10.6 / 14.4. My own check: rustc -V, cargo
new/add rand/run, ls ok.

With `?root=clean`, what is still LinuxOnTab's: `wisp-slirp.mjs`,
`wisp-transport.js`, and their Wisp relay and DoH servers.

### Our own network (2026-12-13)

`?root=clean&net=clean` uses no LinuxOnTab code or servers (checked with
request logging: only the page's own origin and the relay's WebSocket).

- Page: tombl/distro's userspace TCP/IP stack (`packages/linux-guest/src/
  network.ts`, MIT, vendored in wali-runtime with two small changes: no
  guest agent, `attachEthernet`) plus our `src/net/wisp-client.ts` (Wisp
  v1, written from the protocol description) and `clean-network.ts` (one
  Wisp stream per guest TCP session). DNS: A queries get a fake address in
  198.18.0.0/15 and the CONNECT carries the hostname, so the relay
  resolves; no DoH. Guest 192.0.2.2/24, gateway/DNS 192.0.2.1 (tombl's
  addressing; rc.sh reads `lot_gw`).
- Relay: `relay/wisp-relay.mjs` (Node, no dependencies, MIT). Allowlist:
  crates.io, index.crates.io, static.crates.io, github.com,
  codeload.github.com, objects.githubusercontent.com,
  raw.githubusercontent.com; ports 80/443; refuses IP literals and names
  that resolve to private, loopback, link-local and similar ranges, and
  connects to the address it checked (no DNS rebinding). Local:
  ws://127.0.0.1:8093/, log in `logs/relay-8093.log`.
- main.js: `?net=clean` and `?relay=URL` (default ws://localhost:8093/).

Bench (s, new network / LinuxOnTab's): `http get` index.crates.io 0.4-0.8
/ 0.8-1.0; serde demo fresh build 49-51 / 52-54; cargo new + add rand +
build 17-18 / 20-21; a git dependency (itoa from github.com) 4.7-5.6 /
5.9-6.3. A host off the list (example.com) fails with "I/O error". My own
check: cargo new + add rand + run 23 s, example.com refused.

Open: a refused host shows as a reset, not "connection refused" (Wisp v1
has no connect reply); cargo's fast check against api.github.com is
refused and it falls back to a normal fetch (adding api.github.com would
allow it); the relay still has to be hosted somewhere.

## Vendored crates for the lessons: no relay needed

`tools/mk-vendor.sh` (in the build dir) makes one throwaway project per lesson
(the serde demo, and `cargo add rand`), runs `cargo vendor` over both and puts
the union in the initramfs as `/opt/wali/vendor`. That is 19 crates: serde,
serde_json, rand 0.10 and their dependencies. `cargo vendor` takes every
platform's dependencies, but for these crates that adds only r-efi, with no
windows-sys. The vendor directory is 15 MB, 2.2 MB gzipped, so the clean initramfs
grows from 15.9 to 17.1 MB.

The kernel argument `wali_vendor` (rc.sh) sets `WALI_VENDOR=1`, and
rust-env.sh then points crates-io at the directory. The page passes it with
`?crates=vendor`, and `?net=0` implies it.

Checked with `?root=clean&net=0`, which has no network device at all:
- the serde demo builds and runs;
- `cargo new` + `cargo add rand` + `cargo run` with `rand::random_range` works;
- the page made requests only to its own origin;
- `cargo add regex` fails, as it should, because regex is not vendored.

Timings, alternating with the local relay (load 5–8, so noisy):

| | vendored | local relay |
|---|---|---|
| serde demo, fresh build | 43.0 / 42.8 s | 47.3 / 37.0 s |
| new + add rand + run | 15.5 / 12.9 s | 18.6 / 13.9 s |

The two are about equal, because compiling dominates and the local relay has
almost no latency. A remote relay would add a round trip per connection, and
vendoring avoids that. The real gain is elsewhere:
- nothing needs hosting for the lessons;
- it works offline;
- there is no allowlist or abuse surface.

The relay stays an option for free experimenting. The first boot after
repacking took 14 s to the prompt, because the new initramfs was not cached
yet; after that it was 1.5–1.8 s.

Since 2026-12-13 vendored crates are the default with `?root=clean`.
`?crates=net` switches back to crates.io over the network.

Checked both ways:
- by default, `cargo add rand` works and `cargo add regex` is refused;
- with `?crates=net`, both are added over the relay.

The rust-env.sh banner says which source cargo uses. When a lesson adds a
crate, add it to mk-vendor.sh, run that, and repack the initramfs.

## Licences and sources (2026-12-14)

The full table is in wali-runtime's SOURCES.md. In short:

- **Kernel** (GPL-2.0): pinned. `vmlinux.wasm` carries its own pointer:
  kilian-ai/linux `wasm-linuxontab-7.1` at `f11cdab81c64`, which is public
  and is the branch head. Best practice is to serve a mirror of that source
  with the page (a fork at that commit, or a tarball), so we do not depend on
  their repo.
- **Rootfs** (low.land image, GPL busybox and apk-tools): not pinnable. Its
  apk database names busybox 1.37.0-r0, apk-tools 3.0.5, e2fsprogs 1.47.4
  and ca-certificates 3.131.1, but not the tombl/distro commit. tombl changed
  its busybox recipe on 2026-12-13, the day we downloaded the image, so the
  source could be `4ad91c8` or `7a7adb6`. It cannot be published as is.
- **Toolchain, crates, ghostty-web, fonts, our code**: permissive, plus a
  few MPL-2.0 crates and the MPL CA bundle; pointing to their source is
  enough. libgit2 in cargo is GPL with the linking exception.
- **LinuxOnTab files** are not loaded by `?root=clean&net=clean`;
  stage-clean.sh still links them for the old paths.

Ways out for the rootfs:
1. **No busybox at all.** init does what rc.sh does now: mounts, address,
   route, hostname, stty. The rootfs is then only our files. The user works
   in nu, and nu has ls, cat and the rest built in. There is no GPL userland;
   the kernel is the only GPL part.
2. **Build busybox ourselves**, from upstream 1.37 source, as WALI with our
   toolchain. That gives a known source; it is a risk on vfork/NOMMU in the
   bridge.
3. **Build tombl/distro ourselves at a pinned commit** with Nix. This needs
   Nix installed, and still brings tombl's ABI busybox along.

Also open: the first boot with `?net=0` takes 14 s to the prompt, against
1.5 s with a network. The kernel's `ip=` argument probably waits for an
eth0 that is not there.

## No busybox: the initramfs is the root (2026-12-14)

The low.land rootfs is gone. The initramfs is the whole root, and
`guest/init.c` does what busybox and rc.sh used to do. The guest's only
userland is now our init, nu and the toolchain, so the kernel is the only
GPL part the page serves. The rootfs source problem is gone with it.

What changed:
- **init.c**: mounts; resolv.conf, hostname, passwd and group; lo up through
  ioctl; the toolchain is now /dev/vda; the console as the controlling
  terminal with the page's size. It starts nu with `posix_spawn` (WALI has
  no `fork`, so the first attempt failed with ENOSYS) and restarts nu when it
  exits.
- **setup.nu** in the payload: the cargo config, vendored or not, and pmdemo.
- **The clock is right without anything.** The first init called
  clock_settime, which the bridge lacks, and the kernel then refused it with
  ENOEXEC. I had the clean-room agent add the call, then dropped the request
  once it turned out the call was not needed.
- **`rust-lld` was a shell script.** It is now a small WALI C program,
  `guest/rust-lld.c`, on the toolchain disk; the rebuild changed 82 chunks.
- **main.js**: no rootfs disk with `?root=clean`; no `ip=` without a NIC. That
  was what made `?net=0` take 14 s to the prompt; it is now 1.1 s.

Results:

| | busybox-free | before |
|---|---|---|
| prompt | 1.1 s | 1.5 s |
| serde demo fresh | 33.9 s | 38.5–43 s |
| new + add rand + run | 12.3 s | 13–15 s |

clippy, test and `?crates=net` (TLS, DNS) all work.

Open:
- `src/lowland-args.ts` in the bridge is now unused with `?root=clean`. The
  bridge is clean-room code, so the agent should remove it.
- `?shell=sh` means nothing any more; there is no shell.
- The test scripts in payload/test still need sh, and the course does not
  use them.
- The kernel source mirror for publication.

## Lesson files in localStorage (2026-12-14, built and tested)

The lessons need the learner's files to survive a reload, kept in
localStorage, just as the Go track does: ~/course is a MemoryFs on the
page, mounted over 9p and copied to `lessons/go/files`. In this stack the
same works without 9p:

- **The device.** tombl's runtime has `fileSystemDevice({ tag, cache })`, a
  virtio-fs host side (FUSE over virtio). The kernel has virtiofs built in.
  The page implements tombl's `FS` interface over an in-memory tree; init.c
  mounts it with `mount("course", "/root/course", "virtiofs", 0, 0)` when
  the page attached it.
- **Saving.** Like the Go track: text files only, at most 64 kB each and
  1 MB in all, debounced 0.5 s, under `lessons/rust/files`. The page fills
  the tree from it before boot, so the files are there before nu starts.
  If localStorage is blocked, everything works except saving.
- **Build output stays out.** `target/` would mean hundreds of MB through
  FUSE and over the quota. init sets `CARGO_TARGET_DIR=/root/.cache/target`
  on the tmpfs. Cargo.lock stays with the project and is text.
- **Coherence.** The Go track saves through the guest, because 9p kept
  attributes for a second. Here `cache: false` makes FUSE entry and
  attribute validity zero. With AUTO_INVAL_DATA, the guest drops stale
  pages when the mtime changes, so editor writes on the page side should be
  visible at once. This needs a test: page write, then an immediate
  `cargo run`. If it fails, save through the guest the way the Go track does.
- **Licence.** The device is tombl's (MIT). The FS on the page is ours,
  modelled on our own `web/ide.js`, and it is not bridge or network code.

**Built.** The pieces:
- `proto/lot/course-fs.js`: `CourseFS`, the in-memory tree, with tombl's
  `FS` interface plus `writeFile`, `readFile`, `snapshot` and `clear` for
  the page. With `?root=clean`, main.js attaches it as
  `fileSystemDevice(fs, { tag: "course", cache: false })`, and it is
  `window.__courseFs`.
- **init.c** mounts it at /root/course and sets
  `CARGO_TARGET_DIR=/root/.cache/target`.
- **The payload's cargo config** has `[cargo-new] vcs = "none"`, so there
  is no .git per project.

Test: `tools/proto-coursefs.mjs` in the build dir, with a reload in between.
- **Before the reload:** `cargo new` + `cargo run` in ~/course works, and so
  does a change to main.rs made in the guest.
- **localStorage** then holds Cargo.toml, Cargo.lock and src/main.rs, and no
  target/.
- **After the reload** the files are back, and `cargo run` prints the
  guest's version.
- **Page-side write:** `__courseFs.writeFile("hello/src/main.rs", ...)`,
  then at once `cargo run` in the guest prints the new text. That held twice
  in a row, so `cache: false` is enough and saving through the guest is not
  needed.
- **Directory operations:** mkdir, save, mv, rm and rmdir in ~/course all work.
- **Speed:** boot 0.9–1.1 s; a rebuild after a change takes 1.3 s.

The same test also showed a mistake in my own test scripts. The bench
compared positions in the raw buffer with the stripped one, so it showed
output too short. proto-coursefs.mjs slices the raw buffer first. For
proto-bench.mjs this only affected DUMP, not the timings.

## The Rust track (2026-12-14, built and tested)

`tracks/rust/` is a third track with the IDE layout, on the wali runtime
instead of unkernel. `nu scripts/build-site.nu --track rust` makes
`dist/rust/` (171 MB) from `build/wali/` plus the track's own files.

What it takes from the prototype, and what is new:
- **web/wali.js** boots the machine: the initramfs, then the course archive
  appended (`distros/course-<h>.cpio`: trainer, lessons, `look.nu`, and a
  `setup.nu` over the base one; the kernel unpacks newc archives in a row),
  the toolchain disk in chunks (`rustdisk/manifest-<h>.json`, chunks in
  `rustdisk/c/`, cached by wali.js in its own Cache Storage), CourseFS on
  virtio-fs, no network device (`wali_vendor`). It returns a pty-like
  object, so main.js's `connect` serves both runtimes.
- **web/ide.js** takes either runtime's ~/course: unkernel's MemoryFs (saved
  through the guest, as before) or the CourseFS (saved directly). Language,
  format command and indent come from `track.nuon`'s `editor`; gopls only
  for Go. The Go IDE test (`tests/ide.mjs`) still passes, and so do
  `tests/browser.mjs` (Nushell) and `tests/sw.mjs`.
- **Isolation on GitHub Pages.** The runtime needs SharedArrayBuffer. The
  Service Worker adds COOP/COEP/CORP to every response in its scope when
  build-site sets `ISOLATE` (Rust only). COEP is `credentialless`, so the
  blog's counter (cross-origin script) still loads; Safari gets
  `require-corp`, which blocks the counter. A first visit is not served by
  the worker, so main.js reloads once when it is in control (marked in
  sessionStorage, so it never loops and the counter skips that reload).
  Checked in Chromium and Firefox with serve.mjs without `--isolate`.
- **The trainer** is the Go one with cargo: `output` checks build and run
  the program (`<target>/debug/<name>.wasm`), `test` checks copy the
  learner's files to `/tmp/rust-check/<slug>`, add `check/*.rs` as
  `tests/course_check.rs` and run `cargo test --test course_check -- -Z
  unstable-options --format json` (the toolchain is nightly). No `timeout`
  and no `chmod`: the guest has no coreutils. Progress is in
  `~/course/.state`, which CourseFS does not keep; the page writes it back
  from its own key before boot.
- **The terminal size.** The guest got the size from before the lesson pane
  appeared (137 columns against 89), so the right prompt wrapped. main.js
  now fits again before boot and resends the size once connected.
- **Seven lessons** (24 since 2026-12-15, below): hello (output), variables and functions, ownership and
  borrowing, structs/enums/match, Option/Result/`?`, a crate (rand,
  `cargo add`), traits and derive with serde. Solutions pass and starters
  fail on the host (rustc 1.94) and in the browser.

`tests/rust.mjs` drives every lesson in Chromium and Firefox, served like
Pages (no isolation headers, `--prefix /lessons/rust`):

| lesson | check on the starter (fails) | check on the solution (passes) |
|---|---|---|
| 1 hello | 2.8 s | 0.6 s |
| 2 variables | 2.8 s | 3.0 s |
| 3 ownership | 3.0 s | 3.8 s |
| 4 structs | 2.8 s | 2.5 s |
| 5 errors | 3.0 s | 3.5 s |
| 6 rand | 4.3 s | 14.3 s (rand's first build) |
| 7 serde | 32.8 s (serde's first build) | 3.5 s |

- Welcome text 1.7 s after the page is opened (first visit, the reload
  included; Firefox 2.4 s), and the same after a reload. `cargo run` of
  lesson 1 takes 1.3 s.
- After a reload the progress is back ("all 7 lessons done") and so are the
  files.
- `cargo fmt` from the button reformats, and the result reaches the editor.
- A first visit downloads 77 MB before the prompt (47 MB of it is the
  toolchain disk's chunks that nu needs), then the rest in the background:
  166 MB in all, from Cache Storage after that.

CI: `rust-site` in release.yml builds the site on a tag from one archive of
`build/wali/` (`scripts/wali-inputs.nu pack`, 155 MB, pinned in
`image/pins.nuon` as `wali`). Its `url` is null until the archive is
published, and the job then only says so.

Not done yet, all for publishing:
- The kernel source next to the page (a mirror of kilian-ai/linux at
  `f11cdab8`, or our own build from it).
- wali-runtime (MIT, with the clean-room bridge) and the toolchain build
  recipe in a public repository; the musl fork's `course` branch is already
  on GitHub.
- The wali archive as a release asset, its URL in the pin.
- A release tag here, then the blog's `lessons.json` and the Learning tab.
- Not tried: Safari (no Safari here), phones (2 GiB guest memory).

### 24 lessons instead of 7 (2026-12-15)

An adversarial read of the seven lessons, by us and by a subagent reading
as a Java/Kotlin developer new to Rust, each finding checked against the
files: lessons 3, 5 and 6 could only be solved with the hint, which gave
away `for`, `if`, `Vec`, String methods and iterators that no lesson had
taught; Option and closures were used two lessons before they came; and
a few claims were wrong (`&str` "accepts a `String`", `Copy` "for small
values", `?` "returns `Err(e)`", std derives as proc macros, the lesson 4
hint's `match` missed a variant).

Now 24 lessons, in tracks/rust/LESSONS.md with a ledger of what each one
introduces; an exercise may only need its own lesson's row and earlier
ones. The old lessons are 5 (ownership), 7 and 8 (structs; enums), 11
(Result), 22 (rand) and 23 (serde); their exercises moved to the lessons
that teach what they need. Lesson 15 is a `tests` lesson as in the Go
track: the learner writes integration tests in `tests/`, which must pass
on `check/impl` and fail on four mutants.

- **Progress.** Lesson ids are the progress keys, so v0.3.0's progress
  would tick the wrong lessons. `track.nuon`'s `progress_version` (2 for
  Rust, 1 by default) replaces the page's fixed version: the Rust track
  drops old progress, the other tracks keep theirs. Files are kept per
  slug; 01-hello and 02-variables keep theirs, the other old slugs stay
  unused in localStorage.
- **Host tests.** `tracks/rust/test-lessons.nu`: every solution passes
  `check`, every starter builds and fails, starter and solution are
  rustfmt-clean, the solution has no clippy warnings. Host cargo (stable)
  with `RUSTC_BOOTSTRAP=1` for libtest's JSON output. CI runs it before the
  browser test.
- **clippy_allow.** The solution is what `lesson N --solution` shows, so
  it is written the way the lesson teaches. Where clippy wants something
  not taught yet (`is_multiple_of` in lesson 3, `mem::swap` in 5, `Default`
  for `Counter::new` in 7), the lesson lists that lint in `clippy_allow`.
- **Review.** After writing, a fresh subagent read all 24 lessons as a
  learner; its findings (no `()`/`Ok(())` before the log report needed it,
  `max_by_key` returning the last of equal maxima, a `pub use` that
  `check` would throw away, among others) were checked and fixed.

`tests/rust.mjs` on the 24 lessons, Firefox (Chromium passes the same):

| lessons | check on the starter (fails) | check on the solution (passes) |
|---|---|---|
| 1–14, 16–21 | 2.5–3.5 s | 2.3–4.5 s |
| 15 modules and tests | 15.0 s | 15.0 s (the tests run on impl and 4 mutants) |
| 22 rand | 3.5 s | 11.3 s (rand's first build) |
| 23 serde | 29.5 s (serde's first build) | 3.3 s |
| 24 log report | 4.5 s | 5.8 s |

Threads (lesson 21: `thread::scope`, mpsc, `Arc<Mutex>`) work on the
machine's one CPU. After a reload: "all 24 lessons done", files back.

### Our own kernel build (2026-12-14)

`vmlinux.wasm` is no longer LinuxOnTab's binary. We build it from the same
commit (kilian-ai/linux `f11cdab8`, unchanged, `linuxontab_defconfig`) in a
container with Debian trixie's clang/lld 19.1.7 and wabt
(`tools/kernel/build.sh` in the toolchain build directory). The build is
reproducible: a clean build of a fresh clone gives the same bytes. Compared
with LinuxOnTab's binary, every section has the same size and the same
types, imports, functions and names; only the version banner (compiler and
build host) and the data addresses after it differ. The binary names its
source in a `.wali.source` section. `tests/rust.mjs` passes with it in
Chromium (all lessons) and Firefox (lessons 1 and 7), with the same times.
The wali inputs archive is repacked with it (new sha256 in the pin).

Dependabot (2026-12-14): version updates weekly (Monday; minor and patch
grouped, majors separate) for npm and the actions here; security updates
switched on. Not covered: `image/pins.nuon` (Nushell, Go, the Debian
image digest), the Rust toolchain, and the lesson crates. Those must not
be bumped in `Cargo.toml` anyway: the crates are vendored on the toolchain
disk.

The prototype page (`proto/lot/`, on LinuxOnTab's runtime) is gone from the
repository now that the Rust track runs on our own runtime; the notes above
describe it as it was.

## Nushell on wali (2026-12-17, built and tested)

The Nushell track left unkernel (Linux in wasm running aarch64 programs in
an emulator) for the Rust track's machine: our Linux for wasm, wali-runtime,
and Nushell compiled for `wasm32-wali-linux-musl`. No emulator. The lessons,
the trainer, `check` in both forms, the progress in localStorage and the
link preview are unchanged; only the machine under them is new.

Why: one runtime for the two terminal-and-wasm tracks, a third of the
download, and a prompt and `check` that are faster (below). The trainer and
lessons already ran on nu 0.117 on both; the same nu file is on the Rust
toolchain disk.

### What changed

- **The system** (pinned as `wali_nushell` in `image/pins.nuon`, made by
  `scripts/wali-inputs.nu pack --inputs wali_nushell`, 13.4 MB): the Rust
  track's runtime and kernel (`build/wali/runtime`, unchanged), an
  initramfs with only our init (19 kB gzipped), and a disk with only nu
  (`bin/nu`, 43 MiB ext4, 41 chunks of 1 MiB, 10.6 MB gzipped; the nu file
  is the one on the Rust toolchain disk, sha256 b4b21235…). The disk is made
  by wali-runtime's `guest/mk-disk.sh` (reproducible: same manifest on a
  rebuild).
- **init** (wali-runtime, branch `guest/nushell-track`, commit bd65146): mounts `/dev/vda`
  only when asked: `wali_rustdisk` (the Rust toolchain, as before) or
  `wali_disk=DIR` (here `/opt/wali/nu`). It runs the initramfs's nu if
  there is one, else the disk's; `wali_host=NAME` names the host; it sets
  TERM, COLORTERM and LANG (the kernel passes TERM=linux, so nu drew no
  colours); no empty `~/course` is left without a share. The Rust
  course's arguments mean what they did.
- **web/wali.js** boots either track: `bootWali` takes the disk
  (`assets.rustdisk` or `assets.disk` with its mount point; each in its own
  Cache Storage), the course archive, an optional CourseFS, and `files`: a
  newc archive the page makes (`cpioOf`) and appends to the initramfs. The
  Nushell track puts its saved progress there, at
  `~/.local/share/nushell-course/progress.json`, where the trainer reads it.
  The disk's manifest is now kept in Cache Storage with its chunks: before,
  every visit fetched it, so neither wali track started offline
  (`tests/sw.mjs --track nushell` found it).
- **memory_mib now works.** The runtime's devicetree said 4 GiB of RAM and
  ignored its `memoryMiB` option; the wasm kernel ignores `mem=`. wali.js
  now merges `memory { reg = <0 size> }` into the devicetree: MemTotal is
  128704 kB at 128 (it was 4 GiB whatever the track said). This applies to
  the Rust track too: its 2048 MiB is now real. Its tests still pass.
- **scripts/build-site.nu** builds a wali track of either layout:
  terminal (Nushell: no Monaco, no lessons.json) or IDE (Rust), with a
  `disk` or a `rustdisk`. The Nushell track's course archive holds the
  trainer, lessons, the shell configuration and the home directory's files
  (`data/`, `.config/nushell/`).
- **Tests.** `tests/nushell.mjs`: every lesson's reference solution in
  both forms (`... | check n` and `check n { ... }`), every case from
  `tracks/nushell/check-cases.nuon` (Nushell's own error labels, a stream
  that fails part way, nothing piped, json and csv modes; the same file the
  host test `test-lessons.nu` uses), `par-each`, a 100k-row sort and a
  2000-row table drawn, the progress after a reload; served like Pages under
  `/lessons/nushell/` with its cache headers. `tests/nushell-memory.mjs`:
  what memory_mib limits (below). `tests/browser.mjs` takes `--dir`, to
  measure another build.
- **CI** (`.github/workflows/release.yml`): Nushell moved from the unkernel
  `site` job to the wali job with Rust (host tests, fetch the pinned
  system, build, browser test; attach to the release on tags).
- `scripts/build-image.nu`, `image-key.nu` and `tests/guest.mjs` are for the
  Go track only now; Alpine and the aarch64 nu stay for Go.

### Measured

`tests/browser.mjs --runs 3 --base /lessons/nushell/`, Chromium 159 and
Firefox (playwright's), a fresh context per run (nothing cached; a wali
build's first visit includes its one reload for isolation). Bytes are as
served by `serve.mjs`, without compression (the disk chunks and the erofs
image are compressed already; Pages may gzip the kernels' wasm). The
unkernel build is origin/main's (`build 741f10de9ee7`, image
`de08b2c6…`); "nu in initramfs" is the same wali build with nu in a
38 MiB initramfs instead of on the disk.

| | unkernel (v0.4.x) | wali, nu on the disk | wali, nu in the initramfs |
| --- | --- | --- | --- |
| first visit, bytes | 33.4 MB | 19.0 MB | 19.2 MB |
| biggest parts | image 17.7 MB, kernel 12.8 MB | kernel 6.3 MB, disk 10.6 MB (41 chunks) | initramfs 11.4 MB, kernel 6.3 MB |
| welcome, Chromium (median of 3) | 1.20 s | 0.94 s | 0.91 s |
| welcome, Firefox | 1.36 s | 1.06 s | 1.15 s |
| `check`, Chromium (3 runs) | 181–307 ms | 71–77 ms | 70–74 ms |
| `check`, Firefox | 239–248 ms | 126–139 ms | 136–152 ms |
| cross-origin isolated | no (not needed) | yes (Service Worker) | yes |

`tests/nushell.mjs` at 128 MiB: every lesson in both forms, median 102 ms
(Chromium) and 104 ms (Firefox) per `check`, max 113 and 117; prompt 0.96 s
and 1.53 s; after a reload (cached) 0.61 s and 0.78 s, "Welcome back: all
11 lessons done". At 256 MiB: median 103 and 110 ms, prompt 1.44 and 1.73 s,
reload 0.62 and 1.09 s. Peak guest memory (MemTotal − MemAvailable) over
the whole test: 38–40 MB at either size, almost all of it nu's file pages
from the disk. Chromium's `measureUserAgentSpecificMemory`: 196 MB at 128,
230 MB at 256 (Firefox has no such API).

Nu on the disk instead of in the initramfs: the same download (the whole
disk is prefetched after the prompt) and the same time to prompt (within
the noise above). The difference is the guest's RAM: a file in the
initramfs stays in RAM for good (the root is a ramfs), so nu in it would
take 38 MiB of 128 that nothing can give back; on the disk, those pages are
a cache the kernel can drop (not measured for the initramfs variant: this
follows from its size and the ramfs).

### What memory_mib limits (tests/nushell-memory.mjs)

On wali-runtime every program's heap is its own wasm memory (up to about
960 MiB a process), outside the kernel's RAM; memory_mib is the kernel's
RAM. Checked for nu rather than assumed, at 128 and 256, Chromium and
Firefox:

- **Not counted: nu's values.** A 1M-row table built and sorted
  (`1..1000000 | each {…} | sort-by s`, 3.0–3.3 s) and `par-each` over 1M
  numbers (2.5–5.5 s) left MemFree within 300 kB of where it was. The
  browser's content process (host RSS, sampled every 250 ms) grew by about
  250 MB instead: that is nu's wasm memory.
- **Counted: files.** `/`, `/tmp` and the home directory (`/root`, with
  `data/`) are all the initramfs's root, a ramfs (`/proc/mounts`: `rootfs /
  rootfs`; the wasm kernel has no MMU, so no shmem, no tmpfs and no size
  limit). Every MiB saved there took a MiB of MemFree. Also counted: pipes
  and nu's file pages from the disk (about 40 MB, `Cached`).
- **Filling it kills the machine.** At 128, saving 88 MiB to `/tmp` or `~`
  worked and 96 MiB did not: the kernel killed nu ("Out of memory"), init
  started it again, and the kernel panicked ("System is deadlocked on
  memory"). At 256 the limit was between 208 and 224 MiB, with the same
  end. There is no ENOSPC first. Reloading the page boots a fresh machine
  (0.7–1.1 s) with the progress kept; files saved in the guest are gone,
  as on every reload.
- **The disk's page cache.** With 72 MiB (at 128) or 192 MiB (at 256) kept
  in `/tmp`, MemAvailable was 16–22 MB and about 20 MB of nu's pages had
  been dropped; starting `nu` again (200–300 ms) and a `check` (102–106 ms)
  were as fast as before, three times in a row. The chunks come back from
  the page's memory, not the network.
- **Host memory.** The kernel's memory grows only as the guest uses it, so
  at boot the tab is the same at 128 and 256; memory_mib is the most the
  kernel side can reach. In Firefox each `^nu -c` raised the content
  process by about 45 MB that did not come back during the test (Chromium:
  no growth); not looked into.

**128 MiB, not 256.** Boot, prompt, every lesson and check, and the large
table work ran as fast at 128 as at 256 in both browsers. The only thing 256
buys is room for files: 88 MiB before the guest dies, against about 210. The
lessons' data files are a few kB, so 88 MiB is far more than the course
asks for, and 128 caps what a runaway `save` can make the tab hold.

### Verified

- Chromium and Firefox, served like Pages under `/lessons/nushell/`:
  `tests/nushell.mjs` passes at 128 (and at 256): all 11 lessons, both
  forms, 17 trainer cases, `par-each`, tables, reload with progress.
- `nu tracks/nushell/test-lessons.nu` (host): 11 lessons, 17 cases.
- Rust (`tests/rust.mjs`, with the new wali.js, the old init): all 24
  lessons pass in Chromium and Firefox; "Welcome back: all 24 lessons done".
- Go: `nu tracks/go/test-lessons.nu` (28 lessons), `tests/ide.mjs` and
  `tests/sw.mjs` pass in Chromium and Firefox (`build/go.erofs` from the
  main checkout).
- `tests/sw.mjs --track nushell` (now also for a wali build) passes in
  Chromium and Firefox: first visit 19.0 MB, second visit only the page,
  offline it starts, a new build's archive replaces the old one in the
  cache.

### Open

- The pinned archive `wali_nushell` is published as the pre-release
  `wali-nushell-inputs-1` (as `wali` was, `wali-inputs-63b53cf7`); the
  downloaded asset's sha256 matches the pin.
  `scripts/wali-inputs.nu pack --inputs wali_nushell` makes the same bytes
  again (checked: same sha256).
- The init change is on wali-runtime's branch `guest/nushell-track`, not
  merged. The Rust track's initramfs still has the previous init; the new
  one boots it the same way (same arguments), not yet tested in the
  browser.
- Filling the guest's RAM with files panics the kernel (above). A limit
  that fails a write instead would need tmpfs, which the no-MMU kernel
  lacks.
- The guest's clock is UTC (`date now` shows +00:00).
- Not tested: Safari (desktop and iOS), phones, Ctrl-Z.
- The blog pins the course at v0.2.3, which predates `... | check n`
  (commit 28078c8, v0.3.1); the blog needs the new release pinned.

## Go on wali (2026-12-18, built and tested)

The Go track left unkernel (Linux in wasm running aarch64 programs in an
emulator) for the machine of the Rust and Nushell tracks: our Linux for
wasm and wali-runtime. No emulator: the go command, the compiler, the
linker, vet, gofmt, gopls and the learner's programs are wasm modules,
run by the browser's own engine. The lessons, `check`, the editor with
gopls, the progress and the files in localStorage are the same as before.

### Which route (Phase 1)

Four ways to run Go there were weighed. What a learner needs: `go run`,
`go build`, `go test` and `go vet` with Go's real semantics, gopls in the
editor, goroutines; no network (the lessons need none: `net/http` is
tested with `httptest`).

**(a) A new port, `GOOS=linux GOARCH=wasm`.** gc's wasm backend with
Linux's system calls (WALI) instead of WASI. The cleanest result (real
`syscall`, `os/exec` with fork-free spawn, signals), but a new GOOS/GOARCH
pair touches the runtime (`os_linux` assumes threads, futexes, signals
on an MMU machine), `syscall`'s generated tables and the build tags of
much of the standard library. Weeks, and a port to carry on every Go
release. Not needed for the course.

**(b) `GOOS=wasip1` with WASI on the kernel (chosen).** Go already
targets WASI preview 1, and gc's wasm backend already solves what is
hard about Go on wasm: goroutines (it switches stacks itself, the code is
compiled for it, no asyncify) and the garbage collector (it scans its own
stacks precisely; nothing on the wasm stack holds pointers). Stock Go
1.27.4 builds the whole toolchain and gopls for wasip1 unchanged
(stripped: compile 52.6 MB, go 31.2 MB, link 12.3 MB, vet 15.0 MB, gopls
58.7 MB). What wasip1 lacks is a process model: no spawn, wait, pipes,
chmod, umask or flock, so the go command cannot run the compiler. So:

- The runtime (wali-runtime, `src/wali/wasi.ts`) implements WASI on the
  kernel's system calls: a wasip1 module that imports a shared memory is
  a process like a WALI one (its own worker, execve, signals by the
  kernel), and its descriptors are the kernel's.
- A patch to Go's release (`image/go-wali.patch`, ~500 lines, Go reports
  `go1.27.4-wali1`): the linker imports the memory (shared, so the
  kernel's bridge can read and write it from its worker) and puts data
  above 1 MiB (the runtime's scratch space below it); `syscall` gets
  `gowali` imports for spawn (a vfork-style clone whose child, a JS
  closure in the runtime, sets up descriptors, session, directory and
  runs execve), wait4, kill, pipe, dup, chmod, umask, access, flock and
  open with a mode; `os/exec`, `os.Pipe`, `os.Executable`, process wait
  and the go command's file locks use them as on Unix; stat reports real
  permission bits.
- Two runtime fixes the port showed: a wasip1 program waits for a child
  by polling `wait4(WNOHANG|WNOWAIT)` with a backoff (a blocking wait
  would stop every goroutine: one thread), and `notetsleepg` parks the
  goroutine instead of spinning with `Gosched` (with `signal.Notify`, as
  in the go command, the spin kept the run queue from ever emptying, so
  the scheduler never polled for I/O, and `go test` waited a minute for
  its test binary's output).

**(c) LLVM: TinyGo, or gollvm.** For Rust, LLVM was the way: rustc *is*
LLVM, and we run it in the guest. For Go it is not, for reasons measured
here, not assumed:

- *TinyGo 0.45.0* (LLVM 22.1.4, Go 1.27.4's standard library) compiled
  the test binary of every lesson with tests for `-target=wasip1` on the
  host (2.9 MB each; 5.1 MB for encoding/json, 8.5 MB for lesson 27), and
  under Node's WASI all passed except lesson 27: every `net/http` test
  failed with 404 and `text/plain`, because TinyGo's `ServeMux` does not
  do Go 1.22's method and wildcard patterns. A learner would see Go
  behave differently from the Go they read about.
- *Running TinyGo in the guest* does not follow from having LLVM there.
  Our in-guest LLVM is the one linked into rustc (and lld); there is no
  standalone clang or llc, and TinyGo is a Go program that links LLVM's
  C++ libraries through cgo. Building it for the guest needs a Go
  compiler for the guest with cgo, which is route (a) plus a C++ cross
  build: the circle closes on gc anyway. TinyGo also runs `go list`
  (the gc go command) for packages, and has no `go vet`; gopls needs the
  gc go command too (`go/packages`).
- *Goroutines and GC in TinyGo on wasm*: goroutines by asyncify (every
  function that can block is rewritten to unwind and rewind its stack:
  bigger and slower code), and a conservative GC that finds stack roots
  through a shadow stack kept by that same rewrite. gc's wasm backend
  needs neither.
- *gollvm / gofrontend + libgo*: gollvm is LLVM's Go frontend
  (gofrontend, shared with gccgo) with libgo as its runtime. As far as we
  know it targets Linux on amd64 and arm64 only, lags gc's Go version,
  and libgo's goroutines rest on `makecontext`/`swapcontext` and
  pthreads, which wasm does not have; gccgo has no wasm target (GCC has
  no wasm backend). A wasm port of libgo is a project of its own, and
  gopls and `go vet` would still need the gc go command.

**(d) Anything better?** Emulating is what we left. Precompiling the
learner's code elsewhere needs a server. Yaegi-style interpreters are not
Go's semantics and have no `go test`. So (b): the least code (one patch
to Go, one file in the runtime), Go's own compiler and semantics, and
gopls, vet and `go test -json` exactly as on a laptop.

### What changed

- **The system** (pinned as `wali_go` in `image/pins.nuon`, made by
  `scripts/build-wali-go.sh` into `build/wali-go/`, packed by
  `scripts/wali-inputs.nu pack --inputs wali_go`): the Nushell track's
  runtime and kernel with wali-runtime's branch `go/wasip1` (2bab289) as
  the runtime, an initramfs with only init, and a disk of 473 MiB (406
  chunks, 88.7 MB gzipped) mounted at `/usr/local/go`: Go's root
  (`bin/go`, `gofmt`, the tools in `pkg/tool/wasip1_wasm`, `src` without
  `cmd` and tests), `bin/gopls`, `bin/nu` (the Nushell track's very file)
  and the caches.
- **The caches** are filled on the host by `scripts/warm-go-cache.sh`, as
  for the arm64 image, but with the patched host toolchain and
  `GOOS=wasip1`: the same compiler version (`go1.27.4-wali1`), so the
  same cache keys, at the guest's paths (bwrap puts Go at
  `/usr/local/go`, HOME at `/root`). 99 MB of build cache, 11 MB of gopls
  cache, dated in the future so a read never touches them. init lays a
  writable overlay over each (`wali_overlay=`, its changes in memory).
- **init** (`wali_overlay=`, `wali_env=`, `wali_lsp=`): gopls runs on a
  second console, `/dev/hvc1`, raw and non-blocking (a Go program that
  blocks in a read stops all its goroutines). `web/wali.js` adds that
  console when the editor wants gopls and hands its streams to
  `web/lsp.js` (`vm.spawn` in `web/main.js`); the runtime's console takes
  `{ outputFirst: false }`, as gopls speaks only when spoken to.
- **The trainer**: no coreutils in the guest, so no `timeout(1)` and no
  `chmod`; `go test` gets `-timeout` instead (COURSE_TIMEOUT, 180 s). The
  shell setup moved from `~/.config/nushell/config.nu` to
  `/opt/wali/setup.nu`, as the Rust track's.
- `tracks/go/track.nuon`: `runtime: "wali"`, `wali_inputs`,
  `wali_mount`, `wali_args` (new: kernel arguments for init),
  `memory_mib: 1024`, and the editor's `lsp_path`. No arm64 image is
  built for Go any more.
- `tests/go.mjs`: every lesson in the browser, like `tests/rust.mjs`.

### Measured

Same machine, headless, localhost, 2026-12-18. "unkernel" is the Go track
as on main (the 2026-12-15 build of `dist/go`, driven by `tests/ide.mjs`
of main); "wali" is this branch.

| | unkernel Chromium | wali Chromium | unkernel Firefox | wali Firefox |
| --- | --- | --- | --- | --- |
| welcome text after navigation | 2.0 s | 1.9 s | 2.6 s | 2.7 s |
| failing Check, lesson 1 | 4.9 s | 3.7 s | 6.3 s | 2.5 s |
| Run (`go run .`) | 3.3 s | 2.3 s | 3.9 s | 1.7 s |
| passing Check | 6.3 s | 2.1 s | 7.9 s | 3.1 s |
| gopls: first completion | 2.5 s | 3.8 s | 3.3 s | 4.0 s |
| gopls: a diagnostic after typing | 0.8 s | 1.0 s | 0.8 s | 1.0 s |

`tests/go.mjs`, all 28 lessons (every starter fails its check, every
solution passes; no console errors): Chromium median 4.0 s per check
(starter) and 4.0 s (solution), Firefox 3.1 s and 3.3 s; the slowest is
lesson 17 (four mutants, five `go test` runs: 14.5 s and 9.0 s).

**First visit.** wali: the server sent 40.4 MB until the welcome text
(the disk's first 112 chunks, 27.4 MB, are most of it: nu and what the
setup reads) and 106.4 MB until lesson 1 had passed, by then including
the whole disk (88.7 MB gzipped), which the page fetches in the
background once the shell runs (`web/wali.js`, prefetch), so a later
visit or going offline needs nothing. unkernel: the 80.6 MB image is
read whole before the prompt (its distro header makes the whole image the
prefetch), plus the 12.8 MB kernel.

**In the guest** (Node, `wali-runtime` directly, 2026-12-18): with the
warm cache `go build` of hello world 1.6 s, `go run .` 1.3 s, `go test`
2.2 s, `go vet` 0.9 s, `gofmt -l` 0.1 s. Without any cache (the whole
standard library under `fmt` compiled in the guest) `go build` took
50.7 s; on unkernel that was 215.7 s.

**Sizes.** The disk: 473 MiB as ext4, 88.7 MB gzipped in 406 chunks
(compile 52.6 MB, gopls 57 MB, go 30 MB, nu 39 MB, vet, link and asm, the
standard library's sources 58 MB, build cache 99 MB, gopls cache 11 MB).
A hello world built in the guest is a 3.1 MB wasm module.

### Verified (2026-12-18, this branch, headless Chromium and Firefox)

- `tests/go.mjs`: all 28 lessons, both browsers (above).
- `tests/ide.mjs`: Run, Check, gopls completion and diagnostics, a
  reload, Start over, the narrow layout; both browsers, no console errors.
- `tests/sw.mjs --track go` (both browsers) and `--track nushell`.
- `tests/rust.mjs` and `tests/nushell.mjs`, both browsers, with the
  changed `web/wali.js` and `web/main.js`.
- `nu tracks/go/test-lessons.nu` on the host with the changed trainer.

### Open

- The archive `wali_go` is not published: `image/pins.nuon` has no URL
  yet, so CI runs only the host lesson tests for Go (as it did for the
  Rust track before its archive). `scripts/wali-inputs.nu pack --inputs
  wali_go` makes it from `build/wali-go/` (about 90 MB).
- The patched Go lives as `image/go-wali.patch` here; the runtime side on
  wali-runtime's branch `go/wasip1` (2bab289), not merged. The Rust and
  Nushell tracks still use the pinned runtime from before it.
- gopls's first completion is about 1 s slower than on unkernel. gopls
  hashes its own 57 MB executable at start (its cache directory is named
  by that hash; `scripts/build-wali-go.sh` renames the host-filled cache
  for the guest's gopls) and type-checks under the wasm engine.
- A Go program that reads a blocking descriptor (stdin from a terminal
  or a pipe nu made) blocks all its goroutines until data comes: wasip1
  Go has one thread. Programs in the lessons read stdin only to the end.
- No `timeout(1)` in the guest: a learner's program that never ends in
  an output check stops with ctrl-c (go test has its own -timeout).
- `scripts/build-image.nu`, `scripts/image-key.nu`,
  `scripts/compare-images.nu`, `tests/guest.mjs` and the `unkernel`
  dependency are unused now that no track runs on unkernel; not removed
  in this change.
- Not tested: Safari, phones, memory use of the tab with gopls running.
