"use strict";
// The built pane in jsdom, with Office, Word and the server stood in for.
// jsdom is the desktop app's own copy (this project adds no dependency):
// the app is looked for beside this project, or where OPUS_APP_DIR says.
const fs = require("fs");
const path = require("path");
const nodeCrypto = require("crypto");

const ROOT = path.join(__dirname, "..", "..");
const WORD = path.join(ROOT, "word");
const APP = path.resolve(process.env.OPUS_APP_DIR || path.join(ROOT, "..", "agnus-dei"));
const { JSDOM } = require(path.join(APP, "node_modules", "jsdom"));

const API = "https://api.opusjuris.com";
const SITE = "https://app.opusjuris.com";

function read(rel) { return fs.readFileSync(path.join(WORD, rel), "utf8"); }
function tick(ms) { return new Promise((r) => setTimeout(r, ms || 0)); }
async function until(fn, ms) {
  const end = Date.now() + (ms || 2000);
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out waiting for: " + String(fn));
    await tick(5);
  }
}

// A server that answers as the back end does (word_addin_routes.py), kept in memory.
function fakeServer(over) {
  const s = Object.assign({
    calls: [],                       // { path, body, auth }
    access: "oj_mcpu_a1", refresh: "oj_mcpr_r1", minted: 1,
    machines: [],                    // { machine, name, platform }
    wallet: { balance_tokens: 6.248, balance_usd: 312.4, low: false, out: false, role: "holder" },
    favorites: { opinion_jurisdictions: [], statute_jurisdictions: [] }, bookmarks: [],
    analyses: {},
    routes: {},                      // path -> (body, call) => { status, json }
    expireAccess: false,             // the next call with the current access token answers 401
    email: "pat@example.test",
  }, over || {});
  const json = (status, body) => ({ status, json: body });
  s.answer = function (pathname, body, auth, raw) {
    const call = { path: pathname, body, auth };
    s.calls.push(call);
    if (s.routes[pathname]) return s.routes[pathname](body, call);
    if (pathname === "/oauth/register") return json(201, { client_id: "ojc_test", redirect_uris: body.redirect_uris });
    if (pathname === "/oauth/token") {
      if (body.grant_type === "authorization_code") {
        const ok = body.code === "oj_mcpc_code" && nodeCrypto.createHash("sha256").update(String(body.code_verifier || "")).digest("base64url") === s.challenge;
        if (!ok) return json(400, { error: "invalid_grant", error_description: "code_verifier does not match." });
      } else if (body.grant_type === "refresh_token") {
        if (body.refresh_token !== s.refresh) return json(400, { error: "invalid_grant", error_description: "The refresh token is unknown, used or expired." });
        s.minted++; s.access = "oj_mcpu_a" + s.minted; s.refresh = "oj_mcpr_r" + s.minted; s.expireAccess = false;
      } else return json(400, { error: "unsupported_grant_type" });
      return json(200, { access_token: s.access, token_type: "Bearer", expires_in: 3600, refresh_token: s.refresh, scope: "mcp" });
    }
    if (pathname.indexOf("/api/addin/") !== 0) return json(404, {});
    // Sign out (word_addin_routes.signout): named by the bearer token, the refresh token or both; no machine is asked
    // for. The sign-in ends: neither token works after. A token not known ends nothing and is told nothing more.
    if (pathname === "/api/addin/signout") {
      const ended = auth === "Bearer " + s.access || body.refresh_token === s.refresh;
      if (ended) { s.ended = (s.ended || 0) + 1; s.access = "oj_mcpu_ended"; s.refresh = "oj_mcpr_ended"; }
      return json(200, { ok: true, ended });
    }
    if (auth !== "Bearer " + s.access || s.expireAccess) { if (s.expireAccess) s.expireAccess = false, s.access = "oj_mcpu_gone"; return json(401, { ok: false, error: "Sign in again." }); }
    const route = pathname.slice("/api/addin/".length);
    const mine = () => s.machines.map((m) => ({ machine: m.machine, name: m.name || "", platform: m.platform || "", first_used: "2026-12-01T10:00:00", last_used: "2026-12-29T10:00:00" }));
    if (route === "machine/register") {
      if (!s.machines.some((m) => m.machine === body.machine)) {
        if (s.machines.length >= 2) return json(409, { ok: false, error: "The Word add-in can be used on 2 computers, and 2 are already registered. Remove one of them on your account page, then sign in here again." });
        s.machines.push({ machine: body.machine, name: body.name, platform: body.platform });
      }
      return json(200, { ok: true, machines: mine(), machine_limit: 2 });
    }
    if (route === "machines") return json(200, { ok: true, machines: mine(), machine_limit: 2 });
    if (route === "machine/remove") { s.machines = s.machines.filter((m) => m.machine !== body.remove); return json(200, { ok: true, machines: mine(), machine_limit: 2 }); }
    if (route === "whoami") return json(200, { ok: true, email: s.email, name: "Pat Example", products: ["word"], may_use: !(s.wallet && s.wallet.out), why_not: s.wallet && s.wallet.out ? "Your balance is used up. Buy tokens on your Opus Juris account page to go on." : "",
      wallet: s.wallet, low: !!(s.wallet && s.wallet.low), machines: mine(), machine_limit: 2, this_machine: true, sharing: null,
      low_under_usd: 25, prices: { validate: { tokens: 0.01, usd: 0.5 }, search_opinions: { tokens: 0.0025, usd: 0.125 }, search_statutes: { tokens: 0.0025, usd: 0.125 }, read_opinion: { tokens: 0, usd: 0 }, citing: { tokens: 0, usd: 0 } },
      spending: { limit_usd: 200, limit_tokens: 4, spent_usd: 1.5, spent_tokens: 0.03, period: "day" }, favorites: s.favorites, buying_open: true, token_usd: 50,
      first_purchase_usd: 400, purchase_step_usd: 100, mcp_signed_up: false, first_purchase: false, terms_version: "", terms_accepted: true });
    if (route === "preferences/get") return json(200, { ok: true, favorites: s.favorites, bookmarks: s.bookmarks });
    if (route === "preferences/put") {
      // as the server does it: one bookmark added or taken away by what it names; else the favorite lists
      if (body.bookmark) {
        const key = (b) => b.kind + "|" + String(b.ref || b.citation || "").toLowerCase();
        s.bookmarks = s.bookmarks.filter((b) => key(b) !== key(body.bookmark));
        if (body.on !== false) s.bookmarks.push({ kind: body.bookmark.kind, title: body.bookmark.title || "", citation: body.bookmark.citation || "", ref: body.bookmark.ref || "" });
      } else Object.assign(s.favorites, body.favorites || {});
      return json(200, { ok: true, favorites: s.favorites, bookmarks: s.bookmarks });
    }
    if (route === "analysis/get") { const a = s.analyses[body.file]; return json(200, a ? { ok: true, found: true, analysis: a, saved: "2026-12-29T10:00:00" } : { ok: true, found: false }); }
    if (route === "analysis/put") { s.analyses[body.file] = body.analysis; return json(200, { ok: true }); }
    if (!s.machines.some((m) => m.machine === body.machine)) return json(409, { ok: false, error: "This computer is not registered yet. Sign in again from the add-in." });
    return json(404, { ok: false, error: "No such route in the test server: " + route });
  };
  // a library call's answer, charged or free
  s.library = function (result, tokens) {
    tokens = tokens || 0;
    s.wallet.balance_tokens = Math.round((s.wallet.balance_tokens - tokens) * 1e6) / 1e6;
    s.wallet.balance_usd = Math.round(s.wallet.balance_tokens * 50 * 1000) / 1000;
    return json(200, { ok: true, result, charged_usd: tokens * 50, charged_tokens: tokens, balance_usd: s.wallet.balance_usd, balance_tokens: s.wallet.balance_tokens, low: !!s.wallet.low });
  };
  s.count = (suffix) => s.calls.filter((c) => c.path.endsWith(suffix)).length;
  s.lastTo = (suffix) => s.calls.filter((c) => c.path.endsWith(suffix)).pop();
  return s;
}

