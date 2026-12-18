// Boots a course track: ghostty-web draws the terminal, unkernel runs
// Linux in WebAssembly, and Nushell runs on a pty in that Linux. Tracks with
// the "ide" layout (Go, Rust) add a lesson pane and an editor (ide.js).
// The Rust and Nushell tracks (runtime: "wali") boot another kernel instead
// (wali.js), Linux compiled to wasm, with Nushell on its console.
//
// keypress → ghostty-web → pty.write() → unkernel (kernel worker) → nu
// nu → pty.output → term.write() → ghostty-web renders
//
// URL parameters (for testing and measuring):
//   ?distro=URL   image to boot (default: the course image)
//   ?shell=sh     run a POSIX shell instead of nu (spike / debugging)
//   ?worker=0     run the kernel on the page's thread instead of a worker
//   ?mem=MiB      guest memory (default: the track's, track.nuon)
import { init, Terminal, FitAddon } from "ghostty-web";
// unkernel (or, for runtime "wali", wali.js) is imported when it is needed.

const params = new URLSearchParams(location.search);
// The track this page is (index.html, filled in by scripts/build-site.nu
// from tracks/<id>/track.nuon); the defaults are the Nushell track's.
const TRACK = {
  id: "nushell",
  layout: "terminal",
  memory_mib: 128,
  progress_key: "lessons/nushell/progress",
  osc_app: "nushell-course",
  state_dir: ".local/share/nushell-course",
  ...JSON.parse(document.querySelector('meta[name="course-track"]')?.content || "{}"),
};
// The image this build ships, named by its content (index.html, filled in
// by scripts/build-site.nu).
const DISTRO = params.get("distro") ?? document.querySelector('meta[name="course-distro"]')?.content ?? "./distros/course.erofs";
const BUILD = document.querySelector('meta[name="course-build"]')?.content ?? "dev";
const SHELL = params.get("shell") ?? "nu";
const WORKER = params.get("worker") !== "0";
const MEM = Number(params.get("mem") ?? TRACK.memory_mib);

// index.html inserts this module from a script, so it may run before the
// body is parsed.
if (document.readyState === "loading") {
  await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
}

const statusEl = document.getElementById("status");
const status = (text, cls = "") => {
  statusEl.textContent = text;
  statusEl.className = `status ${cls}`;
};

// Measured facts for the README/NOTES, readable from devtools or a test
// driver as window.__course.
const metrics = { t0: performance.now(), marks: {}, userAgent: navigator.userAgent, build: BUILD, track: TRACK.id };
window.__course = metrics;
const mark = (name) => {
  metrics.marks[name] = Math.round(performance.now() - metrics.t0);
};

// Lesson progress, kept in this browser only (README, "Progress").
// localStorage is shared with the whole blog origin, so each track uses
// only keys under its own prefix (lessons/<track>/...). Stored:
// { v: <version>, passed: [lesson ids], current: id|null }. A track bumps
// its progress_version (track.nuon) when its lesson ids change meaning, so
// old progress is dropped instead of ticking the wrong lessons.
const PROGRESS_KEY = TRACK.progress_key;
const PROGRESS_VERSION = TRACK.progress_version ?? 1;

// Accept only the expected shape; anything else counts as no progress.
// (Whether the ids still exist is checked in the guest, which knows the
// lessons; its next update overwrites what is stored here.)
function cleanProgress(p) {
  if (!p || typeof p !== "object" || p.v !== PROGRESS_VERSION || !Array.isArray(p.passed)) return null;
  const isId = (x) => Number.isInteger(x) && x > 0 && x < 10000;
  return {
    v: PROGRESS_VERSION,
    passed: [...new Set(p.passed.filter(isId))].sort((a, b) => a - b).slice(0, 1000),
    current: isId(p.current) ? p.current : null,
  };
}
function loadProgress() {
  try {
    return cleanProgress(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null"));
  } catch {
    return null; // blocked storage or corrupt JSON: start clean
  }
}
function saveProgress(p) {
  const clean = cleanProgress(p);
  if (!clean) return;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(clean));
  } catch {
    // blocked or full: the course works without it
  }
  metrics.progressSaved = clean;
}

