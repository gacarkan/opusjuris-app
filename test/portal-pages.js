"use strict";
// The accounts page, the member's page and the Download panel in jsdom, for downloads-drive.test.js and
// usage-more.test.js. Everything outside the page is stood in for: the sign-in service (window.supabase), the
// back end with its two installer routes (window.fetch), saving a file (URL.createObjectURL and a link's click),
// and the clock. No call leaves this machine: a call to any other address is recorded and fails.
// (The feed and archive stand-ins below are of the panel before it asked the accounts API; the panel no longer
// calls either, and a test may assert that seen.feed and seen.archive stay empty.)
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require(path.join(process.env.OPUS_APP_DIR || "C:/dev/agnus-dei", "node_modules", "jsdom"));

const ROOT = path.join(__dirname, "..");
const API = "https://api.example.test";
const PROJECT = "https://zmoxcoasqqozqkopbbrk.supabase.co";
const PARTS = PROJECT + "/storage/v1/object/sign/portal-installers/";
const AUTH = "https://auth.example.test";
const FEED = AUTH + "/functions/v1/update/portal-installers";
const ARCHIVE = "https://api.github.com/repos/gacarkan/opus-juris-releases/releases";
const CDN = "https://release-assets.githubusercontent.com/";
const RELEASES = "https://github.com/gacarkan/opus-juris-releases/releases/download/";
const file = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const tick = (ms) => new Promise((done) => setTimeout(done, ms || 0));

// An installer as the feed names it.
function installer(product, channel, version, more) {
  const name = { desktop: "Opus-Juris-Setup-", mini: "Opus-Juris-Mini-Setup-", word: "OpusJurisWord-Setup-" }[product] + version + ".exe";
  return Object.assign({ product, channel, name, version, size: 50 * 1048576, published: "2026-12-23T12:00:00Z", url: CDN + name }, more || {});
}
// A release as the installer function names it. Large test files only exercise catalog rendering.
function release(product, channel, version, more) {
  const name = { desktop: "Opus-Juris-Setup-", mini: "Opus-Juris-Mini-Setup-", word: "OpusJurisWord-Setup-" }[product] + version + ".exe";
  const size = more?.size ?? 2048;
  const bytes = size > 0 && size <= 65536 && Number.isInteger(size) ? exe(size) : Buffer.from(name);
  return Object.assign({ product, channel, name, version, size, published: "2026-12-23T12:00:00Z",
    revision: crypto.createHash("sha256").update(bytes).digest("hex") }, more || {});
}
// What the API lists for an account: "firm" (Desktop and Mini), "word" (Word), or with no account every release there is.
const DRIVE = (account) => [
  release("desktop", "alpha", "4.5.14"), release("desktop", "beta", "4.5.15", { published: "2026-12-21T12:00:00Z", size: 4096 }),
  release("mini", "alpha", "1.4.0"), release("mini", "beta", "1.4.1", { published: "2026-12-21T12:00:00Z" }),
  release("word", "alpha", "1.0.0.0"), release("word", "beta", "1.0.0.1", { published: "2026-12-21T12:00:00Z" }),
].filter((f) => !account || (f.product === "word") === (account === "word"));
// A file of that many bytes that begins as a Windows program does. Nothing in it can run.
const exe = (size) => Buffer.concat([Buffer.from("MZ"), Buffer.alloc(Math.max(0, size - 2), 0x20)]);
/** The two installer routes as the accounts API answers them for someone entitled to `files`; every other route
 *  goes to `rest` (path, body, headers, init), when given. */
function driveServer(files, rest) {
  return (p, body, headers, init) => {
    if (p === "/functions/v1/portal-installers") return { json: { ok: true, partial: false, files } };
    if (p === "/functions/v1/portal-installers/download") {
      const f = files.find((x) => x && x.revision === body.revision && x.product === body.product && x.channel === body.channel);
      if (!f) return { status: 409, json: { ok: false } };
      return { headers: {}, json: {ok: true, revision: f.revision, size: f.size, parts: [{size: f.size, url: PARTS + f.revision + "/0?token=example"}]} };
    }
    return rest ? rest(p, body, headers, init) : null;
  };
}

