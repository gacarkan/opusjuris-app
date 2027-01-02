"use strict";
// The Join page and the member's page in jsdom, with everything outside the page stubbed: the sign-in service
// (window.supabase), the payment form (window.Stripe) and the back end (window.fetch). No call leaves this machine.
// open() gives a page to act on; shape() writes what a person would see of it, for comparing one page with another.
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require(path.join(process.env.OPUS_APP_DIR || "C:/dev/agnus-dei", "node_modules", "jsdom"));

const ROOT = path.join(__dirname, "..", "..");
const BASE = path.join(__dirname, "baseline");
const API = "https://api.test";
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");
const TERMS_FILE = read(ROOT, "agreement", "word-terms.html");
const TERMS_VERSION = /<meta\s+name="oj-terms-version"\s+content="([^"]*)"/.exec(TERMS_FILE)[1];

// The pages as they were before Opus Juris Word (commit 061d922), kept as text beside this file.
const SOURCES = {
  now: {
    html: (page) => read(ROOT, page, "index.html"),
    scripts: () => [read(ROOT, "member", "forms.js"), read(ROOT, "member", "word.js"), read(ROOT, "member", "member.js")],
  },
  before: {
    html: (page) => read(BASE, page + ".index.html.txt"),
    scripts: () => [read(BASE, "forms.js.txt"), read(BASE, "member.js.txt")],
  },
};

const tick = (ms) => new Promise((done) => setTimeout(done, ms || 0));

/** open({ page, which, search, hash, session, server, storage, stripe, go })
 *  page     "join" or "member"
 *  which    "now" (the working files) or "before" (the baseline)
 *  session  { email } when the person is already signed in in this tab
 *  server   (path, body, headers) => { status, json } | "offline" ; path is "/api/..."
 *  code     the emailed code the sign-in service takes (default "123456")
 */
