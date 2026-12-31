#!/usr/bin/env node
"use strict";
// Opus Juris customer portal: live workflow checks.
//
// These are not software tests. Each check asks the LIVE system, read only, whether one step of a customer's
// workflow would work right now: can a firm administrator reach the sign-in page, can a new person register, is
// the mail server taking our sign-in, does the law library answer the members' account, and so on.
//
//   node scripts/portal-check/check.js              the outside checks (no secrets needed)
//   node scripts/portal-check/check.js --inside     adds the checks that read the database and the server's files
//   node scripts/portal-check/check.js --deep       adds the weekly connect flow
//   --json          prints JSON in place of the table
//   --skip-doors    leaves out the two sign-in door probes (each counts as one wrong try against our address)
//
// THE RULES THIS FILE KEEPS (read README.md before changing anything here):
//   - Read only. It creates no account, sends and triggers no email, never calls the payment service, writes
//     nothing to the database, changes no file or setting on the server.
//   - The two registration probes send an INVALID email address, always. A well-formed one would register a
//     real member. The two sign-in door probes send an address that cannot receive mail (.invalid).
//   - It never prints or writes a secret, a password, a token, a connection string, a database error's text,
//     anyone's email address or name, or any text of a log line or of a person's record. Counts, flags, times
//     and class names only.
//   - One failing check never stops the others, and every network call has a time limit.
//
// No packages of its own: Node 24's fetch, tls and net; the database driver and the settings reader are read
// from C:/dev/agnus-dei/node_modules (only with --inside).

const fs = require("fs");
const path = require("path");
const tls = require("tls");
const net = require("net");
const crypto = require("crypto");

// ── what was asked ────────────────────────────────────────────────────────
const ARGS = new Set(process.argv.slice(2));
const KNOWN = ["--inside", "--deep", "--json", "--skip-doors", "--help"];
const INSIDE = ARGS.has("--inside"), DEEP = ARGS.has("--deep"), JSON_OUT = ARGS.has("--json"), SKIP_DOORS = ARGS.has("--skip-doors");

// ── where things are ──────────────────────────────────────────────────────
const PORTAL = "https://app.opusjuris.com";
const API = "https://api.opusjuris.com";
const SITE = "https://opusjuris.com";
const OUR_HOSTS = ["opusjuris.com", "www.opusjuris.com", "app.opusjuris.com", "api.opusjuris.com"];
const CERT_HOSTS = OUR_HOSTS;
const SITE_PAGES = ["/", "/word", "/word-setup", "/word-tutorial", "/mcp", "/mcp-setup", "/mcp-tutorial"];
const SECRETS_DIR = "C:/dev/agnus-dei";                 // its .env and node_modules, for --inside only
const MEMBERS_DOMAIN = "members.opusjuris.com";         // the account every member's library call is made as
const REPORTS = path.join(__dirname, "reports");

const NET_MS = 20000;            // every network call gives up after this
const FILE_MS = 45000;           // reading a file of the server's
const UA = "OpusJuris-portal-check/1";

// What the probes send. NEVER make NOT_AN_ADDRESS a well-formed address: /api/member/join and /api/addin/join
// register whoever sends one. NOBODY ends in .invalid, a name that can never receive mail (RFC 2606).
const NOT_AN_ADDRESS = "portal-check-not-an-address";
const NOBODY = "portal-check@portal-check.invalid";
const NO_SUCH_FIRM = "ZZ-PORTAL-CHECK-NO-SUCH-FIRM";
const CLIENT_NAME = "Opus Juris portal check";
const CITATION = "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 570 (2007).";

// ── results ───────────────────────────────────────────────────────────────
const rows = [];
const secrets = [];              // values that must never be printed, as they become known
const pass = (detail) => ({ result: "PASS", detail });
const warn = (detail, notice, todo) => ({ result: "WARN", detail, notice, todo });
const fail = (detail, notice, todo) => ({ result: "FAIL", detail, notice, todo });
const skipped = (detail) => ({ result: "SKIPPED", detail });

function scrub(text) {
  let s = String(text == null ? "" : text);
  for (const v of secrets) if (v && v.length >= 6) s = s.split(v).join("<hidden>");
  return s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<address>").replace(/\s+/g, " ").trim();
}
function hide(name, value) {
  const v = String(value || "");
  if (v.length < 6) return;
  if (/KEY|SECRET|PASS|TOKEN|DB_URL|DATABASE|DSN|SMTP_USER/i.test(name) && !secrets.includes(v)) secrets.push(v);
}

// Why a call failed, in plain words, never the error's own text.
function why(e) {
  const name = e && e.name ? String(e.name) : "";
  if (name === "TimeoutError" || name === "AbortError") return "no answer in time";
  const code = (e && e.cause && e.cause.code) || (e && typeof e.code === "string" && /^[A-Z][A-Z0-9_]+$/.test(e.code) && e.code) || "";
  if (code) return "could not connect (" + String(code).replace(/[^A-Za-z0-9_]/g, "").slice(0, 40) + ")";
  return "the check could not finish (" + className(e) + ")";
}
const className = (e) => (e && e.constructor && /^[A-Za-z_]\w*$/.test(e.constructor.name) ? e.constructor.name : "Error");

// One check is one row. A check that throws is a row too, and the next check runs.
async function check(workflow, step, help, fn, onError) {
  let r;
  try { r = await fn(); }
  catch (e) { const w = why(e); r = { result: onError || "FAIL", detail: (onError === "WARN" ? "Not checked: " + w : w.charAt(0).toUpperCase() + w.slice(1)) + "." }; }
  rows.push({ workflow, step, result: r.result, detail: scrub(r.detail), notice: scrub(r.notice || help.notice), todo: scrub(r.todo || help.todo) });
}

// ── small tools ───────────────────────────────────────────────────────────
async function http(url, o) {
  o = o || {};
  const res = await fetch(url, {
    method: o.method || "GET", headers: Object.assign({ "User-Agent": UA }, o.headers || {}), body: o.body,
    redirect: o.redirect || "follow", signal: AbortSignal.timeout(o.ms || NET_MS),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status, headers: res.headers, buf, text: buf.toString("utf8"),
    json: (() => { try { const j = JSON.parse(buf.toString("utf8")); return j && typeof j === "object" ? j : {}; } catch (e) { return {}; } })(),
  };
}
const postJson = (url, body, headers) => http(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers || {}), body: JSON.stringify(body) });

// A page or a file is read once a run, however many pages load it.
const got = new Map();
function get(url) {
  if (!got.has(url)) got.set(url, http(url).then((r) => r, (e) => ({ status: 0, error: why(e), text: "", buf: Buffer.alloc(0), headers: new Headers(), json: {} })));
  return got.get(url);
}
async function each(list, limit, fn) {
  const out = new Array(list.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); } }));
  return out;
}
const ours = (url) => { try { return OUR_HOSTS.includes(new URL(url).hostname); } catch (e) { return false; } };
const short = (url) => { try { const u = new URL(url); return u.hostname === "app.opusjuris.com" ? u.pathname : u.hostname + u.pathname; } catch (e) { return "?"; } };
const many = (n, one, more) => n + " " + (n === 1 ? one : more || one + "s");
function ago(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  if (s < 90) return "a minute ago";
  if (s < 5400) return Math.round(s / 60) + " minutes ago";
  if (s < 172800) return Math.round(s / 3600) + " hours ago";
  return Math.round(s / 86400) + " days ago";
}

// The files a page loads itself: its scripts, style sheets and pictures (not the links a person may click).
function loadedBy(html, pageUrl) {
  const mine = [], outside = [];
  const re = /<(script|link|img)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"'#]+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[1].toLowerCase() === "link" && !/rel\s*=\s*["']?(?:stylesheet|icon|shortcut icon|manifest)/i.test(m[0])) { if (!/^https?:/i.test(m[2])) continue; }
    let u; try { u = new URL(m[2], pageUrl).href; } catch (e) { continue; }
    if (!/^https:/i.test(u)) continue;
    if (ours(u)) { if (!mine.includes(u)) mine.push(u); } else { const h = new URL(u).hostname; if (!outside.includes(h)) outside.push(h); }
  }
  return { mine, outside };
}
async function filesAnswer(list) {
  const bad = [];
  await each(list, 6, async (u) => { const r = await get(u); if (r.status !== 200) bad.push(short(u) + " (" + (r.status || r.error) + ")"); });
  return bad;
}

