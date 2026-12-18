// The Nushell track's page in a real browser, served as GitHub Pages serves
// it (no isolation headers: the Service Worker adds them, which takes one
// reload on the first visit), under the blog's subpath /lessons/nushell/:
//   - boot to the welcome text;
//   - every lesson: `lesson N`, `--hint` and `--solution` render, and its
//     reference solution passes `check` in both forms, piped
//     (`solution | check N`) and as a closure (`check N { solution }`);
//   - every case in tracks/nushell/check-cases.nuon (wrong answers, failing
//     pipelines with Nushell's own error labels, a stream that fails part
//     way, nothing piped, the json and csv modes), as at the prompt;
//   - heavier work: par-each over threads, a 100 000-row table built,
//     sorted and drawn;
//   - the guest's memory (/proc/meminfo) after boot, after each lesson and
//     after the heavier work: the lowest MemAvailable is the peak use. (A
//     program's own heap is a wasm memory outside the guest's RAM; in
//     Chromium the page's whole memory is reported too.)
//   - a reload: the progress is back ("all 11 lessons done", 11/11).
//
//   nu scripts/build-site.nu --track nushell && node tests/nushell.mjs [--browser chromium|firefox] [--exe PATH] [--mem MiB]
//
// Needs nu on the host (it reads lessons.nuon and check-cases.nuon). Prints
// timings and fails on any failed case or console error.
import { spawn, execFileSync } from "node:child_process";
import { chromium, firefox } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const which = opt("--browser", "chromium");
const exe = opt("--exe", which === "firefox" ? "/usr/bin/firefox" : "/usr/bin/chromium");
const root = new URL("..", import.meta.url).pathname;
const mem = opt("--mem", null);
const port = 19500 + Math.floor(Math.random() * 300);
const fromNuon = (file) => JSON.parse(execFileSync("nu", ["-c", `open '${root}${file}' | to json --raw`], { encoding: "utf8" }));
const lessons = fromNuon("tracks/nushell/rootfs/opt/training/lessons.nuon");
const cases = fromNuon("tracks/nushell/check-cases.nuon");