async function open(o) {
  const src = SOURCES[o.which || "now"];
  const seen = { calls: [], navigations: 0, gone: [], errors: [], other: [] };
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => { if (/navigation/i.test(String(e && e.message))) seen.navigations += 1; else seen.errors.push(String(e && (e.stack || e.message))); });
  vc.on("error", (m) => seen.errors.push(String(m)));
  const dom = new JSDOM(src.html(o.page), {
    url: "https://app.opusjuris.com/" + o.page + "/" + (o.search || "") + (o.hash || ""),
    runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc,
  });
  const w = dom.window;
  Object.entries(o.storage || {}).forEach(([k, v]) => w.sessionStorage.setItem(k, v));
  w.BILLING_CONFIG = { supabaseUrl: "https://auth.test", supabaseAnonKey: "anon", apiBase: API, stripePublishableKey: o.stripe === false ? "" : "pk_test_stub" };
  // the sign-in service
  let session = o.session ? { access_token: "tok-" + o.session.email, user: { email: o.session.email } } : null;
  w.supabase = { createClient: () => ({ auth: {
    getSession: async () => ({ data: { session } }),
    verifyOtp: async ({ email, token }) => {
      if (token !== (o.code || "123456")) return { data: null, error: { message: "bad" } };
      session = { access_token: "tok-" + email, user: { email } };
      return { data: { session }, error: null };
    },
    signOut: async () => { session = null; return {}; },
  } }) };
  // the payment form, inside the page
  w.Stripe = () => ({ initEmbeddedCheckout: async (opts) => { seen.checkout = opts; return { mount() {}, destroy() {} }; } });
  // the back end
  const answer = (status, json, text) => ({ ok: status >= 200 && status < 300, status,
    json: async () => { if (json === undefined) throw new Error("not JSON"); return json; }, text: async () => (text !== undefined ? text : JSON.stringify(json)) });
  w.fetch = async (url, init) => {
    url = String(url);
    if (/word-terms\.html$/.test(url)) { seen.other.push(url); return o.termsFile === false ? answer(404, undefined, "") : answer(200, undefined, o.termsFile || TERMS_FILE); }
    if (url.indexOf(API + "/api/") !== 0) { seen.other.push(url); throw new Error("a call left the page: " + url); }
    const p = url.slice(API.length), body = init && init.body ? JSON.parse(init.body) : {}, headers = (init && init.headers) || {};
    seen.calls.push([p, body, headers.Authorization || ""]);
    const r = await o.server(p, body, headers, { email: session ? session.user.email : "" });
    if (r === "offline") throw new TypeError("Failed to fetch");
    if (!r) return answer(404, { ok: false, error: "Not found." });
    return answer(r.status || 200, r.json, r.text);
  };
  // what jsdom leaves out
  if (!w.HTMLDialogElement.prototype.showModal) {
    w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    w.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new w.Event("close")); };
  }
  w.Element.prototype.scrollIntoView = function () {};
  Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async (t) => { seen.copied = t; } }, configurable: true });
  const scripts = src.scripts();
  for (let i = 0; i < scripts.length; i++) {
    w.eval(scripts[i]);
    // the one place word.js leaves the page from: the address is kept, and nothing is loaded
    if (w.OJWord && !w.OJWord.__held) { w.OJWord.__held = true; w.OJWord.go = (u) => { seen.gone.push(String(u)); }; }
  }
  const h = {
    window: w, document: w.document, seen,
    $: (id) => w.document.getElementById(id),
    settle: async (n) => { for (let i = 0; i < (n || 12); i++) await tick(0); },
    type(id, value) { const el = h.$(id); el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); },
    tick_(id, on) { const el = h.$(id); el.checked = on !== false; el.dispatchEvent(new w.Event("change", { bubbles: true })); },
    click(el) { el = typeof el === "string" ? h.$(el) : el; if (!el) throw new Error("nothing to click"); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); },
    submit(id) { h.$(id).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); },
    async code(digits) {
      const boxes = [...h.$("code-row").querySelectorAll("input")];
      String(digits).split("").forEach((d, i) => { boxes[i].value = d; boxes[i].dispatchEvent(new w.Event("input", { bubbles: true })); });
      await h.settle();
    },
    // the question forms.js asks in place of confirm(): answer it
    async answer(yes) {
      const d = w.document.querySelector("dialog.ask");
      if (!d) throw new Error("no question is open");
      h.click(d.querySelectorAll(".ask-row button")[yes ? 1 : 0]);
      await h.settle();
    },
    calls: (re) => seen.calls.filter((c) => (re ? re.test(c[0]) : true)),
    text: (el) => String((typeof el === "string" ? h.$(el) : el).textContent || "").replace(/\s+/g, " ").trim(),
    shown(el) { el = typeof el === "string" ? h.$(el) : el; for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (e.classList.contains("hidden") || e.hasAttribute("hidden")) return false; return !!el; },
    shape: () => shape(w.document.body),
    close: () => w.close(),
  };
  await h.settle();
  return h;
}

// What a person would see: every element that is drawn, with what it is and what it says. An element with the
// class "hidden" or the hidden attribute, and all inside it, is left out, as the styles leave it out.
const SKIP = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "SOURCE"]);
const ATTRS = ["id", "href", "type", "for", "role", "placeholder", "disabled", "required", "maxlength", "autocomplete", "inputmode", "target", "rel", "title", "open", "data-extra", "data-default", "data-remove"];
function shape(el, depth) {
  depth = depth || 0;
  if (el.nodeType === 3) { const t = el.textContent.replace(/\s+/g, " ").trim(); return t ? "  ".repeat(depth) + JSON.stringify(t.replace(/in \d+s/, "in Ns")) + "\n" : ""; }
  if (el.nodeType !== 1 || SKIP.has(el.tagName)) return "";
  if (el.classList.contains("hidden") || el.hasAttribute("hidden")) return "";
  const attrs = ATTRS.filter((a) => el.hasAttribute(a)).map((a) => a + "=" + JSON.stringify(el.getAttribute(a)));
  [...el.attributes].filter((a) => /^aria-/.test(a.name)).forEach((a) => attrs.push(a.name + "=" + JSON.stringify(a.value)));
  if (el.tagName === "INPUT" || el.tagName === "SELECT") attrs.push("value=" + JSON.stringify(el.value), el.checked ? "checked" : "");
  let out = "  ".repeat(depth) + el.tagName.toLowerCase() + (el.className ? "." + [...el.classList].sort().join(".") : "") + " " + attrs.filter(Boolean).join(" ") + "\n";
  el.childNodes.forEach((c) => { out += shape(c, depth + 1); });
  return out;
}

