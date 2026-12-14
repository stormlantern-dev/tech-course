// Headless check of the prototype: boot, wait for nu, run commands, time them.
//   node proto/lot/try.mjs [url] -- 'cmd1' 'cmd2' ...
// Each command is sent to nu followed by a marker echo; the time is from
// sending to the marker showing up in the output.
import { chromium } from "/home/dirk/Documents/projects/tech-course/node_modules/playwright-core/index.mjs";
const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
const url = (sep === 0 ? null : argv[0]) || "http://localhost:8090/";
const cmds = sep >= 0 ? argv.slice(sep + 1) : [];
const t0 = Date.now();
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on("crash", () => console.log("[CRASH] the page crashed at", ((Date.now() - t0) / 1000).toFixed(1), "s"));
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
page.on("console", (m) => { const t = m.text(); if (m.type() === "error" || (process.env.KLOG && /\[kernel\]|oom|killed|wali:/i.test(t))) console.log("[console]", t.slice(0, 300)); });
await page.goto(url);
const strip = (t) => t.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[A-Za-z]|\x1b[78]/g, "");
const raw = () => page.evaluate(() => window.__out || "");
const out = async () => strip(await raw());
const waitFor = async (re, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (re.test(await out())) return true; await new Promise((r) => setTimeout(r, 250)); }
  return false;
};
// nu marks each prompt with OSC 133;A
const prompts = async () => ((await raw()).match(/\x1b\]133;A/g) || []).length;
const waitPrompt = async (n, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if ((await prompts()) >= n) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const ok = await waitPrompt(1, 240000);
const marks = await page.evaluate(() => window.__marks);
console.log(`prompt ${ok ? "after" : "NOT seen in"} ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(marks),
  await page.evaluate(() => document.getElementById("status").textContent));
let n = 0;
for (const c of cmds) {
  const m = `__M${++n}__`;
  const before = (await out()).length;
  const t = Date.now();
  await page.evaluate((s) => window.guestSend(s), `${c}; print ${m.slice(0, 3)}${m.slice(3)}\r`);
  const re = new RegExp(`\\n${m}`);
  const done = await waitFor(re, +(process.env.CMD_MS || 600000));
  const text = (await out()).slice(before > 32768 ? 0 : before);
  console.log(`=== [${((Date.now() - t) / 1000).toFixed(1)} s${done ? "" : ", TIMEOUT"}] ${c}`);
  console.log("disk:", JSON.stringify(await page.evaluate(() => window.__disk && { ...window.__disk, waitMs: Math.round(window.__disk.waitMs), MB: +(window.__disk.bytes / 1048576).toFixed(1) })));
  console.log(text.split(m)[0].split("\n").slice(-12).join("\n"));
}
if (process.env.DUMP) (await import("node:fs")).writeFileSync(process.env.DUMP, await out());
await page.screenshot({ path: "/mnt/games2/rust-wali-build/tmp/proto-lot.png" });
await browser.close();
