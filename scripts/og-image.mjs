// A track's link preview image (Open Graph / Twitter card):
// tracks/<track>/og-image.jpg, 1200x630.
//
//   nu scripts/build-site.nu --track nushell && node scripts/og-image.mjs --track nushell
//   nu scripts/build-site.nu --track go && node scripts/og-image.mjs --track go
//   nu scripts/build-site.nu --track rust && node scripts/og-image.mjs --track rust
//
// 1. Boots the built site (dist/<track>/) in Chromium at 2x and screenshots
//    the course doing something real: tracks/<track>/og/shot.png (not
//    committed).
//    - nushell: a short pipeline over the course data; the terminal's used
//      rows.
//    - go: a small goroutine program in the editor, run with the lesson's
//      Run button; the editor and the terminal's used rows.
//    - rust: the same program with threads and a channel, run with cargo.
// 2. Renders tracks/<track>/og/card.html (text, the blog's storm image as
//    background, the screenshot in a window) to tracks/<track>/og-image.jpg.
// 3. Saves review copies: build/og-<track>-1200.jpg and
//    build/og-<track>-500.png (how a feed shows it, about 500 px wide).
//
// Redo it whenever the course's look changes. Uses /usr/bin/chromium.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const track = args.includes("--track") ? args[args.indexOf("--track") + 1] : undefined;
if (!["nushell", "go", "rust"].includes(track)) {
  console.error("usage: node scripts/og-image.mjs --track nushell|go|rust");
  process.exit(2);
}

// Nushell: one stage per line; Nushell continues the input after a trailing "|".
const PIPELINE = ["open data/services.csv |", "into bool healthy | where healthy |", "sort-by replicas --reverse |", "select name language replicas"];
// Go: fits the editor without scrolling and prints three short lines.
const GO_PROGRAM = `package main

import "fmt"

func main() {
	results := make(chan string)
	for _, svc := range []string{"api", "web", "worker"} {
		go func() { results <- svc + " is healthy" }()
	}
	for range 3 {
		fmt.Println(<-results)
	}
}
`;

// Rust: the same, with threads and a channel.
const RUST_PROGRAM = `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    for svc in ["api", "web", "worker"] {
        let tx = tx.clone();
        thread::spawn(move || tx.send(format!("{svc} is healthy")).unwrap());
    }
    drop(tx);
    for msg in rx {
        println!("{msg}");
    }
}
`;

const root = new URL("..", import.meta.url).pathname;
const port = 19700 + Math.floor(Math.random() * 200);
const shot = root + `tracks/${track}/og/shot.png`;
const out = root + `tracks/${track}/og-image.jpg`;

const server = spawn(process.execPath, [root + "scripts/serve.mjs", root + `dist/${track}`, "--port", String(port)], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true });

const text = () => {
  if (!window.__term) return "";
  const b = window.__term.buffer.active, out = [];
  for (let i = 0; i < b.length; i++) out.push(b.getLine(i).translateToString(true));
  return out.join("\n");
};
const atPrompt = (fn) => /^❯\s*$/.test(new Function(`return (${fn})()`)().split("\n").filter((l) => l.trim()).at(-1) ?? "");
const waitPrompt = (page, timeout = 30000) => page.waitForFunction(atPrompt, text.toString(), { timeout, polling: 100 });

// The terminal's canvas and where its used rows end, in page coordinates.
const termRows = () => {
  const c = window.__term.renderer.getCanvas().getBoundingClientRect();
  const m = window.__term.renderer.getMetrics();
  return { x: c.left, y: c.top, width: c.width, bottom: c.top + (window.__term.buffer.active.cursorY + 1) * m.height + 6 };
};

async function clearTerminal(page) {
  await page.click("#terminal");
  await page.keyboard.type("clear\n");
  await page.waitForTimeout(300);
  await waitPrompt(page);
}

// The terminal, as a learner of the Nushell track sees it.
async function shootNushell() {
  const page = await browser.newPage({ viewport: { width: 420, height: 520 }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${port}/`);
  await waitPrompt(page, 60000);
  await clearTerminal(page);
  for (const line of PIPELINE) {
    await page.keyboard.type(line + "\n", { delay: 2 });
    await page.waitForTimeout(250);
  }
  await waitPrompt(page);
  await page.waitForTimeout(400);
  const t = await page.evaluate(termRows);
  await page.screenshot({ path: shot, clip: { x: t.x, y: t.y, width: t.width, height: t.bottom - t.y } });
  await page.close();
}

// The editor and terminal of an IDE track (Go, Rust), after a Run.
async function shootGo(program) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 560 }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${port}/`);
  // Rust: the first visit reloads once (the Service Worker isolates the page).
  await page.waitForFunction(() => window.__editor?.getModel(), null, { timeout: 90000 });
  await waitPrompt(page, 90000);
  await page.evaluate((code) => window.__editor.setValue(code), program);
  await clearTerminal(page);
  await page.click("#btn-run");
  // go run has printed its three lines and the prompt is back.
  await page.waitForFunction((fn) => (new Function(`return (${fn})()`)().match(/is healthy/g) ?? []).length >= 3, text.toString(), { timeout: 180000, polling: 200 });
  await waitPrompt(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(600);
  const work = await page.locator("#work").boundingBox();
  const t = await page.evaluate(termRows);
  await page.screenshot({ path: shot, clip: { x: work.x, y: work.y, width: work.width, height: t.bottom - work.y } });
  await page.close();
}

try {
  // 1. The screenshot.
  await (track === "go" ? shootGo(GO_PROGRAM) : track === "rust" ? shootGo(RUST_PROGRAM) : shootNushell());

  // 2. The card.
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await card.goto("file://" + root + `tracks/${track}/og/card.html`);
  await card.evaluate(() => document.fonts.ready);
  await card.waitForTimeout(200);
  await card.screenshot({ path: out, type: "jpeg", quality: 86 });
  await card.close();

  // 3. Review copies, full size and at feed size.
  mkdirSync(root + "build", { recursive: true });
  copyFileSync(out, root + `build/og-${track}-1200.jpg`);
  const small = await browser.newPage({ viewport: { width: 500, height: 263 } });
  writeFileSync(root + `build/og-${track}-500.html`, `<body style="margin:0"><img src="og-${track}-1200.jpg" style="width:500px;display:block"></body>`);
  await small.goto("file://" + root + `build/og-${track}-500.html`);
  await small.waitForTimeout(200);
  await small.screenshot({ path: root + `build/og-${track}-500.png` });
  await small.close();
  console.log(`tracks/${track}/og-image.jpg ${statSync(out).size} bytes; build/og-${track}-1200.jpg build/og-${track}-500.png`);
} finally {
  await browser.close();
  server.kill();
}