const CATALOG = () => [
  installer("desktop", "alpha", "4.5.14", { size: 148 * 1048576 }), installer("desktop", "beta", "4.5.15", { size: 147.25 * 1048576, published: "2026-12-31T12:00:00Z" }),
  installer("mini", "alpha", "1.4.0", { size: 96 * 1048576 }), installer("mini", "beta", "1.4.1", { published: "2026-12-31T12:00:00Z" }),
  installer("word", "alpha", "1.3.0", { size: 12 * 1048576 }), installer("word", "beta", "1.3.1", { published: "2026-12-31T12:00:00Z" }),
];

/** A window with the page's HTML and the stand-ins, before any of the page's scripts run.
 *  o.url      the page's address
 *  o.now      the clock, as an ISO moment: new Date() and Date.now() answer it
 *  o.session  { email } when the person is signed in (false: nobody)
 *  o.server   (path, body, headers, init) => { status, json | text | bytes, headers } | "offline" | a promise of one;
 *             path is "/api/..."; text is a body that is not JSON, bytes a file
 *  o.feed     (body, init) => the same, for the installer feed (left out: 200 with the whole CATALOG)
 *  o.archive  (page, init) => the same, for the public release archive (left out: the call fails the test)
 *  o.holdTimers  long waits (a second and more) are kept in seen.timers and run only when the test runs them */
