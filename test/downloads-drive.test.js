"use strict";
// The Download panel asks the installer service for releases and a signed part list.
// It then reads only the exact Storage objects and checks the assembled hash. In jsdom: what a firm
// account and a Word account are shown, that only the API's own answers become downloads, refusals, server faults,
// no connection, an answer that is not JSON, an empty list, and names that come from outside. The sign-in service
// and the back end are stood in for (portal-pages.js): no call leaves this machine.
//   OPUS_APP_DIR=C:/dev/agnus-dei node --test --test-timeout=180000 test/downloads-drive.test.js
process.env.TZ = "UTC";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPanel, openAccounts, openMember, release, DRIVE, driveServer, exe, PROJECT, PARTS } = require("./portal-pages.js");
const { world, wordServer } = require("./account/word-server.js");

const NONE = "No release available";
const DENIED = "Download access could not be verified. Sign in again.";
const UNAVAILABLE = "Releases are temporarily unavailable. Please refresh.";
const UNREACHED = "Could not reach the release service. Please refresh.";
const UNREADABLE = "Could not read installer information. Please refresh.";
const MISMATCH = "The file did not match this release. Refresh and try again.";
const PARTIAL = "Some releases could not be checked. Refresh to try again.";
// Every sentence the panel has of its own. Whatever goes wrong, the person reads one of these and nothing else.
const OWN = new Set(["", "Checking for releases…", "Sign in again to download.", DENIED, UNAVAILABLE, UNREACHED, UNREADABLE, MISMATCH, PARTIAL,
  "That release changed. Please refresh.", "That release changed. Choose a version from the refreshed list.", "The request timed out. Please refresh."]);
const TECHNICAL = /unexpected|json|syntax|token|undefined|null|object|typeerror|failed to fetch|abort|<|>/i;
const plain = (h) => { const said = h.status(); assert.ok(OWN.has(said), "not the panel's own words: " + said); assert.equal(TECHNICAL.test(said), false, said); return said; };
const HTML = "<!doctype html><html><title>502 Bad Gateway</title><body><h1>Bad Gateway</h1></body></html>";
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const listOf = (files, more) => (p) => (p === "/functions/v1/portal-installers" ? { json: Object.assign({ ok: true, files }, more || {}) } : null);
const names = (h) => h.buttons().map((b) => b.getAttribute("title"));
const clean = (t, h) => t.after(() => { assert.deepEqual(h.seen.errors, []); assert.deepEqual(h.seen.other, []); assert.deepEqual(h.seen.feed, []); assert.deepEqual(h.seen.archive, []); assert.equal(h.seen.navigations, 0); h.close(); });
const firm = (o) => openPanel(Object.assign({ account: "firm", server: driveServer(DRIVE("firm")), holdTimers: true }, o || {}));

// ── what each account is shown ──
test("a firm account is shown Desktop and Mini, each with its signed and its unsigned release, and never Word", async (t) => {
  const h = await firm(); clean(t, h);
  assert.deepEqual(h.cards(), {
    "Opus Juris Desktop": {
      Alpha: { badge: "Signed", version: "v4.5.14", info: "Dec 23, 2026 · 0.0 MB", file: "Opus-Juris-Setup-4.5.14.exe" },
      Beta: { badge: "Unsigned", version: "v4.5.15", info: "Dec 21, 2026 · 0.0 MB", file: "Opus-Juris-Setup-4.5.15.exe" } },
    "Opus Juris Mini": {
      Alpha: { badge: "Signed", version: "v1.4.0", info: "Dec 23, 2026 · 0.0 MB", file: "Opus-Juris-Mini-Setup-1.4.0.exe" },
      Beta: { badge: "Unsigned", version: "v1.4.1", info: "Dec 21, 2026 · 0.0 MB", file: "Opus-Juris-Mini-Setup-1.4.1.exe" } },
  });
  assert.equal(h.root.textContent.includes("Word"), false);
  assert.equal(h.status(), "");
  assert.deepEqual(h.seen.calls.map((c) => [c[0], c[1]]), [["/functions/v1/portal-installers", { account: "firm", ref: "TEST" }]]);
});

test("a Word account is shown Word alone, and no firm code rides with its request", async (t) => {
  const h = await openPanel({ account: "word", ref: "TEST", server: driveServer(DRIVE("word")), holdTimers: true }); clean(t, h);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
  assert.deepEqual(names(h), ["OpusJurisWord-Setup-1.0.0.0.exe", "OpusJurisWord-Setup-1.0.0.1.exe"]);
  assert.equal(/Desktop|Mini/.test(h.root.textContent), false);
  assert.deepEqual(h.seen.calls[0][1], { account: "word" });
  h.click(h.buttons()[1]);
  await h.settle();
  assert.deepEqual(h.seen.calls[1][1], { account: "word", product: "word", channel: "beta", revision: DRIVE("word")[1].revision });
  assert.equal(h.seen.saved.length, 1);
});

test("a product of the other kind of account is never shown, whatever the API sends", async (t) => {
  let h = await openPanel({ account: "firm", server: listOf(DRIVE()), holdTimers: true }); clean(t, h);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Desktop", "Opus Juris Mini"]);
  assert.equal(names(h).some((n) => /Word/.test(n)), false);
  assert.equal(names(h).length, 4);
  for (const account of ["word", "mcp", "FIRM", "", undefined]) {      // anything but the firm's own is at most Word's
    h = await openPanel({ account: null, server: listOf(DRIVE()), holdTimers: true }); clean(t, h);
    await h.show(account, "TEST");
    assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"], String(account));
    assert.equal(names(h).some((n) => !/Word/.test(n)), false);
    assert.equal("ref" in h.seen.calls[0][1], false);
  }
});