// The trainer reports progress with a private OSC sequence in its output:
//   ESC ] 7737 ; <osc_app> ; <json> BEL   (or ESC \ instead of BEL)
// This takes those sequences out of the pty's bytes, also when one is split
// across chunks, and hands their JSON to onMessage. Everything else passes
// through unchanged.
function oscFilter(onMessage) {
  const PREFIX = new TextEncoder().encode("\x1b]7737;");
  const APP = `${TRACK.osc_app};`;
  const MAX = 64 * 1024;
  let carry = new Uint8Array(0);
  const prefixAt = (d, i) => {
    let k = 0;
    while (k < PREFIX.length && i + k < d.length) {
      if (d[i + k] !== PREFIX[k]) return "no";
      k++;
    }
    return k === PREFIX.length ? "full" : "partial";
  };
  return (chunk) => {
    let d = chunk;
    if (carry.length) {
      d = new Uint8Array(carry.length + chunk.length);
      d.set(carry);
      d.set(chunk, carry.length);
      carry = new Uint8Array(0);
    }
    const out = [];
    let i = 0, start = 0;
    while (i < d.length) {
      i = d.indexOf(0x1b, i);
      if (i < 0) break;
      const m = prefixAt(d, i);
      if (m === "no") { i++; continue; }
      let end = -1, stop = -1;
      if (m === "full") {
        for (let j = i + PREFIX.length; j < d.length; j++) {
          if (d[j] === 0x07) { end = j; stop = j + 1; break; }
          if (d[j] === 0x1b && j + 1 < d.length && d[j + 1] === 0x5c) { end = j; stop = j + 2; break; }
        }
      }
      if (end < 0) {
        // Incomplete: keep it for the next chunk (unless it never ends).
        if (d.length - i > MAX) { i++; continue; }
        out.push(d.subarray(start, i));
        carry = d.slice(i);
        start = d.length;
        break;
      }
      out.push(d.subarray(start, i));
      const body = new TextDecoder().decode(d.subarray(i + PREFIX.length, end));
      if (body.startsWith(APP)) {
        try { onMessage(JSON.parse(body.slice(APP.length))); } catch { /* not JSON: ignore */ }
      }
      i = start = stop;
    }
    if (start < d.length) out.push(d.subarray(start));
    if (out.length === 1) return out[0];
    const n = out.reduce((a, b) => a + b.length, 0), r = new Uint8Array(n);
    let o = 0;
    for (const b of out) { r.set(b, o); o += b.length; }
    return r;
  };
}

// Catppuccin Mocha (https://catppuccin.com/palette), MIT.
const theme = {
  background: "#1e1e2e",
  foreground: "#cdd6f4",
  cursor: "#f5e0dc",
  cursorAccent: "#1e1e2e",
  selectionBackground: "#585b70",
  selectionForeground: "#cdd6f4",
  black: "#45475a",
  red: "#f38ba8",
  green: "#a6e3a1",
  yellow: "#f9e2af",
  blue: "#89b4fa",
  magenta: "#f5c2e7",
  cyan: "#94e2d5",
  white: "#bac2de",
  brightBlack: "#585b70",
  brightRed: "#f38ba8",
  brightGreen: "#a6e3a1",
  brightYellow: "#f9e2af",
  brightBlue: "#89b4fa",
  brightMagenta: "#f5c2e7",
  brightCyan: "#94e2d5",
  brightWhite: "#a6adc8",
};