// Word, as far as the pane's own functions go in these tests: a body of text, a selection, properties, tracking.
function fakeWord(win, doc) {
  const d = Object.assign({ text: "", selection: "", customProps: ["Client", "Matter"], author: "A. Lawyer", tracking: "Off", inserted: [] }, doc || {});
  const loadable = (o) => Object.assign(o, { load() { return o; } });
  function context() {
    const body = loadable({ get text() { return d.text; }, search(q) { const hit = d.text.indexOf(q) >= 0; return loadable({ items: hit ? [range(q)] : [] }); },
      getRange() { return range(""); }, paragraphs: loadable({ items: [] }), fields: loadable({ items: [] }), getTrackedChanges() { return { acceptAll() {} }; } });
    function range(t) { return loadable({ text: t, insertText(nt) { d.inserted.push({ old: t, text: nt }); if (t) d.text = d.text.replace(t, nt); return range(nt); }, select() {}, font: {}, getRange() { return range(t); },
      paragraphs: loadable({ items: [] }), expandTo() { return range(t); }, search() { return loadable({ items: [] }); } }); }
    const customs = loadable({ get items() { return d.customProps.map((name, i) => ({ key: name, delete() { d.customProps[i] = null; } })); } });
    const props = { customProperties: customs };
    ["author", "manager", "company", "category", "title", "subject", "keywords", "comments"].forEach((k) => Object.defineProperty(props, k, { set(v) { d[k] = v; }, get() { return d[k]; } }));
    const document = loadable({ body, properties: props, getSelection() { return range(d.selection); }, contentControls: loadable({ items: [] }),
      get changeTrackingMode() { return d.tracking; }, set changeTrackingMode(v) { d.tracking = v; }, tablesOfAuthorities: { markAllCitations() {} } });
    return { document, async sync() { d.customProps = d.customProps.filter(Boolean); } };
  }
  win.Word = { run: async (fn) => fn(context()), InsertLocation: { replace: "Replace", after: "After", end: "End", start: "Start" },
    ChangeTrackingMode: { off: "Off", trackAll: "TrackAll" }, Alignment: {} };
  return d;
}

