// End-to-end test and measurements in a real browser: serve dist/, open the
// page, wait for nu's welcome text, type `lesson 1` and a `check`, and report
// boot timings and bytes downloaded.
//
//   node tests/browser.mjs [--browser chromium|firefox] [--exe PATH]
//                          [--isolate] [--runs 3] [--query 'worker=0']
//                          [--dir dist/nushell]
//
// Works for both runtimes the Nushell track has had: unkernel (up to
// v0.4.0) and wali. --dir points at another build, e.g. an unkernel one
// kept for comparison. A wali build reloads once on a first visit (the
// Service Worker makes the page cross-origin isolated); that reload is
// part of the measured time and bytes.
//
// Defaults: the system Chromium (/usr/bin/chromium) or Firefox
// (/usr/bin/firefox, driven over WebDriver BiDi). Each run uses a fresh
// browser context, so nothing is cached between runs.
import { spawn } from "node:child_process";
import { chromium, firefox } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const which = opt("--browser", "chromium");
const exe = opt("--exe", which === "firefox" ? "/usr/bin/firefox" : "/usr/bin/chromium");
const isolate = args.includes("--isolate");
const runs = Number(opt("--runs", "3"));
const query = opt("--query", "");
// --base /lessons/nushell/: serve dist under that path and open it there
// (with or without the trailing slash), as the blog will host it.
const base = opt("--base", "/");
const prefix = base.replace(/\/+$/, "");
const dir = opt("--dir", "dist/nushell");
const port = 18000 + Math.floor(Math.random() * 1000);

const server = spawn(process.execPath, ["scripts/serve.mjs", dir, "--port", String(port), "--log", ...(prefix ? ["--prefix", prefix] : []), ...(isolate ? ["--isolate"] : [])], {
  stdio: ["ignore", "pipe", "inherit"],
});
// The first line says the server is up; then one JSON line per response.
let served = [];
let ready;
const up = new Promise((r) => (ready = r));
let buf = "";
server.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (line.startsWith("{")) served.push(JSON.parse(line));
    else ready();
  }
});
await up;

const launch = which === "firefox"
  ? () => firefox.launch({ executablePath: exe, headless: true, channel: "moz-firefox" })
  : () => chromium.launch({ executablePath: exe, headless: true });

const screenText = () => {
  const b = window.__term?.buffer?.active;
  if (!b) return "";
  const out = [];
  for (let i = 0; i < b.length; i++) out.push(b.getLine(i)?.translateToString(true) ?? "");
  return out.join("\n");
};

async function waitForText(page, text, timeout = 60000) {
  await page.waitForFunction(
    ([fn, t]) => new Function(`return (${fn})()`)().includes(t),
    [screenText.toString(), text],
    { timeout, polling: 50 },
  );
}

// nu is back at its prompt: the course's prompt ends in a line that is
// just "❯" (config.nu). Typing before that is typeahead, which the tty
// echoes in cooked mode before nu's line editor takes over.
async function waitForPrompt(page, timeout = 60000) {
  await page.waitForFunction(
    (fn) => {
      const lines = new Function(`return (${fn})()`)().split("\n").filter((l) => l.trim());
      return /^❯\s*$/.test(lines.at(-1) ?? "");
    },
    screenText.toString(),
    { timeout, polling: 50 },
  );
}