// A page opens, is the right page, names the scripts it needs, and its own files answer.
async function pageCheck(p) {
  const url = PORTAL + p.path;
  const r = await get(url);
  if (r.status !== 200) return fail("Does not open (" + (r.status || r.error) + ").");
  if (!r.text.includes(p.phrase)) return fail("Opens, but it is not the right page: the words \"" + p.phrase + "\" are missing.");
  const missing = (p.loads || []).filter((name) => !new RegExp("[\"'/]" + name.replace(/\./g, "\\.") + "(\\?[^\"']*)?[\"']").test(r.text));
  if (missing.length) return fail("Opens, but it no longer loads " + missing.join(", ") + ".");
  const f = loadedBy(r.text, url);
  const bad = await filesAnswer(f.mine);
  if (bad.length) return fail(many(bad.length, "file") + " of the page " + (bad.length === 1 ? "does" : "do") + " not answer: " + bad.slice(0, 4).join(", ") + ".");
  return pass("Opens. Its " + many(f.mine.length, "own file") + " answer." + (f.outside.length ? " " + many(f.outside.length, "outside file source") + " not checked." : ""));
}

// ── the outside checks (no secrets) ───────────────────────────────────────
const SITE_DOWN = "The page does not open, or opens broken.";
const SITE_FIX = "Open the address in a browser. If it fails there too, look at the last publish of the portal site (GitHub, Actions) and publish again.";

const PAGES = [
  { wf: "Firm administrator", step: "Firm sign-in page ( / )", path: "/", phrase: "Opus Juris Accounts", loads: ["app.js", "config.js"] },
  { wf: "Register", step: "Sign-up page ( /join/ )", path: "/join/", phrase: "Start your free trial", loads: ["member.js", "word.js", "forms.js", "config.js"] },
  { wf: "Register", step: "Membership agreement ( /agreement/ )", path: "/agreement/", phrase: "MCP Membership Agreement" },
  { wf: "Register", step: "Word terms ( /agreement/word-terms.html )", path: "/agreement/word-terms.html", phrase: "Opus Juris Word Terms" },
  { wf: "Member account", step: "Member page ( /member/ )", path: "/member/", phrase: "Your MCP membership", loads: ["member.js", "word.js", "forms.js", "config.js"] },
  { wf: "Connect Claude or ChatGPT", step: "Sign-in page ( /connect/ )", path: "/connect/", phrase: "Sign in | Opus Juris", loads: ["connect.js", "config.js"] },
  { wf: "Connect Claude or ChatGPT", step: "Open page ( /open/ )", path: "/open/", phrase: "Open in Opus Juris", loads: ["open.js"] },
];

function certDays(host) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: NET_MS }, () => {
      const c = s.getPeerCertificate();
      const until = c && c.valid_to ? Date.parse(c.valid_to) : NaN;
      s.end();
      if (!Number.isFinite(until)) return reject(Object.assign(new Error("no certificate"), { code: "NO_CERTIFICATE" }));
      resolve(Math.floor((until - Date.now()) / 86400000));
    });
    s.on("timeout", () => { s.destroy(); reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })); });
    s.on("error", reject);
  });
}