// Office: the dialog (answered by the test), the document's settings, the handlers the pane adds.
function fakeOffice(win, o) {
  const st = Object.assign({ settings: {}, saved: 0, dialogs: [], opened: [], associated: {} }, o || {});
  win.Office = {
    onReady(cb) { if (cb) setTimeout(cb, 0); return Promise.resolve(); },
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    EventType: { DialogMessageReceived: "dialogMessageReceived", DialogEventReceived: "dialogEventReceived", DocumentSelectionChanged: "documentSelectionChanged" },
    CoercionType: { Text: "text" },
    actions: { associate(name, fn) { st.associated[name] = fn; } },
    context: {
      diagnostics: { platform: "PC", version: "16.0.1" },
      requirements: { isSetSupported() { return true; } },
      document: {
        url: "",
        settings: { get(k) { return Object.prototype.hasOwnProperty.call(st.settings, k) ? st.settings[k] : null; }, set(k, v) { st.settings[k] = v; }, remove(k) { delete st.settings[k]; },
          saveAsync(cb) { st.saved++; if (cb) cb({ status: "succeeded" }); } },
        addHandlerAsync() {},
        getSelectedDataAsync(_t, cb) { cb({ status: "succeeded", value: (st.word && st.word.selection) || "" }); },
      },
      ui: {
        displayDialogAsync(url, opts, cb) {
          const handlers = {};
          const dialog = { url, opts, closed: false, close() { dialog.closed = true; }, addEventHandler(type, fn) { handlers[type] = fn; },
            message(obj, origin) { handlers.dialogMessageReceived({ message: JSON.stringify(obj), origin: origin === undefined ? SITE : origin }); },
            closedByPerson() { handlers.dialogEventReceived({ error: 12006 }); } };
          st.dialogs.push(dialog);
          cb({ status: "succeeded", value: dialog });
        },
        openBrowserWindow(url) { st.opened.push(url); },
      },
    },
  };
  return st;
}