function makeWindow(html, o) {
  const seen = { calls: [], feed: [], archive: [], other: [], errors: [], navigations: 0, timers: [], signedOut: 0, saved: [], revoked: [], cancelled: 0 };
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => { if (/navigation/i.test(String(e && e.message))) seen.navigations += 1; else seen.errors.push(String(e && (e.stack || e.message))); });
  vc.on("error", (m) => seen.errors.push(String(m)));
  const dom = new JSDOM(html, { url: o.url, runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  Object.defineProperty(w.crypto, "subtle", {value: crypto.webcrypto.subtle});
  seen.parts = [];
  if (o.now) {
    w.eval("(() => { const Real = Date, NOW = " + Date.parse(o.now) + "; class Fixed extends Real { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } } window.Date = Fixed; })()");
  }
  if (o.holdTimers) {
    const real = w.setTimeout.bind(w), realClear = w.clearTimeout.bind(w);
    w.setTimeout = (fn, ms, ...rest) => {
      if (!(ms >= 1000)) return real(fn, ms, ...rest);
      const held = { fn, ms, cleared: false };
      seen.timers.push(held);
      return held;
    };
    w.clearTimeout = (id) => { if (id && typeof id === "object") id.cleared = true; else realClear(id); };
  }
  Object.entries(o.storage || {}).forEach(([k, v]) => w.sessionStorage.setItem(k, v));
  w.BILLING_CONFIG = { supabaseUrl: AUTH, supabaseAnonKey: "anon", apiBase: API, stripePublishableKey: "" };
  let session = o.session === false ? null : { access_token: "tok-" + (o.session || { email: "alex@example.test" }).email, user: { email: (o.session || { email: "alex@example.test" }).email } };
  const sb = { auth: {
    getSession: async () => ({ data: { session } }),
    verifyOtp: async ({ email, token }) => {
      if (token !== "123456") return { data: null, error: { message: "bad" } };
      session = { access_token: "tok-" + email, user: { email } };
      return { data: { session }, error: null };
    },
    signOut: async () => { session = null; seen.signedOut += 1; return {}; },
  } };
  w.supabase = { createClient: () => sb };
  const answer = (r) => {
    if (r === "offline") throw new TypeError("Failed to fetch");
    if (!r) r = { status: 404, json: { ok: false, error: "Not found." } };
    const status = r.status || 200, heads = {};
    Object.entries(r.headers || {}).forEach(([k, v]) => { heads[k.toLowerCase()] = String(v); });
    return { ok: status >= 200 && status < 300, status,
      headers: { get: (name) => (String(name).toLowerCase() in heads ? heads[String(name).toLowerCase()] : null) },
      body: { cancel: async () => { seen.cancelled += 1; }, getReader: () => {
        let done = false;
        return {read: async () => {
          if (done) return {done};
          done = true;
          return {done: false, value: r.bytes || Buffer.from(r.text || JSON.stringify(r.json))};
        }, cancel: async () => {seen.cancelled += 1;}};
      } },
      blob: async () => { if (r.bytes !== undefined) return new Blob([r.bytes]); return new Blob([r.text !== undefined ? r.text : JSON.stringify(r.json)]); },
      // a body that is not JSON fails here with the parser's own words, as a browser's does
      json: async () => { if (r.bytes !== undefined) return JSON.parse(Buffer.from(r.bytes).toString("latin1")); if (r.text !== undefined) return JSON.parse(r.text); return r.json; } };
  };
  // saving a file: the page makes an address of its own for what it fetched and clicks a link to it
  w.URL.createObjectURL = (blob) => { seen.objects = (seen.objects || []).concat(blob); return "blob:https://app.example.test/" + seen.objects.length; };
  w.URL.revokeObjectURL = (u) => { seen.revoked.push(String(u)); };
  w.HTMLAnchorElement.prototype.click = function () {
    seen.saved.push({ href: this.getAttribute("href"), name: this.getAttribute("download"), onPage: this.isConnected, blob: (seen.objects || [])[Number(String(this.getAttribute("href")).split("/").pop()) - 1] });
  };
  // a call that is still waiting when its signal is aborted fails as a browser's does
  const untilAborted = (signal) => new Promise((_, fail) => {
    if (!signal) return;
    const stop = () => fail(Object.assign(new Error("The operation was aborted."), { name: "AbortError" }));
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop);
  });
  w.fetch = async (url, init) => {
    url = String(url); init = init || {};
    const body = init.body ? JSON.parse(init.body) : undefined;
    let made;
    if (url === FEED) {
      seen.feed.push({ url, init, body, auth: (init.headers || {}).Authorization || "" });
      made = o.feed ? o.feed(body, init) : { json: { ok: true, files: CATALOG() } };
    } else if (url.indexOf(ARCHIVE + "?") === 0) {
      const page = Number(new URL(url).searchParams.get("page"));
      seen.archive.push({ url, init, page, auth: (init.headers || {}).Authorization });
      if (!o.archive) { seen.other.push(url); throw new Error("the public archive was asked: " + url); }
      made = o.archive(page, init);
    } else if (url.startsWith(PARTS)) {
      seen.parts.push({url, init});
      const found = DRIVE().find(f => url.startsWith(PARTS + f.revision + "/"));
      made = o.part ? o.part(url, init) : found && {bytes: exe(found.size),
        headers: {"Content-Type": "application/octet-stream", "Content-Length": String(found.size)}};
    } else if (url.startsWith(API + "/api/") || url.startsWith(PROJECT + "/functions/v1/portal-installers")) {
      const p = new URL(url).pathname, headers = init.headers || {};
      seen.calls.push([p, body || {}, headers.Authorization || "", init]);
      made = o.server ? o.server(p, body || {}, headers, init) : null;
    } else if (/word-terms\.html$/.test(url)) {
      return { ok: true, status: 200, text: async () => file("agreement", "word-terms.html"), json: async () => { throw new Error("not JSON"); } };
    } else {
      seen.other.push(url);
      throw new Error("a call left the page: " + url);
    }
    return answer(await Promise.race([Promise.resolve(made), untilAborted(init.signal)]));
  };
  if (!w.HTMLDialogElement.prototype.showModal) {
    w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    w.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new w.Event("close")); };
  }
  w.Element.prototype.scrollIntoView = function () {};
  const h = {
    window: w, document: w.document, seen, sb,
    $: (id) => w.document.getElementById(id),
    all: (sel, root) => [...(root || w.document).querySelectorAll(sel)],
    settle: async (n) => { for (let i = 0; i < (n || 15); i++) await tick(0); },
    click(el) { el = typeof el === "string" ? h.$(el) : el; if (!el) throw new Error("nothing to click"); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); },
    type(id, value) { const el = h.$(id); el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); },
    submit(id) { h.$(id).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); },
    text: (el) => String((typeof el === "string" ? h.$(el) : el).textContent || "").replace(/\s+/g, " ").trim(),
    shown(el) { el = typeof el === "string" ? h.$(el) : el; for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (e.classList.contains("hidden") || e.hasAttribute("hidden")) return false; return !!el; },
    calls: (re) => seen.calls.filter((c) => (re ? re.test(c[0]) : true)),
    close: () => w.close(),
  };
  return h;
}

