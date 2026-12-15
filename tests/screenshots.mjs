// Screenshots of the course at desktop and phone width, for review:
// boot, run a few commands, save build/look-<label>-{desktop,narrow}.png.
//
//   node tests/screenshots.mjs --label before
//   node tests/screenshots.mjs --label after --commands 'lesson 1' 'ls data'
//
// Uses the system Chromium (/usr/bin/chromium); --exe picks another.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const label = opt("--label", "now");
const exe = opt("--exe", "/usr/bin/chromium");
const ci = args.indexOf("--commands");
const commands = ci >= 0 ? args.slice(ci + 1) : ["lesson 1", "ls data", "open data/services.csv | first 3", "7 | check 1"];
const port = 19000 + Math.floor(Math.random() * 1000);

const server = spawn(process.execPath, ["scripts/serve.mjs", "dist/nushell", "--port", String(port)], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
const browser = await chromium.launch({ executablePath: exe, headless: true });

const text = () => {
  const b = window.__term?.buffer?.active;
  if (!b) return "";
  const out = [];
  for (let i = 0; i < b.length; i++) out.push(b.getLine(i)?.translateToString(true) ?? "");
  return out.join("\n");
};
// Settled: the screen has not changed for 700 ms.
async function settle(page) {
  let last = "", same = 0;
  while (same < 7) {
    await page.waitForTimeout(100);
    const now = await page.evaluate(text);
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

try {
  for (const [name, viewport, scale] of [["desktop", { width: 1100, height: 800 }, 1], ["narrow", { width: 390, height: 844 }, 2]]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction(() => window.__course?.marks?.firstOutput, null, { timeout: 60000 });
    await settle(page);
    await page.screenshot({ path: `build/look-${label}-${name}-welcome.png` });
    await page.click("#terminal");
    for (const c of commands) {
      await page.keyboard.type(c + "\n", { delay: 5 });
      await settle(page);
    }
    await page.screenshot({ path: `build/look-${label}-${name}.png` });
    console.log(`build/look-${label}-${name}-welcome.png build/look-${label}-${name}.png`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