// ---- progress tests -------------------------------------------------------
const KEY = "lessons/nushell/progress";
const url = () => `http://localhost:${port}${base === "/" ? "/" : base}`;
// The prompt's progress segment, e.g. "2/11", from the last prompt line.
const promptProgress = async (page) => {
  const lines = (await page.evaluate(screenText)).split("\n").filter((l) => l.trim());
  const i = lines.findLastIndex((l) => /^❯\s*$/.test(l));
  return /(\d+)\/(\d+)/.exec(lines[i - 1] ?? "")?.[0] ?? null;
};
async function boot(page) {
  await page.goto(url());
  await waitForText(page, "Welcome");
  await waitForPrompt(page);
  await page.click("#terminal");
}
async function run(page, line, expect) {
  await page.keyboard.type(line + "\n");
  if (expect) await waitForText(page, expect);
  await waitForPrompt(page);
}
async function progressTests() {
  const r = {};
  const fail = (msg) => { throw new Error(`progress: ${msg}`); };
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 750 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const leaked = async () => /7737|nushell-course;/.test(await page.evaluate(screenText));
  const stored = () => page.evaluate((k) => localStorage.getItem(k), KEY);

  // 1. pass lessons 1 and 2, reload: 2/11 and continue at 3
  await boot(page);
  await run(page, "open data/services.csv | length | check 1", "Lesson 1 done");
  await run(page, "open data/services.csv | select name port | check 2", "Lesson 2 done");
  r.storedAfterTwo = JSON.parse(await stored());
  if (JSON.stringify(r.storedAfterTwo) !== JSON.stringify({ v: 1, passed: [1, 2], current: 3 })) fail(`stored ${JSON.stringify(r.storedAfterTwo)}`);
  if (await leaked()) fail("OSC visible before reload");
  await boot(page);
  r.promptAfterReload = await promptProgress(page);
  if (r.promptAfterReload !== "2/11") fail(`prompt after reload ${r.promptAfterReload}`);
  await waitForText(page, "Continue with lesson 3");
  await run(page, "lesson", "Continue with lesson 3");
  r.continueAt3 = true;

  // 2. lesson reset (confirmed) -> 0/11, also after a reload
  await page.keyboard.type("lesson reset\n");
  await waitForText(page, "Reset all lesson progress?");
  await run(page, "y", "Progress reset");
  r.storedAfterReset = JSON.parse(await stored());
  if (r.storedAfterReset.passed.length !== 0) fail(`after reset ${JSON.stringify(r.storedAfterReset)}`);
  if ((await promptProgress(page)) !== "0/11") fail(`prompt after reset ${await promptProgress(page)}`);
  await boot(page);
  r.promptAfterResetReload = await promptProgress(page);
  if (r.promptAfterResetReload !== "0/11") fail(`after reset + reload ${r.promptAfterResetReload}`);

  // 3. bad stored data boots clean (stale id 99 and current 42 are dropped)
  r.seeds = {};
  for (const [name, value, want] of [
    ["corrupt JSON", "{oops", "0/11"],
    ["unknown version", JSON.stringify({ v: 2, passed: [1, 2, 3] }), "0/11"],
    ["stale ids", JSON.stringify({ v: 1, passed: [1, 99], current: 42 }), "1/11"],
    ["wrong types", JSON.stringify({ v: 1, passed: "1,2", current: "x" }), "0/11"],
  ]) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, value]);
    await boot(page);
    r.seeds[name] = await promptProgress(page);
    if (r.seeds[name] !== want) fail(`${name}: prompt ${r.seeds[name]}, want ${want}`);
  }
  if (await leaked()) fail("OSC visible");
  r.consoleErrors = errors;
  if (errors.length) fail(`console errors: ${errors.join(" | ")}`);
  await ctx.close();

  // 4. localStorage throws: the course still boots and checks still pass
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 750 } });
  await ctx2.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
  });
  const p2 = await ctx2.newPage();
  const errors2 = [];
  p2.on("pageerror", (e) => errors2.push(String(e)));
  await boot(p2);
  await run(p2, "open data/services.csv | length | check 1", "Lesson 1 done");
  r.blockedStorage = { prompt: await promptProgress(p2), pageErrors: errors2 };
  if (r.blockedStorage.prompt !== "1/11" || errors2.length) fail(`blocked storage: ${JSON.stringify(r.blockedStorage)}`);
  await ctx2.close();
  return r;
}

