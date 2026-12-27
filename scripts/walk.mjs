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
// The address the site calls its own, in its tags and in the QR code, wherever it happens to be running.
const site = "https://innerlands.knotji.dev";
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
setTimeout(() => (console.log("  FAIL took longer than 170 seconds"), finish(1)), 170_000);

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
// The words arrive phrase by phrase and the buttons after them, so "arrived" means the buttons can be seen.
const arrived = () => until("(()=>{const s=getComputedStyle(document.querySelector('main .row'));return s.opacity==='1'&&s.visibility==='visible'})()", 8000);
const agent = (userAgent) => send("Emulation.setUserAgentOverride", { userAgent });
// Reads the QR code in a picture the way a phone would see it on another phone's screen: small, and compressed again.
const scan = (wide) =>
  page(`const img=document.querySelector('dialog[open] img');await img.decode();const c=document.createElement('canvas');c.width=${wide};c.height=Math.round(${wide}*img.naturalHeight/img.naturalWidth);
    const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);
    const again=await createImageBitmap(await new Promise((done)=>c.toBlob(done,'image/jpeg',0.6)));x.drawImage(again,0,0);
    const d=x.getImageData(0,0,c.width,c.height);return jsQR(d.data,d.width,d.height)?.data??''`);

await send("Page.addScriptToEvaluateOnNewDocument", { source: fs.readFileSync("node_modules/jsqr/dist/jsQR.js", "utf8") });

