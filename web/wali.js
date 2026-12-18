// The machine of the Rust and Nushell tracks: Linux compiled to wasm
// (tombl's runtime with our WALI bridge, stormlantern-dev/wali-runtime),
// where every program is a wasm32 module. The guest's userland is ours: our
// init, Nushell and (Rust) the Rust toolchain (rustc, cargo, clippy,
// rustfmt), built for wasm32-wali-linux-musl. No emulator.
//
//   keypress → ghostty-web → console stream → kernel (virtio console) → nu
//   nu → virtio console → output stream → term.write()
//
// What the guest boots from (scripts/build-site.nu names them by content):
//   wali-runtime/  the runtime (dist/index.js, dist/worker.js) and the kernel
//                  (vmlinux.wasm, which dist/index.js finds next to dist/)
//   initramfs      the root: init and (Rust) the cargo config and the
//                  vendored crates; small, as it stays in guest memory
//   course cpio    the trainer, the lessons and the shell's config; unpacked
//                  after the initramfs (the kernel takes several archives in a row)
//   files          (optional) files from this page, e.g. saved progress, as a
//                  third archive made here
//   rustdisk/      (Rust) the toolchain, with nu, or disk/ (Nushell) nu alone:
//                  a read-only ext4 in gzipped 1 MiB chunks (c/<hash>.gz,
//                  named by content) and its manifest-<hash>.json; a chunk is
//                  fetched when the guest first reads it, and kept in Cache
//                  Storage. File pages read from it can be dropped by the
//                  guest under memory pressure, unlike the initramfs's.
//   ~/course       (Rust) a CourseFS on this page (course-fs.js), over virtio-fs
//
// The runtime needs SharedArrayBuffer, so the page must be cross-origin
// isolated: the Service Worker adds the headers (sw.js).
import { fileSystemDevice } from "wali-runtime";

const gunzip = async (bytes) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