// Soft keyboards (Gboard and others on Android, in Chrome, Brave, ...) send
// keydown with keyCode 229 ("Unidentified") and deliver text through
// `beforeinput`/`input` and composition events. ghostty-web 0.4.0 ignores
// keyCode 229, cancels every beforeinput, and sends a composition's text
// on compositionend, which breaks a keyboard's own editing: the keyboard
// keeps its idea of the word being typed and, when a suggestion or
// autocorrection is picked, sends only the difference. With the textarea
// emptied after each letter, picking "length" after typing "lengg" gave
// "lenggth" (reported 2026-12-04).
//
// So the hidden textarea is left to the keyboard, as in a normal text
// field: it holds what was typed on the shell's line since the last reset,
// and after every change the difference goes to the shell, as backspaces
// (DEL) for what was removed and the new text. Replacements, suggestions,
// autocorrect and compositions then all come out right, and a word being
// composed shows in the terminal as it is typed. The textarea is emptied
// (`reset`) whenever the shell's line may have changed in a way the
// keyboard cannot know: Enter, a key handled by ghostty-web (desktop keys,
// Tab, arrows), a key-bar key, paste. Desktop typing never reaches the
// textarea: ghostty-web cancels its keydown, so no input follows.
// Copy and paste in the terminal, with the keys of a Linux terminal.
// ghostty-web itself copies a selection when the mouse button is released
// (and on a double click), pastes with Ctrl+V / Cmd+V (and Ctrl+Shift+V,
// which reaches the browser's paste as well), and its right-click menu has
// Copy and Paste. Ctrl+C stays the interrupt; these are added:
//   Ctrl+Shift+C, Ctrl+Insert   copy the selection
//   Shift+Insert                paste
function installClipboardKeys(term) {
  const copy = () => {
    const text = term.getSelection();
    if (text) navigator.clipboard?.writeText(text).catch(() => {});
  };
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== "keydown") return false;
    if ((e.ctrlKey && e.shiftKey && e.code === "KeyC") || (e.ctrlKey && !e.shiftKey && e.code === "Insert")) {
      copy();
      return true; // handled: nothing goes to the shell
    }
    if (e.shiftKey && !e.ctrlKey && e.code === "Insert") {
      navigator.clipboard?.readText().then((t) => t && term.paste(t)).catch(() => {});
      return true;
    }
    return false;
  });
}

function installSoftKeyboardInput(term) {
  const el = term.element;
  const ta = term.textarea;
  const send = (data) => term.input(data, true);
  let shown = ""; // what the shell has of the textarea's text
  let composing = false;
  const chars = (s) => Array.from(s); // code points: the shell deletes those
  const sync = () => {
    const now = ta.value;
    if (now === shown) return;
    const a = chars(shown), b = chars(now);
    let p = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    const out = "\x7f".repeat(a.length - p) + b.slice(p).join("");
    shown = now;
    if (out) send(out);
  };
  const reset = () => {
    if (composing) return; // changing the value would cancel the composition
    ta.value = "";
    shown = "";
  };
  // Keep ghostty-web's own handlers away from text input: its beforeinput
  // listener cancels the edit, its compositionend listener would send the
  // composed text a second time. (Capture on the terminal element runs
  // before both; stopping propagation does not cancel the edit itself.)
  el.addEventListener("beforeinput", (e) => {
    if (e.target !== ta) return;
    e.stopPropagation();
    switch (e.inputType) {
      case "insertLineBreak":
      case "insertParagraph":
        e.preventDefault();
        sync();
        send("\r");
        reset();
        return;
      case "deleteContentBackward":
      case "deleteWordBackward":
        // Nothing of the line is in the textarea (after a reset): the
        // edit would change nothing, so send the key itself.
        if (ta.selectionStart === 0 && ta.selectionEnd === 0) {
          e.preventDefault();
          send(e.inputType === "deleteWordBackward" ? "\x17" : "\x7f");
        }
        return;
      case "insertFromPaste":
      case "insertFromDrop":
        e.preventDefault(); // ghostty-web's paste handler sends a paste
        return;
    }
    // Everything else (insertText, insertReplacementText, composition,
    // other deletions) edits the textarea; `input` sends the difference.
  }, { capture: true });
  el.addEventListener("input", (e) => {
    if (e.target !== ta) return;
    e.stopPropagation();
    sync();
  }, { capture: true });
  for (const type of ["compositionstart", "compositionupdate", "compositionend"]) {
    el.addEventListener(type, (e) => {
      if (e.target !== ta) return;
      e.stopPropagation();
      composing = type !== "compositionend";
      if (!composing) setTimeout(sync, 0); // some browsers fire input after compositionend
    }, { capture: true });
  }
  // A key that ghostty-web handles itself (a hardware or desktop key, Enter
  // or Backspace sent as a real key by some keyboards): the shell's line
  // changes outside the textarea. Modifier keys alone change nothing.
  el.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229 || composing) return;
    if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key)) return;
    reset();
  }, { capture: true });
  ta.addEventListener("paste", reset, { capture: true });
  return { reset };
}