if (!process.env.WALK_URL) {
  console.log("older phones");
  // One look-behind in a file sent to the browser stops iPhones before iOS 16.4 from reading that whole file.
  const files = fs.readdirSync(".next/static", { recursive: true }).filter((file) => String(file).endsWith(".js"));
  const bad = files.filter((file) => /\(\?<[=!]/.test(fs.readFileSync(path.join(".next/static", String(file)), "utf8")));
  check(files.length > 3 && !bad.length, `no look-behind pattern in the ${files.length} files sent to the browser${bad.length ? `: ${bad.join(", ")}` : ""}`);
}
console.log("headers");
const head = await fetch(url).then((r) => r.headers);
for (const name of ["content-security-policy", "strict-transport-security", "x-content-type-options", "x-frame-options", "referrer-policy"]) check(head.has(name), name);
check(head.get("referrer-policy") === "no-referrer", "the address with answers stays out of count and asset request headers");
check(await fetch(new URL("/api/health", url)).then((r) => r.json()).then((body) => body.ok === true, () => false), "/api/health answers");

console.log("what a search engine reads");
const html = await fetch(url).then((r) => r.text());
const tag = (source, pattern) => source.match(pattern)?.[1] ?? "";
const title = tag(html, /<title>([^<]*)<\/title>/);
const described = tag(html, /<meta name="description" content="([^"]*)"/);
check(title.startsWith("โลกข้างใน | ") && title.length <= 60, `the title says what the site does, in ${title.length} letters`);
check(described.length >= 70 && described.length <= 160 && /ไม่ใช่แบบทดสอบ/.test(described) && /ธรรมชาติ/.test(described), `the description is ${described.length} letters, uses the words people search for, and does not call the walk a test`);
const data = JSON.parse(tag(html, /<script type="application\/ld\+json">(.*?)<\/script>/s) || "{}");
check(data["@type"] === "WebSite" && data.url === site && data.name === "โลกข้างใน", "structured data gives the site's name and address");
check(tag(html, /<link rel="canonical" href="([^"]*)"/).replace(/\/$/, "") === site, "the home page names itself as the one true address");
const aboutPage = await fetch(new URL("about", url)).then((r) => r.text());
check(/<h1[^>]*>โลกข้างในคืออะไร<\/h1>/.test(aboutPage) && tag(aboutPage, /<link rel="canonical" href="([^"]*)"/) === `${site}/about` && (aboutPage.match(/href="\/result\/[a-z-]+"/g) ?? []).length === 12, "the about page has its own heading and address, and links to all twelve worlds");
const map = await fetch(new URL("sitemap.xml", url)).then((r) => r.text());
check(map.includes(`<loc>${site}</loc>`) && map.includes(`<loc>${site}/about</loc>`) && (map.match(/\/result\//g) ?? []).length === 12, "the sitemap lists the home page, the about page and the twelve worlds");
const worldPage = await fetch(new URL("result/mist-forest", url)).then((r) => r.text());
const worldSays = tag(worldPage, /<meta name="description" content="([^"]*)"/);
check(tag(worldPage, /<link rel="canonical" href="([^"]*)"/) === `${site}/result/mist-forest` && worldSays.length >= 70 && worldSays !== described, `a world's page describes itself in ${worldSays.length} letters`);
check(/href="\/about"/.test(html), "the home page links to the about page");

console.log("the walk");
await open();
await sound("home");
const long = await page("return history.length");
await tap("เริ่มเดิน");
await until("document.querySelector('.choices > button')", 5000);
await sound("question");
check(await walk(0), "five answers lead to a world");
const turns = await page("return [...document.querySelectorAll('main .phrase[style]')].map((e)=>parseFloat(getComputedStyle(e).animationDelay))");
check(turns.length >= 5 && turns.every((at, index) => !index || at > turns[index - 1]) && turns.at(-1) <= 4.2, `the words arrive in turn: ${turns.length} phrases, each later than the one before, the last after ${turns.at(-1)} s`);
check(await page("const s=getComputedStyle(document.querySelector('.row.late'));return s.opacity<0.5&&s.visibility==='hidden'"), "the buttons wait for the words, and cannot be pressed before they are seen");
check(await arrived(), "then the buttons appear");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
check(await page("return [...document.querySelectorAll('main .phrase[style],.late')].every((e)=>getComputedStyle(e).animationName==='none')"), "with reduced motion everything is simply there");
await send("Emulation.setEmulatedMedia", { features: [] });
// Motion coming back starts the arrival once more.
await arrived();
const mine = await kept();
const name = await world();
check(/^\d{5}$/.test(mine ?? ""), "the world is kept on this device once the fifth answer is chosen");
check((await page("return history.length")) === long + 6, "each step is one step of the back button");
await sound("world");
await page("document.querySelector('.more').scrollIntoView()");
await sound("world lower");
check(await page("const d=document.querySelector('details.read');return !!d&&!d.open&&d.querySelectorAll('h2').length>=4"), "the long reading waits folded behind one line");
await page("document.querySelector('details.read summary').click()");
await sound("world read");
check(await page("const d=document.querySelector('details.read');return d.open&&d.querySelector('h2').getBoundingClientRect().height>0"), "one tap opens it");
await page("scrollTo(0,0)");

console.log("resting");
await tap("นั่งพักที่นี่");
check(await until("document.querySelector('button.line.rest')", 3000), "resting opens");
await page("history.back()");
check((await until("document.querySelector('h1.world')", 3000)) && (await world()) === name, "the back button returns to the world, not to a question");
check(await page("return !document.querySelector('.late')&&!document.querySelector('main .phrase[style]')&&getComputedStyle(document.querySelector('main .row')).visibility==='visible'"), "back from resting, the world is simply there: no second slow arrival");
check(await page("return document.querySelector('details.read').open"), "and the reading is still unfolded, as it was left");

console.log("the saved picture");
await tap("เก็บภาพไว้");
check(await until("document.querySelector('dialog[open] img')?.naturalWidth > 0", 8000), "the picture opens as a dialog and loads");
check(await page("const i=document.querySelector('dialog[open] img');await i.decode();const r=i.getBoundingClientRect();return Math.abs(r.width/r.height-i.naturalWidth/i.naturalHeight)<0.01"), "the picture is shown in its own shape, not stretched");
const leads = `${site}/result/${await page("return new URL(document.querySelector('dialog[open] img').src).pathname.split('/').pop()")}`;
for (const wide of [1080, 360, 270]) check((await scan(wide)) === leads, `the QR code in the picture leads to ${leads} when the picture is ${wide} px wide`);
await shot("saved picture");
await key("Escape", 27);
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await world()) === name, "Escape closes it and the world is still there");
await until("!history.state?.sheet", 2000);
await tap("เก็บภาพไว้");
await until("document.querySelector('dialog[open]')", 3000);
await page("history.back()");
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await world()) === name, "the back button closes it too");

