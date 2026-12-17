// What the Nushell track's guest memory (track.nuon memory_mib, the
// kernel's RAM: web/wali.js) does and does not limit, in a real browser:
//   - time to the prompt, and a lesson `check`, at the given memory;
//   - large work in nu: a 1M-row table built and sorted, par-each over a
//     1M list. nu's heap is its own wasm memory, outside the kernel's RAM;
//     the kernel's side is read from /proc/meminfo, the process side from
//     the host: the resident memory (RSS) of the browser's content process,
//     which holds the page, the kernel's and every guest program's workers
//     and wasm memories, sampled every 250 ms (its peak per step);
//   - files written to /tmp and to the home directory, which live in the
//     kernel's RAM (the root is a ramfs: the wasm kernel has no MMU, so no
//     shmem and no tmpfs size limit), in growing sizes until a write fails;
//     a failure is an out-of-memory panic, after which the page is
//     reloaded for a fresh machine;
//   - with a file kept in /tmp that fills most of the RAM: starting nu and
//     a lesson check, three times each, as nu's page cache from the chunked
//     disk is squeezed.
//
//   node tests/nushell-memory.mjs [--browser chromium|firefox] [--mem 128] [--sizes 16,32,64,...]
//
// Prints one JSON record. Serves dist/nushell as tests/nushell.mjs does.
import { spawn, execFileSync } from "node:child_process";
import { chromium, firefox } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const which = opt("--browser", "chromium");
const exe = opt("--exe", which === "firefox" ? "/usr/bin/firefox" : "/usr/bin/chromium");
const mem = opt("--mem", null);
const sizes = opt("--sizes", "16,32,64,96,128,160,192,256,384").split(",").map(Number);
const root = new URL("..", import.meta.url).pathname;
const port = 19900 + Math.floor(Math.random() * 90);
const server = spawn(process.execPath, [root + "scripts/serve.mjs", root + "dist/nushell", "--port", String(port), "--prefix", "/lessons/nushell", "--pages-cache"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
const browser = which === "firefox"
  ? await firefox.launch({ executablePath: exe, headless: true, channel: "moz-firefox" })
  : await chromium.launch({ executablePath: exe, headless: true });
const strip = (t) => t.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b[78=>]/g, "").replace(/\r/g, "");
const result = { browser: which, mem: mem ?? "track default", steps: [] };
const errors = [];

try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 750 } });
  await context.addInitScript(() => { window.__capture = ""; });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("crash", () => errors.push("page crashed"));

  let seq = 0;
  async function run(code, timeout = 600000) {
    await page.evaluate(() => { window.__capture = ""; });
    const t = Date.now();
    await page.evaluate((l) => window.__pty.write(l + "\r"), code);
    const tag = `${++seq}-${Math.random().toString(36).slice(2, 8)}`;
    await page.evaluate((t) => window.__pty.write(`print ("@@done" + "${t}")\r`), tag);
    await page.waitForFunction((t) => (window.__capture ?? "").includes(`@@done${t}`), tag, { timeout, polling: 100 });
    const ms = Date.now() - t;
    const all = strip(await page.evaluate(() => window.__capture));
    const end = all.indexOf(`@@done${tag}`);
    const echo = all.lastIndexOf(`❯ ${code}`, end);
    return { out: all.slice(echo < 0 ? 0 : echo + 2 + code.length, end).trim(), ms };
  }
  async function meminfo() {
    const r = await run(`print (open --raw /proc/meminfo | lines | where $it =~ '^(Mem[TFA]|Cached|Shmem:)' | str join ';')`);
    return Object.fromEntries([...r.out.matchAll(/(\w+):\s+(\d+) kB/g)].map((x) => [x[1], Number(x[2])]));
  }
  // The browser's processes on the host (descendants of this one): the
  // content process that runs the page is the largest renderer (Chromium
  // --type=renderer, Firefox -contentproc ... tab).
  const contentRssMB = () => {
    const rows = execFileSync("ps", ["-eo", "pid=,ppid=,rss=,args="], { encoding: "utf8" }).trim().split("\n").map((l) => {
      const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l);
      return { pid: +m[1], ppid: +m[2], rss: +m[3], args: m[4] };
    });
    const mine = new Set([process.pid]);
    for (let grew = true; grew;) { grew = false; for (const r of rows) if (mine.has(r.ppid) && !mine.has(r.pid)) { mine.add(r.pid); grew = true; } }
    const content = rows.filter((r) => mine.has(r.pid) && (/--type=renderer/.test(r.args) || /-contentproc.*\btab\b/.test(r.args)));
    return Math.round(Math.max(0, ...content.map((r) => r.rss)) / 1024);
  };
  let peak = 0;
  setInterval(() => { try { peak = Math.max(peak, contentRssMB()); } catch {} }, 250).unref();
  const pageMemory = () => { const now = contentRssMB(); const p = Math.max(peak, now); peak = now; return { contentRssMB: now, stepPeakRssMB: p }; };
  async function step(name, code, expect, timeout = 300000) {
    let r;
    try { r = await run(code, timeout); } catch (e) {
      if (/Kernel panic/.test(strip(await page.evaluate(() => window.__capture ?? "")))) panicked = true;
      // nu was killed (init starts it again) or the machine stopped.
      const tail = strip(await page.evaluate(() => window.__capture ?? "")).slice(-600);
      const s = { name, ok: false, error: String(e).split("\n")[0], tail };
      result.steps.push(s);
      console.log(`${name}: FAILED ${s.error}\n${tail}`);
      return s;
    }
    const m = await meminfo();
    const s = { name, ms: r.ms, ok: expect === undefined ? null : r.out.includes(expect), out: r.out.slice(-300), MemFree: m.MemFree, MemAvailable: m.MemAvailable, Cached: m.Cached, Shmem: m.Shmem, page: await pageMemory() };
    result.steps.push(s);
    console.log(`${name}: ${r.ms} ms, ok ${s.ok}, MemFree ${m.MemFree} kB, Shmem ${m.Shmem} kB, page ${JSON.stringify(s.page)}`);
    return s;
  }

  let panicked = false;
  async function boot() {
    const t0 = Date.now();
    await page.goto(`http://localhost:${port}/lessons/nushell/${mem ? `?mem=${mem}` : ""}`);
    await page.waitForFunction(() => { const s = window.__capture ?? ""; const w = s.indexOf("Welcome"); return w >= 0 && s.indexOf("❯", w) >= 0; }, null, { timeout: 120000, polling: 50 });
    panicked = false;
    return Date.now() - t0;
  }
  result.promptMs = await boot();
  result.boot = { ...(await meminfo()), page: await pageMemory() };
  result.mounts = (await run("print (open --raw /proc/mounts)")).out;

  await step("check 1 (piped)", "open data/services.csv | length | check 1", "Correct");
  await step("check 1 again", "open data/services.csv | length | check 1", "Correct");
  await step("largest file in data/", "ls data | sort-by size | last | get name | open $in | length", "");
  await step("1M-row table, sorted", "1..1000000 | each {|i| { i: $i, s: $'row-($i)' } } | sort-by s | last | get i", "999999");
  await step("par-each over 1M", "1..1000000 | par-each {|x| $x * 2 } | math sum", "1000001000000");
  await step("nu -c (from the disk)", "^nu --no-config-file -c 'print ok-nu'", "ok-nu");
  // Files in the kernel's RAM: /tmp, then the home directory. A MiB of
  // text is built once; each size is written, then removed.
  const write = (n, where) => step(`write ${n} MiB to ${where}`, `let mb = ("" | fill --character x --width 1048576); 1..${n} | each { $mb } | str join | save --force ${where}/big.txt; print (ls ${where}/big.txt | get 0.size | into int)`, String(n * 1048576), 120000);
  result.largestWrite = {};
  for (const where of ["/tmp", "/root"]) {
    for (const n of sizes) {
      const s = await write(n, where);
      if (!s.ok) {
        result.firstFailedWrite = { where, mib: n, panicked };
        result.reloadAfterPanicMs = await boot();
        break;
      }
      result.largestWrite[where] = n;
      await run(`rm --force ${where}/big.txt`);
    }
  }
  // Most of the RAM in a file, kept: nu's file pages from the disk must
  // make room, and come back from the page's chunk cache.
  const keep = Math.max(0, (result.largestWrite["/tmp"] ?? 0) - 16);
  if (keep) {
    await write(keep, "/tmp");
    for (let i = 1; i <= 3; i++) {
      await step(`nu -c, ${keep} MiB in /tmp (${i})`, "^nu --no-config-file -c 'print ok-nu'", "ok-nu");
      await step(`check 1, ${keep} MiB in /tmp (${i})`, "open data/services.csv | length | check 1", "Correct");
    }
    result.disk = await page.evaluate(() => window.__course.disk);
  }
} finally {
  result.errors = errors;
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  server.kill();
}
