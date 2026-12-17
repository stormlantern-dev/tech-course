// The Service Worker cache (web/sw.js), measured from the server's log:
//   1. first visit: what the server sends (each file once, the image
//      whole, the kernel worker's fetches included; on wali, the course
//      archive is the "image" and the visit includes the one reload that
//      makes the page cross-origin isolated)
//   2. second visit, same browser profile: only the page itself
//   3. offline: the course still starts
//   4. a new build (another image name): its files come down, the old
//      build's are dropped from the cache after its boot
// Served under /lessons/<track>/, as on the blog, so the worker's scope is
// a subpath.
//
//   nu scripts/build-site.nu --track go && node tests/sw.mjs [--track go|nushell] [--browser chromium|firefox]
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, renameSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { chromium, firefox } from "playwright-core";

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const track = opt("--track", "go");
const which = opt("--browser", "chromium");
const root = new URL("..", import.meta.url).pathname;
const prefix = `/lessons/${track}`;
const welcome = track === "go" ? "Welcome to the Go course!" : "Welcome to the Nushell course!";

// A copy of the site, so step 4 can rename its image without touching dist/.
const site = mkdtempSync(tmpdir() + "/sw-site-");
cpSync(root + `dist/${track}`, site, { recursive: true });

const port = 19900 + Math.floor(Math.random() * 90);
const lines = [];
const server = spawn(process.execPath, [root + "scripts/serve.mjs", site, "--port", String(port), "--prefix", prefix, "--log"], { stdio: ["ignore", "pipe", "inherit"] });
server.stdout.setEncoding("utf8");
let buf = "";
server.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const l = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (l.startsWith("{")) lines.push(JSON.parse(l));
  }
});
await new Promise((r) => setTimeout(r, 500));

const browser = which === "firefox"
  ? await firefox.launch({ executablePath: "/usr/bin/firefox", headless: true, channel: "moz-firefox" })
  : await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true });
const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
const errors = [];
const url = `http://localhost:${port}${prefix}/`;
const screen = () => {
  const b = window.__term?.buffer.active;
  if (!b) return "";
  const o = [];
  for (let i = 0; i < b.length; i++) o.push(b.getLine(i).translateToString(true));
  return o.join("\n");
};

async function visit(label) {
  const from = lines.length;
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(`${label}: ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${label}: ${e}`));
  const t = Date.now();
  await page.goto(url);
  await page.waitForFunction(([fn, w]) => new Function(`return (${fn})()`)().includes(w), [screen.toString(), welcome], { timeout: 180000 });
  const ms = Date.now() - t;
  await page.waitForTimeout(1500); // the keep message, the cache's last writes
  const sw = await page.evaluate(() => window.__course.serviceWorker);
  await page.close();
  const got = lines.slice(from);
  const bytes = got.reduce((a, l) => a + l.bytes, 0);
  return { label, ms, serviceWorker: sw, requests: got.length, bytes, files: got.map((l) => `${l.status} ${l.path.slice(prefix.length)}${l.range ? " " + l.range : ""}`) };
}

const result = { track, browser: which };
try {
  result.first = await visit("first");
  result.second = await visit("second");

  await context.setOffline(true);
  const off = await visit("offline").catch((e) => ({ label: "offline", error: String(e).split("\n")[0] }));
  result.offline = { ms: off.ms, error: off.error, serverRequests: off.requests };
  await context.setOffline(false);

  // A new build: the image under another name, index.html pointing at it.
  const html = readFileSync(site + "/index.html", "utf8");
  const [, old, ext] = /distros\/course-([0-9a-f]{12})\.(erofs|cpio)/.exec(html);
  const neu = "0123456789ab";
  renameSync(`${site}/distros/course-${old}.${ext}`, `${site}/distros/course-${neu}.${ext}`);
  writeFileSync(site + "/index.html", html.replaceAll(old, neu));
  result.newBuild = await visit("new build");
  const page = await context.newPage();
  await page.goto(url);
  result.cachedAfterNewBuild = await page.evaluate(async () => {
    const c = await caches.open("course-files-v1");
    return (await c.keys()).map((r) => new URL(r.url).pathname).filter((p) => p.includes("/distros/"));
  });
  await page.close();

  result.consoleErrors = errors;
  const imageGets = result.first.files.filter((f) => f.includes(`/distros/course-${old}.`));
  for (const v of [result.first, result.second, result.newBuild]) v.files = v.files.length > 12 ? [...v.files.slice(0, 12), `… ${v.files.length - 12} more`] : v.files;
  console.log(JSON.stringify(result, null, 2));

  const problems = [];
  if (!result.second.serviceWorker) problems.push("second visit not controlled by the Service Worker");
  const secondFiles = lines.length && result.second.files.filter((f) => !/ \/(index\.html)?$| \/sw\.js$/.test(f));
  if (secondFiles.length) problems.push("second visit downloaded: " + secondFiles.join(", "));
  if (result.offline.error) problems.push("offline: " + result.offline.error);
  if (!result.newBuild.files.some((f) => f.includes(`course-${neu}.${ext}`))) problems.push("new build's image not fetched");
  if (result.cachedAfterNewBuild.some((p) => p.includes(old))) problems.push("old image still cached: " + result.cachedAfterNewBuild);
  if (imageGets.length !== 1) problems.push("first visit fetched the image " + imageGets.length + " times: " + imageGets);
  if (errors.length) problems.push("console errors: " + errors.join(" | "));
  if (problems.length) throw new Error(problems.join("\n"));
  console.log("ok");
} finally {
  await browser.close();
  server.kill();
  rmSync(site, { recursive: true, force: true });
}
