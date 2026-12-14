// The IDE layout (tracks whose track.nuon says layout: "ide", e.g. Go):
// a lesson pane on the left, a Monaco editor top right, the terminal
// below it.
//
// Files: the learner's lesson files live in the guest under ~/course,
// which is a MemoryFs on this page mounted over 9p. The page keeps a copy
// of it in localStorage (text files only), puts it back before the shell
// starts, and so the learner's code survives a reload.
//
//   editor ── save: vm.exec(cat > file) ──▶ guest ──9p──▶ MemoryFs ──▶ localStorage
//   guest writes (lesson --restart, gofmt -w) ──9p──▶ MemoryFs.onChange ──▶ editor
//
// Saving goes through the guest rather than into the MemoryFs directly:
// the guest's 9p client keeps a file's attributes for up to a second
// (metatimeout=1000), so a page-side write is seen late, and a `go run`
// right after it would build the old code (NOTES.md, "Files").
//
// The lesson pane, the Run/Check buttons and the lesson list type
// ordinary commands into the terminal (`lesson 3`, `go run .`, `check`),
// so the learner sees what runs. The trainer answers with OSC messages
// (main.js hands them to onMessage): { event: "open", lesson } when a
// lesson is opened in the shell, progress records after a check.
//
// The Rust track (runtime "wali") runs on another kernel: there ~/course is
// a virtio-fs share of a CourseFS on this page (course-fs.js), which keeps
// its own copy in localStorage. The guest asks it for every name and
// attribute (no caching), so the editor writes into it directly, and a
// `cargo run` right after sees the new code.
//
//   editor ── save: courseFs.writeFile ──▶ CourseFS ◀──virtio-fs── guest
const FILES_VERSION = 1;
// Kept per file and in all: localStorage gives a few MB per origin, shared
// with the blog, and a learner's code is a few kB.
const MAX_FILE = 64 * 1024;
const MAX_TOTAL = 1024 * 1024;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---- files in localStorage -------------------------------------------------

function loadFiles(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!v || v.v !== FILES_VERSION || typeof v.files !== "object") return {};
    const out = {};
    for (const [p, text] of Object.entries(v.files)) {
      // Relative paths inside ~/course only.
      if (typeof text !== "string" || !/^[\w.-]+(\/[\w.-]+)*$/.test(p) || p.split("/").includes("..")) continue;
      out[p] = text;
    }
    return out;
  } catch {
    return {};
  }
}

function isText(bytes) {
  if (bytes.length > MAX_FILE || bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

// Every text file in the MemoryFs, by relative path.
function snapshot(fs) {
  const out = {};
  let total = 0;
  const walk = (dir) => {
    for (const name of fs.list(dir || "/")) {
      const p = dir ? `${dir}/${name}` : name;
      const st = fs.stat("/" + p);
      if (!st) continue;
      if (st.type === "directory" || st.type === "dir") walk(p);
      else if (st.type === "file" || st.type === "regular") {
        const bytes = fs.readFile("/" + p);
        if (!isText(bytes) || total + bytes.length > MAX_TOTAL) continue;
        total += bytes.length;
        out[p] = new TextDecoder().decode(bytes);
      }
    }
  };
  walk("");
  return out;
}

// ---- Markdown, just what lesson.md uses -------------------------------------

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

function markdown(md) {
  const out = [];
  const lines = md.replace(/\r/g, "").split("\n");
  let para = [], list = null, code = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
    if (list) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join("")}</ul>`);
    list = null;
  };
  for (const line of lines) {
    if (code) {
      if (line.startsWith("```")) {
        out.push(`<pre class="code" data-lang="${esc(code.lang)}">${esc(code.lines.join("\n"))}</pre>`);
        code = null;
      } else code.lines.push(line);
      continue;
    }
    const t = line.trim();
    if (t.startsWith("```")) { flush(); code = { lang: t.slice(3).trim(), lines: [] }; continue; }
    if (!t) { flush(); continue; }
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { flush(); out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); continue; }
    const li = t.match(/^[-*]\s+(.*)$/);
    if (li) { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } (list ??= []).push(li[1]); continue; }
    if (list && /^\s/.test(line)) { list[list.length - 1] += " " + t; continue; }
    if (list) flush();
    para.push(t);
  }
  flush();
  return out.join("\n");
}