// Native dialogs queue their close event. Reopen from the attribute change before that event arrives.
await tap("เก็บภาพไว้");
await until("document.querySelector('dialog[open] img')?.naturalWidth");
await page(`const sheet=document.querySelector('dialog[open]');
  const button=[...document.querySelectorAll('main button')].find(b=>b.textContent==='เก็บภาพไว้');
  new MutationObserver((_,watch)=>{
    if(sheet.open)return;
    watch.disconnect();
    button.click();
    window.reopened = sheet.open;
  }).observe(sheet,{attributes:true,attributeFilter:['open']});
  history.back();`);
const reopened = await until("window.reopened", 2000);
await wait(200);
check(reopened && await page("return history.state?.sheet && !!document.querySelector('dialog[open] img') && document.activeElement===document.querySelector('dialog button')"), "a late close event cannot close the reopened picture or steal focus");
await key("Escape", 27);
check(await until("!history.state?.sheet && !document.querySelector('dialog[open]')", 2000), "one Escape closes the reopened picture");

console.log("a browser without native dialogs");
const legacy = await send("Page.addScriptToEvaluateOnNewDocument", {
  source: "for (const key of ['open', 'showModal', 'close']) delete HTMLDialogElement.prototype[key]"
});
await at(`/?a=${mine}`);
check((await world()) === name && await page("return !document.querySelector('dialog[open]') && !HTMLDialogElement.prototype.showModal"), "the saved result opens with the picture closed");
for (const action of ["Escape", "Back", "button"]) {
  await tap("เก็บภาพไว้");
  check(await until("document.querySelector('dialog[open] img')?.naturalWidth > 0 && document.activeElement === document.querySelector('dialog button')"), `fallback picture before ${action}: loaded and focused`);
  if (action === "Escape") await key("Escape", 27);
  else if (action === "Back") await page("history.back()");
  else await tap("กลับไปโลกของคุณ");
  check((await until("!history.state?.sheet && !document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'เก็บภาพไว้'", 3000)) && (await world()) === name, `${action} closes the fallback picture and returns focus`);
}
await tap("เก็บภาพไว้");
const sheetFocus = "document.querySelector('dialog[open] img')?.naturalWidth > 0 && document.activeElement === document.querySelector('dialog button')";
await until(sheetFocus);
await page("window.beforeSheetReload = true");
await send("Page.reload");
for (const action of ["reload", "Forward"]) {
  if (action === "Forward") await page("history.forward()");
  check(await until(`!window.beforeSheetReload && ${sheetFocus}`), `${action} restores the fallback sheet with focus inside`);
  await key("Tab", 9);
  check(await page(`return ${sheetFocus}`), `Tab stays in the fallback sheet after ${action}`);
  await key("Escape", 27);
  check(await until("!history.state?.sheet && !document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'เก็บภาพไว้'", 3000), `Escape returns to the opener after ${action}`);
}
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: legacy.identifier });

console.log("the words arrive in turn");
await open();
await tap("กลับไปโลกของคุณ");
check(await until("document.querySelector('h1.world')", 3000), "the first screen leads back to your world");
check(await page("return !document.querySelector('.late')&&!document.querySelector('main .phrase[style]')"), "a world opened again does not make the reader wait");
check(await page("const t=[...document.querySelectorAll('.more .tiny')].at(-1);return parseFloat(getComputedStyle(t).fontSize)<=13&&!!t.querySelector('a[href=\"tel:1323\"]')"), "the hotline is in small print, and still a number to tap");
await page("[...document.querySelectorAll('.more .tiny')].at(-1).scrollIntoView({block:'center'})");
await sound("hotline line");