// Scrolling with a finger. ghostty-web 0.4.0 scrolls on wheel events only;
// on a touch screen a swipe did nothing (and a tap at its end focused the
// terminal, opening the keyboard). Here a vertical swipe moves the view
// through the scrollback, with momentum after the finger lifts; in the
// alternate screen (a full-screen program) it sends arrow keys, as the
// wheel does. A touch that moves less than SLOP stays a tap.
// Whether a phone keyboard is showing. With `interactive-widget=
// resizes-content` it shrinks the layout viewport (Chrome on Android), else
// only the visual viewport (Safari): either is well below the tallest
// height seen at this width.
const tallest = new Map();
function keyboardShown() {
  const h = Math.max(innerHeight, tallest.get(innerWidth) ?? 0);
  tallest.set(innerWidth, h);
  const visible = Math.min(innerHeight, visualViewport?.height ?? innerHeight);
  return visible < h - 120;
}
addEventListener("resize", keyboardShown);
keyboardShown();

function installTouchScroll(term) {
  const el = term.element;
  const SLOP = 8; // px before a touch counts as a swipe
  const lineHeight = () => term.renderer?.getMetrics()?.height || 20;
  let startY = 0, lastY = 0, lastT = 0, velocity = 0, carry = 0, swiping = false, momentum = 0;

  // Move by `px` pixels of finger travel (positive: finger moved down, so
  // older lines come into view).
  const scrollBy = (px) => {
    carry += px / lineHeight();
    const lines = carry > 0 ? Math.floor(carry) : Math.ceil(carry);
    if (!lines) return true;
    carry -= lines;
    if (term.wasmTerm?.isAlternateScreen()) {
      const key = lines > 0 ? "\x1b[A" : "\x1b[B";
      for (let i = 0; i < Math.min(Math.abs(lines), 5); i++) term.input(key, true);
      return true;
    }
    const before = term.viewportY;
    term.scrollLines(-lines);
    return term.viewportY !== before; // false at either end
  };
  const stopMomentum = () => {
    if (momentum) cancelAnimationFrame(momentum);
    momentum = 0;
  };

  // Touches on the terminal are ours: no native focus, no emulated mouse
  // events. Only a tap (touchend without a swipe) focuses the terminal and
  // so opens the keyboard; a swipe only scrolls.
  el.addEventListener("touchstart", (e) => {
    stopMomentum();
    e.preventDefault();
    if (e.touches.length !== 1) return;
    startY = lastY = e.touches[0].clientY;
    lastT = performance.now();
    velocity = carry = 0;
    swiping = false;
  }, { passive: false, capture: true });

  el.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 1) return;
    const y = e.touches[0].clientY, t = performance.now();
    if (!swiping && Math.abs(y - startY) < SLOP) return;
    if (!swiping) {
      swiping = true;
      lastY = startY + Math.sign(y - startY) * SLOP;
      // A focused terminal without a keyboard (focused at load, or the
      // keyboard closed with the back gesture): Android brings the
      // keyboard up when the finger lifts. Let go of the focus instead;
      // with the keyboard up, a swipe keeps it.
      if (document.activeElement === term.textarea && !keyboardShown()) term.textarea.blur();
    }
    e.preventDefault(); // no page bounce or pull-to-refresh
    const dy = y - lastY, dt = Math.max(1, t - lastT);
    velocity = 0.8 * (dy / dt) + 0.2 * velocity; // px per ms, smoothed
    lastY = y;
    lastT = t;
    scrollBy(dy);
  }, { passive: false, capture: true });

  el.addEventListener("touchend", (e) => {
    e.preventDefault();
    e.stopPropagation(); // not ghostty-web's own touchend, which focuses
    if (e.touches.length) return; // fingers still down
    if (!swiping) {
      // A tap. Also when the terminal still has the focus but the keyboard
      // was closed (back gesture): focusing again brings it back.
      const ta = term.textarea;
      if (document.activeElement === ta) ta.blur();
      ta.focus({ preventScroll: true });
      return;
    }
    swiping = false;
    if (performance.now() - lastT > 80 || Math.abs(velocity) < 0.2) return;
    let prev = performance.now();
    const step = (now) => {
      const dt = now - prev;
      prev = now;
      velocity *= Math.pow(0.995, dt); // ~ -0.5% per ms
      if (Math.abs(velocity) < 0.05 || !scrollBy(velocity * dt)) return (momentum = 0);
      momentum = requestAnimationFrame(step);
    };
    momentum = requestAnimationFrame(step);
  }, { capture: true });
  el.addEventListener("touchcancel", () => (swiping = false), { capture: true });
}