const server = spawn(process.execPath, [root + "scripts/serve.mjs", root + "dist/nushell", "--port", String(port), "--prefix", "/lessons/nushell", "--pages-cache"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
const browser = which === "firefox"
  ? await firefox.launch({ executablePath: exe, headless: true, channel: "moz-firefox" })
  : await chromium.launch({ executablePath: exe, headless: true });
const errors = [];
const failures = [];
const result = { browser: which, version: browser.version() };
const strip = (t) => t.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b[78=>]/g, "").replace(/\r/g, "");

try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 750 } });
  await context.addInitScript(() => { window.__capture = ""; });
  await context.route("https://gc.zgo.at/**", (r) => r.fulfill({ contentType: "text/javascript", body: "window.__counterLoaded = true;" }));
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("crash", () => errors.push("page crashed"));
  const capture = () => page.evaluate(() => window.__capture ?? "");

  // Type `code` (a line per line, each run on its own) and return what the
  // last line printed: the text after its echo at the prompt ("❯ <line>"),
  // up to a marker printed by a command of its own afterwards.
  let seq = 0;
  async function run(code, timeout = 60000) {
    const lines = code.split("\n");
    // The page keeps only the last 2 MB of output: start afresh.
    await page.evaluate(() => { window.__capture = ""; });
    const from = 0;
    const t = Date.now();
    for (const line of lines) await page.evaluate((l) => window.__pty.write(l + "\r"), line);
    const tag = `${++seq}-${Math.random().toString(36).slice(2, 8)}`;
    // The marker is built when it runs, so its echo does not match.
    await page.evaluate((t) => window.__pty.write(`print ("@@done" + "${t}")\r`), tag);
    await page.waitForFunction(([from, t]) => (window.__capture ?? "").slice(from).includes(`@@done${t}`), [from, tag], { timeout, polling: 50 });
    const ms = Date.now() - t;
    const all = strip((await capture()).slice(from));
    const end = all.indexOf(`@@done${tag}`);
    const last = lines.at(-1);
    const echo = all.lastIndexOf(`❯ ${last}`, end);
    if (echo < 0) throw new Error(`no echo of ${JSON.stringify(last)} in ${JSON.stringify(all.slice(-2000))}`);
    return { out: all.slice(echo + 2 + last.length, end), ms };
  }

  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/lessons/nushell/${mem ? `?mem=${mem}` : ""}`);
  await page.waitForFunction(() => (window.__capture ?? "").includes("Welcome to the Nushell course!"), null, { timeout: 120000, polling: 50 });
  result.welcomeMs = Date.now() - t0;
  // The prompt: its last line starts with "❯" (look.nu).
  const prompted = (after) => page.waitForFunction((a) => { const s = window.__capture ?? ""; return s.indexOf("❯", s.indexOf(a)) >= 0; }, after, { timeout: 60000, polling: 50 });
  await prompted("Welcome to the Nushell course!");
  result.promptMs = Date.now() - t0;
  result.crossOriginIsolated = await page.evaluate(() => crossOriginIsolated);
  result.marks = await page.evaluate(() => window.__course.marks);

  // Guest memory in kB, from /proc/meminfo.
  result.memory = [];
  async function meminfo(when) {
    const r = await run(`print (open --raw /proc/meminfo | lines | where $it =~ '^(Mem[TFA]|Cached|Shmem:)' | str join ';')`);
    const m = Object.fromEntries([...r.out.matchAll(/(\w+):\s+(\d+) kB/g)].map((x) => [x[1], Number(x[2])]));
    result.memory.push({ when, ...m });
    return m;
  }
  await meminfo("boot");

  // The cases first: on the host each runs in a fresh nu, here they share
  // one session, and "missing command" needs a session where no lesson has
  // defined the command yet.
  result.cases = [];
  for (const c of cases) {
    const r = await run(c.code);
    const ok = r.out.includes(c.expect);
    result.cases.push({ name: c.name, ok, ms: r.ms });
    if (!ok) failures.push(`${c.name}: expected ${JSON.stringify(c.expect)} in ${JSON.stringify(r.out)}`);
    console.log(`${ok ? "ok  " : "FAIL"} ${c.name} (${r.ms} ms)`);
  }

  result.lessons = [];
  for (const l of lessons) {
    const r = { id: l.id };
    if (l.setup) await run(l.setup);
    const shown = await run(`lesson ${l.id}`);
    if (!shown.out.includes(l.title)) failures.push(`lesson ${l.id}: title not shown`);
    const hint = await run(`lesson ${l.id} --hint`);
    if (!hint.out.includes("Hint:")) failures.push(`lesson ${l.id} --hint: ${hint.out}`);
    const sol = await run(`lesson ${l.id} --solution`);
    if (!sol.out.includes("A solution:")) failures.push(`lesson ${l.id} --solution: ${sol.out}`);
    for (const [form, code] of [["piped", `${l.solution} | check ${l.id}`], ["closure", `check ${l.id} { ${l.solution} }`]]) {
      const c = await run(code);
      r[`${form}Ms`] = c.ms;
      if (!c.out.includes("Correct!")) failures.push(`lesson ${l.id} ${form}: ${c.out}`);
    }
    result.lessons.push(r);
    await meminfo(`lesson ${l.id}`);
    console.log(`lesson ${l.id}: piped ${r.pipedMs} ms, closure ${r.closureMs} ms`);
  }

  // Heavier work than the lessons ask for.
  result.work = [];
  for (const [name, code, expect] of [
    ["par-each", "1..2000 | par-each {|x| $x * 2 } | math sum", "4002000"],
    ["par-each, records", "1..500 | par-each {|x| { x: $x, sq: ($x * $x) } } | sort-by x | last | get sq", "250000"],
    ["100k-row table, sorted", "1..100000 | each {|i| { i: $i, s: $'row-($i)' } } | sort-by s | last | get i", "99999"],
    ["2000-row table, drawn", "1..2000 | each {|i| { a: $i, b: ($i * 2), c: $'item ($i)' } } | table | lines | length | $in > 2000", "true"],
  ]) {
    const r = await run(code, 300000);
    const ok = r.out.includes(expect);
    result.work.push({ name, ok, ms: r.ms });
    if (!ok) failures.push(`${name}: expected ${expect} in ${JSON.stringify(r.out.slice(-500))}`);
    console.log(`${ok ? "ok  " : "FAIL"} ${name} (${r.ms} ms)`);
    await meminfo(name);
  }
  const avail = result.memory.map((m) => m.MemAvailable).filter(Number.isFinite);
  result.memoryPeak = { MemTotalKB: result.memory[0]?.MemTotal, minAvailableKB: Math.min(...avail), peakUsedKB: result.memory[0]?.MemTotal - Math.min(...avail) };
  console.log(`guest memory: ${JSON.stringify(result.memoryPeak)}`);
  result.pageMemory = await page.evaluate(async () => {
    try { return (await performance.measureUserAgentSpecificMemory()).bytes; } catch (e) { return `n/a (${e.name})`; }
  });

  const all = await run("lesson");
  if (!all.out.includes(`${lessons.length} of ${lessons.length} done`)) failures.push(`lesson list: ${all.out}`);
  result.stored = await page.evaluate(() => JSON.parse(localStorage.getItem("lessons/nushell/progress")));
  if (result.stored?.passed?.length !== lessons.length) failures.push(`stored progress ${JSON.stringify(result.stored)}`);

  // A reload: the Service Worker serves the page (isolated at once), and
  // the progress is back in the banner and the prompt.
  const t1 = Date.now();
  await page.reload();
  await page.waitForFunction(() => (window.__capture ?? "").includes("Welcome back"), null, { timeout: 120000, polling: 50 });
  result.reloadWelcomeMs = Date.now() - t1;
  await prompted("Welcome back");
  const after = strip(await capture());
  result.afterReload = after.match(/Welcome back[^\n]*/)?.[0];
  if (!result.afterReload?.includes(`all ${lessons.length} lessons done`)) failures.push(`after reload: ${result.afterReload}`);
  if (!after.includes(`${lessons.length}/${lessons.length}`)) failures.push("after reload: the prompt does not show the progress");
  if (/7737|nushell-course;/.test(after)) failures.push("the progress OSC is visible");
} finally {
  result.errors = errors;
  result.failures = failures;
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  server.kill();
}
if (errors.length || failures.length) process.exit(1);