// ---- ~/course, per runtime -------------------------------------------------
// Both give the editor: readText(path) (throws when missing), save(path,
// text) → error text or null, and onChange(fn) for changes by the guest.

// unkernel (Go): a MemoryFs mounted over 9p; saved through the guest.
async function unkernelCourse({ vm, filesKey, mark }) {
  const { MemoryFs } = await import("unkernel");
  const mount = "/home/user/course";
  const saved = loadFiles(filesKey);
  const fs = new MemoryFs();
  for (const [p, text] of Object.entries(saved)) fs.writeFile("/" + p, text);
  await vm.mount(mount, fs);
  mark("courseMounted");
  let persistTimer = 0;
  const persist = () => {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      try {
        localStorage.setItem(filesKey, JSON.stringify({ v: FILES_VERSION, files: snapshot(fs) }));
      } catch {
        // blocked or full: the course works without it
      }
    }, 500);
  };
  return {
    mount,
    readText: (path) => fs.readText("/" + path),
    async save(path, text) {
      const r = await vm.exec("sh", ["-c", 'mkdir -p "$(dirname "$1")" && cat > "$1"', "sh", `${mount}/${path}`], { input: text });
      return r.exitCode === 0 ? null : r.stderr.trim();
    },
    onChange(fn) { fs.onChange(() => { persist(); fn(); }); },
  };
}

// wali (Rust): the page's CourseFS, already attached to the machine.
function waliCourse(courseFs) {
  return {
    mount: "/root/course",
    readText(path) {
      const t = courseFs.readFile(path);
      if (t === null) throw new Error(`${path}: not found`);
      return t;
    },
    async save(path, text) { courseFs.writeFile(path, text, { quiet: true }); return null; },
    onChange(fn) { courseFs.addListener(fn); },
  };
}

// ---- Monaco -----------------------------------------------------------------

// The editor language for a lesson file.
function languageOf(file) {
  if (file.endsWith(".go") || file.endsWith(".mod")) return "go";
  if (file.endsWith(".rs")) return "rust";
  if (file.endsWith(".toml")) return "ini";
  return file.endsWith(".md") ? "markdown" : "plaintext";
}

function loadMonaco(base) {
  return new Promise((resolve, reject) => {
    // The AMD build: no bundler needed. Its worker is a classic script.
    window.MonacoEnvironment = { getWorker: () => new Worker(new URL("vs/assets/editor.worker.js", base)) };
    const s = document.createElement("script");
    s.src = new URL("vs/loader.js", base).href;
    s.onload = () => {
      window.require.config({ paths: { vs: new URL("vs", base).href.replace(/\/$/, "") } });
      // vs/course-editor: the editor with all its features (completion,
      // hover, parameter hints), written by scripts/build-site.nu.
      window.require(["vs/course-editor", "vs/basic-languages/monaco.contribution"], (m) => resolve(m), reject);
    };
    s.onerror = () => reject(new Error("the editor did not load"));
    document.head.append(s);
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("vs/editor/editor.main.css", base).href;
    document.head.append(css);
  });
}

// Catppuccin Mocha for Monaco.
const MOCHA_THEME = {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "", foreground: "cdd6f4" },
    { token: "comment", foreground: "7f849c", fontStyle: "italic" },
    { token: "keyword", foreground: "cba6f7" },
    { token: "string", foreground: "a6e3a1" },
    { token: "number", foreground: "fab387" },
    { token: "type", foreground: "f9e2af" },
    { token: "type.identifier", foreground: "f9e2af" },
    { token: "identifier", foreground: "cdd6f4" },
    { token: "delimiter", foreground: "9399b2" },
    { token: "operator", foreground: "89dceb" },
  ],
  colors: {
    "editor.background": "#1e1e2e",
    "editor.foreground": "#cdd6f4",
    "editorLineNumber.foreground": "#585b70",
    "editorLineNumber.activeForeground": "#cba6f7",
    "editorCursor.foreground": "#f5e0dc",
    "editor.selectionBackground": "#585b7099",
    "editor.lineHighlightBackground": "#313244aa",
    "editorIndentGuide.background1": "#313244",
    "editorWidget.background": "#181825",
    "editorGutter.background": "#1e1e2e",
  },
};

