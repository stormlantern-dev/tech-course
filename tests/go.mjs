// The Go track's page in a real browser, driven like a learner, the way
// GitHub Pages serves it (no isolation headers: the Service Worker adds
// them, which takes one reload on the first visit):
//   - boot, lesson 1 opens in the editor by itself;
//   - Check fails on the starter, the solution typed into the editor, Run,
//     Check passes and the page moves on to lesson 2;
//   - every other lesson: Check fails on the starter, then passes on its
//     solution (written into ~/course from the page, as the editor does);
//   - a reload: progress and files are still there.
//
//   nu scripts/build-site.nu --track go && node tests/go.mjs [--browser chromium|firefox] [--exe PATH] [--only 1,7]
//
// Prints timings and fails on any console or page error.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { chromium, firefox } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const which = opt("--browser", "chromium");
const exe = opt("--exe", which === "firefox" ? "/usr/bin/firefox" : "/usr/bin/chromium");
const only = opt("--only", null)?.split(",").map(Number);
const root = new URL("..", import.meta.url).pathname;
const port = 19800 + Math.floor(Math.random() * 300);
const lessonsDir = root + "tracks/go/lessons/";
const lessons = readdirSync(lessonsDir).sort().map((slug) => ({ id: Number(slug.split("-")[0]), slug }));
const files = (slug, kind) => {
  const meta = readFileSync(`${lessonsDir}${slug}/lesson.nuon`, "utf8");
  const list = JSON.parse(meta.match(/files: (\[[^\]]*\])/)[1]);
  return Object.fromEntries(list.map((f) => [f, readFileSync(`${lessonsDir}${slug}/${kind}/${f}`, "utf8")]));
};

