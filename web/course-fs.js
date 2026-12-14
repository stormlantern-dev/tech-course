// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Dirk Louwers
//
// ~/course in the guest: an in-memory filesystem on this page, handed to the
// guest as a virtio-fs device (tombl's fileSystemDevice; the guest's init
// mounts tag "course" at /root/course). The page keeps a copy of its text
// files in localStorage, and fills the tree from it before boot, so the
// learner's code survives a reload. Same limits as the Go track (web/ide.js
// in tech-course): text files only, 64 kB each, 1 MB in all. Build output
// lives outside (CARGO_TARGET_DIR is on the guest's tmpfs), and .git and
// target/ directories are never saved.
//
//   guest write ──virtio-fs──▶ CourseFS ──(0.5 s)──▶ localStorage
//   page write (editor): fs.writeFile(path, text) ──▶ the guest sees it on its next open
//
// The device runs with cache: false, so the guest asks for names and
// attributes every time; a changed mtime makes it drop stale pages.
import { FSError } from "wali-runtime";

const VERSION = 1;
const MAX_FILE = 64 * 1024;
const MAX_TOTAL = 1024 * 1024;
// .state holds the trainer's progress, which the page keeps under its own
// key (main.js) and writes back here before boot.
const SKIP_DIRS = new Set([".git", "target", ".state"]);
const S_IFDIR = 0o040000, S_IFREG = 0o100000, S_IFLNK = 0o120000;

const now = () => {
  const ms = Date.now();
  return { seconds: BigInt(Math.floor(ms / 1000)), nanoseconds: (ms % 1000) * 1e6 };
};

let nextIno = 2;
function mkNode(type, mode) {
  const t = now();
  return {
    ino: nextIno++, type, mode, uid: 0, gid: 0,
    children: type === "dir" ? new Map() : null,
    data: type === "file" ? new Uint8Array(0) : null, size: 0,
    target: null, atime: t, mtime: t, ctime: t,
  };
}

function isText(bytes) {
  if (bytes.length > MAX_FILE || bytes.includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); return true; } catch { return false; }
}

export class CourseFS {
  constructor({ storageKey = "lessons/rust/files", onChange } = {}) {
    this.root = mkNode("dir", S_IFDIR | 0o755);
    this.storageKey = storageKey;
    this.listeners = onChange ? [onChange] : [];
    this.timer = null;
    this.load();
  }

  // ---- the page's view ---------------------------------------------------

  /** Walks a path relative to ~/course; creates directories when asked. */
  walk(path, create = false) {
    let n = this.root;
    for (const part of path.split("/").filter(Boolean)) {
      if (n.type !== "dir") return null;
      let c = n.children.get(part);
      if (!c) {
        if (!create) return null;
        c = mkNode("dir", S_IFDIR | 0o755);
        n.children.set(part, c);
      }
      n = c;
    }
    return n;
  }

  readFile(path) {
    const n = this.walk(path);
    return n && n.type === "file" ? new TextDecoder().decode(n.data.subarray(0, n.size)) : null;
  }

  /** Called (debounced) after files change, by the guest or the page. */
  addListener(fn) { this.listeners.push(fn); }

  /** For the editor: write a file from the page side. */
  writeFile(path, text) {
    const parts = path.split("/").filter(Boolean);
    const name = parts.pop();
    const dir = this.walk(parts.join("/"), true);
    let n = dir.children.get(name);
    if (!n) { n = mkNode("file", S_IFREG | 0o644); dir.children.set(name, n); }
    const bytes = new TextEncoder().encode(text);
    n.data = bytes; n.size = bytes.length;
    n.mtime = n.ctime = now();
    this.changed(path);
  }

  /** Text files as { relative path: text }, without skipped dirs and over-limit files. */
  snapshot() {
    const files = {}, dirs = [];
    let total = 0;
    const visit = (node, prefix) => {
      for (const [name, c] of node.children) {
        const p = prefix ? `${prefix}/${name}` : name;
        if (c.type === "dir") {
          if (SKIP_DIRS.has(name)) continue;
          dirs.push(p);
          visit(c, p);
        } else if (c.type === "file") {
          const bytes = c.data.subarray(0, c.size);
          if (!isText(bytes) || total + bytes.length > MAX_TOTAL) continue;
          total += bytes.length;
          files[p] = new TextDecoder().decode(bytes);
        }
      }
    };
    visit(this.root, "");
    return { v: VERSION, dirs, files };
  }

  load() {
    let v;
    try { v = JSON.parse(localStorage.getItem(this.storageKey) ?? "null"); } catch { return; }
    if (!v || v.v !== VERSION || typeof v.files !== "object") return;
    const ok = (p) => typeof p === "string" && /^[\w.+-]+(\/[\w.+-]+)*$/.test(p) && !p.split("/").includes("..");
    for (const d of Array.isArray(v.dirs) ? v.dirs : []) if (ok(d)) this.walk(d, true);
    for (const [p, text] of Object.entries(v.files)) {
      if (!ok(p) || typeof text !== "string") continue;
      const parts = p.split("/"), name = parts.pop();
      const dir = this.walk(parts.join("/"), true);
      if (!dir || dir.type !== "dir") continue;
      const n = mkNode("file", S_IFREG | 0o644);
      n.data = new TextEncoder().encode(text); n.size = n.data.length;
      dir.children.set(name, n);
    }
  }