console.log("inside another app");
const seenIn = async (userAgent, name) => {
  await agent(userAgent);
  await open();
  const leave = await page("const e=document.querySelector('.leave');return e&&{text:e.innerText,href:e.querySelector('a')?.getAttribute('href')??''}");
  await sound(name);
  return leave;
};
const line = await seenIn("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0", "inside LINE");
check(/LINE/.test(line?.text ?? "") && /Safari/.test(line?.text ?? "") && /[?&]openExternalBrowser=1/.test(line?.href ?? ""), "inside LINE on an iPhone: says so and offers the way to Safari");
const insta = await seenIn("Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 Instagram 337.0.0.35.90 Android", "inside Instagram");
check(/Instagram/.test(insta?.text ?? "") && (insta?.href ?? "").startsWith("intent://"), "inside Instagram on Android: offers the way to the phone's own browser");
await tap("ก๊อปลิงก์");
check(await until("/ก๊อปแล้ว/.test(document.querySelector('.leave').innerText)||document.querySelector('.leave .address')", 2000), "the address can be copied, or is shown to copy by hand");
await agent("Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36");
await open();
check(await page("const e=document.querySelector('.leave');return !!e&&!e.querySelector('a')&&!!e.querySelector('button')"), "inside an unknown Android app: only the address to copy, no link that could end on an error page");
await agent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148");
// An iPhone says so through navigator.standalone when the site was opened from its home-screen icon.
const installed = await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator,'standalone',{value:true,configurable:true})" });
await open();
check(await page("return navigator.standalone===true&&!document.querySelector('.leave')"), "installed on an iPhone's home screen: no such notice, though the phone names it like an in-app browser");
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: installed.identifier });
await agent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0");
await size(320, 568);
await open();
check(await page("const r=[...document.querySelectorAll('button')].find((b)=>b.innerText.trim()==='เริ่มเดิน').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0"), "320x568 inside an app: the start button is still on the first screen");
await shot("inside an app, small phone");
await size(390, 844);
await agent("");
await open();
check(await page("return !document.querySelector('.leave')"), "a real browser gets no such notice");

console.log("the about page");
for (const [wide, tall] of [[390, 844], [320, 568]]) {
  await size(wide, tall);
  await at("/about");
  await sound(`about ${wide}`);
  await page("scrollTo(0,document.body.scrollHeight)");
  await sound(`about ${wide} lower`);
  check(await page(`const links=[...document.querySelectorAll('.about .tiny a')].map(a=>a.getBoundingClientRect());
    return links.length===2 && links[0].bottom<=links[1].top`), `about ${wide}: the phone and studio links have separate touch areas`);
}
await size(390, 844);
check(/โลกทั้ง 12 ใบ/.test(await page("return document.body.innerText")), "it lists the twelve worlds");
await at("/result/mist-forest");
check(/หนึ่งในสิบสองโลก/.test(await text()) && !/มีคนอยากให้คุณแวะมา/.test(await text()), "a world opened without answers is not called a friend's invitation");
check(await page("const d=document.querySelector('details.read');return !!d&&!d.open&&d.querySelector('summary').innerText.trim()==='ถ้าคุณเดินมาถึงโลกนี้'&&!/ในตัวคุณ/.test(document.body.innerText)"), "and is told nothing about themselves: the reading is offered as what this world would say if they walked here");
check(await page("return document.querySelector('details.read').textContent.length>200"), "the world's own words are on its page for a search engine to read");
check(await page("return (async()=>{for(let i=0;i<40;i++){if(await caches.match('/about'))return true;await new Promise(r=>setTimeout(r,250))}return false})()"), "the about page is saved for a time without internet");