async function fetchBytes(url, what, status) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${what}: HTTP ${r.status} for ${url}`);
  const total = +r.headers.get("content-length") || 0;
  const reader = r.body.getReader();
  const parts = [];
  let got = 0, shown = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.byteLength;
    if (total && performance.now() - shown > 200) {
      shown = performance.now();
      status(`downloading ${what}… ${Math.round((got / total) * 100)} %`);
    }
  }
  const out = new Uint8Array(got);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.byteLength; }
  return out;
}

// The toolchain disk. A chunk is fetched when the guest first reads from
// it, with the next few ahead (programs load sequentially). Fetched chunks
// go to Cache Storage, so a later visit reads them from disk; in memory
// only the most recent ones stay (the guest's page cache keeps what it uses).
async function toolchainDisk(rt, manifestUrl, cacheName) {
  // Chunk names, and the manifest's, are their content's hash: they never
  // change meaning. A cache per track: prefetch() drops what its manifest
  // does not name. The manifest is kept too, so a later visit needs no
  // network for the disk (and the course starts offline).
  const store = await caches.open(cacheName).catch(() => null);
  const manifestKey = new URL(manifestUrl, location.href).href;
  let manRes = store && (await store.match(manifestKey).catch(() => null));
  if (!manRes) {
    manRes = await fetch(manifestKey);
    if (!manRes.ok) throw new Error(`disk manifest: HTTP ${manRes.status}`);
    if (store) await store.put(manifestKey, manRes.clone()).catch(() => {});
  }
  const man = await manRes.json();
  const base = new URL("./", manifestKey);
  const CH = man.chunk, n = man.chunks.length;
  const mem = new Map(); // index → Promise<Uint8Array | null>, oldest first
  const MAX_MEM = 96;
  const stats = { fetched: 0, fromCache: 0, bytes: 0, reads: 0, waitMs: 0, prefetched: 0, prefetchDone: false };
  const chunkUrl = (h) => new URL(`c/${h}.gz`, base).href;
  const load = (i) => {
    if (mem.has(i)) { const p = mem.get(i); mem.delete(i); mem.set(i, p); return p; }
    const h = man.chunks[i];
    const p = !h ? Promise.resolve(null) : (async () => {
      const url = chunkUrl(h);
      let r = store && (await store.match(url));
      if (r) stats.fromCache++;
      else {
        r = await fetch(url);
        if (!r.ok) throw new Error(`toolchain chunk ${h}: HTTP ${r.status}`);
        if (store) store.put(url, r.clone()).catch(() => {});
        stats.fetched++;
        stats.bytes += +r.headers.get("content-length") || 0;
      }
      return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    })();
    p.catch(() => mem.delete(i));
    mem.set(i, p);
    while (mem.size > MAX_MEM) mem.delete(mem.keys().next().value);
    return p;
  };
  // After the prompt: fetch the chunks the guest has not read yet into Cache
  // Storage (not memory), a few at a time, so the first cargo build does not
  // wait for the network. Reads still go first: load() fetches at once.
  const prefetch = async (parallel = 3) => {
    if (!store) return;
    const todo = [...new Set(man.chunks.filter(Boolean))];
    const worker = async () => {
      for (let h; (h = todo.shift()); ) {
        const url = chunkUrl(h);
        if (await store.match(url)) continue;
        try {
          const r = await fetch(url);
          if (r.ok) { await store.put(url, r); stats.prefetched++; }
        } catch {}
      }
    };
    await Promise.all(Array.from({ length: parallel }, worker));
    stats.prefetchDone = true;
    // Chunks of older toolchains: gone from the manifest, so drop them.
    const keep = new Set([manifestKey, ...man.chunks.filter(Boolean).map(chunkUrl)]);
    for (const req of await store.keys()) if (!keep.has(req.url)) store.delete(req).catch(() => {});
  };
  const device = rt.blockDevice({
    capacity: man.size,
    async read(offset, target) {
      const t = performance.now();
      stats.reads++;
      let done = 0;
      while (done < target.byteLength) {
        const pos = offset + done, i = Math.floor(pos / CH), o = pos % CH;
        const len = Math.min(CH - o, target.byteLength - done);
        for (let k = 1; k <= 6 && i + k < n; k++) if (!mem.has(i + k)) load(i + k);
        const c = await load(i);
        if (c) target.set(c.subarray(o, o + len), done);
        else target.fill(0, done, done + len);
        done += len;
      }
      stats.waitMs += performance.now() - t;
      return target.byteLength;
    },
  });
  return { device, prefetch, stats };
}

// A newc archive of `files` ({ "root/x/y": string }), with their parent
// directories, for the kernel to unpack after the others: owner root,
// mtime 0, like scripts/mk-cpio.mjs.
function cpioOf(files) {
  const enc = new TextEncoder();
  const entries = new Map();
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) entries.set(parts.slice(0, i).join("/"), null);
    entries.set(path, enc.encode(text));
  }
  const out = [];
  let ino = 1, size = 0;
  const hex = (n) => n.toString(16).padStart(8, "0");
  const push = (name, mode, data) => {
    const nameBytes = enc.encode(name + "\0");
    const head = enc.encode("070701" + [ino++, mode, 0, 0, 1, 0, data.length, 0, 0, 0, 0, nameBytes.length, 0].map(hex).join(""));
    for (const part of [head, nameBytes, new Uint8Array((4 - ((head.length + nameBytes.length) % 4)) % 4), data, new Uint8Array((4 - (data.length % 4)) % 4)]) {
      out.push(part);
      size += part.length;
    }
  };
  for (const p of [...entries.keys()].sort()) {
    const data = entries.get(p);
    push(p, data ? 0o100644 : 0o040755, data ?? new Uint8Array(0));
  }
  push("TRAILER!!!", 0, new Uint8Array(0));
  const all = new Uint8Array(size);
  let off = 0;
  for (const part of out) { all.set(part, off); off += part.length; }
  return all;
}

/**
 * Boot the machine. Returns a pty-like object for main.js: output (a
 * ReadableStream of bytes), write(text), resize(cols, rows) and ended.
 *
 * assets.rustdisk (the Rust toolchain disk) or assets.disk (a disk with nu,
 * mounted at assets.mount), assets.args (more kernel arguments), courseFs
 * (~/course) and lsp (a language server's path in the guest; the result's
 * `lsp` is its stdin and stdout) are optional; `files` are put into the
 * guest before init starts.
 */
export async function bootWali({ assets, courseFs, files, host, cols, rows, memoryMiB, lsp, status, mark }) {
  const diskUrl = assets.rustdisk ?? assets.disk;
  // The Rust track's cache keeps its old name, so returning visitors keep it.
  const cacheName = assets.rustdisk ? "course-rustdisk-v1" : `course-disk-${host}-v1`;
  const rt = await import("wali-runtime");
  status("downloading the system…");
  const [base, course, disk] = await Promise.all([
    fetchBytes(assets.initramfs, "the system", status).then(gunzip),
    fetchBytes(assets.course, "the lessons", status),
    diskUrl ? toolchainDisk(rt, new URL(diskUrl, location.href), cacheName) : null,
  ]);
  mark("downloaded");
  // Newc archives in a row: the kernel unpacks them all, each over the
  // ones before. Each starts on a 4-byte boundary (zeros between are skipped).
  const parts = [base, course];
  if (files && Object.keys(files).length) parts.push(cpioOf(files));
  const at = [];
  let total = 0;
  for (const p of parts) { at.push(total); total = Math.ceil((total + p.byteLength) / 4) * 4; }
  const initcpio = new Uint8Array(total);
  parts.forEach((p, i) => initcpio.set(p, at[i]));

  const input = new TransformStream();
  const stdin = input.writable.getWriter();
  const output = new TransformStream();
  const consoleDev = rt.consoleDevice(input.readable, output.writable);
  // No network device: the lessons' crates are vendored in the initramfs
  // (wali_vendor), so nothing leaves the tab.
  const args = ["loglevel=4", "nr_cpus=1", "rcupdate.rcu_cpu_stall_suppress=1", "rdinit=/init",
    `lot_tty=${rows}x${cols}`, ...(host ? [`wali_host=${host}`] : [])];
  const plugins = [consoleDev, rt.entropyDevice()];
  // The guest's RAM. The runtime tells the kernel it has 4 GiB (its wasm
  // memory's maximum; the memory grows as the kernel touches it), and the
  // wasm kernel ignores mem=. The devicetree's /memory node says how much
  // there is: the track's memory_mib. This is the kernel's memory (its own,
  // the page cache, tmpfs, the initramfs); a program's heap is a wasm memory
  // of its own, outside it (the bridge's mmap).
  if (memoryMiB) plugins.push({ configure: (setup) => setup.deviceTree.merge({ memory: { reg: [0, memoryMiB * 1048576] } }) });
  // The toolchain disk is the first block device: /dev/vda.
  if (disk) {
    args.push(...(assets.rustdisk ? ["wali_vendor", "wali_rustdisk"] : [`wali_disk=${assets.mount}`]));
    plugins.push(disk.device);
  }
  if (courseFs) plugins.push(fileSystemDevice(courseFs, { tag: "course", cache: false }));
  // The track's own kernel arguments (track.nuon's wali_args: the Go
  // course's environment and cache overlays).
  args.push(...(assets.args ?? []));
  // A language server for the editor (lsp: its path in the guest): init
  // starts it on a second console, /dev/hvc1, and its stdin and stdout are
  // these streams (lsp.js speaks LSP over them). The guest answers only
  // when spoken to, so input must not wait for its first output.
  let lspPort = null;
  if (lsp) {
    const toGuest = new TransformStream(), fromGuest = new TransformStream();
    plugins.push(rt.consoleDevice(toGuest.readable, fromGuest.writable, { outputFirst: false }));
    args.push(`wali_lsp=${lsp}`);
    lspPort = { stdin: toGuest.writable, stdout: fromGuest.readable };
  }
  status("booting…");
  const machine = await rt.bootMachine({ cpus: 1, args, initcpio, plugins });
  mark("booted");
  // Kernel messages from before the console is up (and panics): devtools.
  (async () => {
    const r = machine.bootConsole.getReader();
    const dec = new TextDecoder();
    for (;;) { const { value, done } = await r.read(); if (done) break; console.debug("[kernel]", dec.decode(value)); }
  })().catch(() => {});
  const enc = new TextEncoder();
  return {
    output: output.readable,
    write: (text) => { stdin.write(enc.encode(text)).catch(() => {}); },
    resize: (c, r) => { try { consoleDev.resize(c, r); } catch {} },
    ended: machine.closed.then(() => ({ stopped: true })),
    disk,
    machine,
    lsp: lspPort,
  };
}
