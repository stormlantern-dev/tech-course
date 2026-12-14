// Prototype: the course terminal (ghostty-web, as in web/main.js) on
// LinuxOnTab 2.0's runtime: Linux compiled to wasm, every program a wasm32
// module, our wasm32-wali Rust toolchain in the initramfs.
//
//   keypress → ghostty-web → console stream → kernel (virtio console) → nu
//   nu → virtio console → output stream → term.write()
//
// Query parameters:
//   ?mem=MiB     guest memory (default 2048)
//   ?net=0       no network (implies ?crates=vendor)
//   ?crates=vendor  cargo uses the crates vendored in the initramfs (/opt/wali/vendor):
//                serde, serde_json, rand; works without a relay. Default with ?root=clean
//   ?crates=net  cargo uses crates.io over the network instead
//   ?wisp=URL    Wisp relay (default: LinuxOnTab's own, for local tests only)
//   ?shell=sh    boot to the plain busybox shell instead of nu
//   ?prefetch=0  do not fetch the rest of the toolchain disk in the background
//   ?root=clean  our own boot: the initramfs is the root (our init, course files,
//                vendored crates), the toolchain disk is /dev/vda; no busybox, no rootfs
//   ?net=clean   guest network on tombl/distro's TCP/IP stack (lot/dist) and our own
//                Wisp relay; no LinuxOnTab code or host. Guest 192.0.2.2, gateway 192.0.2.1
//   ?relay=URL   that relay (default ws://localhost:8093/, wali-runtime/relay/wisp-relay.mjs)
//   (?root=clean also attaches ~/course: files kept in localStorage, course-fs.js)
//   ?disk=full   the whole toolchain in the initramfs (507 MiB) instead of
//                the lazy disk
import { init, Terminal, FitAddon } from "ghostty-web";
import { bootMachine, consoleDevice, entropyDevice, blockDevice, ethernetDevice, ethernetNetwork, fileSystemDevice } from "./lot/dist/index.js";
import { CourseFS } from "./course-fs.js";

const params = new URLSearchParams(location.search);
const t0 = performance.now();
const since = () => ((performance.now() - t0) / 1000).toFixed(1) + " s";
const statusEl = document.getElementById("status");
const status = (text, cls = "") => { statusEl.textContent = text; statusEl.className = "status " + cls; };
window.__marks = {};
const mark = (name) => { window.__marks[name] = Math.round(performance.now() - t0); };

// Catppuccin Mocha (https://catppuccin.com/palette), MIT. Same as web/main.js.
const theme = {
  background: "#1e1e2e", foreground: "#cdd6f4", cursor: "#f5e0dc", cursorAccent: "#1e1e2e",
  selectionBackground: "#585b70", selectionForeground: "#cdd6f4",
  black: "#45475a", red: "#f38ba8", green: "#a6e3a1", yellow: "#f9e2af", blue: "#89b4fa",
  magenta: "#f5c2e7", cyan: "#94e2d5", white: "#bac2de",
  brightBlack: "#585b70", brightRed: "#f38ba8", brightGreen: "#a6e3a1", brightYellow: "#f9e2af",
  brightBlue: "#89b4fa", brightMagenta: "#f5c2e7", brightCyan: "#94e2d5", brightWhite: "#a6adc8",
};

const gunzip = async (u8) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