console.log("a friend's link");
const other = mine === "11111" ? "22222" : "11111";
await at(`/?a=${mine}&a=${other}`);
check(await page("return !!document.querySelector('h1.name') && !document.querySelector('dialog,.read,.choices')") && (await kept()) === mine, "two answer codes on the home page open neither result");
await at(`/?a=${other}&from=friend`);
check(/มีคนอยากให้คุณแวะมาพักที่นี่/.test(await text()) && (await kept()) === mine, "a friend's world is shown as a visit and does not replace your own");
await sound("visit");
await at(`/?a=${other}`);
check(/มีคนอยากให้คุณแวะมาพักที่นี่/.test(await text()) && (await kept()) === mine, "the same for a bare link to a world not walked here");
// sw.test.ts checks how the worker builds these redirects offline and after a slow response.
for (const [query, title, withAnswers] of [
  ["world=mist-forest&a=30103", "ป่าสนในม่านหมอก", false],
  ["world=mist-forest&a=30", "ป่าสนในม่านหมอก", false],
  ["world=mist-forest", "ป่าสนในม่านหมอก", false],
  ["world=mountain-wind&a=30103", "ภูเขาสูงและสายลมเย็น", true]
]) {
  await at(`/?from=friend&${query}`);
  const visit = await page("return !!document.querySelector('main .from') && !document.querySelector('.choices, dialog') && !!document.querySelector('main a[href=\"/\"]')");
  check(visit && (await world()) === title && /มีคนอยากให้คุณแวะมาพักที่นี่/.test(await text()) === withAnswers && (await kept()) === mine, `offline visit keeps the named world and the visitor's own result: ${query}`);
}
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
  const bytes = Buffer.from(await response.arrayBuffer());
  return { status: response.status, type: response.headers.get("content-type"), size: bytes.length, bytes };
};
const [plain, junk, own] = await Promise.all([picture(`/result-image/${id}`), picture(`/result-image/${id}?a=zzzzzzzz`), picture(`/result-image/${id}?a=${mine}`)]);
check(own.status === 200 && own.type === "image/jpeg" && own.size > 20000, "the picture of this world is a jpeg");
check(junk.status === 200 && junk.size === plain.size, "a made-up code gets the plain picture, not a new drawing");
const repeated = await picture(`/result-image/${id}?a=${mine}&a=${other}`);
check(repeated.status === 200 && repeated.bytes.equals(plain.bytes), "duplicate answer codes get the plain picture");

console.log("another tab finishes a walk");
await open();
const hasReturn = "[...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'กลับไปโลกของคุณ')";
const otherTab = (code) => page(`const key='innerlands.world', next=${JSON.stringify(code)};
  if (next) localStorage.setItem(key, next); else localStorage.removeItem(key);
  dispatchEvent(new StorageEvent('storage', {key, newValue:next}));`);
await otherTab(null);
check(await until(`!${hasReturn}`, 3000), "the return button disappears when another tab clears storage");
await otherTab(mine);
check(await until(hasReturn, 3000), "a world saved in another tab brings the return button back");
// A click may arrive even before the storage event does.
await page("localStorage.setItem('innerlands.world','30103')");
await tap("กลับไปโลกของคุณ");
check((await until("document.querySelector('h1.world')", 3000)) && (await world()) === "ภูเขาสูงและสายลมเย็น" && await page("return location.search === '?a=30103' && !document.querySelector('main .from')"), "the button opens the latest saved world as the visitor's own");
await otherTab(mine);
check((await world()) === "ภูเขาสูงและสายลมเย็น", "another save does not navigate away from the open world");

for (const [code, next, mineAtEntry] of [[mine, "30103", true], [other, other, false]]) {
  await at(`/?a=${code}`);
  await tap("นั่งพักที่นี่");
  await until("document.querySelector('button.line.rest')");
  await otherTab(next);
  await page("history.back()");
  check(await until("document.querySelector('h1.world')") && await page(`return !!document.querySelector('dialog') === ${mineAtEntry} && !!document.querySelector('main .from') !== ${mineAtEntry}`),
    `a bookmark stays ${mineAtEntry ? "your own" : "a visit"} when another tab saves a world during a rest`);
}
await otherTab(mine);