// Keys a phone keyboard lacks or hides on a second page: a bar above the
// soft keyboard (shown on touch screens, see style.css; ?keys=1 forces it),
// two rows that share the screen's width, so every key is in view.
// Buttons keep the focus where it is, so the keyboard stays open. Ctrl is
// sticky: tap it, then a letter on the keyboard (or a button) sends Ctrl+it.
const KEYS = [
  [
    { label: "Esc", send: "\x1b" },
    { label: "Tab", send: "\t" },
    { label: "Ctrl", ctrl: true },
    { label: "^C", send: "\x03", title: "Ctrl+C: stop" },
    { label: "←", send: "\x1b[D", repeat: true },
    { label: "↑", send: "\x1b[A", repeat: true },
    { label: "↓", send: "\x1b[B", repeat: true },
    { label: "→", send: "\x1b[C", repeat: true },
  ],
  // What Gboard and most phone keyboards hide past their first symbol page.
  "|${}()[]'\"".split("").map((c) => ({ label: c, send: c })),
];

function installKeyBar(term, bar, softKeyboard) {
  let ctrl = false;
  const ctrlButton = () => bar.querySelector("[data-ctrl]");
  const setCtrl = (on) => {
    ctrl = on;
    ctrlButton()?.setAttribute("aria-pressed", String(on));
  };
  // Ctrl+<first character> of the next typed text; escape sequences (keys,
  // and the terminal's own replies) pass unchanged and keep Ctrl armed.
  const apply = (data) => {
    if (!ctrl || !data || data[0] === "\x1b") return data;
    setCtrl(false);
    softKeyboard.reset(); // the shell gets a control key, not the letter the textarea holds
    const c = data[0];
    const code = c === " " || c === "@" ? 0 : /[a-z[\\\]^_]/i.test(c) ? c.toUpperCase().charCodeAt(0) & 0x1f : c === "?" ? 0x7f : null;
    return code === null ? data : String.fromCharCode(code) + data.slice(1);
  };
  for (const keys of KEYS) {
    const row = document.createElement("div");
    row.className = "row";
    bar.append(row);
    for (const k of keys) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = k.label;
      b.tabIndex = -1;
      if (k.title) b.title = k.title;
      if (k.ctrl) {
        b.dataset.ctrl = "";
        b.setAttribute("aria-pressed", "false");
      }
      let timer = 0;
      const stop = () => {
        clearTimeout(timer);
        timer = 0;
      };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault(); // keep the focus (and the soft keyboard) in the terminal
        if (k.ctrl) return setCtrl(!ctrl);
        softKeyboard.reset(); // Tab, arrows, ^C: the line changes outside the textarea
        term.input(k.send, true); // onData applies a pending Ctrl
        if (k.repeat) {
          const again = (ms) => (timer = setTimeout(() => (term.input(k.send, true), again(60)), ms));
          again(400);
        }
      });
      for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, stop);
      b.addEventListener("click", (e) => e.preventDefault());
      row.append(b);
    }
  }
  bar.hidden = false;
  return { apply };
}

// Fit the terminal to its box once the box stops changing size. The
// FitAddon's own fit() ignores calls for 50 ms after each resize, so during
// a window drag the last size could be dropped and the terminal stayed at
// an old width; and resizing on every frame of a drag reflowed the whole
// scrollback and sent the shell a SIGWINCH each time. Here a resize waits
// until the size has held for RESIZE_SETTLE_MS, then applies it directly.
const RESIZE_SETTLE_MS = 80;
function installFit(term, fit, box) {
  let timer = 0;
  const apply = () => {
    timer = 0;
    const d = fit.proposeDimensions();
    if (d && (d.cols !== term.cols || d.rows !== term.rows)) term.resize(d.cols, d.rows);
  };
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(apply, RESIZE_SETTLE_MS);
  }).observe(box);
  apply();
}