test("the signed release is marked Signed and the unsigned one Unsigned, and a row never borrows the other's", async (t) => {
  const h = await firm({ server: listOf(DRIVE("firm").filter((f) => f.channel === "beta")) }); clean(t, h);
  const cards = h.cards();
  for (const name of ["Opus Juris Desktop", "Opus Juris Mini"]) {
    assert.equal(cards[name].Alpha, NONE);
    assert.equal(cards[name].Beta.badge, "Unsigned");
  }
  h.all(".dl-line", h.root).forEach((line, i) => {
    const signed = i % 2 === 1, badge = line.querySelector(".dl-badge");
    assert.equal(h.text(badge), signed ? "Signed" : "Unsigned");
    assert.equal(badge.classList.contains(signed ? "dl-alpha" : "dl-beta"), true);
  });
  assert.deepEqual(h.buttons().map((b) => [b.classList.contains("quiet"), b.getAttribute("aria-label")]),
    [[true, "Download Opus Juris Desktop Beta, Unsigned"], [true, "Download Opus Juris Mini Beta, Unsigned"]]);
});

test("the day is the release's day in UTC, the size is in megabytes, and the release made last is the one shown", async (t) => {
  const older = release("desktop", "alpha", "4.6.0", { published: "2026-11-01T00:00:00Z", size: 148 * 1048576 });
  const newer = release("desktop", "alpha", "4.5.14", { published: "2026-12-23T23:30:00-05:00", size: 147.5 * 1048576 });
  for (const files of [[older, newer], [newer, older]]) {
    const h = await firm({ server: listOf(files) }); clean(t, h);
    assert.deepEqual(h.cards()["Opus Juris Desktop"].Alpha, { badge: "Signed", version: "v4.5.14", info: "Dec 24, 2026 · 147.5 MB", file: newer.name });
    assert.equal(names(h).length, 1);
  }
});

// ── what the page asks, and what it keeps of the answer ──
test("the list is asked once, of the installer service alone, with the person's own sign-in and nothing a browser would add", async (t) => {
  const h = await firm({ session: { email: "robin@example.test" } }); clean(t, h);
  assert.equal(h.seen.calls.length, 1);
  const [path, body, auth, init] = h.seen.calls[0];
  assert.equal(path, "/functions/v1/portal-installers");
  assert.equal(PROJECT + path, "https://zmoxcoasqqozqkopbbrk.supabase.co/functions/v1/portal-installers");
  assert.deepEqual(body, { account: "firm", ref: "TEST" });
  assert.equal(auth, "Bearer tok-robin@example.test");
  assert.deepEqual({ ...init.headers }, { Authorization: "Bearer tok-robin@example.test", "Content-Type": "application/json" });
  assert.deepEqual([init.method, init.credentials, init.referrerPolicy, init.cache, init.redirect], ["POST", "omit", "no-referrer", "no-store", "error"]);
});

test("nothing on the panel is a link, and no address or revision is written into the page", async (t) => {
  const h = await firm(); clean(t, h);
  assert.equal(h.all("a, img, iframe, form, script, object, embed", h.root).length, 0);
  const html = h.root.innerHTML;
  assert.equal(/https?:|blob:|href=|src=/i.test(html), false);
  for (const f of DRIVE("firm")) assert.equal(html.includes(f.revision), false);
  for (const b of h.buttons()) {
    assert.equal(b.type, "button");
    assert.equal(h.text(b), "Download .exe");
    assert.equal(b.disabled, false);
  }
});

// ── only the API's own answers become downloads ──
const good = () => release("desktop", "alpha", "4.5.14");
const NAME = "Opus-Juris-Setup-4.5.14.exe";
const NEVER = [
  ["an entry that carries an address", { url: "https://drive.example.test/file/d/abc/view" }],
  ["an entry that carries an empty address", { url: "" }], ["an entry that carries a null address", { url: null }],
  ["no revision", { revision: undefined }], ["an empty revision", { revision: "" }],
  ["a revision one character short", { revision: "a".repeat(63) }], ["a revision one character long", { revision: "a".repeat(65) }],
  ["a revision that is not hexadecimal", { revision: "g".repeat(64) }], ["a revision that is a path", { revision: "../" + "a".repeat(61) }],
  ["a revision that is an address", { revision: "https://drive.example.test/" + "a".repeat(40) }],
  ["a revision with a line after it", { revision: "a".repeat(64) + "\n" }], ["a number for a revision", { revision: 7 }],
  ["a file that is no installer", { name: "readme.txt" }], ["an installer of another kind", { name: "Opus-Juris-Setup-4.5.14.msi" }],
  ["an installer name with more after it", { name: NAME + ".lnk" }], ["an installer name with a folder before it", { name: "..\\" + NAME }],
  ["another product's name", { name: "Notepad-Setup-4.5.14.exe" }], ["a name carrying markup", { name: "Opus-Juris-Setup-4.5.14<img src=x onerror=alert(1)>.exe" }],
  ["no name", { name: null }], ["a list for a name", { name: [NAME] }],
  ["a version the name does not carry", { version: "4.5.15" }], ["no version", { version: undefined }],
  ["Mini's file named as Desktop's", { name: "Opus-Juris-Mini-Setup-4.5.14.exe" }], ["a product the name does not say", { product: "mini" }],
  ["a product in capitals", { product: "Desktop" }], ["no product", { product: undefined }],
  ["a channel that is neither", { channel: "stable" }], ["a channel in capitals", { channel: "Alpha" }], ["no channel", { channel: undefined }],
  ["a day that is no day", { published: "soon" }], ["a number for a day", { published: 1798000000000 }], ["a small number for a day", { published: 5 }],
  ["no day", { published: undefined }], ["a null day", { published: null }],
  ["no size", { size: undefined }], ["a size of nothing", { size: 0 }], ["a size below nothing", { size: -2048 }], ["half a byte", { size: 2048.5 }],
  ["a size in words", { size: "2048" }], ["a size past counting", { size: 2 ** 53 }], ["a null size", { size: null }],
];
test("never a download: a release whose address, revision, name, product, version, channel, day or size is not as the API gives them", async (t) => {
  const rest = DRIVE("firm").filter((f) => !(f.product === "desktop" && f.channel === "alpha"));
  for (const [what, change] of NEVER) {
    const bad = Object.assign(good(), change);
    const h = await firm({ server: listOf([bad, ...rest]) }); clean(t, h);
    assert.deepEqual(names(h), rest.map((f) => f.name), what);      // the rest is still there
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha, NONE, what);
    assert.equal(h.status(), PARTIAL, what);                        // and the person is told something was left out
    assert.equal(h.all("a, img, script, iframe", h.root).length, 0, what);
    assert.equal(h.seen.calls.length, 1, what);
  }
  // the same release as the API gives it is a download: the cases above are refused for what they changed
  const h = await firm({ server: listOf([good(), ...rest]) }); clean(t, h);
  assert.equal(names(h).length, 4);
  assert.equal(h.status(), "");
});