if (!process.env.WALK_URL) {
  console.log("a walk without a canvas or a working sound device");
  const unavailable = await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `HTMLCanvasElement.prototype.getContext = () => null;
      window.DynamicsCompressorNode = class { constructor() { throw Error("Audio node unavailable") } };`
  });
  await open();
  await tap("เปิดเสียงธรรมชาติ");
  check(await until("document.querySelector('.sound .note')?.textContent"), "a failed audio node leaves an explanation");
  await tap("เริ่มเดิน");
  check(await walk(0), "the entire walk works with a plain background and no sound");
  await arrived();
  // Advance the rest's own clock beyond the sixth round on the first tick.
  await page(`const every = window.setInterval, now = performance.now.bind(performance);
    window.restTicks = 0;
    window.setInterval = (tick, ms, ...args) => ms !== 50 ? every(tick, ms, ...args) : every(() => {
      window.restTicks++;
      performance.now = () => now() + 65000;
      try { tick(); } finally { delete performance.now; }
    }, ms);`);
  await tap("นั่งพักที่นี่");
  check(await until("document.querySelector('.rest .say')?.textContent.includes('ไม่มีใครเร่ง')"), "the rest reaches its last line");
  await wait(250);
  check(await page("return window.restTicks === 1"), "the breathing timer stops on that line");
  await page("document.querySelector('.rest')?.click()");
  check(await until("document.querySelector('h1.world')"), "the visitor can still leave after the last breath");
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: unavailable.identifier });

  console.log("storage full, no sharing or clipboard");
  await size(320, 568);
  await at("/?a=3010");
  await page(`localStorage.setItem('innerlands.world','00000');
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage && key==='innerlands.world')throw new DOMException('Full','QuotaExceededError');
      return write.call(this,key,value);
    };
    Object.defineProperty(navigator,'share',{value:undefined});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied')}}});
    document.querySelectorAll('.choices > button')[3].click()`);
  for (let i=0;i<2;i++) {
    await until("document.querySelector('button.line')", 3000);
    await page("document.querySelector('button.line')?.click()");
  }
  check(await until("document.querySelector('h1.world') && document.querySelector('.foot > .note')?.textContent.includes('บันทึก')") && (await kept()) === "00000", "the latest walk warns when it could not replace the old save");
  await arrived();
  await tap("ส่งให้เพื่อน");
  check(await until("document.querySelector('.note .address')?.textContent.endsWith('/result/mountain-wind?a=30103')") && await page("return document.documentElement.scrollWidth===innerWidth"), "the link shown after a failed copy fits a 320 px screen");
  const visitAbout = async () => {
    await tap("ออกเดินอีกครั้ง");
    await until("document.querySelector('h1.name')");
    await tap("อ่านเพิ่ม");
    await until("document.querySelector('main.about')");
  };
  await visitAbout();
  await page("history.back()");
  check(await until(hasReturn) && await page("return !!document.querySelector('.foot > .note')"), "the temporary world and warning survive a visit to the about page");
  await tap("กลับไปโลกของคุณ");
  check(await until("location.search==='?a=30103' && document.querySelector('dialog')") && (await kept()) === "00000", "return opens the unsaved world, not an older one");
  await visitAbout();
  await otherTab(null);
  await page("history.back()");
  check(await until("document.querySelector('h1.name')") && await page(`return !${hasReturn} && !document.querySelector('.foot > .note')`), "clearing storage while away also retires the temporary world");
}

console.log("small phone");
await size(320, 568);
await open();
check(await page("const r=[...document.querySelectorAll('button')].find((b)=>b.innerText.trim()==='เริ่มเดิน').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0"), "320x568: the start button is on the first screen");
await sound("small phone");

check(!errors.length, `no errors in the browser ${[...new Set(errors)].join(" | ")}`);
console.log(failures.length ? `\n${failures.length} failed` : "\nall passed");
finish(failures.length ? 1 : 0);