function showProblem(title, lines) {
  document.getElementById("work").hidden = true;
  const el = document.getElementById("problem");
  el.hidden = false;
  el.innerHTML = `<h2></h2><ul></ul><p>This course runs Linux in your browser and needs
    <a href="https://github.com/WebAssembly/js-promise-integration">JSPI</a>:
    Chrome or Edge 137+, Firefox 153+ or Safari 27+.</p>`;
  el.querySelector("h2").textContent = title;
  const ul = el.querySelector("ul");
  for (const line of lines) {
    const li = document.createElement("li");
    li.textContent = line;
    ul.append(li);
  }
  status("not supported", "error");
}

// The wali runtime needs SharedArrayBuffer, so a cross-origin isolated
// page. On GitHub Pages only the Service Worker can add the headers for
// that (sw.js), and it does so only for a page it serves: on a first visit
// the page is not served by it yet, so reload once it is in control.
async function waliSupport() {
  if (globalThis.crossOriginIsolated) return { ok: true };
  const sw = navigator.serviceWorker;
  if (sw && new URLSearchParams(location.search).get("sw") !== "0") {
    // Once only: a page the worker still does not isolate must not reload forever.
    const session = (() => { try { return sessionStorage; } catch { return null; } })();
    const reloaded = !session || session.getItem("course-coi-reload");
    if (!reloaded) {
      if (!sw.controller) await Promise.race([new Promise((r) => sw.addEventListener("controllerchange", r, { once: true })), new Promise((r) => setTimeout(r, 4000))]);
      if (sw.controller) {
        session.setItem("course-coi-reload", "1");
        location.reload();
        await new Promise(() => {});
      }
    }
  }
  return {
    ok: false,
    problems: [
      "The page is not cross-origin isolated, so SharedArrayBuffer is not available.",
      sw ? "Its Service Worker could not take control (a private window, or Service Workers are blocked)." : "This browser has no Service Workers, which add the headers for that.",
    ],
  };
}