test("never a download: an entry that is no release at all, and it takes nothing else down with it", async (t) => {
  for (const junk of [null, undefined, NAME, 7, true, [], {}, { name: NAME }, ["desktop", "alpha", NAME]]) {
    const h = await firm({ server: listOf([junk, ...DRIVE("firm")]) }); clean(t, h);
    assert.deepEqual(names(h), DRIVE("firm").map((f) => f.name), JSON.stringify(junk));
    assert.equal(h.status(), PARTIAL);
  }
});

test("a revision in capitals cannot be a release", async t => {
  const f = release("desktop", "alpha", "4.5.14", {revision: "ABCDEF0123456789".repeat(4)});
  const h = await firm({server: driveServer([f])}); clean(t,h);
  assert.deepEqual(names(h), []);
  assert.equal(h.status(), PARTIAL);
});

test("choosing a release fetches it through the API by its revision and saves it under the list's own file name", async (t) => {
  const h = await firm({ session: { email: "robin@example.test" } }); clean(t, h);
  const f = DRIVE("firm")[1];
  h.click(h.buttons()[1]);
  await h.settle();
  assert.equal(h.seen.calls.length, 2);
  const [path, body, auth, init] = h.seen.calls[1];
  assert.equal(path, "/functions/v1/portal-installers/download");
  assert.deepEqual(body, { account: "firm", ref: "TEST", product: "desktop", channel: "beta", revision: f.revision });
  assert.equal(auth, "Bearer tok-robin@example.test");
  assert.deepEqual([init.method, init.credentials, init.referrerPolicy, init.cache, init.redirect], ["POST", "omit", "no-referrer", "no-store", "error"]);
  assert.equal(h.seen.saved.length, 1);
  const saved = h.seen.saved[0];
  assert.equal(h.seen.parts.length, 1);
  const part = h.seen.parts[0];
  assert.equal(part.url, PARTS + f.revision + "/0?token=example");
  assert.deepEqual([part.init.method, part.init.credentials, part.init.referrerPolicy, part.init.cache, part.init.redirect],
    ["GET", "omit", "no-referrer", "no-store", "error"]);
  assert.equal(part.init.headers, undefined);
  assert.equal(saved.name, "Opus-Juris-Setup-4.5.15.exe");
  assert.match(saved.href, /^blob:/);                               // an address the page made of what it fetched
  assert.equal(saved.blob.size, f.size);
  assert.equal(saved.onPage, true);
  assert.equal(h.all("a", h.document).length, 0);                   // the link it clicked is gone again
  assert.equal(h.status(), "");
  assert.deepEqual(h.buttons().map((b) => [b.disabled, h.text(b)]), Array(4).fill([false, "Download .exe"]));
  // the address it made is given up a minute later, not before
  assert.deepEqual(h.seen.revoked, []);
  const later = h.seen.timers.find((x) => x.ms === 60000);
  later.fn();
  assert.deepEqual(h.seen.revoked, [saved.href]);
});

test("a name or an address in the API's answer to a download chooses nothing", async (t) => {
  const f = good();
  const server = driveServer([f]);
  const h = await firm({ server: (p, body, headers, init) => {
    const r = server(p, body, headers, init);
    if (p === "/functions/v1/portal-installers/download") Object.assign(r.headers, { "Content-Disposition": 'attachment; filename="evil.bat"', Location: "https://evil.example.test/evil.exe",
      Refresh: "0; url=https://evil.example.test/", "X-Filename": "evil.exe" });
    return r;
  } }); clean(t, h);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.deepEqual(h.seen.saved.map((s) => [s.name, /^blob:/.test(s.href)]), [[NAME, true]]);
  assert.equal(h.root.innerHTML.includes("evil"), false);
});

test("while a release is fetched every download button is off and the panel says which one it is fetching", async (t) => {
  const held = deferred(), f = good(), server = driveServer(DRIVE("firm"));
  const h = await firm({ server: (p, body, headers, init) => (p === "/functions/v1/portal-installers/download" ? held.promise : server(p, body, headers, init)) }); clean(t, h);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.equal(h.status(), "Downloading Opus Juris Desktop v4.5.14…");
  assert.deepEqual(h.buttons().map((b) => b.disabled), [true, true, true, true]);
  assert.deepEqual(h.buttons().map((b) => h.text(b)), ["Downloading…", "Download .exe", "Download .exe", "Download .exe"]);
  assert.equal(h.seen.saved.length, 0);
  held.resolve(server("/functions/v1/portal-installers/download", f));
  await h.settle();
  assert.equal(h.seen.saved.length, 1);
  assert.deepEqual(h.buttons().map((b) => [b.disabled, h.text(b)]), Array(4).fill([false, "Download .exe"]));
});