const results = [];
const browser = await launch();
const version = browser.version();
try {
  for (let i = 0; i < runs; i++) {
    const context = await browser.newContext({ viewport: { width: 1100, height: 750 } });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
    served = [];
    const t0 = Date.now();
    await page.goto(`http://localhost:${port}${base === "/" ? "/" : base}${query ? "?" + query : ""}`);
    await waitForText(page, "Welcome to the Nushell course!");
    const welcomeMs = Date.now() - t0;

    await page.click("#terminal");
    await waitForPrompt(page);
    let t = Date.now();
    await page.keyboard.type("lesson 1\n");
    await waitForText(page, "Lesson 1 Everything is data");
    const lesMs = Date.now() - t;

    await waitForPrompt(page);
    t = Date.now();
    await page.keyboard.type("open data/services.csv | length | check 1\n");
    await waitForText(page, "Correct!");
    const checkMs = Date.now() - t;

    await waitForPrompt(page);
    await page.keyboard.type("open data/services.csv | select name | check 2\n");
    await waitForText(page, "Not yet.");

    // Narrow the viewport to phone width after boot: the reflowed text must
    // keep its last column on screen (ghostty-web's scrollbar used to erase
    // it). Look at the pixels of the last cell of every row that has a
    // character there, once the scrollbar would have faded (1.5 s).
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(2500);
    const narrow = await page.evaluate(() => {
      const t = window.__term, r = t.renderer, c = r.getCanvas(), m = r.getMetrics();
      const ctx = c.getContext("2d"), dpr = r.devicePixelRatio, bad = [];
      let checked = 0;
      for (let y = 0; y < t.rows; y++) {
        const cell = t.wasmTerm.getLine(y)?.[t.cols - 1];
        if (!cell || !cell.codepoint || cell.codepoint === 32) continue;
        checked++;
        const px = ctx.getImageData(Math.floor((t.cols - 1) * m.width * dpr), Math.floor(y * m.height * dpr), Math.ceil(m.width * dpr), Math.ceil(m.height * dpr)).data;
        const bg = [px[0], px[1], px[2]];
        let ink = false;
        for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 0x1e) + Math.abs(px[i + 1] - 0x1e) + Math.abs(px[i + 2] - 0x2e) > 60) { ink = true; break; }
        if (!ink) bad.push({ y, char: String.fromCodePoint(cell.codepoint) });
      }
      return { cols: t.cols, checked, blankLastColumn: bad };
    });
    if (narrow.checked === 0 || narrow.blankLastColumn.length) throw new Error(`narrow viewport: last column not drawn: ${JSON.stringify(narrow)}`);
    let guestSize;
    if (await page.evaluate(() => !!window.__vm)) {
      guestSize = (await page.evaluate(() => window.__vm.exec("stty", ["-F", "/dev/pts/0", "size"]))).stdout.trim();
    } else {
      // wali: no stty in the guest; nu reports its terminal's size.
      await page.keyboard.type('print $"SIZE:((term size).rows) ((term size).columns):"\n');
      await waitForText(page, "SIZE:" + "");
      await page.waitForFunction((fn) => /SIZE:\d+ \d+:/.test(new Function(`return (${fn})()`)()), screenText.toString(), { timeout: 10000, polling: 50 });
      guestSize = /SIZE:(\d+ \d+):/.exec(await page.evaluate(screenText))[1];
    }
    if (guestSize !== `${(await page.evaluate(() => window.__term.rows))} ${narrow.cols}`) throw new Error(`guest pty size ${guestSize} does not match the terminal`);

    const info = await page.evaluate(() => {
      const res = performance.getEntriesByType("resource");
      const nav = performance.getEntriesByType("navigation")[0];
      const sum = (f) => res.reduce((a, r) => a + (f(r) || 0), 0);
      return {
        userAgent: navigator.userAgent,
        finalUrl: location.pathname,
        crossOriginIsolated: globalThis.crossOriginIsolated,
        marks: window.__course.marks,
        worker: window.__course.worker,
        transport: window.__course.transport,
        transferBytes: sum((r) => r.transferSize) + (nav?.transferSize ?? 0),
        bodyBytes: sum((r) => r.decodedBodySize) + (nav?.decodedBodySize ?? 0),
        resources: res.map((r) => ({ name: r.name.replace(location.origin, ""), bytes: r.decodedBodySize })),
      };
    });
    if (i === 0) await page.screenshot({ path: `build/screenshot-${which}${isolate ? "-isolated" : ""}.png` });
    // A 404 means a URL that does not resolve against the page (under
    // --base: one that escapes the prefix).
    const missing = served.filter((r) => r.status === 404);
    if (missing.length) throw new Error(`404s: ${JSON.stringify(missing)}`);
    const byPath = {};
    for (const r of served) {
      byPath[r.path] ??= { requests: 0, bytes: 0 };
      byPath[r.path].requests++;
      byPath[r.path].bytes += r.bytes;
    }
    results.push({ narrow, guestSize, welcomeMs, lesMs, checkMs, consoleErrors, servedBytes: served.reduce((a, r) => a + r.bytes, 0), served: byPath, ...info });
    await context.close();
  }
  // Lesson progress across reloads (localStorage), in one browser context.
  // Skipped with --no-progress.
  if (!args.includes("--no-progress")) results.progress = await progressTests();
} finally {
  await browser.close();
  server.kill();
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const r0 = results[0];
console.log(JSON.stringify({
  browser: which,
  version,
  userAgent: r0.userAgent,
  isolate,
  base,
  finalUrl: r0.finalUrl,
  query,
  crossOriginIsolated: r0.crossOriginIsolated,
  worker: r0.worker,
  transport: r0.transport,
  runs,
  welcomeMs: results.map((r) => r.welcomeMs),
  medianWelcomeMs: median(results.map((r) => r.welcomeMs)),
  medianMarks: Object.fromEntries(Object.keys(r0.marks).map((k) => [k, median(results.map((r) => r.marks[k]))])),
  lesMs: results.map((r) => r.lesMs),
  checkMs: results.map((r) => r.checkMs),
  servedBytes: r0.servedBytes,
  served: r0.served,
  narrow: r0.narrow,
  progress: results.progress,
  consoleErrors: results.flatMap((r) => r.consoleErrors),
}, null, 2));
