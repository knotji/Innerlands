// Walks the real screens in Chrome and fails on anything a visitor would trip over.
// Usage: npm run build && npm run walk            (starts the built site on port 3411)
//        WALK_URL=https://innerlands.knotji.dev npm run walk
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 3411;
const DEBUG = 9411;
const url = process.env.WALK_URL ?? `http://127.0.0.1:${PORT}/`;
const chrome =
  process.env.CHROME ??
  ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((file) => fs.existsSync(file));
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
const started = [];
const failures = [];
const check = (ok, what) => (ok ? console.log("  ok  ", what) : (failures.push(what), console.log("  FAIL", what)));
const finish = (code) => {
  for (const child of started) child.kill();
  setTimeout(() => {
    // Chrome may still hold its folder for a moment on Windows; a leftover temp folder is not a failure.
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
    } catch {}
    process.exit(code);
  }, 500);
};
setTimeout(() => (console.log("  FAIL took longer than 110 seconds"), finish(1)), 110_000);

if (!process.env.WALK_URL) {
  // A server left over from an earlier run would be walked in place of this build, with nobody noticing.
  if (await fetch(url).then(() => true, () => false)) {
    console.log(`  FAIL something already answers on port ${PORT}: stop it first`);
    fs.rmSync(profile, { recursive: true, force: true });
    process.exit(1);
  }
  started.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: "ignore"}));
  for (let i = 0; i < 80 && !(await fetch(url).then((r) => r.ok, () => false)); i++) await wait(250);
}
// The runners of GitHub do not let Chrome build its sandbox.
started.push(spawn(chrome, [...(process.env.CI ? ["--no-sandbox"] : []), "--headless=new", `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" }));
let pages;
for (let i = 0; i < 80 && !pages?.length; i++) pages = await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json(), () => wait(250));
const socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
await new Promise((resolve) => (socket.onopen = resolve));

let sent = 0;
const waiting = {};
const errors = [];
const send = (method, params = {}) => new Promise((resolve) => ((waiting[++sent] = resolve), socket.send(JSON.stringify({ id: sent, method, params }))));
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) return waiting[message.id](message.result ?? message);
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description?.split("\n")[0]);
  if (message.method === "Log.entryAdded" && message.params.entry.level === "error") errors.push(message.params.entry.text);
};
const page = async (code) => {
  const result = await send("Runtime.evaluate", { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) errors.push(result.exceptionDetails.exception?.description?.split("\n")[0]);
  return result.result?.value;
};
const until = async (code, most = 9000) => {
  for (const from = Date.now(); Date.now() - from < most; await wait(100)) if (await page(`return !!(${code})`)) return true;
  return false;
};
const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true }).then(() => send("Emulation.setTouchEmulationEnabled", { enabled: true }));
const open = async () => (await send("Page.navigate", { url }), await until("document.querySelector('main h1')"), await wait(500));
const at = (address) => send("Page.navigate", { url: new URL(address, url).href }).then(() => until("document.querySelector('main h1')")).then(() => wait(500));
const tap = (words) => page(`[...document.querySelectorAll('button,a')].find((b)=>b.innerText.replace(/\\s+/g,' ').trim()===${JSON.stringify(words)}).click()`);
const key = async (name, code) => (await send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code: name, windowsVirtualKeyCode: code }), await send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code }));
const text = () => page("return document.querySelector('main').innerText");
const screen = () => page("return document.querySelector('main').className");
// WALK_SHOTS=folder keeps a picture of each screen for a person to look at.
const shot = async (name) => {
  if (!process.env.WALK_SHOTS) return;
  await wait(800); // let the glide between screens finish
  fs.mkdirSync(process.env.WALK_SHOTS, { recursive: true });
  fs.writeFileSync(path.join(process.env.WALK_SHOTS, `${name.replace(/\W+/g, "-")}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
};
// Everything a finger must hit is at least 44 px, nothing runs off the side, and there is exactly one heading for screen readers.
const sound = async (name) => {
  await shot(name);
  const found = await page(`const seen=(e)=>{const r=e.getBoundingClientRect();return r.width>1&&r.bottom>0&&r.top<innerHeight&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})};
    return {small:[...document.querySelectorAll('button,a[href],label')].filter((e)=>seen(e)&&!e.disabled).map((e)=>[e.innerText.trim().slice(0,16)||e.tagName,e.getBoundingClientRect()]).filter(([,r])=>r.width<44||r.height<44).map(([t,r])=>t+' '+Math.round(r.width)+'x'+Math.round(r.height)),
      sideways:document.documentElement.scrollWidth>innerWidth,h1:document.querySelectorAll('h1').length,ai:/\\bAI\\b|เอไอ/.test(document.body.innerText)}`);
  check(!found.small.length, `${name}: touch targets at least 44 px ${found.small.join(", ")}`);
  check(!found.sideways && found.h1 === 1 && !found.ai, `${name}: no sideways scroll, one heading, the word AI nowhere`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
// As inside LINE or Instagram, where sharing a file is not offered and the picture is shown instead.
await send("Page.addScriptToEvaluateOnNewDocument", { source: "navigator.canShare = () => false" });
await size(390, 844);
const kept = () => page("return localStorage.getItem('innerlands.world')");
const world = () => page("return document.querySelector('h1.world')?.innerText ?? null");
// One question: pick a choice, then tap through the line that answers it.
const walk = async (choice) => {
  for (let step = 0; step < 5; step++) {
    await until("document.querySelector('.choices > button')", 5000);
    await page(`document.querySelectorAll('.choices > button')[${choice}].click()`);
    await until("document.querySelector('button.line')", 3000);
    await page("document.querySelector('button.line').click()");
  }
  // The arrival line comes after the fifth answer.
  await until("document.querySelector('button.line')", 3000);
  await page("document.querySelector('button.line')?.click()");
  return until("document.querySelector('h1.world')", 6000);
};

console.log("headers");
const head = await fetch(url).then((r) => r.headers);
for (const name of ["content-security-policy", "strict-transport-security", "x-content-type-options", "x-frame-options", "referrer-policy"]) check(head.has(name), name);
check(await fetch(new URL("/api/health", url)).then((r) => r.json()).then((body) => body.ok === true, () => false), "/api/health answers");

console.log("the walk");
await open();
await sound("home");
const long = await page("return history.length");
await tap("เริ่มเดินไปด้วยกัน");
await until("document.querySelector('.choices > button')", 5000);
await sound("question");
check(await walk(0), "five answers lead to a world");
const mine = await kept();
const name = await world();
check(/^\d{5}$/.test(mine ?? ""), "the world is kept on this device once the fifth answer is chosen");
check((await page("return history.length")) === long + 6, "each step is one step of the back button");
await sound("world");
await page("document.querySelector('.more').scrollIntoView()");
await sound("world lower");
await page("scrollTo(0,0)");

console.log("resting");
await tap("นั่งพักที่นี่");
check(await until("document.querySelector('button.line.rest')", 3000), "resting opens");
await page("history.back()");
check((await until("document.querySelector('h1.world')", 3000)) && (await world()) === name, "the back button returns to the world, not to a question");

console.log("the saved picture");
await tap("เก็บภาพไว้");
check(await until("document.querySelector('dialog[open] img')?.naturalWidth > 0", 8000), "the picture opens as a dialog and loads");
await key("Escape", 27);
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await world()) === name, "Escape closes it and the world is still there");
await until("!history.state?.sheet", 2000);
await tap("เก็บภาพไว้");
await until("document.querySelector('dialog[open]')", 3000);
await page("history.back()");
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await world()) === name, "the back button closes it too");