async function base() {
  const WF = "Site and server";
  for (const host of CERT_HOSTS) {
    await check(WF, "Security certificate of " + host, {
      notice: "The browser shows a warning that the site is not safe, and most people leave.",
      todo: "Renew the certificate of " + host + ": for the site and the portal in GitHub Pages (Settings, Pages, the custom domain); for api.opusjuris.com in PythonAnywhere (Web tab, Security).",
    }, async () => {
      let days;
      try { days = await certDays(host); }
      catch (e) { return fail("The certificate was refused or could not be read: " + why(e) + "."); }
      const d = many(days, "day") + " left.";
      return days < 7 ? fail(d) : days < 21 ? warn(d) : pass(d);
    });
  }

  await check(WF, "Server answers, and its clock is right", {
    notice: "Nothing works: no sign-in, no account page, no Word tools, no Claude or ChatGPT.",
    todo: "Open PythonAnywhere, Web tab, and reload api.opusjuris.com. Then read its error log.",
  }, async () => {
    const r = await http(API + "/api/health");
    if (r.status !== 200 || r.json.ok !== true) return fail("The server did not say it is well (" + r.status + ").");
    const off = Math.abs(Date.now() - Date.parse(r.json.time || ""));
    if (!Number.isFinite(off)) return warn("The server is up but gave no time.");
    if (off > 120000) return fail("The server is up, but its clock and ours differ by " + Math.round(off / 1000) + " seconds.",
      "Sign-in codes and sign-ins may be refused as expired.", "Check this computer's clock first. If it is right, write to PythonAnywhere support.");
    return pass("Up. Clock within " + many(Math.max(1, Math.round(off / 1000)), "second") + " of ours.");
  });

  for (const [name, route] of [["firm", "/api/request-code"], ["member", "/api/member/overview"], ["Word", "/api/addin/whoami"]]) {
    await check(WF, "Server accepts the portal's pages (" + name + " route)", {
      notice: "The page opens, but every button answers that the service could not be reached.",
      todo: "On the server, check ALLOWED_ORIGINS (and WORD_ADDIN_ORIGIN for the Word route) in its .env: it must name https://app.opusjuris.com. Then reload the web app.",
    }, async () => {
      const r = await http(API + route, { method: "OPTIONS", headers: { Origin: PORTAL, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization, content-type" } });
      const allow = r.headers.get("access-control-allow-origin") || "", heads = (r.headers.get("access-control-allow-headers") || "").toLowerCase();
      if (r.status >= 300) return fail("The server answered " + r.status + " to the browser's first question.");
      if (allow !== PORTAL && allow !== "*") return fail("The server does not name the portal as a page it accepts.");
      if (!heads.includes("authorization") || !heads.includes("content-type")) return fail("The server does not accept the headers the pages send.");
      return pass("Accepted.");
    });
  }

  await check(WF, "Portal pages point at the right server", {
    notice: "The pages open, but nothing on them works.",
    todo: "Look at config.js in the portal site: apiBase must be https://api.opusjuris.com.",
  }, async () => {
    const r = await get(PORTAL + "/config.js");
    if (r.status !== 200) return fail("config.js does not answer (" + (r.status || r.error) + ").");
    const m = /apiBase\s*:\s*["']([^"']+)["']/.exec(r.text);
    return m && m[1].replace(/\/+$/, "") === API ? pass("They name " + API + ".") : fail("config.js does not name " + API + " as the server.");
  });
}

async function pages(workflow) {
  for (const p of PAGES.filter((x) => x.wf === workflow)) await check(p.wf, p.step, { notice: SITE_DOWN, todo: SITE_FIX }, () => pageCheck(p));
}

// A "door": the server looks the caller up and says no in the right words, which shows the route, the database
// behind it and the refusal all work, with nobody emailed.
function locked(r) {
  return r.status === 429 ? warn("Our own address is locked out for ten minutes (too many wrong tries from here). Not a fault of the portal.",
    "Nothing: only this computer is locked out.", "Wait ten minutes and run the check again. Use --skip-doors while trying things out.") : null;
}

async function firmDoor() {
  const WF = "Firm administrator";
  await pages(WF);
  await check(WF, "Sign-in door: an unknown firm code is refused", {
    notice: "A firm administrator types the firm code and email, and gets an error or no code screen.",
    todo: "Read the server's error log (PythonAnywhere, Web tab). This route reads the accounts table: check the database answers.",
  }, async () => {
    if (SKIP_DOORS) return skipped("Left out (--skip-doors).");
    const r = await postJson(API + "/api/request-code", { ref: NO_SUCH_FIRM, email: NOBODY }, { Origin: PORTAL });
    if (locked(r)) return locked(r);
    if (r.status === 404 && /Firm code not found/.test(String(r.json.error || ""))) return pass("Refused in the right words (404).");
    return fail("Expected \"Firm code not found\" (404); the server answered " + r.status + ".");
  });
}

async function register() {
  const WF = "Register";
  await pages(WF);
  for (const [name, route] of [["membership", "/api/member/join"], ["Word", "/api/addin/join"]]) {
    await check(WF, "Sign-up door (" + name + "): a bad email is refused", {
      notice: "A new person fills in the sign-up form and gets an error in place of the code screen.",
      todo: "Read the server's error log. For Word, also check WORD_ADDIN_ON and WORD_ADDIN_TERMS in the server's .env.",
    }, async () => {
      if (NOT_AN_ADDRESS.includes("@")) return skipped("Not run: the test value looks like a real address.");   // never register anyone
      const r = await postJson(API + route, { email: NOT_AN_ADDRESS, name: "Portal check" }, { Origin: PORTAL });
      if (locked(r)) return locked(r);
      if (r.status === 400 && /Enter a valid email address/.test(String(r.json.error || ""))) return pass("Refused in the right words (400).");
      if (r.status === 503) return fail("Sign-up is closed: the server says it is not open yet (503).", "A new person cannot sign up for Word.", "Set WORD_ADDIN_TERMS in the server's .env to the version of the Word terms on the site, then reload the web app.");
      return fail("Expected \"Enter a valid email address.\" (400); the server answered " + r.status + ".");
    });
  }
}

async function memberDoor() {
  const WF = "Member account";
  await pages(WF);
  await check(WF, "Sign-in door: an unknown email is refused", {
    notice: "A member types their email on the member page and gets an error in place of the code screen.",
    todo: "Read the server's error log. This route reads the members table: check the database answers.",
  }, async () => {
    if (SKIP_DOORS) return skipped("Left out (--skip-doors).");
    const r = await postJson(API + "/api/member/request-code", { email: NOBODY }, { Origin: PORTAL });
    if (locked(r)) return locked(r);
    return r.status === 404 && r.json.ok === false ? pass("Refused as it should be (404).") : fail("Expected a refusal (404); the server answered " + r.status + ".");
  });
}

let offer = null;      // what the server tells anyone about Word, kept for the inside checks

async function wordOffer() {
  const WF = "Word: offer and buying";
  let j = null;
  await check(WF, "Word is offered", {
    notice: "The sign-up page and the member page show nothing about Word.",
    todo: "Check WORD_ADDIN_ON in the server's .env and reload the web app. Read the error log if it is set.",
  }, async () => {
    const r = await postJson(API + "/api/addin/about", {}, { Origin: PORTAL });
    if (r.status !== 200 || r.json.ok !== true || r.json.on !== true) return fail("The server does not say Word is on (" + r.status + ").");
    j = offer = r.json;
    return pass("On. " + many(Object.keys(j.prices || {}).length, "price") + " listed.");
  });

  await check(WF, "Word terms on the site are the version the server names", {
    notice: "The sign-up page does not offer Word, or says sign-up is not open yet.",
    todo: "Make the two agree: oj-terms-version in agreement/word-terms.html and WORD_ADDIN_TERMS in the server's .env.",
  }, async () => {
    if (!j) return skipped("Not checked: the server gave no answer about Word.");
    const r = await get(PORTAL + "/agreement/word-terms.html");
    const shown = ((/<meta\s+name="oj-terms-version"\s+content="([^"]*)"/i.exec(r.text) || [])[1] || "").trim();
    const named = String(j.terms_version || "").trim();
    if (!named) return fail("The server names no version: sign-up for Word is closed.");
    if (!shown) return fail("The terms page on the site carries no version.");
    return shown === named ? pass("Both say " + named + ".") : fail("The site shows " + shown + "; the server names " + named + ".");
  });

  await check(WF, "Free trial: what people are told is what the server gives", {
    notice: "A person is promised a free token or a number of days and gets something else.",
    todo: "Make them agree: WORD_ADDIN_FREE_TOKENS and WORD_ADDIN_TRIAL_DAYS in the server's .env, and the Word terms (sections 3 and 4.5).",
  }, async () => {
    if (!j) return skipped("Not checked: the server gave no answer about Word.");
    const free = Number(j.free_tokens) || 0, days = Number(j.trial_days) || 0;
    const join = await get(PORTAL + "/join/");
    const src = (/<script[^>]*\ssrc=["']([^"']*word\.js[^"']*)["']/i.exec(join.text) || [])[1];
    const script = src ? await get(new URL(src, PORTAL + "/join/").href) : null;
    // the sign-up page states no number of its own: its script takes both from this same answer of the server
    const fromServer = !!script && script.status === 200 && /\.free_tokens\b/.test(script.text) && /\.trial_days\b/.test(script.text);
    const terms = await get(PORTAL + "/agreement/word-terms.html");
    const t = /(\d+(?:\.\d+)?) free tokens? and (?:a )?(\d+)[- ]days?/i.exec(terms.text.replace(/<[^>]+>/g, " "));
    const told = many(free, "free token") + (days ? " and " + many(days, "day") : ", no end");
    if (free <= 0) return warn("The server gives no free token now, so the sign-up page offers none.", "A new person must buy tokens before they can try Word.", "If the free trial should be on, set WORD_ADDIN_FREE_TOKENS in the server's .env and reload the web app.");
    if (!fromServer) return warn("The server gives " + told + ". Could not confirm that the sign-up page reads these from the server.");
    if (!t) return warn("The server gives " + told + ", and the sign-up page reads it from the server. The Word terms state no numbers to compare.");
    if (Number(t[1]) !== free || Number(t[2]) !== days) return fail("The server gives " + told + "; the Word terms say " + many(Number(t[1]), "free token") + " and " + many(Number(t[2]), "day") + ".");
    return pass("Server: " + told + ". The sign-up page reads it from the server, and the Word terms say the same.");
  });

  await check(WF, "Buying tokens is open", {
    notice: "A person whose trial ends, or whose balance runs out, is told that buying tokens is not open yet. They cannot go on.",
    todo: "When the payment service is ready, set WORD_ADDIN_PAY_ON in the server's .env and reload the web app. Until then, watch the trials row of the --inside run.",
  }, async () => {
    if (!j) return skipped("Not checked: the server gave no answer about Word.");
    return j.buying_open === true ? pass("Open.") : warn("Closed: people cannot buy tokens.");
  });
}

// Does a Windows program carry a digital signature? Its header says where the signature is kept and how long it is.
function signedProgram(buf) {
  if (buf.length < 256 || buf.readUInt16LE(0) !== 0x5a4d) return null;                 // "MZ"
  const pe = buf.readUInt32LE(0x3c);
  if (pe + 24 + 160 > buf.length || buf.readUInt32LE(pe) !== 0x00004550) return null;   // "PE\0\0"
  const opt = pe + 24, magic = buf.readUInt16LE(opt);
  const dirs = magic === 0x10b ? opt + 96 : magic === 0x20b ? opt + 112 : 0;
  if (!dirs || dirs + 5 * 8 > buf.length) return null;
  const at = buf.readUInt32LE(dirs + 4 * 8), size = buf.readUInt32LE(dirs + 4 * 8 + 4);   // the security directory
  return size > 8 && at > 0 && at + size <= buf.length;
}

async function wordDownload() {
  await check("Word: download", "Installer downloads, and is signed", {
    notice: "The download fails, or Windows warns that the publisher is unknown and may block the installer.",
    todo: "If it does not download: build it again (node installer/build.js) and publish. If it is unsigned: build with --sign and publish the signed file.",
  }, async () => {
    const r = await http(PORTAL + "/assets/download/OpusJurisWord-Setup.exe", { ms: 60000 });
    if (r.status !== 200) return fail("Does not download (" + r.status + ").");
    const kb = Math.round(r.buf.length / 1024);
    if (r.buf.length <= 300 * 1024) return fail("It downloads but is only " + kb + " KB: not a whole installer.");
    const signed = signedProgram(r.buf);
    if (signed === null) return fail("It downloads (" + kb + " KB) but is not a Windows program.");
    return signed ? pass("Downloads (" + kb + " KB). It carries a digital signature.")
      : warn("Downloads (" + kb + " KB). It carries NO digital signature.", "Windows shows a blue warning (unknown publisher) before the installer runs. Some people stop there.", "Build the installer with --sign (node installer/build.js --sign) and publish it.");
  });
}

// Is this text one well-formed XML document? "" when it is, else what is wrong, in a few words.
function xmlFault(text) {
  const s = String(text).replace(/^\uFEFF/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g;
  const open = []; let m, last = 0, roots = 0;
  while ((m = tag.exec(s))) {
    const between = s.slice(last, m.index);
    if (between.includes("<")) return "a broken tag";
    if (!open.length && between.trim()) return "text outside the document";
    last = tag.lastIndex;
    if (m[1]) { if (open.pop() !== m[2]) return "a tag closed out of order"; }
    else { if (!open.length) roots++; if (!m[4]) open.push(m[2]); }
  }
  if (s.slice(last).includes("<")) return "a broken tag";
  if (open.length) return "a tag never closed";
  return roots === 1 ? "" : "not one document";
}

async function wordPane() {
  const WF = "Word: the pane in Word";
  const PANE_DOWN = "The pane in Word stays blank or shows an error, for everyone who has Opus Juris Word.";
  const PANE_FIX = "Open the address in a browser. If it fails, build the pane again (node scripts/build-word.js) and publish the portal site.";
  await check(WF, "Manifest reads, and its addresses answer", { notice: "Word cannot load the add-in: the Draft button is missing or does nothing.", todo: PANE_FIX }, async () => {
    const r = await get(PORTAL + "/word/manifest.xml");
    if (r.status !== 200) return fail("The manifest does not answer (" + (r.status || r.error) + ").");
    const fault = xmlFault(r.text);
    if (fault) return fail("The manifest does not read as XML: " + fault + ".");
    if (!/<Id>[0-9a-f-]{36}<\/Id>/i.test(r.text) || !/<SourceLocation\s+DefaultValue="https:\/\/app\.opusjuris\.com\/word\/taskpane\.html/.test(r.text))
      return fail("The manifest lacks its id or does not name the pane's page.");
    const domains = [...r.text.matchAll(/<AppDomain>([^<]+)<\/AppDomain>/g)].map((m) => m[1].trim());
    if (!domains.includes(PORTAL) || !domains.includes(API)) return fail("The manifest no longer lists the portal and the server as its sign-in sites.");
    const all = [...new Set([...r.text.matchAll(/DefaultValue="(https:\/\/[^"]+)"/g)].map((m) => m[1]))];
    const mine = all.filter(ours), bad = await filesAnswer(mine);
    if (bad.length) return fail(many(bad.length, "address", "addresses") + " in the manifest " + (bad.length === 1 ? "does" : "do") + " not answer: " + bad.slice(0, 4).join(", ") + ".");
    return pass("Reads as XML. Its " + many(mine.length, "address", "addresses") + " answer." + (all.length > mine.length ? " " + many(all.length - mine.length, "outside address", "outside addresses") + " not checked." : ""));
  });
  await check(WF, "Pane page ( /word/taskpane.html )", { notice: PANE_DOWN, todo: PANE_FIX },
    () => pageCheck({ path: "/word/taskpane.html", phrase: "Opus Juris Word", loads: ["taskpane.js", "oj-client.js"] }));
  await check(WF, "Sign-in windows of the pane", { notice: "A person clicks Sign in in Word and the small window shows an error, or never comes back.", todo: PANE_FIX }, async () => {
    const bad = await filesAnswer([PORTAL + "/word/signin.html", PORTAL + "/word/signed-in.html"]);
    return bad.length ? fail("Not answering: " + bad.join(", ") + ".") : pass("Both pages answer.");
  });
}

async function connect() {
  const WF = "Connect Claude or ChatGPT";
  await pages(WF);
  const help = {
    notice: "Claude or ChatGPT says it cannot connect to Opus Juris, or never shows the sign-in page.",
    todo: "Read the server's error log. Check PORTAL_URL and the server's own address in its .env, then reload the web app.",
  };
  await check(WF, "Server tells a client where to sign in (1 of 2)", help, async () => {
    const r = await http(API + "/.well-known/oauth-protected-resource");
    const j = r.json;
    if (r.status !== 200) return fail("No answer to the client's first question (" + r.status + ").");
    if (j.resource !== API + "/mcp" || !Array.isArray(j.authorization_servers) || !j.authorization_servers.length) return fail("The answer lacks the server's address or where to sign in.");
    return pass("Names the server and where to sign in.");
  });
  await check(WF, "Server tells a client where to sign in (2 of 2)", help, async () => {
    const r = await http(API + "/.well-known/oauth-authorization-server");
    const j = r.json, need = ["issuer", "authorization_endpoint", "token_endpoint", "registration_endpoint"];
    if (r.status !== 200) return fail("No answer to the client's second question (" + r.status + ").");
    const missing = need.filter((k) => typeof j[k] !== "string" || !j[k].startsWith(API));
    if (missing.length) return fail("The answer lacks: " + missing.join(", ") + ".");
    if (!(j.code_challenge_methods_supported || []).includes("S256")) return fail("The answer does not offer the proof clients must use (S256).");
    return pass("All four addresses are there.");
  });
  await check(WF, "A call with no sign-in is sent to sign in", help, async () => {
    const r = await postJson(API + "/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, { Accept: "application/json, text/event-stream" });
    if (locked(r)) return locked(r);
    const told = r.headers.get("www-authenticate") || "";
    if (r.status !== 401) return fail("Expected 401; the server answered " + r.status + ".");
    return /resource_metadata="https:\/\/api\.opusjuris\.com\//.test(told) ? pass("401, with where to sign in.") : fail("401, but it does not say where to sign in.");
  });
}

async function siteToPortal() {
  const WF = "Website to portal";
  for (const p of SITE_PAGES) {
    await check(WF, "Links on opusjuris.com" + p, {
      notice: "A person clicks Sign in, Start free trial or Get Word on the website and lands on a page that is not found.",
      todo: "Fix the link in the website's page, or put the portal page back, and publish.",
    }, async () => {
      const r = await get(SITE + p);
      if (r.status !== 200) return fail("The website page does not open (" + (r.status || r.error) + ").", "The website page itself is down.", "Look at the last publish of the website and publish again.");
      const links = [...new Set([...r.text.matchAll(/https:\/\/app\.opusjuris\.com[^"'\s<>)\\]*/g)].map((m) => m[0].replace(/&amp;/g, "&").split("#")[0]))];
      if (!links.length) return pass("No link to the portal on this page.");
      const bad = await filesAnswer(links);
      return bad.length ? fail(many(bad.length, "link") + " to the portal " + (bad.length === 1 ? "does" : "do") + " not open: " + bad.slice(0, 4).join(", ") + ".") : pass(many(links.length, "link") + " to the portal, all open.");
    });
  }
}

// ── the inside checks (--inside): the database and the server's files ─────
let pgClient = null, pgFault = "", env = {}, serverEnv = null, serverEnvFault = "";

function loadSecrets() {
  try {
    require(SECRETS_DIR + "/node_modules/dotenv").config({ path: SECRETS_DIR + "/.env", quiet: true });
    env = process.env;
    for (const k of Object.keys(env)) hide(k, env[k]);
    return "";
  } catch (e) { return "the settings file could not be read (" + className(e) + ")"; }
}

// Which database an address names (its project), so two addresses can be compared without printing either.
const dbProject = (u) => (/\/\/postgres\.([a-z0-9]+)[:@]/.exec(String(u || "")) || /@db\.([a-z0-9]+)\.supabase\./.exec(String(u || "")) || [])[1] || "";

// One read-only connection for the whole run: BEGIN READ ONLY at the start, ROLLBACK at the end.
async function dbOpen() {
  try {
    const { Client } = require(SECRETS_DIR + "/node_modules/pg");
    if (!env.SUPABASE_DB_URL) { pgFault = "the database address is not in the settings file"; return; }
    // the counts must come from the database the live server uses, not from another one this computer knows
    let theirs = "";
    try { theirs = dbProject((await settings()).SUPABASE_DB_URL); } catch (e) { /* the server's settings could not be read: said by the checks that need them */ }
    const mine = dbProject(env.SUPABASE_DB_URL);
    if (theirs && mine && theirs !== mine) { pgFault = "this computer's settings name another database than the live server's"; return; }
    const c = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: NET_MS, query_timeout: NET_MS });
    c.on("error", () => {});
    await c.connect();
    await c.query("BEGIN READ ONLY");
    await c.query("SET LOCAL statement_timeout = 15000");
    pgClient = c;
  } catch (e) { pgFault = "the database did not answer (" + className(e) + ")"; }
}
async function dbClose() {
  if (!pgClient) return;
  try { await pgClient.query("ROLLBACK"); } catch (e) { /* nothing was written either way */ }
  try { await pgClient.end(); } catch (e) { /* closed already */ }
  pgClient = null;
}
// A question to the database. A failure tells its class name only, never the driver's words, and leaves the
// connection fit for the next question.
async function ask(sql, params) {
  if (!pgClient) throw new NotChecked(pgFault || "the database is not open");
  try {
    await pgClient.query("SAVEPOINT q");
    const r = await pgClient.query(sql, params || []);
    await pgClient.query("RELEASE SAVEPOINT q");
    return r.rows;
  } catch (e) {
    try { await pgClient.query("ROLLBACK TO SAVEPOINT q"); } catch (e2) { /* the next question says so */ }
    throw new NotChecked("the database refused the question (" + className(e) + ")");
  }
}
class NotChecked extends Error {}
// An inside check that could not look is a WARN that says so, not a fault of the portal.
async function inside(workflow, step, help, fn) {
  await check(workflow, step, help, async () => {
    try { return await fn(); }
    catch (e) {
      if (e instanceof NotChecked) return warn("Not checked: " + e.message + ".", "Nothing by itself: the check could not look.", "Run it again. If it keeps saying this, check C:/dev/agnus-dei/.env and the network on this computer.");
      throw e;
    }
  }, "WARN");
}

// A file of the server's, read through PythonAnywhere's files API.
async function serverFile(pathOnServer) {
  const user = env.PYTHONANYWHERE_USER || "acarkanlaw", token = env.PYTHONANYWHERE_TOKEN;
  if (!token) throw new NotChecked("the server's token is not in the settings file");
  hide("TOKEN", token);
  const where = pathOnServer.startsWith("/") ? pathOnServer : "/home/" + user + "/opusjuris-backend/" + pathOnServer;
  let r;
  try { r = await http("https://www.pythonanywhere.com/api/v0/user/" + user + "/files/path" + where, { headers: { Authorization: "Token " + token }, ms: FILE_MS }); }
  catch (e) { throw new NotChecked("the server's files could not be read: " + why(e)); }
  if (r.status !== 200) throw new NotChecked("the server's files could not be read (" + r.status + ")");
  return r.text;
}
// The server's own settings (its .env), read as the server reads them. Values are never printed.
async function settings() {
  if (serverEnv) return serverEnv;
  if (serverEnvFault) throw new NotChecked(serverEnvFault);
  let text;
  try { text = await serverFile(".env"); } catch (e) { serverEnvFault = e.message; throw e; }
  const out = {};
  for (const line of text.replace(/\r/g, "").split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    const q = /^(["'])([\s\S]*)\1\s*(?:#.*)?$/.exec(v);
    v = q ? q[2] : v.replace(/\s+#.*$/, "").trim();
    out[m[1]] = v;
    hide(m[1], v);
  }
  return (serverEnv = out);
}
const flag = (v) => ["1", "true", "yes", "on"].includes(String(v || "").trim().toLowerCase());

// Signs in to the mail server the way the server does, and leaves. Sends nothing. -> the mail server's
// answer to the sign-in, as a number (235 means accepted).
function mailSignIn(host, port, user, password) {
  return new Promise((resolve, reject) => {
    let sock, buf = "", waiting = null, done = false;
    const timer = setTimeout(() => finish(Object.assign(new Error("timeout"), { name: "TimeoutError" })), 30000);
    function finish(err, value) { if (done) return; done = true; clearTimeout(timer); try { sock.destroy(); } catch (e) { /* gone */ } if (err) reject(err); else resolve(value); }
    function onData(d) {
      buf += d.toString("latin1");
      const lines = buf.split("\r\n");
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
          const reply = { code: Number(lines[i].slice(0, 3)), lines: lines.slice(0, i + 1) };
          buf = lines.slice(i + 1).join("\r\n");
          const w = waiting; waiting = null;
          if (w) w(reply);
          return;
        }
      }
    }
    const wire = (s) => { sock = s; s.on("data", onData); s.on("error", (e) => finish(e)); s.on("close", () => finish(Object.assign(new Error("closed"), { code: "ECONNRESET" }))); };
    const reply = () => new Promise((r) => { waiting = r; onData(Buffer.alloc(0)); });
    const say = (line) => { sock.write(line + "\r\n"); return reply(); };
    const b64 = (s) => Buffer.from(String(s), "utf8").toString("base64");
    (async () => {
      if (port === 465) await new Promise((r) => wire(tls.connect({ host, port, servername: host }, r)));
      else await new Promise((r) => wire(net.connect({ host, port }, r)));
      let a = await reply();
      if (a.code !== 220) return finish(null, { stage: "greeting", code: a.code });
      a = await say("EHLO portal-check.opusjuris.com");
      if (port !== 465) {
        a = await say("STARTTLS");
        if (a.code !== 220) return finish(null, { stage: "encryption", code: a.code });
        const plain = sock; plain.removeAllListeners("data"); plain.removeAllListeners("close");
        await new Promise((r) => wire(tls.connect({ socket: plain, servername: host }, r)));
        a = await say("EHLO portal-check.opusjuris.com");
      }
      const ways = (a.lines.find((l) => /^\d{3}[ -]AUTH[ =]/i.test(l)) || "").toUpperCase();
      if (/\bPLAIN\b/.test(ways) || !/\bLOGIN\b/.test(ways)) a = await say("AUTH PLAIN " + b64("\u0000" + user + "\u0000" + password));
      else {
        a = await say("AUTH LOGIN");
        if (a.code === 334) a = await say(b64(user));
        if (a.code === 334) a = await say(b64(password));
      }
      const code = a.code;
      try { sock.write("QUIT\r\n"); } catch (e) { /* leaving anyway */ }
      finish(null, { stage: "sign-in", code });
    })().catch((e) => finish(e));
  });
}

async function mail() {
  await inside("Mail", "Mail server takes the server's own sign-in", {
    notice: "No email leaves: no sign-in code when the sign-in service's own mail fails, no invitation, no alert to you. People wait for a code that never comes.",
    todo: "Make a new app password for the mailbox, put it in SMTP_PASS in the server's .env, and reload the web app. Then run this check again.",
  }, async () => {
    const s = await settings();
    const host = s.SMTP_HOST || "", port = parseInt(s.SMTP_PORT || "587", 10) || 587, user = (s.SMTP_USER || "").trim(), password = s.SMTP_PASS || "";
    const unset = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter((k) => !s[k]);
    if (unset.length) return fail("Not set on the server: " + unset.join(", ") + ". The server sends no email at all.");
    let a;
    try { a = await mailSignIn(host, port, user, password); }
    catch (e) { return warn("Not checked: the mail server could not be reached from this computer (" + why(e) + ").", "Nothing by itself: the check could not look.", "Run it again. If it keeps saying this, try from another network."); }
    if (a.stage === "sign-in" && a.code === 235) return pass("Accepted. Nothing was sent.");
    if (a.stage === "sign-in") return fail("The mail server REFUSED the sign-in (answer " + a.code + ").");
    return warn("The mail server stopped at the " + a.stage + " step (answer " + a.code + ").");
  });
  await inside("Mail", "Invitation emails are switched on", {
    notice: "A person who shares their tokens is told the invitation was made but not emailed, and must pass the link on by hand.",
    todo: "When invitations should go by email, set WORD_ADDIN_MAIL_ON in the server's .env and reload the web app.",
  }, async () => {
    const s = await settings();
    if (!flag(s.WORD_ADDIN_ON)) return skipped("Word is off on the server.");
    return flag(s.WORD_ADDIN_MAIL_ON) ? pass("On.") : warn("Off: no invitation email is sent. The person who invites is handed a link to pass on.");
  });
}

const CODE_ACTIONS = ["code-sent", "code-failed", "member-code-sent", "member-code-failed", "member-connect-code-sent", "member-connect-code-failed"];

async function signInCodes() {
  const WF = "Sign-in codes";
  await inside(WF, "Codes reach people", {
    notice: "A person asks for a sign-in code and no email comes. They cannot sign in, register, or connect Word, Claude or ChatGPT.",
    todo: "Run the Mail check. Then look at the sign-in service's email settings (Authentication, SMTP) and the server's error log for the hour of the failure.",
  }, async () => {
    const n = (await ask(
      "SELECT count(*) FILTER (WHERE action LIKE '%code-sent' AND at > now() - interval '24 hours')::int AS sent_day, " +
      "count(*) FILTER (WHERE action LIKE '%code-failed' AND at > now() - interval '24 hours')::int AS failed_day, " +
      "count(*) FILTER (WHERE action LIKE '%code-sent')::int AS sent_week, count(*) FILTER (WHERE action LIKE '%code-failed')::int AS failed_week " +
      "FROM portal_account_log WHERE at > now() - interval '7 days' AND action = ANY($1)", [CODE_ACTIONS]))[0];
    const last = (await ask("SELECT (action LIKE '%code-failed') AS failed, EXTRACT(EPOCH FROM now() - at)::bigint AS ago FROM portal_account_log " +
      "WHERE action = ANY($1) ORDER BY at DESC LIMIT 1", [CODE_ACTIONS]))[0];
    const counts = "24 hours: " + n.sent_day + " sent, " + n.failed_day + " failed. 7 days: " + n.sent_week + " sent, " + n.failed_week + " failed.";
    if (!last) return pass(counts + " No code was ever asked for.");
    const latest = " The latest one " + (last.failed ? "FAILED" : "was sent") + ", " + ago(last.ago) + ".";
    if (last.failed) return fail(counts + latest);
    if (n.failed_week > 0) return warn(counts + latest, "Some people who asked for a code this week did not get one. The latest code did go out.", "Nothing if the cause was fixed since. Otherwise run the Mail check and read the server's error log for the hour of the failure.");
    return pass(counts + latest);
  });

  await inside(WF, "Last time someone signed in", {
    notice: "Nothing by itself. A long silence after codes were sent can mean the codes do not arrive.",
    todo: "If codes were sent and nobody signed in after, ask one person whether the email came, and do the walkthrough.",
  }, async () => {
    const a = (await ask("SELECT EXTRACT(EPOCH FROM now() - max(created_at))::bigint AS ago FROM portal_mcp_sessions"))[0];
    const b = (await ask("SELECT EXTRACT(EPOCH FROM now() - max(at))::bigint AS ago FROM portal_account_log WHERE action IN ('overview', 'member-overview') AND at > now() - interval '180 days'"))[0];
    const say = (x) => (x && x.ago !== null && x.ago !== undefined ? ago(x.ago) : "none on record");
    return pass("Claude, ChatGPT or Word: " + say(a) + ". An account page, signed in: " + say(b) + ".");
  });
}

async function lawLibrary() {
  const WF = "Law library";
  const help = {
    notice: "Every member and every Word user gets an error in place of a citation check, a search or an opinion.",
    todo: "Look at the licence row of " + MEMBERS_DOMAIN + " in the licenses table: it must be there, active and not expired. Then read the library's own log.",
  };
  await inside(WF, "Members' licence is active and in date", help, async () => {
    const r = (await ask("SELECT status, (expires_at IS NOT NULL AND expires_at <= now()) AS expired, " +
      "CASE WHEN expires_at IS NULL THEN NULL ELSE EXTRACT(EPOCH FROM expires_at - now())::bigint END AS left_s FROM licenses WHERE domain = $1", [MEMBERS_DOMAIN]))[0];
    if (!r) return fail("There is NO licence row for the members' account: the library refuses every member.");
    if (String(r.status) !== "active") return fail("The licence row is there but is not active.");
    if (r.expired) return fail("The licence has expired.");
    if (r.left_s !== null && Number(r.left_s) < 14 * 86400) return warn("Active, but it expires in " + many(Math.max(0, Math.floor(Number(r.left_s) / 86400)), "day") + ".", "In a few days every member and Word user will be refused by the library.", "Move the licence's end date forward now.");
    return pass("Active." + (r.left_s === null ? " No end date." : " " + many(Math.floor(Number(r.left_s) / 86400), "day") + " left."));
  });
  await inside(WF, "Library answers a citation for the members' account", help, async () => {
    // asked as the server asks: its own address and key, from its own settings
    const s = await settings(), url = s.SUPABASE_URL, key = s.SUPABASE_SERVICE_KEY || s.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return fail("The server's settings lack the library's address or key: it cannot ask the library at all.");
    let last = "";
    for (let i = 0; i < 2; i++) {
      if (i) await new Promise((r) => setTimeout(r, 25000));      // one more try: the library may be waking up
      try {
        const r = await http(String(url).replace(/\/+$/, "") + "/functions/v1/corpus", {
          method: "POST", ms: 40000,
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "x-corpus-server": "1", "x-corpus-domain": MEMBERS_DOMAIN },
          body: JSON.stringify({ fn: "validateText", args: { text: CITATION }, client: "opus-juris-mcp" }),
        });
        if (r.json.ok === true) return pass("Answered" + (i ? " on the second try." : "."));
        const code = r.json.error && typeof r.json.error.code === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(r.json.error.code) ? r.json.error.code : "";
        last = "answer " + r.status + (code ? ", reason " + code : "");
      } catch (e) { last = why(e); }
    }
    return fail("The library REFUSED or did not answer, twice (" + last + ").");
  });
}

async function agreements() {
  const WF = "Agreements and prices";
  await inside(WF, "Membership agreement: site and server name one version", {
    notice: "A new person ticks the agreement box, clicks Continue, and is refused. Nobody can register for the membership.",
    todo: "Make the three agree: TERMS_VERSION in member/member.js, the version on the agreement page, and TERMS_VERSION in the server's members.py.",
  }, async () => {
    const js = await get(PORTAL + "/member/member.js"), page = await get(PORTAL + "/agreement/");
    const site = (/TERMS_VERSION\s*=\s*["']([^"']+)["']/.exec(js.text) || [])[1] || "";
    const shown = (/<span id="v">([^<]+)<\/span>/.exec(page.text) || [])[1] || "";
    const server = (/^TERMS_VERSION\s*=\s*["']([^"']+)["']/m.exec(await serverFile("members.py")) || [])[1] || "";
    if (!site || !server) return fail("Could not find the version " + (!site ? "in the site's script" : "in the server's file") + ".");
    if (site !== server) return fail("The site sends " + site + "; the server expects " + server + ".");
    if (shown && shown.trim() !== server) return warn("Site and server agree on " + server + ", but the agreement page shows " + shown.trim() + ".", "A person reads one version and accepts another.", "Put the right version on the agreement page.");
    return pass("All say " + server + ".");
  });
  await inside(WF, "Membership offer: the sign-up page and the server agree", {
    notice: "The sign-up page promises a trial length or a price that is not what the person gets.",
    todo: "Make them agree: the days and the price on join/index.html, and TRIAL_DAYS and MONTHLY_USD in the server's members.py.",
  }, async () => {
    const page = await get(PORTAL + "/join/"), py = await serverFile("members.py");
    const days = (/<span id="trial">(\d+)<\/span>/.exec(page.text) || [])[1], price = (/<span id="price">\$(\d+)<\/span>/.exec(page.text) || [])[1];
    const sDays = (/^TRIAL_DAYS\s*=\s*(\d+)/m.exec(py) || [])[1], sPrice = (/^MONTHLY_USD\s*=\s*(\d+)/m.exec(py) || [])[1];
    if (!days || !price || !sDays || !sPrice) return warn("Could not read the numbers to compare.");
    if (days !== sDays || price !== sPrice) return fail("The page says " + days + " days, then $" + price + " a month; the server gives " + sDays + " days, then $" + sPrice + ".");
    return pass("Both say " + days + " days free, then $" + price + " a month.");
  });
}

async function wordTrials() {
  await inside("Word: trials", "People whose trial ends can pay", {
    notice: "A person's trial ends, every tool in Word stops, and the Buy tokens button says buying is not open yet. They cannot go on, and they cannot pay you.",
    todo: "Open buying (WORD_ADDIN_PAY_ON in the server's .env, then reload the web app), or write to these people before their trial ends.",
  }, async () => {
    let days = offer ? Number(offer.trial_days) || 0 : null, open = offer ? offer.buying_open === true : null;
    if (days === null) { const s = await settings(); days = flag(s.WORD_ADDIN_ON) && Number(s.WORD_ADDIN_FREE_TOKENS) > 0 ? parseInt(s.WORD_ADDIN_TRIAL_DAYS || "0", 10) || 0 : 0; open = flag(s.WORD_ADDIN_ON) && flag(s.WORD_ADDIN_PAY_ON); }
    // The trial's end, as word_addin.py works it out: the days, in hours, after the moment the free token was given.
    const n = (await ask(
      "WITH w AS (SELECT wl.id, MIN(g.at) FILTER (WHERE g.source = 'free') AS free_at, count(*) FILTER (WHERE g.source IN ('stripe', 'owner')) AS bought " +
      "FROM word_wallets wl LEFT JOIN word_wallet_grants g ON g.wallet_id = wl.id WHERE wl.kind = 'person' GROUP BY wl.id), " +
      "e AS (SELECT w.*, CASE WHEN $1::int > 0 THEN w.free_at + $1::int * interval '1 hour' END AS ends_at FROM w) " +
      "SELECT count(*) FILTER (WHERE free_at IS NOT NULL)::int AS started, " +
      "count(*) FILTER (WHERE bought = 0 AND ends_at > now())::int AS running, " +
      "count(*) FILTER (WHERE bought = 0 AND ends_at > now() AND ends_at <= now() + interval '3 days')::int AS soon, " +
      "count(*) FILTER (WHERE bought = 0 AND ends_at <= now())::int AS ended FROM e", [days * 24]))[0];
    if (!days) return pass(many(n.started, "trial") + " started. Trials have no end date now.");
    const counts = many(n.started, "trial") + " started; " + n.running + " running; " + n.soon + " end in the next 3 days; " + n.ended + " ended with nothing bought.";
    if (!open && (n.soon > 0 || n.ended > 0)) return fail(counts + " Buying is CLOSED: people whose trial ends cannot pay.");
    return pass(counts + (open ? " Buying is open." : " Buying is closed, but nobody is waiting to pay."));
  });
}

async function bookkeeping() {
  const WF = "Word: bookkeeping";
  await inside(WF, "No balance is below zero", {
    notice: "Usually nothing. A balance below zero means a person used more than they paid for.",
    todo: "A small amount below zero can happen when a call was already running as the balance ran out. If it is large or there are many, look at that balance's usage rows.",
  }, async () => {
    const days = offer ? Number(offer.trial_days) || 0 : 0;
    // The balance, as account() in word_addin.py works it out: bought tokens, plus the free ones that count, less what was used.
    const n = (await ask(
      "WITH g AS (SELECT wallet_id, COALESCE(SUM(tokens), 0) AS granted, COALESCE(SUM(tokens) FILTER (WHERE source = 'free'), 0) AS free, " +
      "MIN(at) FILTER (WHERE source = 'free') AS free_at FROM word_wallet_grants GROUP BY wallet_id), " +
      "t AS (SELECT wl.id, COALESCE(g.granted, 0) AS granted, GREATEST(COALESCE(g.free, 0), 0) AS free, g.free_at, " +
      "CASE WHEN $1::int > 0 THEN g.free_at + $1::int * interval '1 hour' END AS ends_at FROM word_wallets wl LEFT JOIN g ON g.wallet_id = wl.id), " +
      "u AS (SELECT t.id, t.granted, t.free, (t.ends_at IS NOT NULL AND now() >= t.ends_at) AS ended, " +
      "COALESCE((SELECT SUM(x.tokens) FROM word_usage x WHERE x.wallet_id = t.id), 0) AS used, " +
      "COALESCE((SELECT SUM(x.tokens) FROM word_usage x WHERE x.wallet_id = t.id AND x.at >= t.free_at AND (t.ends_at IS NULL OR x.at < t.ends_at)), 0) AS in_trial FROM t) " +
      "SELECT count(*)::int AS wallets, count(*) FILTER (WHERE (granted - free) + (CASE WHEN ended THEN LEAST(free, GREATEST(in_trial, 0)) ELSE free END) - used < 0)::int AS below FROM u", [days * 24]))[0];
    return n.below > 0 ? warn(many(n.below, "balance") + " of " + n.wallets + " " + (n.below === 1 ? "is" : "are") + " below zero.") : pass(many(n.wallets, "balance") + ", none below zero.");
  });
  await inside(WF, "Everyone who has Word on their own has a balance", {
    notice: "The person signs in from Word and is told they have no balance, and their free token cannot be given.",
    todo: "Find the people with the Word product, not invited, and no wallet row; make the missing wallet by hand, or ask them to sign up again on the sign-up page.",
  }, async () => {
    const n = (await ask(
      "SELECT count(*)::int AS people, count(*) FILTER (WHERE p.source IS DISTINCT FROM 'invitation' " +
      "AND NOT EXISTS (SELECT 1 FROM word_wallet_people wp WHERE wp.member_id = p.member_id AND wp.removed_at IS NULL) " +
      "AND NOT EXISTS (SELECT 1 FROM word_wallets w WHERE w.holder_member_id = p.member_id AND w.kind = 'person'))::int AS missing " +
      "FROM member_products p WHERE p.product = 'word' AND p.ended_at IS NULL"))[0];
    return n.missing > 0 ? warn(many(n.missing, "person", "people") + " of " + n.people + " with Word " + (n.missing === 1 ? "has" : "have") + " no balance of their own.") : pass(many(n.people, "person", "people") + " with Word; none without a balance.");
  });
  await inside(WF, "The free token was given once only", {
    notice: "Nothing for the customer. Someone was given the free token twice: once is the rule, for each person and each computer.",
    todo: "Look at the free rows of word_wallet_grants for the doubles, and check the two indexes of migration 299 are still in place.",
  }, async () => {
    const n = (await ask(
      "SELECT (SELECT count(*) FROM word_wallet_grants WHERE source = 'free')::int AS given, " +
      "(SELECT count(*) FROM (SELECT member_id FROM word_wallet_grants WHERE source = 'free' AND member_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) a)::int AS people, " +
      "(SELECT count(*) FROM (SELECT machine_id FROM word_wallet_grants WHERE source = 'free' AND COALESCE(machine_id, '') <> '' GROUP BY 1 HAVING count(*) > 1) b)::int AS computers"))[0];
    return n.people > 0 || n.computers > 0 ? warn("Given more than once: to " + many(n.people, "person", "people") + " and on " + many(n.computers, "computer") + ".") : pass(many(n.given, "free token") + " given, none twice.");
  });
}

// The server's error log: counts, and the class names of the errors. Never a line's words.
const NOTE_KINDS = { "accounts": "accounts", "sign-in code": "sign-in codes", "mcp": "Claude and ChatGPT", "addin": "Word", "member": "members" };

async function serverErrors() {
  const WF = "Server errors";
  let lines = null, fault = "";
  async function read() {
    if (lines || fault) return;
    try {
      const stamp = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d),\d+: ?/;
      const cut = Date.now() - 86400000;
      const parse = (text) => { let at = 0; return text.split(/\r?\n/).map((l) => { const m = stamp.exec(l); if (m) at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]); return { at, body: m ? l.slice(m[0].length) : l }; }); };
      let all = parse(await serverFile("/var/log/api.opusjuris.com.error.log"));
      const first = all.find((l) => l.at);
      // the log starts a new file now and then: when this one is younger than a day, the one before it is read too
      if (first && first.at > cut) { try { all = parse(await serverFile("/var/log/api.opusjuris.com.error.log.1")).concat(all); } catch (e) { /* there is none */ } }
      lines = all.filter((l) => l.at >= cut);
    } catch (e) { fault = e instanceof NotChecked ? e.message : why(e); }
  }
  await inside(WF, "Crashes in the last 24 hours", {
    notice: "Someone saw \"Something went wrong\" in place of what they asked for.",
    todo: "Open the server's error log (PythonAnywhere, Web tab) at the time shown and read what failed.",
  }, async () => {
    await read();
    if (fault) throw new NotChecked(fault);
    const classes = {}; let n = 0;
    for (let i = 0; i < lines.length; i++) {
      if (!/^Traceback \(most recent call last\)/.test(lines[i].body)) continue;
      n++;
      let name = "unknown";
      for (let k = i + 1; k < Math.min(lines.length, i + 80); k++) {
        const b = lines[k].body;
        if (/^Traceback \(most recent call last\)/.test(b)) break;
        if (/^\s/.test(b) || !b || /^(During handling|The above exception)/.test(b)) continue;
        const m = /^((?:[A-Za-z_]\w*\.)*[A-Z]\w*)(?::|$)/.exec(b);
        if (m) name = m[1].split(".").pop();
        break;
      }
      classes[name] = (classes[name] || 0) + 1;
    }
    return n ? warn(many(n, "crash", "crashes") + ": " + Object.entries(classes).map(([k, v]) => k + " x" + v).join(", ") + ".") : pass("None.");
  });
  await inside(WF, "Warnings the server wrote in the last 24 hours", {
    notice: "Often nothing. Each one is a step that did not go as planned: an email that did not go, a service that did not answer, a payment that did not match.",
    todo: "Open the server's error log (PythonAnywhere, Web tab) and read the lines of the last day. Lines about sign-in codes mean the sign-in service's own mail failed and the firm's mailbox was tried.",
  }, async () => {
    await read();
    if (fault) throw new NotChecked(fault);
    const kinds = {}; let n = 0;
    for (const l of lines) {
      const m = /^([a-z][a-z -]{1,20}):/.exec(l.body);
      if (!m) continue;
      n++;
      const kind = NOTE_KINDS[m[1]] || "other";      // our own names for the kinds: never the line's words
      kinds[kind] = (kinds[kind] || 0) + 1;
    }
    return n ? warn(many(n, "warning") + ": " + Object.entries(kinds).map(([k, v]) => k + " x" + v).join(", ") + ".") : pass("None.");
  });
}

async function serverDownload() {
  await inside("Word: download", "Download address the member page hands out", {
    notice: "A person clicks Download on their page and gets a page that is not found.",
    todo: "Set WORD_ADDIN_DOWNLOAD_URL in the server's .env to the installer's address on the portal site, and reload the web app.",
  }, async () => {
    const s = await settings(), url = (s.WORD_ADDIN_DOWNLOAD_URL || "").trim();
    if (!url) return fail("The server has no download address set: the member page says the installer is not ready.");
    if (!ours(url)) return warn("The address is on an outside site, which this check does not visit.", "Nothing known: the address was not tried.", "Open the Download button on a member page by hand, or move the installer to the portal site.");
    const r = await get(url);
    return r.status === 200 && r.buf.length > 300 * 1024 ? pass("Answers (" + short(url) + ", " + Math.round(r.buf.length / 1024) + " KB).") : fail("Does not answer with an installer (" + (r.status || r.error) + ").");
  });
}

// ── the weekly check (--deep): the connect flow, up to the emailed code ───
async function deep() {
  const WF = "Connect flow (weekly)";
  const flows = [
    { name: "Word", scope: "word", back: PORTAL + "/word/signed-in.html", product: "word" },
    { name: "Claude or ChatGPT", scope: "mcp offline_access", back: PORTAL + "/connect/", product: undefined },
  ];
  for (const f of flows) {
    await check(WF, f.name + ": from Connect to the sign-in page", {
      notice: "A person clicks Sign in (in Word, Claude or ChatGPT) and never reaches the page that asks for their email.",
      todo: "Read the server's error log. Check PORTAL_URL in the server's .env and that /connect/ is published.",
    }, async () => {
      const d = (await http(API + "/.well-known/oauth-authorization-server")).json;
      if (!d.registration_endpoint || !d.authorization_endpoint) return fail("The server does not say where a client registers.");
      const reg = await postJson(d.registration_endpoint, { client_name: CLIENT_NAME, redirect_uris: [f.back], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: f.scope });
      if (reg.status !== 201 || typeof reg.json.client_id !== "string") return fail("The server did not register the client (" + reg.status + ").");
      const challenge = crypto.createHash("sha256").update(crypto.randomBytes(32).toString("base64url")).digest("base64url");
      const u = new URL(d.authorization_endpoint);
      for (const [k, v] of Object.entries({ response_type: "code", client_id: reg.json.client_id, redirect_uri: f.back, scope: f.scope, state: "portal-check", code_challenge: challenge, code_challenge_method: "S256" })) u.searchParams.set(k, v);
      const a = await http(u.href, { redirect: "manual" });
      const to = a.headers.get("location") || "";
      if (a.status !== 302 || !to.startsWith(PORTAL + "/connect/")) return fail("The person is not sent to the portal's sign-in page (" + a.status + ").");
      const req = (/[?#&]req=([^&#]+)/.exec(to) || [])[1];
      if (!req) return fail("The sign-in page is given no request to work on.");
      const info = await postJson(API + "/api/connect/info", { req: decodeURIComponent(req) }, { Origin: PORTAL });
      if (info.status !== 200 || info.json.ok !== true) return fail("The sign-in page cannot read the request (" + info.status + ").");
      if (info.json.client !== CLIENT_NAME) return fail("The sign-in page is told the wrong name for who is asking.");
      if (info.json.product !== f.product) return fail(f.product ? "The sign-in page is not told this sign-in is for Word." : "The sign-in page is told this sign-in is for another product.");
      return pass("Registered, sent to /connect/, and the page is told who asks" + (f.product ? " and that it is for Word." : "."));
    });
  }
}

// ── the run ───────────────────────────────────────────────────────────────
function table() {
  const head = ["Workflow", "Step", "Result", "Detail"];
  const cells = rows.map((r) => [r.workflow, r.step, r.result, r.detail]);
  const w = [0, 1, 2].map((i) => Math.max(head[i].length, ...cells.map((c) => c[i].length)));
  const line = (c) => c[0].padEnd(w[0]) + "  " + c[1].padEnd(w[1]) + "  " + c[2].padEnd(w[2]) + "  " + c[3];
  return [line(head), line(w.map((n) => "-".repeat(n)).concat(["-".repeat(6)])), ...cells.map(line)].join("\n");
}
function stamp(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

async function main() {
  const unknown = [...ARGS].filter((a) => !KNOWN.includes(a));
  if (ARGS.has("--help") || unknown.length) {
    console.log((unknown.length ? "Not understood: " + unknown.join(" ") + "\n\n" : "") + "node scripts/portal-check/check.js [--inside] [--deep] [--json] [--skip-doors]\nSee scripts/portal-check/README.md.");
    process.exitCode = unknown.length ? 2 : 0;
    return;
  }
  const started = new Date();
  const mode = ["outside"].concat(INSIDE ? ["inside"] : [], DEEP ? ["deep"] : []).join(" + ");

  await base();
  await firmDoor();
  await register();
  await memberDoor();
  await wordOffer();
  await wordDownload();
  await wordPane();
  await connect();
  await siteToPortal();

  if (INSIDE) {
    const fault = loadSecrets();
    if (fault) pgFault = serverEnvFault = fault;
    else await dbOpen();
    try {
      await serverDownload();
      await mail();
      await signInCodes();
      await lawLibrary();
      await agreements();
      await wordTrials();
      await bookkeeping();
      await serverErrors();
    } finally { await dbClose(); }
  }
  if (DEEP) await deep();

  const n = { PASS: 0, WARN: 0, FAIL: 0, SKIPPED: 0 };
  for (const r of rows) n[r.result] = (n[r.result] || 0) + 1;
  const seconds = Math.round((Date.now() - started.getTime()) / 1000);
  const title = "Opus Juris portal check, " + started.toString().slice(0, 21) + " (" + mode + (SKIP_DOORS ? ", doors left out" : "") + ")";
  const count = rows.length + " checks in " + seconds + " seconds: " + n.PASS + " passed, " + n.WARN + " warnings, " + n.FAIL + " failed, " + n.SKIPPED + " skipped.";
  const trouble = rows.filter((r) => r.result === "WARN" || r.result === "FAIL");
  const notes = trouble.map((r) => r.result + ": " + r.workflow + ", " + r.step + "\n  " + r.detail + "\n  What a customer would notice: " + r.notice + "\n  What to do: " + r.todo).join("\n\n");
  const verdict = n.FAIL ? "RESULT: " + many(n.FAIL, "check") + " FAILED. Something a customer needs is not working." : n.WARN ? "RESULT: nothing failed. " + many(n.WARN, "warning") + " to read." : "RESULT: all is well.";
  const text = [title, "", table(), "", count, verdict].concat(trouble.length ? ["", notes] : []).join("\n") + "\n";

  let reportPath = "";
  try {
    fs.mkdirSync(REPORTS, { recursive: true });
    reportPath = path.join(REPORTS, "portal-check-" + stamp(started) + ".txt");
    fs.writeFileSync(reportPath, text, "utf8");
  } catch (e) { reportPath = ""; }

  if (JSON_OUT) {
    console.log(JSON.stringify({ ran_at: started.toISOString(), mode, doors_left_out: SKIP_DOORS, seconds, counts: n, report: reportPath,
      checks: rows.map((r) => (r.result === "WARN" || r.result === "FAIL" ? r : { workflow: r.workflow, step: r.step, result: r.result, detail: r.detail })) }, null, 2));
  } else {
    console.log(text + "\n" + (reportPath ? "Report saved: " + reportPath : "The report could not be saved."));
  }
  process.exitCode = n.FAIL ? 1 : 0;
}

main().catch((e) => { console.log("The check stopped before it finished (" + className(e) + ")."); process.exitCode = 1; });
