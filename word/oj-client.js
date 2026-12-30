/* Opus Juris Word: the pane's one client for the server (window.OJ).
 *
 * Sign-in is the server's own OAuth (authorization code with PKCE, scope
 * "word"), opened in an Office dialog whose first and last pages are this
 * site's (/word/signin.html, /word/signed-in.html). The tokens are kept in the
 * pane's own storage and renewed; every call carries the bearer token and the
 * machine id. A refusal comes back as an OJ.Refusal with the server's own
 * plain words and a code the screens act on:
 *   signin    sign in again            balance  the balance is used up
 *   cap       the spending limit       machines two computers are registered
 *   refused   not allowed              busy     too many requests
 *   notready  not offered yet          input    the request was not accepted
 *   offline   the server was not reached        failed   anything else
 *   stopped   the person stopped waiting for an AI answer
 * Nothing secret is in this file: the client registers itself (the server
 * stores nothing for it) and holds no key.
 */
(function () {
  "use strict";

  var CFG = {
    api: "https://api.opusjuris.com",
    site: "https://app.opusjuris.com",
    clientName: "Opus Juris Word",
    pollMs: 1200,        // an AI answer is asked for this often, growing to pollMaxMs
    pollMaxMs: 2000,
    retryMs: [1500, 3000, 6000, 10000],   // an AI answer lost on the way is asked for again after each of these waits, then the person is told
    recheckMs: 20000     // while charged calls are stopped, the balance is looked at again this often at most
  };
  try { var given = window.OJ_CONFIG || {}; for (var k in given) if (Object.prototype.hasOwnProperty.call(given, k)) CFG[k] = given[k]; } catch (_) {}

  var KEY_TOKENS = "ojw.tokens", KEY_CLIENT = "ojw.client", KEY_MACHINE = "ojw.machine";
  // What each kind of call costs is the server's to say; these are only the calls that can be refused for money.
  var CHARGED = { "validate": 1, "quotations": 1, "search-opinions": 1, "search-statutes": 1, "ai/start": 1 };
  // Calls the server takes without checking the machine.
  var NO_MACHINE = /^(whoami|machines?$|machine\/|preferences\/|share\/|usage|buy|download|join)/;

  var WORDS = {
    signin: "Sign in again.",
    balance: "Your balance is used up. Buy tokens to go on.",
    cap: "You have reached your spending limit.",
    machines: "Two computers are already registered. Remove one to use this one.",
    refused: "Opus Juris did not allow that.",
    busy: "Too many requests. Wait a minute and try again.",
    notready: "This is not available yet.",
    input: "Opus Juris could not use that request.",
    offline: "Could not reach Opus Juris. Check your connection and try again.",
    failed: "Opus Juris could not finish that. Try again.",
    stopped: "Stopped waiting. The work may still finish, and is charged if it does.",
    lost: "The answer did not reach this computer. Check your connection and try again. If the work finished, it was charged."
  };

  function Refusal(code, message, status, data) {
    var e = new Error(message || WORDS[code] || WORDS.failed);
    e.name = "OJRefusal"; e.code = code; e.status = status || 0; e.data = data || null;
    return e;
  }

  // ── small pieces ──────────────────────────────────────────────────────────
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (_) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (_) {} },
    del: function (k) { try { window.localStorage.removeItem(k); } catch (_) {} }
  };
  function readJson(k) { try { return JSON.parse(store.get(k) || "null"); } catch (_) { return null; } }

  var listeners = {};
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return function () { listeners[name] = (listeners[name] || []).filter(function (f) { return f !== fn; }); }; }
  function emit(name, arg) { (listeners[name] || []).slice().forEach(function (fn) { try { fn(arg); } catch (_) {} }); }

  function randomText(n) {
    var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", bytes = new Uint8Array(n), out = "";
    window.crypto.getRandomValues(bytes);
    for (var i = 0; i < n; i++) out += abc.charAt(bytes[i] % abc.length);
    return out;
  }
  function b64url(buf) {
    var b = new Uint8Array(buf), s = "";
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return window.btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function challengeOf(verifier) {
    var bytes = new Uint8Array(verifier.length);
    for (var i = 0; i < verifier.length; i++) bytes[i] = verifier.charCodeAt(i);
    return b64url(await window.crypto.subtle.digest("SHA-256", bytes));
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ── the machine ───────────────────────────────────────────────────────────
  // A random id for this computer. The installer writes one into the add-in's
  // address (the manifest's SourceLocation, as ?machine=... or #machine=...),
  // so every Word document on the computer has the same; until there is an
  // installer the pane makes one and keeps it in its own storage.
  var MACHINE_OK = /^[A-Za-z0-9_\-]{16,128}$/;
  function machineFromAddress() {
    try {
      var m = /[?&#]machine=([A-Za-z0-9_\-]{16,128})(?:[&#]|$)/.exec(String(window.location.search || "") + String(window.location.hash || ""));
      return m ? m[1] : "";
    } catch (_) { return ""; }
  }
  function machineId() {
    var given = machineFromAddress();
    if (given) { if (store.get(KEY_MACHINE) !== given) store.set(KEY_MACHINE, given); return given; }
    var kept = store.get(KEY_MACHINE);
    if (kept && MACHINE_OK.test(kept)) return kept;
    var made = randomText(40);
    store.set(KEY_MACHINE, made);
    return made;
  }
  function platformWords() {
    try {
      var d = window.Office && Office.context && Office.context.diagnostics;
      if (d) return ["Word", d.platform, d.version].filter(Boolean).join(" ").slice(0, 80);
    } catch (_) {}
    return "Word";
  }

  // ── tokens ────────────────────────────────────────────────────────────────
  var state = { me: null, balance: null, block: null, prefs: null, marks: null, blockCheckedAt: 0 };
  function tokens() { var t = readJson(KEY_TOKENS); return (t && t.access && t.refresh) ? t : null; }
  function saveTokens(answer) {
    var t = { access: String(answer.access_token || ""), refresh: String(answer.refresh_token || ""),
              exp: Date.now() + (Number(answer.expires_in) || 3600) * 1000 };
    store.set(KEY_TOKENS, JSON.stringify(t));
    return t;
  }
  function signedIn() { return !!tokens(); }
  function forget() { store.del(KEY_TOKENS); state.me = null; state.balance = null; state.block = null; state.prefs = null; state.marks = null; }

  async function formPost(path, fields) {
    var body = Object.keys(fields).map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(fields[k]); }).join("&");
    var res;
    try { res = await window.fetch(CFG.api + path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body }); }
    catch (_) { throw Refusal("offline"); }
    var data = null;
    try { data = await res.json(); } catch (_) {}
    return { status: res.status, ok: res.ok, data: data || {} };
  }

  // The client's registration. Nothing is stored for it on the server (the id
  // is the signed registration), so it is asked for once and kept.
  function redirectUri() { return CFG.site + "/word/signed-in.html"; }
  async function clientId(fresh) {
    var kept = readJson(KEY_CLIENT);
    if (!fresh && kept && kept.id && kept.redirect === redirectUri()) return kept.id;
    var res;
    try {
      res = await window.fetch(CFG.api + "/oauth/register", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: CFG.clientName, redirect_uris: [redirectUri()], token_endpoint_auth_method: "none",
                               grant_types: ["authorization_code", "refresh_token"] }) });
    } catch (_) { throw Refusal("offline"); }
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || !data.client_id) throw Refusal("failed", "Sign-in could not start. Try again.", res.status);
    store.set(KEY_CLIENT, JSON.stringify({ id: data.client_id, redirect: redirectUri() }));
    return data.client_id;
  }

  var _renewing = null;
  // A fresh pair for the one that stopped working. Another Word window may
  // have renewed already (they share the storage): then its pair is taken.
  function renew(stale) {
    var t = tokens();
    if (!t) return Promise.reject(Refusal("signin"));
    if (stale && t.access !== stale) return Promise.resolve(t);
    if (_renewing) return _renewing;
    _renewing = (async function () {
      var id = await clientId();
      var r = await formPost("/oauth/token", { grant_type: "refresh_token", refresh_token: t.refresh, client_id: id });
      if (r.ok && r.data.access_token) return saveTokens(r.data);
      var now = tokens();
      if (now && now.access !== t.access) return now;         // renewed elsewhere in the meantime
      if (r.status >= 500 || r.status === 429) throw Refusal("offline", "", r.status);
      forget(); emit("signout", { reason: "ended" });
      throw Refusal("signin", "", r.status);
    })();
    _renewing.then(function () { _renewing = null; }, function () { _renewing = null; });
    return _renewing;
  }
  async function liveTokens() {
    var t = tokens();
    if (!t) throw Refusal("signin");
    if (t.exp - Date.now() < 60000) { try { t = await renew(t.access); } catch (e) { if (e.code === "signin") throw e; } }
    return t;
  }

  // ── a refusal, in the person's words ──────────────────────────────────────
  function refusalOf(route, status, data) {
    data = data || {};
    var said = typeof data.error === "string" ? data.error : "";
    var code = { balance: "balance", cap: "cap", limit: "busy", product: "refused", machine: "machine", input: "input", gone: "failed" }[data.code] || "";
    if (!code) {
      if (status === 401) code = "signin";
      else if (status === 402 || data.buy_tokens) code = "balance";
      else if (status === 403) code = data.spending_limit ? "cap" : "refused";
      else if (status === 409) code = route === "machine/register" ? "machines" : (NO_MACHINE.test(route) ? "refused" : "machine");
      else if (status === 429) code = "busy";
      else if (status === 501) code = "notready";
      else if (status >= 500) code = "failed";
      else if (status === 404 && !said) code = "notready";
      else code = status >= 400 ? "input" : "failed";
    }
    var e = Refusal(code, said, status, data);
    var page = data.buy_url || data.page || "";
    if (typeof page === "string" && page.indexOf(CFG.site + "/") === 0) e.buyUrl = page;   // only a page of this site
    return e;
  }

  function noteBalance(b) {
    if (!b || typeof b !== "object") return;
    var tok = b.balance_tokens != null ? b.balance_tokens : b.tokens, usd = b.balance_usd != null ? b.balance_usd : b.usd;
    if (tok == null && usd == null) return;
    var was = state.balance || {};
    state.balance = { tokens: Number(tok != null ? tok : usd / tokenUsd()), usd: Number(usd != null ? usd : tok * tokenUsd()),
                      low: !!b.low, out: b.out != null ? !!b.out : Number(tok != null ? tok : usd) <= 0,
                      role: b.role || was.role || "", holder: b.holder || was.holder || "" };
    if (state.block && state.block.code === "balance" && !state.balance.out) state.block = null;
    emit("balance", state.balance);
  }
  function tokenUsd() { return (state.me && Number(state.me.token_usd)) || 50; }

  // ── one call ──────────────────────────────────────────────────────────────
  async function post(route, payload, access) {
    try {
      return await window.fetch(CFG.api + "/api/addin/" + route, { method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + access }, body: JSON.stringify(payload) });
    } catch (_) { var lost = Refusal("offline"); lost.transit = true; throw lost; }
  }
  // Did the answer fail on the way, not at the server's own word? A reply that should have been the server's JSON
  // and could not be read (cut short), or a gateway in between answering for it. A plain no (400s) is the server's.
  function inTransit(status, data) {
    if (data === null) return status < 400 || status >= 500;
    return (status === 502 || status === 503 || status === 504) && typeof data.ok !== "boolean";
  }

  async function call(route, body, how) {
    how = how || {};
    // Charged calls stay stopped while the balance is out or the limit is
    // reached; the balance is looked at again (free) before saying so.
    if (CHARGED[route] && state.block && !how.again) {
      if (Date.now() - state.blockCheckedAt >= CFG.recheckMs) { try { await whoami(); } catch (_) {} }
      if (state.block) { var held = Refusal(state.block.code, state.block.message, state.block.status); emit("refusal", held); throw held; }
    }
    var payload = {};
    if (!NO_MACHINE.test(route) || route === "whoami" || route === "machine/register") payload.machine = machineId();
    for (var k in (body || {})) if (Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined) payload[k] = body[k];
    var t = await liveTokens();
    var res = await post(route, payload, t.access);
    if (res.status === 401) { t = await renew(t.access); res = await post(route, payload, t.access); }
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (data === null || typeof data !== "object") data = null;
    if (res.ok && data && data.ok !== false) {
      noteBalance(data);
      if (Number(data.charged_tokens) > 0) emit("cost", { kind: route, cost: { tokens: Number(data.charged_tokens), usd: Number(data.charged_usd) } });
      return data;
    }
    var e = refusalOf(route, res.status, data);
    if (inTransit(res.status, data)) e.transit = true;
    if (e.code === "signin") { forget(); emit("signout", { reason: "ended" }); }
    // The computer is not on the person's list yet (a new sign-in elsewhere, or one removed): add it and ask again.
    if (e.code === "machine" && !how.registered) { await registerMachine(); return call(route, body, { registered: true, again: how.again }); }
    if (e.code === "machine") e = Refusal("refused", e.message, e.status, e.data);
    if (e.code === "balance" || e.code === "cap") { state.block = { code: e.code, message: e.message, status: e.status }; state.blockCheckedAt = Date.now(); emit("block", state.block); }
    emit("refusal", e);
    throw e;
  }

  // ── who is signed in, what they have ──────────────────────────────────────
  async function whoami() {
    state.blockCheckedAt = Date.now();
    var me = await call("whoami", {}, { again: true });
    state.me = me;
    state.prefs = me.favorites || state.prefs;
    var w = me.wallet;
    if (w) noteBalance(w);
    else { state.balance = { tokens: 0, usd: 0, low: false, out: true, role: "", holder: "" }; emit("balance", state.balance); }
    var sp = me.spending || {};
    if (me.may_use === false) state.block = { code: "balance", message: me.why_not || WORDS.balance, status: 402 };
    else if (sp.limit_usd != null && Number(sp.spent_usd) >= Number(sp.limit_usd)) {
      if (!state.block || state.block.code !== "cap") state.block = { code: "cap", message: WORDS.cap, status: 403 };
    } else state.block = null;
    emit("block", state.block);
    emit("me", me);
    return me;
  }

  async function registerMachine() {
    var r = await call("machine/register", { name: "", platform: platformWords() }, { registered: true, again: true });
    emit("machines", r.machines || []);
    return r;
  }

  // ── signing in and out ────────────────────────────────────────────────────
  function openDialog(url) {
    return new Promise(function (resolve, reject) {
      var ui = window.Office && Office.context && Office.context.ui;
      if (!ui || typeof ui.displayDialogAsync !== "function") { reject(Refusal("failed", "Sign-in needs Word's own sign-in window, which this Word does not have.")); return; }
      ui.displayDialogAsync(url, { height: 70, width: 36, promptBeforeOpen: false }, function (res) {
        if (!res || res.status !== (Office.AsyncResultStatus && Office.AsyncResultStatus.Succeeded) || !res.value) {
          reject(Refusal("failed", "The sign-in window could not open. Try again.")); return;
        }
        var dialog = res.value, done = false;
        dialog.addEventHandler(Office.EventType.DialogMessageReceived, function (arg) {
          if (done) return;
          // only this site's own last page may answer
          if (arg && arg.origin && arg.origin !== CFG.site) return;
          done = true;
          try { dialog.close(); } catch (_) {}
          var msg = null;
          try { msg = JSON.parse(arg.message); } catch (_) {}
          if (msg && typeof msg === "object") resolve(msg); else reject(Refusal("failed", "Sign-in did not finish. Try again."));
        });
        dialog.addEventHandler(Office.EventType.DialogEventReceived, function () {
          if (done) return;
          done = true;
          reject(Refusal("stopped", "Sign-in was closed before it finished."));
        });
      });
    });
  }

  var _signing = null;
  function signIn() {
    if (_signing) return _signing;
    _signing = (async function () {
      var id = await clientId();
      var verifier = randomText(64), stateWord = randomText(32);
      var q = ["client_id=" + encodeURIComponent(id), "redirect_uri=" + encodeURIComponent(redirectUri()), "response_type=code",
               "code_challenge=" + (await challengeOf(verifier)), "code_challenge_method=S256", "state=" + stateWord, "scope=word"].join("&");
      // after the #, so the site's own server is never sent it
      var msg = await openDialog(CFG.site + "/word/signin.html#" + q);
      if (msg.error) throw Refusal(msg.error === "access_denied" ? "stopped" : "failed", String(msg.error_description || "Sign-in did not finish. Try again.").slice(0, 300));
      if (!msg.code || msg.state !== stateWord) throw Refusal("failed", "Sign-in did not finish. Try again.");
      var r = await formPost("/oauth/token", { grant_type: "authorization_code", code: msg.code, client_id: id, code_verifier: verifier, redirect_uri: redirectUri() });
      if (r.status === 401) { store.del(KEY_CLIENT); throw Refusal("failed", "Sign-in did not finish. Try again.", 401); }
      if (!r.ok || !r.data.access_token) throw Refusal("failed", String(r.data.error_description || "Sign-in did not finish. Try again.").slice(0, 300), r.status);
      saveTokens(r.data);
      emit("signin", {});
      return afterSignIn();
    })();
    _signing.then(function () { _signing = null; }, function () { _signing = null; });
    return _signing;
  }
  // The last step of signing in, and of opening the pane signed in: this
  // computer is one of the person's, then who they are and their balance.
  async function afterSignIn() {
    await registerMachine();          // a third computer is refused here: code "machines"
    return whoami();
  }
  // Sign out: the sign-in is ended on the server first (its access and refresh tokens stop working there), then
  // forgotten here. The server is told by the tokens alone, with no machine id. The person is signed out at once
  // whatever the server answers, or if it is never reached. -> a promise that ends when the server has been told.
  function signOut() {
    var t = readJson(KEY_TOKENS) || {}, told = Promise.resolve();
    if (t.access || t.refresh) {
      var headers = { "Content-Type": "application/json" };
      if (t.access) headers.Authorization = "Bearer " + t.access;
      try {
        told = Promise.resolve(window.fetch(CFG.api + "/api/addin/signout", { method: "POST", headers: headers, keepalive: true,
          body: JSON.stringify(t.refresh ? { refresh_token: String(t.refresh) } : {}) })).then(function () {}, function () {});
      } catch (_) { told = Promise.resolve(); }
    }
    forget(); emit("signout", { reason: "asked" });
    return told;
  }

  // ── AI: start, then ask for the answer until it is there ──────────────────
  // An answer lost on the way (no connection, a reply cut short, a gateway's error) is asked for again: the server
  // keeps a finished answer some minutes and gives the same one again, marked `again`, with no second charge. So
  // the pane asks a few more times, further apart each time, before it tells the person; and what a job cost is
  // said once, however often its answer arrives.
  var costSaid = {};
  function retryGaps() { return Array.isArray(CFG.retryMs) ? CFG.retryMs.map(Number).filter(function (n) { return n >= 0; }) : []; }
  function ai(kind, body) {
    var stopped = false, wake = null, halt = null;
    // Stop waiting takes effect at once, also while an answer is being asked for (the server may run the
    // job inside that very call, for minutes).
    var halted = new Promise(function (_ok, no) { halt = function () { no(Refusal("stopped")); }; });
    halted.catch(function () {});
    var p = (async function () {
      emit("working", { kind: kind, on: true, stop: function () { p.cancel(); } });
      try {
        var started = await call("ai/start", Object.assign({ kind: kind }, body || {}));
        var job = started.job, wait = CFG.pollMs, lost = 0, gaps = retryGaps();
        for (;;) {
          await new Promise(function (r) { wake = r; setTimeout(r, wait); });
          if (stopped) throw Refusal("stopped");
          var r;
          try { r = await Promise.race([call("ai/result", { job: job }, { again: true }), halted]); lost = 0; }
          catch (e) {
            if (!e || !e.transit) throw e;
            if (lost >= gaps.length) throw Refusal("offline", WORDS.lost, e.status);
            wait = gaps[lost++];
            continue;
          }
          if (r.status === "done") {
            noteBalance(r.balance);
            if (r.cost && !costSaid[job]) { costSaid[job] = true; emit("cost", { kind: kind, cost: r.cost }); }
            return { result: r.result || {}, cost: r.cost || null, balance: r.balance || null, again: r.again === true };
          }
          if (r.status === "failed") throw Refusal("failed", typeof r.error === "string" ? r.error : "");
          wait = Math.min(CFG.pollMaxMs, wait + 200);
        }
      } finally { emit("working", { kind: kind, on: false }); }
    })();
    p.cancel = function () { stopped = true; if (wake) wake(); if (halt) halt(); };
    return p;
  }

  // ── favorites (kept with the account) ─────────────────────────────────────
  var prefs = {
    get: async function () {
      if (state.prefs) return state.prefs;
      var r = await call("preferences/get", {});
      state.prefs = r.favorites || { opinion_jurisdictions: [], statute_jurisdictions: [] };
      if (Array.isArray(r.bookmarks)) state.marks = r.bookmarks;
      return state.prefs;
    },
    put: async function (lists) {
      var r = await call("preferences/put", { favorites: lists || {} });
      state.prefs = r.favorites || state.prefs;
      emit("prefs", state.prefs);
      return state.prefs;
    }
  };
  // ── bookmarks (kept with the account, beside the favorites) ───────────────
  // One names an authority and how to open it again: { kind: "case" | "statute" | "rule", title, citation, ref }.
  var marks = {
    key: function (b) { return b ? String(b.kind || "") + "|" + String(b.ref || b.citation || "").toLowerCase() : ""; },
    get: async function () {
      if (state.marks) return state.marks;
      var r = await call("preferences/get", {});
      state.prefs = r.favorites || state.prefs;
      state.marks = Array.isArray(r.bookmarks) ? r.bookmarks : [];
      return state.marks;
    },
    known: function () { return state.marks || []; },
    has: function (b) { var k = marks.key(b); return (state.marks || []).some(function (m) { return marks.key(m) === k; }); },
    set: async function (b, on) {
      var r = await call("preferences/put", { bookmark: b, on: !!on });
      state.marks = Array.isArray(r.bookmarks) ? r.bookmarks : (state.marks || []);
      emit("marks", state.marks);
      return state.marks;
    }
  };

  // ── money, as the pane writes it ──────────────────────────────────────────
  function dollars(usd) {
    var n = Number(usd) || 0, mills = Math.round(n * 1000);
    var text = (mills % 10 === 0) ? (mills / 1000).toFixed(2) : (mills / 1000).toFixed(3);
    return "$" + text.replace(/\B(?=(\d{3})+(?!\d)(?=\.))/g, ",");
  }
  function tokenWords(tok) {
    var n = Number(tok) || 0;
    var text = n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return text + (n === 1 ? " token" : " tokens");
  }
  // "$312.40 (6.248 tokens)"
  function money(usd, tok) {
    if (tok == null) tok = (Number(usd) || 0) / tokenUsd();
    if (usd == null) usd = (Number(tok) || 0) * tokenUsd();
    return dollars(usd) + " (" + tokenWords(tok) + ")";
  }
  function balanceText() { return state.balance ? money(state.balance.usd, state.balance.tokens) : ""; }
  // The balance as the bar shows it: tokens alone, the number only, beside the coin (the owner, 2026-12-30:
  // "show tokens not dollar amount, use the same format as we use in the desktop app, we have a token icon").
  // Two decimals, cut off and never rounded up or down (the owner, 2026-12-30: "show tokens to the 2 decimal
  // units (do not round up or down)"): 7.9975 shows as 7.99. The hover text has the exact figure.
  function tokenNumber(tok) {
    var n = Number(tok) || 0, hundredths = Math.trunc(Math.round(n * 1e6) / 1e4);   // the rounding is only of float noise: 7.99 is 7.99
    return (hundredths / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d)(?=\.))/g, ",");
  }
  function balanceTokens() { return state.balance ? tokenNumber(state.balance.tokens) : ""; }
  // The desktop app's coin (lib/token-badge.js): a ring with a smaller ring inside.
  var COIN = '<svg class="oj-coin" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5"/></svg>';

  function buyUrl(e) { return (e && e.buyUrl) || CFG.site + "/member/"; }
  function openBrowser(url) {
    try { if (window.Office && Office.context && Office.context.ui && Office.context.ui.openBrowserWindow) { Office.context.ui.openBrowserWindow(url); return; } } catch (_) {}
    try { window.open(url, "_blank", "noopener"); } catch (_) {}
  }

  // Another Word window signed in or out: this one follows.
  try {
    window.addEventListener("storage", function (ev) {
      if (ev.key !== KEY_TOKENS) return;
      if (!ev.newValue) { state.me = null; state.balance = null; emit("signout", { reason: "elsewhere" }); }
      else if (!ev.oldValue) emit("signin", { elsewhere: true });
    });
  } catch (_) {}

  window.OJ = {
    config: CFG, on: on, Refusal: Refusal, WORDS: WORDS,
    machineId: machineId, signedIn: signedIn, signIn: signIn, signOut: signOut, afterSignIn: afterSignIn,
    call: call, ai: ai, whoami: whoami, registerMachine: registerMachine, prefs: prefs, marks: marks,
    me: function () { return state.me; }, balance: function () { return state.balance; }, blocked: function () { return state.block; },
    money: money, dollars: dollars, tokenWords: tokenWords, balanceText: balanceText, balanceTokens: balanceTokens, tokenNumber: tokenNumber, coin: COIN,
    buyUrl: buyUrl, openBrowser: openBrowser
  };
})();