// The built page: its scripts run in order, as the browser runs them (the one from Microsoft's address is the stub above).
function open(opts) {
  opts = opts || {};
  const server = opts.server || fakeServer();
  const html = read("taskpane.html");
  const dom = new JSDOM(html.replace(/<script src="[^"]*"><\/script>/g, "").replace(/<link rel="stylesheet"[^>]*>/g, ""),
    { url: SITE + "/word/taskpane.html" + (opts.search || ""), runScripts: "outside-only", pretendToBeVisual: true });
  const win = dom.window;
  Object.defineProperty(win, "crypto", { value: nodeCrypto.webcrypto, configurable: true });
  win.OJ_CONFIG = Object.assign({ pollMs: 5, pollMaxMs: 5, recheckMs: 0, retryMs: [5, 5, 5, 5] }, opts.config || {});
  win.fetch = async function (url, init) {
    const u = new URL(String(url));
    if (u.origin !== API) { server.calls.push({ path: String(url), foreign: true }); throw new Error("a call to another address: " + url); }
    if (server.down) throw new TypeError("Failed to fetch");
    const headers = (init && init.headers) || {};
    let body = {};
    const type = headers["Content-Type"] || "";
    if (type.indexOf("json") >= 0) { try { body = JSON.parse(init.body || "{}"); } catch (_) { body = {}; } }
    else if (init && init.body) { new URLSearchParams(String(init.body)).forEach((v, k) => { body[k] = v; }); }
    const a = server.answer(u.pathname, body, headers.Authorization || "");
    return { status: a.status, ok: a.status >= 200 && a.status < 300, json: async () => { if (a.json === undefined) throw new Error("no body"); return a.json; } };
  };
  const office = fakeOffice(win, opts.office);
  const word = fakeWord(win, opts.doc);
  office.word = word;
  if (opts.tokens !== false && opts.signedIn) {
    win.localStorage.setItem("ojw.tokens", JSON.stringify({ access: server.access, refresh: server.refresh, exp: Date.now() + 3600000 }));
    win.localStorage.setItem("ojw.client", JSON.stringify({ id: "ojc_test", redirect: SITE + "/word/signed-in.html" }));
    if (opts.registered !== false) { win.localStorage.setItem("ojw.machine", "machine-of-this-test-0001"); if (!server.machines.some((m) => m.machine === "machine-of-this-test-0001")) server.machines.push({ machine: "machine-of-this-test-0001", name: "", platform: "Word PC" }); }
  }
  const errors = [];
  win.addEventListener("error", (e) => errors.push(e.error || e.message));
  const scripts = (opts.only || [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1].split("?")[0]).filter((s) => !/^https:/.test(s)));
  for (const rel of scripts) {
    try { win.eval(read(rel) + "\n//# sourceURL=" + rel); } catch (e) { errors.push(new Error(rel + ": " + (e && e.stack || e))); }
  }
  return { dom, win, doc: win.document, server, office, word, errors, $: (id) => win.document.getElementById(id),
    // a little later, so what the pane still has under way (a figure read again, a toast's timer) ends on a live page
    close: () => { setTimeout(() => { try { win.close(); } catch (_) {} }, 400); } };
}

// A signed-in pane with its home screen up.
async function signedIn(opts) {
  const p = open(Object.assign({ signedIn: true }, opts || {}));
  await until(() => p.$("screen") && p.$("thread"));
  return p;
}

module.exports = { open, signedIn, fakeServer, tick, until, read, ROOT, WORD, APP, API, SITE };