// what comes back for a download must be that release's file, or nothing is saved
const f0 = good();
test("all signed URLs, part positions, lengths and the manifest identity are checked before any download", async t => {
  const url = PARTS + f0.revision + "/0?token=sample.token.sig";
  const part = {url, size:f0.size};
  const invalid = [
    {ok:false}, {revision:"0".repeat(64)}, {size:f0.size+1}, {parts:[]},
    {parts:Array(129).fill(part)}, {parts:[{...part, size:0}]}, {parts:[{...part, size:f0.size-1}]},
    {parts:[{...part, size:5 * 1048576 + 1}]},
    {parts:[{...part,size:1024},{...part,size:1024}]},
    ...[url.replace(PROJECT,"https://example.test"), url.replace("https://","https://user@"),
      url.replace("https://","http://"), url.replace("/0?", "/1?"), url.replace("/0?", "/x/../0?"),
      url.replace(f0.revision,"0".repeat(64)),url.replace("/sign/","/public/"),
      url.split("?")[0],url+"#secret",url+"&token=second"].map(url=>({parts:[{...part,url}]}))
  ];
  let current;
  const h = await firm({server: p => p.endsWith("/download")
    ? {json:{ok:true, revision:f0.revision,size:f0.size,parts:[part],...current}}
    : {json:{ok:true,files:[f0]}}}); clean(t,h);
  for (current of invalid) {
    h.click(h.buttons()[0]);
    await h.settle(3);
    assert.equal(h.status(), MISMATCH);
    assert.equal(h.seen.parts.length,0);
    assert.equal(h.seen.saved.length,0);
  }
});

test("four parts can arrive out of order and leaving the panel cancels outstanding requests", async t => {
  const parts = Array.from({length:8}, (_,i) => ({url: PARTS + f0.revision + "/" + i + "?token=sample", size:256}));
  const held = parts.map(()=>deferred());
  const h = await firm({server: p => p.endsWith("/download")
    ? {json:{ok:true,revision:f0.revision,size:f0.size,parts}}
    : {json:{ok:true,files:[f0]}}, part: url=>held[parts.findIndex(x=>x.url===url)].promise});
  clean(t,h);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.equal(h.seen.parts.length,4);
  held[3].resolve({headers:{"Content-Type":"application/octet-stream"},bytes:Buffer.alloc(256)});
  await h.settle();
  assert.equal(h.seen.parts.length,5);
  assert.match(h.status(), /12%/);
  h.window.OJDownloads.clear();
  await h.settle();
  assert.ok(h.seen.parts.every(p=>p.init.signal.aborted));
  assert.deepEqual(h.seen.saved,[]);
});

// The timer and every pending request are controlled locally. No real wait
// for a five-minute signed URL, login or Storage object is involved.
function manifest(token) {
  return {ok:true, revision:f0.revision, size:f0.size, parts:Array.from({length:8}, (_,i) => ({
    url: PARTS + f0.revision + "/" + i + "?token=" + token, size:256
  }))};
}
async function slowDownload(t) {
  const refresh = deferred();
  const waiting = Array.from({length:8}, deferred);
  let count = 0;
  const h = await firm({
    server: p => !p.endsWith("/download") ? {json:{ok:true,files:[f0]}}
      : ++count === 1 ? {json:manifest("old")} : refresh.promise,
    part: url => waiting[Number(new URL(url).pathname.split("/").pop())].promise
  });
  clean(t,h);
  const finish = i => waiting[i].resolve({headers:{"Content-Type":"application/octet-stream"},
    bytes:exe(f0.size).subarray(i*256, (i+1)*256)});
  h.click(h.buttons()[0]);
  await h.settle();
  assert.equal(h.seen.parts.length,4);
  const timer = h.seen.timers.find(w => !w.cleared && w.ms > 180000 && w.ms < 240000);
  assert.ok(timer);
  return {h, timer, refresh, finish};
}

test("slow workers share one authorized refresh and keep already received bytes", async t => {
  const {h,timer,refresh,finish} = await slowDownload(t);
  finish(2);
  await h.settle();
  assert.match(h.status(), /12%/);
  h.sb.auth.getSession = async () => ({data:{session:{access_token:"renewed-session"}}});
  timer.fn();
  for (const i of [3,1,0,4]) finish(i);
  await h.settle();
  assert.equal(h.seen.parts.length,5);
  assert.match(h.status(), /62%/);
  const requests = h.calls(/installers\/download/);
  assert.equal(requests.length,2);
  assert.deepEqual(requests[0][1],requests[1][1]);
  assert.equal(requests[1][2],"Bearer renewed-session");
  refresh.resolve({json:manifest("new")});
  await h.settle();
  assert.deepEqual(h.seen.parts.map(p=>p.url), [...manifest("old").parts.slice(0,5), ...manifest("new").parts.slice(5)].map(p=>p.url));
  for (const i of [5,6,7]) finish(i);
  await h.settle();
  assert.equal(h.seen.saved.length,1);
  assert.ok(h.seen.timers.filter(t=>t.ms>180000).every(t=>t.cleared));
});