// ---- the IDE -----------------------------------------------------------------

export async function setupIde({ vm, courseFs, track, monacoBase, lessonsUrl, status, mark }) {
  const filesKey = `${track.progress_key.replace(/\/progress$/, "")}/files`;
  const lessons = await (await fetch(lessonsUrl)).json();
  const byId = new Map(lessons.map((l) => [l.id, l]));
  // How the track's code is edited (track.nuon, editor); Go's by default.
  const ed = { language: "go", format: "gofmt -l -w . | ignore", insert_spaces: false, lsp: "gopls", ...(track.editor ?? {}) };

  // ~/course: the saved files, there before the shell starts.
  const course = courseFs ? waliCourse(courseFs) : await unkernelCourse({ vm, filesKey, mark });
  const MOUNT = course.mount;

  const monacoP = loadMonaco(monacoBase);
  let monaco = null, editor = null;
  let pty = null, ready = false;
  // After a passing check: the lesson to open once the prompt is back.
  let advanceTo = null;
  const queue = [];
  let lesson = null; // the lesson shown
  let active = null; // its file in the editor
  const models = new Map(); // path → model
  const lastSaved = new Map(); // path → text the page wrote

  // ---- the terminal ----
  // Type a command at the shell's prompt: Ctrl-E Ctrl-U clears the line.
  const run = (cmd) => {
    if (!pty || !ready) { queue.push(cmd); return; }
    pty.write("\x05\x15" + cmd + "\r");
    window.__term?.focus?.();
  };

  // ---- saving ----
  const pathOf = (l, f) => `${l.slug}/${f}`;
  async function save(path) {
    const m = models.get(path);
    if (!m) return;
    const text = m.getValue();
    if (lastSaved.get(path) === text) return;
    lastSaved.set(path, text);
    const err = await course.save(path, text);
    if (err !== null) {
      lastSaved.delete(path);
      status(`could not save ${path}: ${err}`, "error");
    }
    markTabs();
  }
  const saveAll = () => Promise.all([...models.keys()].map(save));
  let saveTimer = 0;

  // ---- guest changes → editor ----
  let changeTimer = 0;
  course.onChange(() => {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      for (const [path, m] of models) {
        let text;
        try { text = course.readText(path); } catch { continue; }
        if (text === lastSaved.get(path) || text === m.getValue()) continue;
        lastSaved.set(path, text);
        m.pushEditOperations([], [{ range: m.getFullModelRange(), text }], () => null);
      }
      markTabs();
    }, 250);
  });

  // ---- the lesson pane ----
  const pane = $("#lesson-pane");
  pane.hidden = false;
  $("#work").classList.add("ide");
  $("#editor-pane").hidden = false;
  $("#splitter").hidden = false;
  const select = $("#lesson-select");
  let passed = new Set();
  const fillSelect = () => {
    select.innerHTML = lessons.map((l) => `<option value="${l.id}">${passed.has(l.id) ? "✓" : " "} ${l.id}. ${esc(l.title)}</option>`).join("");
    if (lesson) select.value = String(lesson.id);
  };
  fillSelect();
  select.addEventListener("change", () => run(`lesson ${select.value}`));
  $("#prev").addEventListener("click", () => lesson && byId.has(lesson.id - 1) && run(`lesson ${lesson.id - 1}`));
  $("#next").addEventListener("click", () => lesson && byId.has(lesson.id + 1) && run(`lesson ${lesson.id + 1}`));
  $("#btn-run").addEventListener("click", async () => { if (!lesson) return; await saveAll(); run(lesson.run); });
  $("#btn-check").addEventListener("click", async () => { if (!lesson) return; await saveAll(); run("check"); });
  $("#btn-hint").addEventListener("click", () => lesson && run(`lesson ${lesson.id} --hint`));
  // Start over: the trainer puts the starter files back in the guest, and
  // they reach the editor like any guest change (onChange, then "files").
  // A pending autosave must not write the old code back afterwards.
  $("#btn-restart").addEventListener("click", () => {
    if (!lesson) return;
    if (!confirm(`Start lesson ${lesson.id} over? Your changes to its files are replaced by the starter files.`)) return;
    clearTimeout(saveTimer);
    run(`lesson ${lesson.id} --restart --yes`);
  });
  $("#btn-format").textContent = ed.format_label ?? "gofmt";
  $("#btn-format").title = `Format with ${ed.format_label ?? "gofmt"}`;
  $("#btn-format").addEventListener("click", async () => {
    if (!active || !lesson) return;
    await save(active);
    run(ed.format);
  });

  function showLesson(l) {
    lesson = l;
    select.value = String(l.id);
    $("#lesson-title").textContent = `${l.id}. ${l.title}`;
    const body = $("#lesson-body");
    body.innerHTML = markdown(l.markdown);
    body.scrollTop = 0;
    $("#btn-run").textContent = `▶ ${l.run}`;
    $("#lesson-done").hidden = !passed.has(l.id);
    if (monaco) {
      for (const pre of body.querySelectorAll(`pre.code[data-lang="${ed.language}"]`)) {
        monaco.editor.colorize(pre.textContent, ed.language, { tabSize: 4 }).then((html) => { pre.innerHTML = html; });
      }
    }
    openFiles(l);
  }

  // The lesson's files, as editor tabs. Only once the guest has made them
  // (the trainer copies the starter files on `lesson N`, then says "open").
  function openFiles(l) {
    const tabs = $("#tabs");
    tabs.innerHTML = "";
    if (!monaco) return;
    let first = null;
    for (const f of l.files) {
      const path = pathOf(l, f);
      let text;
      try { text = course.readText(path); } catch { continue; }
      let m = models.get(path);
      if (!m) {
        m = monaco.editor.createModel(text, languageOf(f), monaco.Uri.parse(`file://${MOUNT}/${path}`));
        models.set(path, m);
        lastSaved.set(path, text);
        m.onDidChangeContent(() => {
          markTabs();
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => save(path), 800);
        });
      } else if (m.getValue() !== text && lastSaved.get(path) !== text) {
        m.setValue(text);
        lastSaved.set(path, text);
      }
      const b = document.createElement("button");
      b.className = "tab";
      b.dataset.path = path;
      b.textContent = f;
      b.addEventListener("click", () => activate(path, { focus: true }));
      tabs.append(b);
      first ??= path;
    }
    $("#editor-empty").hidden = first !== null;
    if (first) activate(models.has(active) && active.startsWith(l.slug + "/") ? active : first);
    else editor.setModel(null);
  }

  // Show a file. Only a click on its tab moves the keyboard to the editor:
  // a lesson that opens because of `lesson N` typed in the terminal (or at
  // boot) must leave the keys where they were, or the next command typed
  // lands in the code.
  function activate(path, { focus = false } = {}) {
    active = path;
    editor.setModel(models.get(path));
    markTabs();
    if (focus) editor.focus();
  }

  function markTabs() {
    for (const b of document.querySelectorAll("#tabs .tab")) {
      const m = models.get(b.dataset.path);
      b.classList.toggle("active", b.dataset.path === active);
      b.classList.toggle("dirty", !!m && m.getValue() !== lastSaved.get(b.dataset.path));
    }
  }

  // ---- splitter and terminal toggle ----
  const work = $("#work");
  const splitter = $("#splitter");
  splitter.addEventListener("pointerdown", (e) => {
    splitter.setPointerCapture(e.pointerId);
    const rect = work.getBoundingClientRect();
    const move = (ev) => {
      const frac = Math.min(0.85, Math.max(0.15, (rect.bottom - ev.clientY) / rect.height));
      work.style.setProperty("--term", `${Math.round(frac * 100)}%`);
    };
    splitter.addEventListener("pointermove", move);
    splitter.addEventListener("pointerup", () => splitter.removeEventListener("pointermove", move), { once: true });
  });
  const toggleTerminal = () => {
    work.classList.toggle("term-hidden");
    if (work.classList.contains("term-hidden")) editor?.focus();
    else window.__term?.focus?.();
  };
  $("#btn-term").addEventListener("click", toggleTerminal);
  addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "`") { e.preventDefault(); toggleTerminal(); }
  }, true);
  // Narrow screens: one pane at a time.
  for (const b of document.querySelectorAll("#pane-switch button")) {
    b.addEventListener("click", () => {
      document.body.dataset.pane = b.dataset.pane;
      for (const o of document.querySelectorAll("#pane-switch button")) o.setAttribute("aria-pressed", String(o === b));
      if (b.dataset.pane === "code") editor?.layout();
    });
  }
  document.body.dataset.pane = "lesson";

  // Focus follows the mouse: with a mouse, the pane under the pointer (the
  // editor or the terminal) gets the keys, as in a tiling window manager.
  // Not while a button is held (a selection being dragged across panes),
  // and not while the lesson menu is open. Touch keeps tap-to-focus.
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const follow = (el, focus) => el.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      if (document.activeElement?.matches("select, input")) return;
      if (!el.contains(document.activeElement)) focus();
    });
    follow($("#editor-pane"), () => editor?.focus());
    follow($("#terminal-pane"), () => window.__term?.focus?.());
  }

  // ---- start ----
  monaco = await monacoP;
  mark("editorLoaded");
  monaco.editor.defineTheme("mocha", MOCHA_THEME);
  editor = monaco.editor.create($("#editor"), {
    theme: "mocha",
    automaticLayout: true,
    fontFamily: '"JetBrainsMono NFM", ui-monospace, Menlo, monospace',
    fontSize: 14,
    tabSize: 4,
    insertSpaces: ed.insert_spaces, // gofmt uses tabs, rustfmt spaces
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    renderWhitespace: "none",
    model: null,
  });
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => active && save(active));
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => $("#btn-run").click());
  window.__editor = editor;
  window.__monaco = monaco;

  // Completion, hover and diagnostics from gopls in the guest (lsp.js).
  // Not on a touch device (memory, and the soft keyboard hides the
  // suggestions anyway) unless ?lsp=1; ?lsp=0 turns it off.
  const lspParam = new URLSearchParams(location.search).get("lsp");
  let lsp = null;
  async function startLsp() {
    if (lsp || ed.lsp !== "gopls" || lspParam === "0" || (lspParam !== "1" && matchMedia("(pointer: coarse)").matches)) return;
    lsp = {};
    const { startGopls } = await import("./lsp.js");
    lsp = await startGopls({ vm, monaco, root: MOUNT, mark });
    window.__lsp = lsp;
  }

  return {
    // Called by main.js with the shell's pty once nu runs.
    attach(p) { pty = p; },
    // Output from the shell: the first prompt means it takes commands.
    output(text) {
      if (!text.includes("❯")) return;
      if (advanceTo !== null) {
        const id = advanceTo;
        advanceTo = null;
        setTimeout(() => run(`lesson ${id}`), 600); // a moment to see "✓ Correct!"
      }
      if (ready) return;
      ready = true;
      for (const c of queue.splice(0)) run(c);
      // gopls a moment after the first prompt, so it does not slow the
      // first lesson's start.
      setTimeout(startLsp, 1500);
    },
    // OSC messages from the trainer.
    onMessage(msg, progress) {
      if (progress) {
        // A check of the lesson shown just passed: go on to the next one
        // (when the shell's prompt is back, see output()).
        if (lesson && !passed.has(lesson.id) && progress.passed.includes(lesson.id)) {
          const next = lessons.find((l) => l.id > lesson.id && !progress.passed.includes(l.id)) ?? lessons.find((l) => l.id > lesson.id);
          if (next) advanceTo = next.id;
        }
        passed = new Set(progress.passed);
        fillSelect();
        if (lesson) $("#lesson-done").hidden = !passed.has(lesson.id);
        return;
      }
      if (msg.event === "open" && byId.has(msg.lesson)) showLesson(byId.get(msg.lesson));
      if (msg.event === "files" && lesson && msg.lesson === lesson.id) setTimeout(() => openFiles(lesson), 300);
    },
    // The lesson to start with: where the learner was, else lesson 1.
    start(progress) {
      if (progress) passed = new Set(progress.passed);
      fillSelect();
      const id = progress?.current && byId.has(progress.current) ? progress.current : lessons[0].id;
      showLesson(byId.get(id));
      run(`lesson ${id}`);
    },
  };
}