  save() {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.snapshot())); } catch { /* blocked or full: no saving */ }
  }

  changed() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.save(); for (const fn of this.listeners) fn(); }, 500);
  }

  /** Forget everything (lesson reset). */
  clear() {
    this.root.children.clear();
    try { localStorage.removeItem(this.storageKey); } catch {}
  }

  // ---- tombl's FS interface (virtio-fs) -----------------------------------

  lookup(parent, name) {
    if (parent.type !== "dir") throw new FSError("ENOTDIR");
    return parent.children.get(name);
  }

  getattr(n) {
    return {
      mode: n.mode, size: BigInt(n.type === "file" ? n.size : n.type === "symlink" ? n.target.length : 4096),
      atime: n.atime, mtime: n.mtime, ctime: n.ctime,
      nlink: n.type === "dir" ? 2 : 1, uid: n.uid, gid: n.gid, blockSize: 4096,
      blocks: BigInt(Math.ceil((n.type === "file" ? n.size : 0) / 512)),
    };
  }

  setattr(n, a) {
    if (a.mode !== undefined) n.mode = (n.mode & ~0o7777) | (a.mode & 0o7777);
    if (a.uid !== undefined) n.uid = a.uid;
    if (a.gid !== undefined) n.gid = a.gid;
    if (a.size !== undefined) {
      if (n.type !== "file") throw new FSError("EISDIR");
      this.resize(n, Number(a.size));
      n.mtime = now();
    }
    if (a.atime !== undefined) n.atime = a.atime === "now" ? now() : a.atime;
    if (a.mtime !== undefined) n.mtime = a.mtime === "now" ? now() : a.mtime;
    n.ctime = now();
    this.changed();
    return this.getattr(n);
  }

  resize(n, size) {
    if (size > n.data.length) {
      const d = new Uint8Array(Math.max(size, n.data.length * 2, 4096));
      d.set(n.data.subarray(0, n.size));
      n.data = d;
    } else if (size < n.size) {
      n.data.fill(0, size, n.size);
    }
    n.size = size;
  }

  readlink(n) {
    if (n.type !== "symlink") throw new FSError("EINVAL");
    return n.target;
  }

  add(parent, name, node) {
    if (parent.type !== "dir") throw new FSError("ENOTDIR");
    if (parent.children.has(name)) throw new FSError("EEXIST");
    parent.children.set(name, node);
    parent.mtime = parent.ctime = now();
    this.changed();
    return node;
  }

  symlink(parent, name, target, ctx) {
    const n = mkNode("symlink", S_IFLNK | 0o777);
    n.target = target; n.uid = ctx.uid; n.gid = ctx.gid;
    return this.add(parent, name, n);
  }

  mkdir(parent, name, ctx) {
    const n = mkNode("dir", S_IFDIR | (ctx.mode & 0o7777));
    n.uid = ctx.uid; n.gid = ctx.gid;
    return this.add(parent, name, n);
  }

  create(parent, name, flags, ctx) {
    const n = mkNode("file", S_IFREG | (ctx.mode & 0o7777));
    n.uid = ctx.uid; n.gid = ctx.gid;
    this.add(parent, name, n);
    return { node: n, handle: n };
  }

  remove(parent, name, wantDir) {
    const n = parent.children.get(name);
    if (!n) throw new FSError("ENOENT");
    if (wantDir && n.type !== "dir") throw new FSError("ENOTDIR");
    if (!wantDir && n.type === "dir") throw new FSError("EISDIR");
    if (wantDir && n.children.size) throw new FSError("ENOTEMPTY");
    parent.children.delete(name);
    parent.mtime = parent.ctime = now();
    this.changed();
  }
  unlink(parent, name) { this.remove(parent, name, false); }
  rmdir(parent, name) { this.remove(parent, name, true); }

  rename(op, oldName, np, newName) {
    const n = op.children.get(oldName);
    if (!n) throw new FSError("ENOENT");
    if (np.type !== "dir") throw new FSError("ENOTDIR");
    const there = np.children.get(newName);
    if (there === n) return;
    if (there) {
      if (there.type === "dir" && n.type !== "dir") throw new FSError("EISDIR");
      if (there.type !== "dir" && n.type === "dir") throw new FSError("ENOTDIR");
      if (there.type === "dir" && there.children.size) throw new FSError("ENOTEMPTY");
    }
    op.children.delete(oldName);
    np.children.set(newName, n);
    op.mtime = np.mtime = n.ctime = now();
    this.changed();
  }

  open(n) {
    if (n.type === "dir") throw new FSError("EISDIR");
    return n;
  }

  read(n, h, offset, length) {
    const o = Number(offset);
    if (o >= n.size) return new Uint8Array(0);
    return n.data.slice(o, Math.min(n.size, o + length));
  }

  write(n, h, offset, data) {
    const o = Number(offset), end = o + data.length;
    if (end > n.size) this.resize(n, end);
    n.data.set(data, o);
    n.mtime = n.ctime = now();
    this.changed();
    return data.length;
  }

  flush() {}
  fsync() {}
  release() {}

  opendir(n) {
    if (n.type !== "dir") throw new FSError("ENOTDIR");
    return n;
  }

  readdir(n) {
    return [...n.children].map(([name, node]) => ({ name, node }));
  }

  releasedir() {}
  access() {}

  statfs() {
    return { blocks: 262144n, blocksFree: 262144n, blocksAvailable: 262144n, files: 65536n, filesFree: 65536n, blockSize: 4096, nameLength: 255 };
  }
}