// What the Download panel shows, card by card: { "Opus Juris Desktop": { Alpha: {...} | "words", Beta: ... } }.
function panel(h, root) {
  root = root || h.document;
  const cards = {};
  h.all(".dl-card", root).forEach((card) => {
    const lines = {};
    h.all(".dl-line", card).forEach((line) => {
      const a = line.querySelector("a"), button = line.querySelector("button");
      lines[h.text(line.querySelector(".dl-id strong"))] = a
        ? { badge: h.text(line.querySelector(".dl-badge")), version: h.text(line.querySelector(".dl-info b")), info: h.text(line.querySelector(".dl-info span")), href: a.getAttribute("href") }
        : button
        ? { badge: h.text(line.querySelector(".dl-badge")), version: h.text(line.querySelector(".dl-info b")), info: h.text(line.querySelector(".dl-info span")), file: button.getAttribute("title") }
        : h.text(line.querySelector(".dl-missing"));
    });
    cards[h.text(card.querySelector("h2"))] = lines;
  });
  return cards;
}
const links = (h, root) => h.all(".dl-line a", root).map((a) => a.getAttribute("href"));
// The Download buttons of the panel, in the order shown; each one's title is the file it saves.
const buttons = (h, root) => h.all(".dl-line button", root);

/** The Download panel alone: an empty page with downloads.js, and OJDownloads.show called as the pages call it. */
async function openPanel(o) {
  o = o || {};
  const h = makeWindow('<!doctype html><html><body><main id="root"></main></body></html>', Object.assign({ url: "https://app.example.test/" }, o));
  h.window.eval(file("downloads.js"));
  h.root = h.$("root");
  // h.loading is the panel's own promise: a test that holds the feed back must not wait for it
  h.show = async (account, ref) => { h.loading = h.window.OJDownloads.show(h.root, h.sb, account, ref); await h.settle(); };
  h.status = () => h.text(h.root.querySelector(".dl-status") || h.root);
  h.cards = () => panel(h, h.root);
  h.links = () => links(h, h.root);
  h.buttons = () => buttons(h, h.root);
  if (o.account !== null) await h.show(o.account || "firm", "ref" in o ? o.ref : "TEST");
  return h;
}

/** The accounts page (index.html with downloads.js and app.js).
 *  o.ref   what the tab keeps of the sign-in: "TEST" (an administrator), "@seat/TEST" (a download-only seat), "" (signed out)
 *  o.hash  "#download", "#billing", ... */
async function openAccounts(o) {
  o = o || {};
  const ref = "ref" in o ? o.ref : "TEST";
  const h = makeWindow(file("index.html"), Object.assign({ url: "https://app.example.test/" + (o.hash || ""), now: "2027-01-01T15:00:00Z",
    storage: ref ? { "oj-account-ref": ref } : {}, session: ref ? o.session : (o.session || false) }, o));
  h.window.eval(file("downloads.js"));
  h.window.eval(file("app.js"));
  await h.settle();
  h.tab = (name) => h.document.querySelector('#nav-firm [data-tab="' + name + '"]');
  h.tabsShown = () => h.all("#nav-firm .nav-item").filter((b) => !b.classList.contains("hidden")).map((b) => b.dataset.tab);
  h.cards = () => panel(h, h.$("tab-download"));
  h.links = () => links(h, h.$("tab-download"));
  h.buttons = () => buttons(h, h.$("tab-download"));
  return h;
}

/** The member's page (member/index.html with forms.js, downloads.js, word.js and member.js), signed in. */
async function openMember(o) {
  const h = makeWindow(file("member", "index.html"), Object.assign({ url: "https://app.example.test/member/" + (o.hash || "") }, o));
  for (const script of [file("member", "forms.js"), file("downloads.js"), file("member", "word.js"), file("member", "member.js")]) {
    h.window.eval(script);
    // the one place word.js leaves the page from: the address is kept, and nothing is loaded
    if (h.window.OJWord && !h.window.OJWord.__held) { h.window.OJWord.__held = true; h.window.OJWord.go = (u) => { h.seen.gone = (h.seen.gone || []).concat(String(u)); }; }
  }
  await h.settle(25);
  h.cards = () => panel(h, h.$("member-download"));
  h.links = () => links(h, h.$("member-download"));
  h.buttons = () => buttons(h, h.$("member-download"));
  return h;
}

module.exports = { openPanel, openAccounts, openMember, installer, CATALOG, release, DRIVE, driveServer, exe, panel, links, buttons, tick, file, API, PROJECT, PARTS, AUTH, FEED, ARCHIVE, CDN, RELEASES, ROOT };