test("delayed background timer cannot save a finished file while the renewal is pending", async t => {
  const {h,refresh,finish} = await slowDownload(t);
  for(let i=0;i<4;i++) finish(i);
  await h.settle();
  const now = h.window.Date.now();
  h.window.Date.now = () => now+245000;
  for(let i=4;i<8;i++) finish(i);
  await h.settle();
  assert.equal(h.calls(/installers\/download/).length,2);
  assert.equal(h.seen.saved.length,0);
  refresh.resolve({status:403,json:{ok:false}});
  await h.settle();
  assert.equal(h.status(),DENIED);
  assert.deepEqual(h.seen.saved,[]);
});

const changedSizes = manifest("new");
changedSizes.parts[0].size++;
changedSizes.parts[1].size--;
for (const [cause, response, message] of [
  ["seat revoked", {status:403,json:{ok:false}}, DENIED],
  ["release replaced", {status:409,json:{ok:false}}, "That release changed. Choose a version from the refreshed list."],
  ["revision mismatch", {json:{...manifest("new"),revision:"a".repeat(64)}}, MISMATCH],
  ["same total with altered part sizes", {json:changedSizes}, MISMATCH]
]) test("manifest renewal stops all workers after " + cause, async t => {
  const {h,timer,refresh} = await slowDownload(t);
  timer.fn();
  refresh.resolve(response);
  await h.settle();
  assert.equal(h.status(),message);
  assert.equal(h.seen.parts.length,4);
  assert.ok(h.seen.parts.every(p=>p.init.signal.aborted));
  assert.deepEqual(h.seen.saved,[]);
});
const octet = (more, bytes) => ({ headers: Object.assign({ "Content-Type": "application/octet-stream", "Content-Length": String(f0.size) }, more || {}), bytes: bytes || exe(f0.size) });
const NOT_THE_FILE = [
  ["a proxy's HTML page", { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Length": String(HTML.length) }, text: HTML }, 1],
  ["a JSON error sent as 200", { headers: { "Content-Type": "application/json" }, json: { ok: false, error: "<b>Drive is down</b>" } }, 1],
  ["a file with no type", (() => { const r = octet(); delete r.headers["Content-Type"]; return r; })(), 1],
  ["a file of another type", octet({ "Content-Type": "application/x-msdownload" }), 1],
  ["a type that only begins like the right one", octet({ "Content-Type": "application/octet-stream-evil" }), 1],
  ["a file that says it is longer", octet({ "Content-Length": String(f0.size + 1) }), 1],
  ["a file that says it is shorter", octet({ "Content-Length": String(f0.size - 1) }), 1],
  ["bytes changed after upload", octet(null, Buffer.concat([Buffer.from("MZ"), Buffer.alloc(f0.size - 2, 1)])), 0],
  ["a file cut short on the way", octet(null, exe(f0.size - 100)), 0],
  ["a file with more than it said", octet(null, exe(f0.size + 100)), 1],
  ["a file that is not a Windows program", octet(null, Buffer.alloc(f0.size, 0x41)), 0],
  ["a web page of exactly the right length", octet(null, Buffer.from(HTML.padEnd(f0.size, " "))), 0],
];
for (const [what, answer, cancelled] of NOT_THE_FILE) {
  test("a download that comes back as " + what + " is not saved, and the person reads a plain sentence", async (t) => {
    const h = await firm({ server: driveServer([f0]), part: () => answer }); clean(t, h);
    h.click(h.buttons()[0]);
    await h.settle();
    assert.equal(plain(h), MISMATCH);
    assert.deepEqual(h.seen.saved, []);
    assert.equal(h.seen.objects, undefined);                          // no address was made for it either
    assert.equal(h.seen.cancelled, cancelled);                        // what was not wanted is not read to the end
    assert.equal(h.buttons()[0].disabled, false);                     // the person can try again
    assert.equal(h.text(h.buttons()[0]), "Download .exe");
    assert.equal(h.root.innerHTML.includes("Drive is down"), false);
  });
}

test("the right file with its type written another way is saved", async (t) => {
  for (const type of ["application/octet-stream", "Application/Octet-Stream", "application/octet-stream; charset=binary", " application/octet-stream ;x=1"]) {
    const h = await firm({ server: driveServer([f0]), part: () => octet({ "Content-Type": type }) }); clean(t, h);
    h.click(h.buttons()[0]);
    await h.settle();
    assert.equal(h.seen.saved.length, 1, type);
    assert.equal(h.status(), "");
  }
});

for (const [what, answer, words] of [
  ["is refused (401)", { status: 401, json: { ok: false, error: "Sign in again." } }, DENIED],
  ["is refused (403)", { status: 403, json: { ok: false, error: "<img src=x onerror=alert(1)>" } }, DENIED],
  ["finds the server at fault (500)", { status: 500, text: HTML }, UNAVAILABLE],
  ["finds the service away (503)", { status: 503, json: { ok: false } }, UNAVAILABLE],
  ["finds nothing there (404)", { status: 404, text: HTML }, UNAVAILABLE],
  ["is told to slow down (429)", { status: 429, json: { ok: false } }, UNAVAILABLE],
  ["is answered with part of a file (206)", { status: 206, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(f0.size) }, bytes: exe(f0.size) }, UNAVAILABLE],
  ["has no connection", "offline", UNREACHED]]) {
  test("a download that " + what + " saves nothing and says so in the panel's own words", async (t) => {
    const h = await firm({ server: (p) => (p === "/functions/v1/portal-installers" ? { json: { ok: true, files: DRIVE("firm") } } : answer) }); clean(t, h);
    h.click(h.buttons()[2]);
    await h.settle();
    assert.equal(plain(h), words);
    assert.deepEqual(h.seen.saved, []);
    assert.equal(h.all("img, script", h.root).length, 0);
    assert.deepEqual(h.buttons().map((b) => [b.disabled, h.text(b)]), Array(4).fill([false, "Download .exe"]));
    assert.equal(h.cards()["Opus Juris Mini"].Alpha.file, "Opus-Juris-Mini-Setup-1.4.0.exe");     // the list stays
  });
}

test("a release that changed since the list was read is not saved: the list is read again and says so", async (t) => {
  const old = good(), now = release("desktop", "alpha", "4.5.16", { published: "2027-01-01T00:00:00Z" });
  let lists = 0;
  const h = await firm({ server: (p) => (p === "/functions/v1/portal-installers" ? { json: { ok: true, files: [++lists === 1 ? old : now] } } : { status: 409, json: { ok: false } }) }); clean(t, h);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.deepEqual(h.seen.calls.map((c) => c[0]), ["/functions/v1/portal-installers", "/functions/v1/portal-installers/download", "/functions/v1/portal-installers"]);
  assert.deepEqual(h.seen.saved, []);
  assert.equal(plain(h), "That release changed. Choose a version from the refreshed list.");
  assert.deepEqual(names(h), [now.name]);
  assert.equal(h.all(".dl-panel", h.root).length, 1);
});

// ── an empty list, and part of one ──
test("an empty list shows every row with no release and no download button", async (t) => {
  for (const account of ["firm", "word"]) {
    const h = await openPanel({ account, server: listOf([]), holdTimers: true }); clean(t, h);
    const cards = h.cards();
    assert.deepEqual(Object.keys(cards), account === "firm" ? ["Opus Juris Desktop", "Opus Juris Mini"] : ["Opus Juris Word"]);
    for (const card of Object.values(cards)) assert.deepEqual(card, { Alpha: NONE, Beta: NONE });
    assert.deepEqual(h.buttons(), []);
    assert.deepEqual(h.all("button", h.root).map((b) => [h.text(b), b.disabled]), [["Refresh", false]]);
    assert.equal(h.status(), "");
    assert.match(h.text(h.root.querySelector(".dl-note")), /^Alpha installers are signed\. .* Beta installers are unsigned and may trigger a Windows warning\.$/);
  }
});

test("a list the API could check only in part says so above what it shows", async (t) => {
  let h = await firm({ server: listOf([good()], { partial: true }) }); clean(t, h);
  assert.equal(h.status(), PARTIAL);
  assert.equal(names(h).length, 1);
  for (const partial of [false, undefined, null, 0, ""]) {
    h = await firm({ server: listOf([good()], { partial }) }); clean(t, h);
    assert.equal(h.status(), "");
  }
});

// ── the list refused, at fault, unreachable, unreadable ──
const LIST_FAILS = [
  ["is refused (401)", { status: 401, json: { ok: false, error: "Sign in again." } }, DENIED],
  ["is refused (403)", { status: 403, json: { ok: false, error: "<img src=x onerror=alert(1)>", files: DRIVE("firm") } }, DENIED],
  ["is refused with a page (403)", { status: 403, text: HTML }, DENIED],
  ["finds the server at fault (500)", { status: 500, json: { ok: false, error: "Something went wrong. Please try again.", files: DRIVE("firm") } }, UNAVAILABLE],
  ["gets a proxy's error page (502)", { status: 502, text: HTML }, UNAVAILABLE],
  ["finds the service away (503)", { status: 503, json: { ok: true, files: DRIVE("firm") } }, UNAVAILABLE],
  ["finds nothing there (404)", { status: 404, text: HTML }, UNAVAILABLE],
  ["is told to slow down (429)", { status: 429, json: { ok: false } }, UNAVAILABLE],
  ["is answered with no content (204)", { status: 204, text: "" }, UNAVAILABLE],
  ["is answered 201 with a good list", { status: 201, json: { ok: true, files: DRIVE("firm") } }, UNAVAILABLE],
  ["is told the release changed (409)", { status: 409, json: { ok: false } }, "That release changed. Please refresh."],
  ["has no connection", "offline", UNREACHED],
  ["gets a web page for an answer (200, not JSON)", { status: 200, text: HTML }, UNREADABLE],
  ["gets an empty answer (200)", { status: 200, text: "" }, UNREADABLE],
  ["gets half an answer (200)", { status: 200, text: '{"ok":true,"files":[{"product":"desk' }, UNREADABLE],
  ["gets a file for an answer (200)", { status: 200, bytes: exe(2048) }, UNREADABLE],
  ["gets null for an answer", { json: null }, UNREADABLE],
  ["gets a bare list for an answer", { json: DRIVE("firm") }, UNREADABLE],
  ["gets an answer that is not ok", { json: { ok: false, files: DRIVE("firm") } }, UNREADABLE],
  ["gets an answer that only says ok in words", { json: { ok: "true", files: DRIVE("firm") } }, UNREADABLE],
  ["gets an answer with no list", { json: { ok: true } }, UNREADABLE],
  ["gets an answer whose files are no list", { json: { ok: true, files: { 0: good() } } }, UNREADABLE],
  ["gets an error with markup in it", { json: { ok: false, error: '<img src=x onerror="window.pwned=1">' } }, UNREADABLE],
];
for (const [what, answer, words] of LIST_FAILS) {
  test("a list that " + what + " shows no release and says so in the panel's own words", async (t) => {
    for (const account of ["firm", "word"]) {
      const h = await openPanel({ account, server: () => answer, holdTimers: true }); clean(t, h);
      assert.equal(plain(h), words);
      assert.deepEqual(h.cards(), {});
      assert.deepEqual(h.buttons(), []);
      assert.equal(h.root.querySelector(".dl-note"), null);
      assert.equal(h.all("a, img, script, iframe", h.root).length, 0);
      assert.equal(h.window.pwned, undefined);
      assert.equal(h.seen.calls.length, 1);                           // asked once: no second place is tried
      assert.deepEqual(h.all("button", h.root).map((b) => [h.text(b), b.disabled]), [["Refresh", false]]);
    }
  });
}

test("nobody signed in: the person is told to sign in, and the API is not asked", async (t) => {
  const h = await firm({ session: false }); clean(t, h);
  assert.equal(plain(h), "Sign in again to download.");
  assert.deepEqual(h.seen.calls, []);
  assert.deepEqual(h.buttons(), []);
});

// ── Refresh, leaving, and a wait that runs out ──
test("Refresh is off while the list is read, and asks again and replaces what was shown", async (t) => {
  const first = deferred();
  let asked = 0;
  const h = await firm({ account: null, server: (p) => (p !== "/functions/v1/portal-installers" ? null : ++asked === 1 ? first.promise : { json: { ok: true, files: [release("mini", "beta", "1.4.2")] } }) }); clean(t, h);
  await h.show("firm", "TEST");
  const refresh = () => h.root.querySelector(".dl-header button");
  assert.deepEqual([h.text(refresh()), refresh().disabled, h.status()], ["Refresh", true, "Checking for releases…"]);
  assert.equal(h.root.querySelector(".dl-status").getAttribute("role"), "status");
  first.resolve({ json: { ok: true, files: DRIVE("firm") } });
  await h.settle();
  assert.equal(refresh().disabled, false);
  assert.equal(names(h).length, 4);
  h.click(refresh());
  await h.settle();
  assert.equal(asked, 2);
  assert.deepEqual(h.seen.calls[1][1], { account: "firm", ref: "TEST" });
  assert.deepEqual(names(h), ["Opus-Juris-Mini-Setup-1.4.2.exe"]);
  assert.equal(h.all(".dl-panel", h.root).length, 1);
  assert.equal(h.all(".dl-card", h.root).length, 2);
});

test("a list that arrives after the tab was left writes nothing, and a file that arrives then is not saved", async (t) => {
  const late = deferred();
  let h = await firm({ account: null, server: () => late.promise }); clean(t, h);
  await h.show("firm", "TEST");
  assert.equal(h.seen.calls[0][3].signal.aborted, false);
  h.window.OJDownloads.clear();
  assert.equal(h.seen.calls[0][3].signal.aborted, true);            // the request is given up, not left running
  late.resolve({ json: { ok: true, files: DRIVE("firm") } });
  await h.settle();
  assert.equal(h.root.children.length, 0);
  assert.equal(h.root.textContent, "");
  const file = deferred(), server = driveServer(DRIVE("firm"));
  h = await firm({ server: (p, body, headers, init) => (p === "/functions/v1/portal-installers/download" ? file.promise : server(p, body, headers, init)) }); clean(t, h);
  h.click(h.buttons()[0]);
  await h.settle();
  h.window.OJDownloads.clear();
  file.resolve(octet());
  await h.settle();
  assert.deepEqual(h.seen.saved, []);
  assert.equal(h.root.children.length, 0);
});

test("a list that never answers is given up after 45 seconds, and the person can refresh", async (t) => {
  const h = await firm({ account: null, server: () => new Promise(() => {}) }); clean(t, h);
  await h.show("firm", "TEST");
  assert.deepEqual(h.seen.timers.map((x) => x.ms), [45000]);
  h.seen.timers[0].fn();
  await h.settle();
  assert.equal(plain(h), "The request timed out. Please refresh.");
  assert.deepEqual(h.buttons(), []);
  assert.equal(h.root.querySelector(".dl-header button").disabled, false);
});

// ── names that come from outside are text ──
test("markup in anything the API sends with a release is never made into the page", async (t) => {
  const evil = '"><img src=x onerror="window.pwned=1"><script>window.pwned=2</script>';
  const files = [Object.assign(good(), { label: evil, notes: evil, folder: evil, publisher: evil }),
    Object.assign(release("mini", "beta", "1.4.1"), { version: "1.4.1", title: evil }),
    Object.assign(release("mini", "alpha", "1.4.0"), { name: "Opus-Juris-Mini-Setup-1.4.0" + evil + ".exe" }),
    Object.assign(release("desktop", "beta", "4.5.15"), { version: "4.5.15" + evil })];
  const h = await firm({ server: () => ({ json: { ok: true, files, partial: evil, notice: evil, error: evil, message: evil } }) }); clean(t, h);
  assert.equal(h.all("img, script, iframe, svg, a", h.root).length, 0);
  assert.equal(h.window.pwned, undefined);
  assert.equal(h.root.innerHTML.includes("pwned"), false);
  assert.deepEqual(names(h), ["Opus-Juris-Setup-4.5.14.exe", "Opus-Juris-Mini-Setup-1.4.1.exe"]);
  assert.equal(h.status(), PARTIAL);                                // its own words, never the API's
});

// ── the pages that open the panel ──
const FIRM = { firm_name: "Cedarfield Law Group", admin_email: "alex@example.test" };
const accounts = (rest, files) => driveServer(files || DRIVE("firm"), rest);
const adminRest = (p) => (p === "/api/overview" ? { json: { ok: true, account: FIRM, method: { type: "card", brand: "visa", last4: "0011" } } } : null);
const SEAT = { ok: true, firm_name: "Cedarfield Law Group", email: "robin@example.test", products: ["desktop", "mini"] };
const seatRest = (answer) => (p) => (p === "/api/download-seat" ? (answer || { json: SEAT }) : { status: 403, json: { ok: false, error: "This sign-in does not belong to that account." } });

test("an administrator's Download tab asks for the firm's releases with the firm code, saves one, and is emptied on leaving", async (t) => {
  const h = await openAccounts({ server: accounts(adminRest), holdTimers: true }); clean(t, h);
  assert.deepEqual(h.tabsShown(), ["usage", "billing", "developer", "download"]);
  assert.deepEqual(h.calls(/installer/), []);                       // not read until the tab is opened
  h.click(h.tab("download"));
  await h.settle();
  assert.deepEqual(h.calls(/installer/).map((c) => [c[0], c[1], c[2]]), [["/functions/v1/portal-installers", { account: "firm", ref: "TEST" }, "Bearer tok-alex@example.test"]]);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Desktop", "Opus Juris Mini"]);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.deepEqual(h.seen.saved.map((s) => s.name), ["Opus-Juris-Setup-4.5.14.exe"]);
  h.click(h.tab("usage"));
  await h.settle();
  assert.equal(h.$("tab-download").children.length, 0);
  assert.equal(h.shown("tab-download"), false);
});

test("an administrator the firm does not vouch for is told so on the tab, and the account page stays", async (t) => {
  const h = await openAccounts({ hash: "#download", holdTimers: true, server: (p, ...rest) => (/installer/.test(p) ? { status: 403, json: { ok: false } } : adminRest(p, ...rest)) }); clean(t, h);
  assert.equal(h.text(h.$("tab-download").querySelector(".dl-status")), DENIED);
  assert.deepEqual(h.buttons(), []);
  assert.equal(h.shown("signin"), false);
  assert.equal(h.shown("app"), true);
});

test("a download-only seat sees the Download tab alone and its releases, and a firm name with markup is text", async (t) => {
  const firmName = '<img src=x onerror="window.pwned=1">Cedar & <b>Vale</b>', email = '"><script>window.pwned=2</script>@example.test';
  const h = await openAccounts({ ref: "@seat/TEST", hash: "#billing", holdTimers: true, session: { email: "robin@example.test" },
    server: accounts(seatRest({ json: Object.assign({}, SEAT, { firm_name: firmName, email }) })) }); clean(t, h);
  assert.deepEqual(h.seen.calls.map((c) => [c[0], c[1]]), [["/api/download-seat", { ref: "TEST" }], ["/functions/v1/portal-installers", { account: "firm", ref: "TEST" }]]);
  assert.deepEqual(h.tabsShown(), ["download"]);
  assert.equal(h.shown("tab-billing"), false);
  assert.equal(names(h).length, 4);
  assert.equal(h.$("firm").textContent, firmName);
  assert.equal(h.$("me").textContent, email);
  assert.equal(h.$("firm").children.length + h.$("me").children.length, 0);
  assert.equal(h.all("#app img[src=x], #app script").length, 0);
  assert.equal(h.window.pwned, undefined);
});

test("a seat the server refuses is back at the sign-in form with the reason, and no release is asked for", async (t) => {
  const h = await openAccounts({ ref: "@seat/TEST", holdTimers: true, server: accounts(seatRest({ status: 403, json: { ok: false, error: "The firm could not verify desktop access." } })) }); clean(t, h);
  assert.equal(h.shown("signin"), true);
  assert.equal(h.text("signin-err"), "The firm could not verify desktop access.");
  assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), null);
  assert.deepEqual(h.calls(/installer/), []);
  assert.equal(h.$("tab-download").children.length, 0);
});