// ── a back end for the MCP's own pages, as it answers today ──
const AREAS = ["General Practice", "Appellate", "Family Law", "Tax"];
function overview(kind, more) {
  const base = { ok: true, email: "max@zztest.test", name: "Max Member", monthly_usd: 95, practice_areas: ["Family Law"], practice_area_choices: AREAS,
    trial_days: 7, trial_used: false, cards: [], default_card: null, invoices: [], billing_ready: true, mcp_url: "https://api.test/mcp", plan: "mcp", extras: [], blocked: "" };
  const kinds = {
    active: { status: "active", serving: true, standing: "Active.", trial_used: true, next_charge: 1800000000, cancel_at_period_end: false, default_card: "pm_1",
      cards: [{ id: "pm_1", brand: "visa", last4: "4242", exp_month: 4, exp_year: 2030, expired: false }, { id: "pm_2", brand: "mastercard", last4: "4444", exp_month: 1, exp_year: 2029, expired: false }],
      invoices: [{ number: "INV-1", created: 1790000000, amount: 9500, paid: true, status: "paid", url: "https://pay.test/inv1" }] },
    pending: { status: "pending", serving: false, standing: "Add a card to start your free trial." },
    past_due: { status: "past_due", serving: true, standing: "Your last payment did not go through. Add or choose another card.", trial_used: true, next_charge: 1800000000,
      default_card: "pm_1", cards: [{ id: "pm_1", brand: "visa", last4: "4242", exp_month: 4, exp_year: 2030, expired: false }] },
    blocked: { status: "active", serving: false, standing: "Active.", blocked: "Your account is suspended while we review unusual use.", block: "suspended", blocked_on: 1795000000 },
  };
  return Object.assign(base, kinds[kind], more || {});
}
/** The members' routes as they answer today. kind: which member signs in. wordOff: how the add-in's question is answered while it is off. */
function mcpServer(kind, wordOff) {
  return (p, body) => {
    if (p.indexOf("/api/addin/") === 0) {
      if (wordOff === "offline") return "offline";
      if (wordOff === "says-off") return { status: 200, json: { ok: true, on: false } };
      if (wordOff === "no-word") return { status: 200, json: { ok: true } };
      if (wordOff === "not-json") return { status: 200, json: undefined, text: "<html>" };
      if (wordOff === "error") return { status: 500, json: { ok: false, error: "Server error." } };
      return { status: 404, json: undefined, text: "<!doctype html><title>404 Not Found</title>" };
    }
    switch (p) {
      case "/api/member/areas": return { json: { ok: true, areas: AREAS, max: 3 } };
      case "/api/member/join": return body.accept_terms === true ? { json: { ok: true, existing: false } } : { status: 400, json: { ok: false, error: "Read and accept the MCP Membership Agreement to join." } };
      case "/api/member/request-code": return /zztest\.test$/.test(body.email) ? { json: { ok: true } } : { status: 404, json: { ok: false, error: "No MCP membership uses that email. Register at the accounts site's Join page." } };
      case "/api/member/overview": return kind === "none" ? { status: 404, json: { ok: false, error: "No MCP membership uses that email. Register at the accounts site's Join page." } } : { json: overview(kind) };
      case "/api/member/card-session": return { json: { ok: true, url: "https://pay.test/card", session_id: "cs_card1", client_secret: "secret" } };
      case "/api/member/card-added": return { json: { ok: true, status: "trialing", started: true } };
      case "/api/member/remove-card": case "/api/member/default-card": return { json: { ok: true } };
      case "/api/member/practice-areas": return { json: { ok: true, practice_areas: body.areas, practice_area_choices: AREAS } };
      case "/api/member/cancel": return { json: { ok: true, ends: 1800000000 } };
      default: return null;
    }
  };
}

module.exports = { open, shape, tick, mcpServer, overview, AREAS, API, ROOT, TERMS_FILE, TERMS_VERSION, read };