async function fetchBytes(url, what) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${what}: HTTP ${r.status}`);
  const total = +r.headers.get("content-length") || 0;
  const reader = r.body.getReader();
  const parts = [];
  let got = 0, lastShown = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.byteLength;
    if (total && performance.now() - lastShown > 200) {
      lastShown = performance.now();
      status(`downloading ${what}… ${Math.round((got / total) * 100)} %`);
    }
  }
  const out = new Uint8Array(got);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.byteLength; }
  return out;
}

// The rootfs ships "lean": only the used extents of a 512 MiB ext4 image.
async function leanRootfs() {
  const man = await (await fetch("./lot/rootfs-lean.manifest.json")).json();
  const data = await fetchBytes("./lot/rootfs-lean.data", "the root filesystem");
  const disk = new Uint8Array(man.size);
  let off = 0;
  for (const [o, l] of man.extents) { disk.set(data.subarray(off, off + l), o); off += l; }
  return disk;
}

// The toolchain disk (tools/mk-rustdisk.sh): a read-only ext4 in 1 MiB
// chunks, gzipped and named by content. A chunk is fetched when the guest
// first reads from it, with the next few fetched ahead (programs load
// sequentially). Fetched chunks go to Cache Storage, so a reload reads them
// from disk; in memory only the most recent ones stay (the guest's page
// cache holds what it uses anyway).
async function rustDisk() {
  const man = await (await fetch("./rustdisk/manifest.json", { cache: "no-cache" })).json();
  const CH = man.chunk, n = man.chunks.length;
  const store = await caches.open("rustdisk-v1").catch(() => null);
  const mem = new Map(); // index -> Promise<Uint8Array | null>, oldest first
  const MAX_MEM = 96;
  const stats = (window.__disk = { fetched: 0, fromCache: 0, bytes: 0, reads: 0, waitMs: 0 });
  const load = (i) => {
    if (mem.has(i)) { const p = mem.get(i); mem.delete(i); mem.set(i, p); return p; }
    const h = man.chunks[i];
    const p = !h ? Promise.resolve(null) : (async () => {
      const url = new URL(`./rustdisk/c/${h}.gz`, location.href).href;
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
  // After the prompt: fetch the chunks the guest has not read yet into
  // Cache Storage only (not memory), a few at a time, so the first rustc or
  // cargo does not wait for the network. Chunks a read is waiting for still
  // go first: those are fetched by load() straight away.
  window.__prefetchDisk = async (parallel = 3) => {
    if (!store) return;
    const todo = [...new Set(man.chunks.filter(Boolean))];
    stats.prefetched = 0;
    const worker = async () => {
      for (let h; (h = todo.shift()); ) {
        const url = new URL(`./rustdisk/c/${h}.gz`, location.href).href;
        if (await store.match(url)) continue;
        try {
          const r = await fetch(url);
          if (r.ok) { await store.put(url, r); stats.prefetched++; }
        } catch {}
      }
    };
    await Promise.all(Array.from({ length: parallel }, worker));
    stats.prefetchDone = true;
  };
  return blockDevice({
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
}

// The guest's address and gateway, for the kernel's ip= argument.
let guestNet = { ip: "192.168.86.100", gw: "192.168.86.1", clean: false };

async function network() {
  if (params.get("net") === "0") return null;
  if (params.get("net") === "clean") {
    // Imported here, so a lot/dist without it (the LinuxOnTab build) still loads.
    const { cleanNetwork } = await import("./lot/dist/index.js");
    const net = cleanNetwork({ relay: params.get("relay") || "ws://localhost:8093/" });
    guestNet = { ip: net.address, gw: net.gateway, clean: true };
    window.__net = net;
    return net.device;
  }
  // LinuxOnTab's in-page SLIRP: guest TCP → Wisp streams over one WebSocket.
  await new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "./lot/wisp-transport.js"; s.onload = ok; s.onerror = () => fail(new Error("wisp-transport.js"));
    document.head.append(s);
  });
  const { WispSlirp } = await import("./lot/wisp-slirp.mjs");
  const wisp = params.get("wisp") || "wss://linuxontab-net.fly.dev/wisp";
  const slirp = new WispSlirp(wisp, params.has("wisp") ? "1.1.1.1" : null, null);
  const mac = crypto.getRandomValues(new Uint8Array(6));
  mac[0] &= 0xfe;
  const net = ethernetNetwork();
  const dev = ethernetDevice(net, { macAddress: Array.from(mac) });
  const port = net.addPort((frame) => slirp.backend.send(frame));
  slirp.backend.receive = (frame) => port.send(frame).catch(() => {});
  return dev;
}

async function main() {
  if (!crossOriginIsolated) {
    status("needs cross-origin isolation (serve with --isolate)", "error");
    return;
  }
  await init();
  const FONT = '"JetBrainsMono NFM", "JetBrainsMono NFM Icons", ui-monospace, Menlo, monospace';
  await Promise.all(['15px "JetBrainsMono NFM"', 'bold 15px "JetBrainsMono NFM"', '15px "JetBrainsMono NFM Icons"']
    .map((f) => document.fonts.load(f, f.includes("Icons") ? "" : "a").catch(() => [])));
  const term = new Terminal({ theme, fontSize: 15, fontFamily: FONT, cursorBlink: true, scrollback: 5000 });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(document.getElementById("terminal"));
  term.renderer.renderScrollbar = () => {}; // see web/main.js
  fit.fit();
  term.focus();
  window.__term = term;
  term.write("\x1b[38;2;203;166;247mBooting Linux in your browser…\x1b[0m\r\n");

  const clean = params.get("root") === "clean";
  const lazy = clean || params.get("disk") !== "full";
  const [rootfs, initcpio, netDev, toolDisk] = await Promise.all([
    clean ? null : leanRootfs(),
    clean ? fetchBytes("./lot/initramfs-clean.cpio.gz", "the initramfs").then(gunzip)
    : lazy ? fetchBytes("./lot/initramfs-lean.cpio.gz", "the initramfs").then(gunzip)
         : fetchBytes("./lot/initramfs.cpio", "the Rust toolchain"),
    network(),
    lazy ? rustDisk() : null,
  ]);
  mark("downloaded");
  status("booting…");

  const input = new TransformStream();
  const stdin = input.writable.getWriter();
  const enc = new TextEncoder();
  let first = true;
  const dec = new TextDecoder();
  const output = new WritableStream({
    write(chunk) {
      if (first) { first = false; mark("firstOutput"); }
      term.write(chunk);
      // For scripted tests (proto/lot/try.mjs, tools/proto-bench.mjs): the last 2-4 MB of output.
      window.__out = (window.__out || "") + dec.decode(chunk, { stream: true });
      if (window.__out.length > 4194304) window.__out = window.__out.slice(-2097152);
    },
  });
  const consoleDev = consoleDevice(input.readable, output);
  // ?root=clean has no rootfs disk: the initramfs is the root.
  const disk = rootfs && blockDevice({
    capacity: rootfs.byteLength,
    read(offset, target) { const src = rootfs.subarray(offset, offset + target.byteLength); target.set(src); return src.byteLength; },
    write(offset, data) { rootfs.set(data, offset); return data.byteLength; },
    flush() {},
  });
  const { ip, gw } = guestNet;
  // Crates: vendored in the initramfs by default with ?root=clean; ?crates=net uses crates.io.
  const vendored = params.get("net") === "0" || (params.get("crates") || (clean ? "vendor" : "net")) === "vendor";
  const args = ["loglevel=4", "nr_cpus=1", "rcupdate.rcu_cpu_stall_suppress=1", "rdinit=/init",
    // No NIC (?net=0): no ip=, or the kernel waits for an eth0 that never comes.
    ...(netDev ? [`ip=${ip}::${gw}:255.255.255.0::eth0:off`, `lot_ip=${ip}`] : []), ...(netDev && guestNet.clean ? [`lot_gw=${gw}`] : []),
    "lot_epoch=" + Math.floor(Date.now() / 1000), `lot_tty=${term.rows}x${term.cols}`,
    ...(params.get("shell") === "sh" ? [] : ["wali_autorun"]), ...(vendored ? ["wali_vendor"] : []), ...(lazy ? ["wali_rustdisk"] : [])];
  // ~/course: the learner's files, kept in localStorage (course-fs.js). The
  // guest's init mounts the virtio-fs tag "course" at /root/course.
  const courseFs = clean ? new CourseFS() : null;
  const courseDev = courseFs && fileSystemDevice(courseFs, { tag: "course", cache: false });
  window.__courseFs = courseFs;
  const mem = +(params.get("mem") || 2048);
  const machine = await bootMachine({
    cpus: 1, args, initcpio, memoryMiB: mem,
    // Order sets the names: the rootfs (if any) is /dev/vda, then the toolchain
    // (/dev/vdb, or /dev/vda with ?root=clean).
    plugins: [consoleDev, entropyDevice(), ...(disk ? [disk] : []), ...(toolDisk ? [toolDisk] : []), ...(netDev ? [netDev] : []),
      ...(courseDev ? [courseDev] : [])],
  });
  window.__machine = machine;
  mark("booted");
  if (toolDisk && params.get("prefetch") !== "0") {
    // Start once the shell has had its first chunks, so the prompt is not slower.
    setTimeout(() => window.__prefetchDisk(), 3000);
  }
  status(`running (${since()} to boot)`, "ok");

  term.onData((d) => stdin.write(enc.encode(d)));
  term.onResize(({ cols, rows }) => { try { consoleDev.resize(cols, rows); } catch {} });
  window.guestSend = (s) => stdin.write(enc.encode(s));
  new ResizeObserver(() => fit.fit()).observe(document.getElementById("terminal"));

  // Kernel messages before the console is up (and panics) come here.
  const r = machine.bootConsole.getReader();
  const kdec = new TextDecoder();
  (async () => { for (;;) { const { value, done } = await r.read(); if (done) break; console.debug("[kernel]", kdec.decode(value)); } })();
  machine.closed.then(
    () => { status("machine stopped; reload the page", "error"); },
    (e) => { status("machine failed: " + (e?.message || e), "error"); term.write(`\r\n\x1b[31m[${e?.message || e}]\x1b[0m\r\n`); },
  );
}

main().catch((e) => {
  console.error(e);
  status("boot failed: " + (e?.message || e), "error");
});