async function main() {
  const wali = TRACK.runtime === "wali";
  const support = wali ? await waliSupport() : await (await import("unkernel")).checkSupport();
  metrics.support = support;
  if (!support.ok) {
    showProblem("Your browser cannot run this course", support.problems ?? ["unknown reason"]);
    return;
  }
  if (wali) try { sessionStorage.removeItem("course-coi-reload"); } catch {}

  await init();
  mark("ghosttyReady");
  // The terminal measures its cell size from the font once, when it opens:
  // load every face first, or cells are measured with a fallback font. A
  // font that fails to load leaves the fallbacks in the font stack.
  const FONT = '"JetBrainsMono NFM", "JetBrainsMono NFM Icons", ui-monospace, Menlo, monospace';
  await Promise.all(
    ['15px "JetBrainsMono NFM"', 'bold 15px "JetBrainsMono NFM"', 'italic 15px "JetBrainsMono NFM"',
     'italic bold 15px "JetBrainsMono NFM"', '15px "JetBrainsMono NFM Icons"']
      .map((f) => document.fonts.load(f, f.includes("Icons") ? "\ue0b0" : "a").catch(() => [])),
  );
  mark("fontsLoaded");
  metrics.fonts = [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.style}: ${f.status}`);
  const term = new Terminal({
    theme,
    fontSize: 15,
    fontFamily: FONT,
    cursorBlink: true,
    scrollback: 5000,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(document.getElementById("terminal"));
  // ghostty-web 0.4.0 draws its scrollbar *inside* the text area: it first
  // fills a 14 px strip at the canvas's right edge with the background,
  // which erases the last column of text, and when the bar fades those rows
  // are not redrawn. The scrollbar shows whenever the view scrolls (output,
  // a resize's reflow), so characters at the right edge vanished, e.g.
  // "running in y|ur browser" after narrowing the window. Without the
  // overlay, scrolling with the wheel or touch still works.
  term.renderer.renderScrollbar = () => {};
  installClipboardKeys(term);
  const softKeyboard = installSoftKeyboardInput(term);
  installTouchScroll(term);
  const bar = document.getElementById("keys");
  const keys = params.get("keys") === "1" || matchMedia("(pointer: coarse)").matches ? installKeyBar(term, bar, softKeyboard) : null;
  if (params.get("keys") === "1") bar.classList.add("forced");
  fit.fit();
  // On a touch screen the keyboard waits for a tap: a focus without one
  // shows no keyboard, but Android brings it up on the next touch.
  if (!matchMedia("(pointer: coarse)").matches) term.focus();
  term.write("\x1b[38;2;203;166;247mBooting Linux in your browser…\x1b[0m\r\n");
  window.__term = term;
  if (wali) return mainWali(term, fit, keys);

  const { createKernel } = await import("unkernel");
  status("loading the kernel…");
  const vm = await createKernel({
    distro: new URL(DISTRO, location.href).href,
    worker: WORKER,
    memoryMiB: MEM,
    onProgress: (p) => {
      if (p.stage === "compiled") mark("kernelCompiled");
    },
  });
  mark("kernelCreated");
  metrics.worker = WORKER;
  metrics.transport = vm.transport;
  metrics.crossOriginIsolated = globalThis.crossOriginIsolated ?? false;
  window.__vm = vm;
  window.__term = term;

  // Put saved progress back before nu starts, so its prompt and banner
  // show it at once. A file, not a read-only mount: the trainer updates it.
  const saved = SHELL === "nu" ? loadProgress() : null;
  if (saved && (saved.passed.length || saved.current)) {
    try {
      await vm.exec("sh", ["-c", 'mkdir -p "$HOME/$1" && cat > "$HOME/$1/progress.json"', "sh", TRACK.state_dir], {
        input: JSON.stringify(saved),
      });
      metrics.progressRestored = saved;
    } catch (e) {
      console.warn("progress not restored", e);
    }
    mark("progressRestored");
  }

  // The IDE layout: lesson pane, editor, and the learner's files mounted
  // at ~/course before the shell starts (ide.js).
  let ide = null;
  if (TRACK.layout === "ide") {
    status("loading the editor…");
    const { setupIde } = await import("./ide.js");
    const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content;
    ide = await setupIde({
      vm,
      track: TRACK,
      monacoBase: new URL(meta("course-monaco") ?? "./vendor/monaco/", location.href),
      lessonsUrl: new URL(meta("course-lessons") ?? "./lessons.json", location.href),
      status,
      mark,
    });
    window.__ide = ide;
  }

  status(`starting ${SHELL}…`);
  const pty = await vm.spawn(SHELL, [], {
    cols: term.cols,
    rows: term.rows,
    env: { TERM: "xterm-256color", COLORTERM: "truecolor", LANG: "C.UTF-8" },
  });
  mark("shellSpawned");

  connect(term, fit, keys, pty, ide, saved);
}

// The shell's pty to the terminal and the IDE, for both runtimes.
function connect(term, fit, keys, pty, ide, saved) {
  window.__pty = pty;
  ide?.attach(pty);
  let first = true;
  const decoder = new TextDecoder();
  // Progress records go to localStorage; the IDE gets everything.
  const filter = oscFilter((msg) => {
    const progress = cleanProgress(msg);
    if (progress) saveProgress(progress);
    ide?.onMessage(msg, progress);
  });
  pty.output
    .pipeTo(
      new WritableStream({
        write(chunk) {
          if (first) {
            first = false;
            mark("firstOutput");
            status(`${SHELL} is running`, "ok");
          }
          const shown = filter(chunk);
          if (shown.length) term.write(shown);
          const text = ide || window.__capture !== undefined ? decoder.decode(shown, { stream: true }) : "";
          if (ide) ide.output(text);
          // For test drivers: set window.__capture = "" to collect the output.
          if (window.__capture !== undefined) window.__capture = (window.__capture + text).slice(-2000000);
        },
      }),
    )
    .catch((e) => console.error("pty output", e));

  term.onData((data) => pty.write(keys ? keys.apply(data) : data));
  term.onResize(({ cols, rows }) => pty.resize(cols, rows));
  installFit(term, fit, document.getElementById("terminal"));
  // A resize while the machine was starting did not reach it.
  pty.resize(term.cols, term.rows);
  ide?.start(saved);

  pty.ended.then(
    (end) => {
      status(`${SHELL} ended (${JSON.stringify(end)}); reload the page`, "error");
      term.write("\r\n\x1b[31m[session ended — reload the page]\x1b[0m\r\n");
    },
    (e) => status(`error: ${e.message}`, "error"),
  );
}

// The wali machine (wali.js) with Nushell on its console. The IDE layout
// (Rust) adds ~/course, a CourseFS on this page, and the editor; the
// terminal layout (Nushell) only puts the saved progress back.
async function mainWali(term, fit, keys) {
  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content;
  const assets = JSON.parse(meta("course-wali") || "{}");
  const { bootWali } = await import("./wali.js");
  const saved = loadProgress();
  const restore = saved && (saved.passed.length || saved.current);
  if (restore) metrics.progressRestored = saved;
  let courseFs = null, ide = null, files = null;
  // gopls (the Go course): on a second console of the machine, started by
  // init (wali.js). The editor asks for it once nu runs (ide.js, lsp.js);
  // the same conditions as there decide whether the guest starts it.
  const lspParam = params.get("lsp");
  const lspPath = TRACK.editor?.lsp === "gopls" && lspParam !== "0" && (lspParam === "1" || !matchMedia("(pointer: coarse)").matches) ? TRACK.editor.lsp_path : null;
  let lspReady;
  const lspPort = new Promise((resolve) => { lspReady = resolve; });
  const vm = { spawn: async () => { const p = await lspPort; if (!p) throw new Error("no language server"); return { stdin: p.stdin, stdout: p.stdout, kill() {} }; } };
  if (TRACK.layout === "ide") {
    const { CourseFS } = await import("./course-fs.js");
    const filesKey = `${TRACK.progress_key.replace(/\/progress$/, "")}/files`;
    courseFs = new CourseFS({ storageKey: filesKey });
    window.__courseFs = courseFs;
    // Saved progress back where the trainer looks (COURSE_STATE is
    // ~/course/.state, which CourseFS does not keep itself).
    if (restore) courseFs.writeFile(".state/progress.json", JSON.stringify(saved));
    status("loading the editor…");
    const { setupIde } = await import("./ide.js");
    ide = await setupIde({
      vm,
      courseFs,
      track: TRACK,
      monacoBase: new URL(meta("course-monaco") ?? "./vendor/monaco/", location.href),
      lessonsUrl: new URL(meta("course-lessons") ?? "./lessons.json", location.href),
      status,
      mark,
    });
    window.__ide = ide;
    // The lesson pane and editor took room from the terminal: measure it
    // again, so the guest starts with the size it really has.
    fit.fit();
  } else if (restore) {
    // Where the trainer keeps progress (HOME is /root), in an archive the
    // kernel unpacks before nu starts: the banner and prompt show it at once.
    files = { [`root/${TRACK.state_dir}/progress.json`]: JSON.stringify(saved) };
  }
  const pty = await bootWali({ assets, courseFs, files, host: TRACK.id, cols: term.cols, rows: term.rows, memoryMiB: MEM, lsp: lspPath, status, mark });
  lspReady(pty.lsp);
  window.__machine = pty.machine;
  if (pty.disk) metrics.disk = pty.disk.stats;
  connect(term, fit, keys, pty, ide, saved);
  // The rest of the toolchain into Cache Storage, once the shell runs.
  if (pty.disk && params.get("prefetch") !== "0") setTimeout(() => pty.disk.prefetch(), 3000);
}

// Errors that mean this page's files and the server's no longer match:
// a missing file, or an image whose size or range answers differ from what
// was read before (a cached part of an older image). index.html then
// reloads once from the server.
const STALE = /\b404\b|Range|range \d+-\d+|longer than asked|size|Failed to fetch|Importing a module script failed|error loading dynamically imported module/i;

main().then(() => {
  // This build booted: the Service Worker may forget other builds' files.
  const dirs = (document.querySelector('meta[name="course-files"]')?.content ?? "").split(",").filter(Boolean);
  if (dirs.length) navigator.serviceWorker?.controller?.postMessage({ type: "keep", dirs });
  metrics.serviceWorker = !!navigator.serviceWorker?.controller;
  // A successful boot after a recovery reload: drop the ?r= marker.
  const url = new URL(location.href);
  if (url.searchParams.has("r")) {
    url.searchParams.delete("r");
    history.replaceState(null, "", url.href);
  }
}).catch((e) => {
  if (STALE.test(String(e?.message ?? e)) && window.__courseRecover?.(String(e?.message ?? e))) return;
  console.error(e);
  status(`error: ${e.message}`, "error");
  metrics.error = String(e?.stack ?? e);
});
