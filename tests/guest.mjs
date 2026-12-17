// Boot a track's image in Node, start nu on a pty the way the page does,
// and drive the course like a learner.
//   nushell: wait for the welcome text, run `lesson 1`, a wrong and a
//            right `… | check 1`, and `lesson`.
//   go:      mount ~/course as the page does, `lesson 1`, a failing
//            `check`, the solution written the way the editor saves,
//            `go run .`, a passing `check`, then lesson 2 the same way,
//            with timings.
//
//   node tests/guest.mjs [--track go]   (unkernel tracks only; Nushell ran on it until v0.4.0)
import { createKernel, MemoryFs } from "unkernel";
import { readFileSync } from "node:fs";

const argv = process.argv.slice(2);
const TRACK = argv.includes("--track") ? argv[argv.indexOf("--track") + 1] : "go";
const image = new URL(`../build/${TRACK}.erofs`, import.meta.url).pathname;
const t0 = performance.now();
const vm = await createKernel({ distro: image, memoryMiB: TRACK === "go" ? 768 : 256 });
const tKernel = performance.now();
const course = new MemoryFs();
if (TRACK === "go") await vm.mount("/home/user/course", course);
const pty = await vm.spawn("nu", [], { cols: 100, rows: 40, env: { TERM: "xterm-256color" } });

let screen = "";
const strip = (s) => s.replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, "").replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "");
const plain = () => strip(screen);
// nu's line editor asks the terminal where the cursor is (DSR, ESC [ 6 n)
// before it draws a prompt, and reads keys as the answer until one comes.
// A real terminal (ghostty-web on the page) answers; here we do.
let dsr = 0;
pty.output.pipeTo(new WritableStream({
  write: (b) => {
    const text = new TextDecoder().decode(b);
    screen += text;
    for (const _ of text.matchAll(/\x1b\[6n/g)) {
      dsr++;
      pty.write("\x1b[1;1R");
    }
  },
}));

async function waitFor(text, ms = 30000) {
  const start = performance.now();
  while (!plain().includes(text)) {
    if (performance.now() - start > ms) throw new Error(`timeout waiting for ${JSON.stringify(text)}\n--- screen ---\n${plain()}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  return Math.round(performance.now() - start);
}
const steps = [];
async function type(line, expect, ms = 30000) {
  const mark = screen.length;
  await pty.write(line + "\r");
  const start = performance.now();
  while (!strip(screen.slice(mark)).includes(expect)) {
    if (performance.now() - start > ms) throw new Error(`timeout after ${JSON.stringify(line)} waiting for ${JSON.stringify(expect)}\n--- screen ---\n${strip(screen.slice(mark))}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  steps.push({ line, ms: Math.round(performance.now() - start) });
}

let welcomeMs;
if (TRACK === "go") {
  const lessons = new URL("../tracks/go/lessons/", import.meta.url).pathname;
  // The editor saves through the guest (web/ide.js).
  const save = (path, text) => vm.exec("sh", ["-c", 'cat > "$1"', "sh", `/home/user/course/${path}`], { input: text });
  welcomeMs = await waitFor("Welcome to the Go course!", 60000);
  await type("lesson 1", "Your files");
  await type("check", "Not yet", 300000);
  await save("01-hello/main.go", readFileSync(lessons + "01-hello/solution/main.go", "utf8"));
  await type("go run .", "I am learning Go", 300000);
  await type("check", "Correct", 300000);
  await type("lesson 2", "Your files");
  await save("02-variables/convert.go", readFileSync(lessons + "02-variables/solution/convert.go", "utf8"));
  await type("go test", "no test files", 300000);
  await type("check", "Correct", 300000);
  await type("lesson", "2 of", 30000);
  if (!course.exists("/01-hello/main.go") || !course.readText("/01-hello/main.go").includes("I am learning Go")) {
    throw new Error("~/course is not the page's MemoryFs");
  }
} else {
  welcomeMs = await waitFor("Welcome to the Nushell course!");
  await type("lesson 1", "Lesson 1");
  await type("7 | check 1", "Not yet");
  await type("open data/services.csv | length | check 1", "Correct");
  // Elsewhere, a piped answer runs where it is typed (Nushell's own error
  // names the path); an answer in braces still runs from home.
  await type("cd /tmp", "/tmp");
  await type("open data/services.csv | length | check 1", "/tmp/data/services.csv");
  await type("check 1 { open data/services.csv | length }", "Correct");
  // A failing step keeps Nushell's own error, labels included.
  await type("cd ~", "~");
  await type("def by-language [lang: string] { $in | where lang == $lang | get name }", "❯");
  await type("open data/services.csv | by-language Go | check 11", "did you mean 'language'?");
  await type("lesson", "1 of 11 done");
  await type("$env.TERM", "xterm-256color");
}

console.log(JSON.stringify({
  track: TRACK,
  createKernelMs: Math.round(tKernel - t0),
  welcomeAfterSpawnMs: welcomeMs,
  steps,
  cursorQueriesAnswered: dsr,
}, null, 2));
console.log("ok");
process.exit(0);
