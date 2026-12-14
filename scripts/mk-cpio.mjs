#!/usr/bin/env node
// Writes a newc cpio archive, reproducibly: entries sorted, owner root,
// mtime 0, modes 0755 (directories, executables) or 0644. For the Rust
// track's course archive (the trainer, the lessons, the shell setup),
// which the page unpacks over the system's initramfs (web/wali.js).
//
//   node scripts/mk-cpio.mjs out.cpio SRC_DIR:DEST_DIR ...
//
// DEST_DIR is the path in the guest, without the leading slash; its parent
// directories are added too.
import { readdirSync, statSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [out, ...maps] = process.argv.slice(2);
if (!out || !maps.length) { console.error("usage: mk-cpio.mjs out.cpio SRC:DEST ..."); process.exit(2); }

const entries = new Map(); // guest path → { dir, data, exec }
const addParents = (p) => {
  const parts = p.split("/");
  for (let i = 1; i < parts.length; i++) {
    const d = parts.slice(0, i).join("/");
    if (!entries.has(d)) entries.set(d, { dir: true });
  }
};
const walk = (src, dest) => {
  const st = statSync(src);
  if (st.isDirectory()) {
    entries.set(dest, { dir: true });
    for (const name of readdirSync(src).sort()) walk(join(src, name), `${dest}/${name}`);
  } else if (st.isFile()) {
    entries.set(dest, { dir: false, data: readFileSync(src), exec: (st.mode & 0o111) !== 0 });
  }
};
for (const m of maps) {
  const i = m.lastIndexOf(":");
  const src = m.slice(0, i), dest = m.slice(i + 1).replace(/^\/+|\/+$/g, "");
  addParents(dest);
  walk(src, dest);
}

const chunks = [];
let ino = 1;
const pad4 = (n) => (4 - (n % 4)) % 4;
const hex = (n) => n.toString(16).padStart(8, "0");
function push(name, mode, data) {
  const nameBytes = Buffer.from(name + "\0");
  const fields = [ino++, mode, 0, 0, 1, 0, data.length, 0, 0, 0, 0, nameBytes.length, 0];
  const head = Buffer.from("070701" + fields.map(hex).join(""));
  chunks.push(head, nameBytes, Buffer.alloc(pad4(head.length + nameBytes.length)), data, Buffer.alloc(pad4(data.length)));
}
for (const p of [...entries.keys()].sort()) {
  const e = entries.get(p);
  if (e.dir) push(p, 0o040755, Buffer.alloc(0));
  else push(p, e.exec ? 0o100755 : 0o100644, e.data);
}
push("TRAILER!!!", 0, Buffer.alloc(0));
const all = Buffer.concat(chunks);
writeFileSync(out, Buffer.concat([all, Buffer.alloc(pad4(all.length))]));
console.log(`${out}: ${entries.size} entries, ${all.length} bytes`);