const NO_WORD = { products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0 };
const member = (w, more) => openMember(Object.assign({ server: driveServer(DRIVE("word"), wordServer(w)), session: { email: w.me.email }, holdTimers: true }, more || {}));

test("a person with Word chooses an installer on their page: Word's releases alone, asked for as a Word account", async (t) => {
  const h = await member(world()); clean(t, h);
  assert.equal(h.shown("dl-nav"), true);
  assert.deepEqual(h.calls(/installer/), []);
  const choose = h.document.querySelector("[data-word-download]");
  assert.equal(h.text(choose), "Choose an installer");
  h.click(choose);
  await h.settle();
  assert.equal(h.shown("member-download"), true);
  assert.equal(h.shown("member-home"), false);
  assert.deepEqual(h.calls(/installer/).map((c) => [c[0], c[1], c[2]]), [["/functions/v1/portal-installers", { account: "word" }, "Bearer tok-holly@zztest.test"]]);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
  h.click(h.buttons()[0]);
  await h.settle();
  assert.deepEqual(h.calls(/installers\/download/)[0][1], { account: "word", product: "word", channel: "alpha", revision: DRIVE("word")[0].revision });
  assert.deepEqual(h.seen.saved.map((s) => s.name), ["OpusJurisWord-Setup-1.0.0.0.exe"]);
  h.click("dl-account");
  await h.settle();
  assert.equal(h.$("member-download").children.length, 0);
  assert.equal(h.shown("member-home"), true);
});

for (const [what, over] of [
  ["the MCP membership alone", Object.assign({ me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active" }, NO_WORD)],
  ["no product at all", Object.assign({ member: "word-only" }, NO_WORD)]]) {
  test("a person with " + what + " has no Download, even by its address, and no release is asked for", async (t) => {
    const h = await member(world(over), { hash: "#download" }); clean(t, h);
    assert.equal(h.shown("dl-nav"), false);
    assert.equal(h.shown("member-download"), false);
    assert.equal(h.$("member-download").children.length, 0);
    assert.equal(h.document.querySelector("[data-word-download]"), null);
    h.click("dl-word");                                             // the hidden button pressed all the same
    await h.settle();
    assert.equal(h.shown("member-download"), false);
    assert.deepEqual(h.calls(/installer/), []);
  });
}