const server = spawn(process.execPath, [root + "scripts/serve.mjs", root + "dist/go", "--port", String(port), "--prefix", "/lessons/go", "--pages-cache", "--log"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
// Bytes the server sent (its --log), for the first visit's numbers.
let sent = 0;
server.stdout.on("data", (b) => { for (const l of String(b).split("\n")) { try { sent += JSON.parse(l).bytes ?? 0; } catch {} } });
// Firefox over WebDriver BiDi (channel moz-firefox), as tests/browser.mjs.
const browser = which === "firefox"
  ? await firefox.launch({ executablePath: exe, headless: true, channel: "moz-firefox" })
  : await chromium.launch({ executablePath: exe, headless: true });
const errors = [];
const result = { browser: which, checks: [] };
const strip = (t) => t.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b[78=>]/g, "").replace(/\r/g, "");

try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addInitScript(() => { window.__capture = ""; });
  // A site built with --site-url loads the blog's page counter from
  // gc.zgo.at. Never the real one from a test: a stub, which also shows
  // whether the isolation headers (COEP) let a cross-origin script load.
  await context.route("https://gc.zgo.at/**", (r) => r.fulfill({ contentType: "text/javascript", body: "window.__counterLoaded = true;" }));
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("crash", () => errors.push("page crashed"));
  if (process.env.TAIL) setInterval(async () => { try { console.log("--- tail:", JSON.stringify((await out()).slice(-400))); } catch {} }, 5000);
  const out = async () => strip(await page.evaluate(() => window.__capture ?? ""));
  const count = async (t) => (await out()).split(t).length - 1;
  const waitText = (t, n, ms) => page.waitForFunction(([t, n]) => {
    const s = (window.__capture ?? "").replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, "");
    return s.split(t).length - 1 > n;
  }, [t, n], { timeout: ms, polling: 250 });
  const type = (cmd) => page.evaluate((c) => window.__pty.write("\x05\x15" + c + "\r"), cmd);
  // Run `check` (typed, or by the button) and wait for its verdict.
  async function check(how) {
    const ok0 = await count("✓ Correct!"), bad0 = await count("Stuck?");
    const t = Date.now();
    if (how === "button") await page.click("#btn-check"); else await type("check");
    await page.waitForFunction(([a, b]) => {
      const s = window.__capture ?? "";
      return s.split("✓ Correct!").length - 1 > a || s.split("Stuck?").length - 1 > b;
    }, [ok0, bad0], { timeout: 600000, polling: 250 });
    return { ok: (await count("✓ Correct!")) > ok0, ms: Date.now() - t };
  }

  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/lessons/go/`);
  await waitText("Welcome to the Go course!", 0, 180000);
  result.crossOriginIsolated = await page.evaluate(() => crossOriginIsolated);
  result.counterLoaded = await page.evaluate(() => window.__counterLoaded ?? null);
  result.welcomeMs = Date.now() - t0;
  result.sentUntilWelcome = sent;
  result.diskAtWelcome = await page.evaluate(() => ({ ...window.__course.disk }));
  result.marks = await page.evaluate(() => window.__course.marks);
  await page.waitForFunction(() => window.__editor?.getModel()?.getValue().includes("Hello, world!"), null, { timeout: 60000 });
  result.lessonOpenMs = Date.now() - t0;
  result.title = await page.textContent("#lesson-title");

  for (const l of lessons) {
    if (only && !only.includes(l.id)) continue;
    if (l.id !== 1 || only) {
      await type(`lesson ${l.id}`);
      await page.waitForFunction((id) => document.querySelector("#lesson-title")?.textContent.startsWith(`${id}.`), l.id, { timeout: 30000 });
    }
    const starter = await check(l.id === 1 ? "button" : "typed");
    if (starter.ok) throw new Error(`lesson ${l.id}: the starter passed its check`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lesson-${l.id}-starter.png` });
    const sol = files(l.slug, "solution");
    if (l.id === 1) {
      // Typed into the editor, saved with Ctrl+S, then Run.
      await page.evaluate((t) => window.__editor.getModel().setValue(t), sol["main.go"]);
      await page.click("#editor");
      await page.keyboard.press("Control+s");
      const n = await count("I am learning Go in my browser.");
      const t = Date.now();
      await page.click("#btn-run");
      await waitText("I am learning Go in my browser.", n, 120000);
      result.runMs = Date.now() - t;
    } else {
      await page.evaluate(([slug, sol]) => { for (const [f, t] of Object.entries(sol)) window.__courseFs.writeFile(`${slug}/${f}`, t); }, [l.slug, sol]);
    }
    const passed = await check(l.id === 1 ? "button" : "typed");
    result.checks.push({ lesson: l.id, starterMs: starter.ms, solutionMs: passed.ms, ok: passed.ok });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lesson-${l.id}-passed.png` });
    if (l.id === 1) { result.sentUntilLesson1 = sent; result.diskAfterLesson1 = await page.evaluate(() => ({ ...window.__course.disk })); }
    console.log(`lesson ${l.id}: starter check ${(starter.ms / 1000).toFixed(1)} s (fails), solution ${(passed.ms / 1000).toFixed(1)} s (${passed.ok ? "passes" : "FAILS"})`);
    // A passing check moves the page on to the next lesson by itself.
    if (passed.ok && lessons.some((x) => x.id === l.id + 1)) {
      await page.waitForFunction((id) => document.querySelector("#lesson-title")?.textContent.startsWith(`${id}.`), l.id + 1, { timeout: 30000 });
    }
    if (!passed.ok) {
      console.log((await out()).slice(-3000));
      throw new Error(`lesson ${l.id}: the solution did not pass`);
    }
  }
  result.progress = await page.evaluate(() => JSON.parse(localStorage.getItem("lessons/go/progress")));
  result.storedFiles = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("lessons/go/files")).files));

  // A reload: the Service Worker serves the page (isolated at once), the
  // progress is back and the files too.
  const t1 = Date.now();
  await page.reload();
  await waitText("Welcome back", 0, 180000);
  result.reloadWelcomeMs = Date.now() - t1;
  result.afterReload = (await out()).match(/Welcome back[^\n]*/)?.[0];
  result.lesson1AfterReload = await page.evaluate(() => window.__courseFs.readFile("01-hello/main.go"));
  result.disk = await page.evaluate(() => window.__course.disk);
} finally {
  result.errors = errors;
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  server.kill();
}
if (errors.length) process.exit(1);
