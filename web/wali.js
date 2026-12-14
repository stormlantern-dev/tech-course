// The Rust track's machine: Linux compiled to wasm (tombl's runtime with
// our WALI bridge, src/wali-runtime), where every program is a wasm32
// module. The guest's userland is ours: our init, Nushell and the Rust
// toolchain (rustc, cargo, clippy, rustfmt) built for wasm32-wali-linux-musl.
//
//   keypress → ghostty-web → console stream → kernel (virtio console) → nu
//   nu → virtio console → output stream → term.write()
//
// What the guest boots from (scripts/build-site.nu names them by content):
//   wali-runtime/  the runtime (dist/index.js, dist/worker.js) and the kernel
//                  (vmlinux.wasm, which dist/index.js finds next to dist/)
//   initramfs      the root: init, nu, the cargo config, the vendored crates
//   course cpio    the trainer, the lessons and the shell's config; unpacked
//                  after the initramfs (the kernel takes several archives in a row)
//   rustdisk/      the toolchain: a read-only ext4 in gzipped 1 MiB chunks
//                  (c/<hash>.gz, named by content) and its manifest-<hash>.json;
//                  a chunk is fetched when the guest first reads it, and kept
//                  in Cache Storage
//   ~/course       a CourseFS on this page (course-fs.js), over virtio-fs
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
async function toolchainDisk(rt, manifestUrl) {
  const man = await (await fetch(manifestUrl)).json();
  const base = new URL("./", manifestUrl);
  const CH = man.chunk, n = man.chunks.length;
  // Chunk names are their content's hash: they never change meaning.
  const store = await caches.open("course-rustdisk-v1").catch(() => null);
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
    const keep = new Set(man.chunks.filter(Boolean).map(chunkUrl));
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

/**
 * Boot the machine. Returns a pty-like object for main.js: output (a
 * ReadableStream of bytes), write(text), resize(cols, rows) and ended.
 */
export async function bootWali({ assets, courseFs, cols, rows, memoryMiB, status, mark }) {
  const rt = await import("wali-runtime");
  status("downloading the system…");
  const [base, course, disk] = await Promise.all([
    fetchBytes(assets.initramfs, "the system", status).then(gunzip),
    fetchBytes(assets.course, "the lessons", status),
    toolchainDisk(rt, new URL(assets.rustdisk, location.href)),
  ]);
  mark("downloaded");
  // Two newc archives in a row: the kernel unpacks both, the second over
  // the first. Each starts on a 4-byte boundary (zeros between are skipped).
  const at = Math.ceil(base.byteLength / 4) * 4;
  const initcpio = new Uint8Array(at + course.byteLength);
  initcpio.set(base, 0);
  initcpio.set(course, at);

  const input = new TransformStream();
  const stdin = input.writable.getWriter();
  const output = new TransformStream();
  const consoleDev = rt.consoleDevice(input.readable, output.writable);
  const courseDev = fileSystemDevice(courseFs, { tag: "course", cache: false });
  // No network device: the lessons' crates are vendored in the initramfs
  // (wali_vendor), so nothing leaves the tab.
  const args = ["loglevel=4", "nr_cpus=1", "rcupdate.rcu_cpu_stall_suppress=1", "rdinit=/init",
    `lot_tty=${rows}x${cols}`, "wali_vendor", "wali_rustdisk"];
  status("booting…");
  const machine = await rt.bootMachine({
    cpus: 1, args, initcpio, memoryMiB,
    // The toolchain disk is the first block device: /dev/vda.
    plugins: [consoleDev, rt.entropyDevice(), disk.device, courseDev],
  });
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
  };
}