console.log("a friend's link");
const other = mine === "11111" ? "22222" : "11111";
await at(`/?a=${other}&from=friend`);
check(/มีคนอยากให้คุณแวะมาพักที่นี่/.test(await text()) && (await kept()) === mine, "a friend's world is shown as a visit and does not replace your own");
await sound("visit");
await at(`/?a=${other}`);
check(/มีคนอยากให้คุณแวะมาพักที่นี่/.test(await text()) && (await kept()) === mine, "the same for a bare link to a world not walked here");
await open();
check(await page("return [...document.querySelectorAll('button')].some((b)=>b.innerText.trim()==='กลับไปโลกของคุณ')"), "the first screen still offers your own world");
await tap("กลับไปโลกของคุณ");
check((await until("document.querySelector('h1.world')", 3000)) && (await world()) === name && !/มีคนอยากให้คุณแวะมา/.test(await text()), "and it opens as yours");

console.log("share pictures");
// The page fetches its own picture when the world opens; on a real connection that takes a moment.
const drawn = "performance.getEntriesByType('resource').map((e)=>e.name).find((n)=>n.includes('/result-image/'))";
await until(drawn, 8000);
const id = await page(`return ${drawn}`).then((src) => src && new URL(src).pathname.split("/").pop());
const picture = async (address) => {
  const response = await fetch(new URL(address, url));
  return { status: response.status, type: response.headers.get("content-type"), size: (await response.arrayBuffer()).byteLength };
};
const [plain, junk, own] = await Promise.all([picture(`/result-image/${id}`), picture(`/result-image/${id}?a=zzzzzzzz`), picture(`/result-image/${id}?a=${mine}`)]);
check(own.status === 200 && own.type === "image/jpeg" && own.size > 20000, "the picture of this world is a jpeg");
check(junk.status === 200 && junk.size === plain.size, "a made-up code gets the plain picture, not a new drawing");

console.log("small phone");
await size(320, 568);
await open();
check(await page("const r=[...document.querySelectorAll('button')].find((b)=>b.innerText.trim()==='เริ่มเดินไปด้วยกัน').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0"), "320x568: the start button is on the first screen");
await sound("small phone");

check(!errors.length, `no errors in the browser ${[...new Set(errors)].join(" | ")}`);
console.log(failures.length ? `\n${failures.length} failed` : "\nall passed");
finish(failures.length ? 1 : 0);
