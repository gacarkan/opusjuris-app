"use strict";
// The owner's Health page (the Health tab of the company screen, index.html and app.js) in jsdom, the back end
// stubbed: the lights as the server reports them, a red light's explanation as its tooltip, the count line, Refresh,
// and the one red light the page draws itself when the server gives no report. No call leaves this machine.
//   node --test --test-timeout=40000 test/account/owner-health.test.js
const test = require("node:test");
const assert = require("node:assert");
const { JSDOM, VirtualConsole } = require("C:/dev/agnus-dei/node_modules/jsdom");
const { read, ROOT, tick } = require("./harness.js");

const API = "https://api.test";
const OWNER = "owner@zztest.test";
const COMPANY = { ok: true, email: OWNER, new_device: false, accounts: [], open_invoices: [], paid_invoices: [], totals: {} };
const WHY = {
  stripe: "The payment service refuses our key. Nobody can add a card, pay or buy tokens, and no invoice is made. Put a working Stripe key in the server's settings.",
  codes: "The last 2 sign-in codes could not be emailed, and none has gone out since. People cannot sign in to their account pages. Look at the Email and Sign-in service lights.",
  word: "Opus Juris Word is switched off on this server, so there is nothing to check.",
};
const SINCE = new Date(Date.now() - 40 * 60 * 1000).toISOString();
/** The server's report, as health.py shapes it. change: light id -> fields to lay over it. */
function report(change) {
  const groups = [
    { name: "Sign-in and email", lights: [{ id: "mail", name: "Email", ok: true, why: "" }, { id: "codes", name: "Sign-in codes", ok: true, why: "", value: "12 sent in 24 hours" }, { id: "auth", name: "Sign-in service", ok: true, why: "" }] },
    { name: "Databases", lights: [{ id: "db", name: "Accounts database", ok: true, why: "", value: "0.2 s" }, { id: "firms", name: "Firm databases", ok: true, why: "", value: "3 of 3 answer" }] },
    { name: "Outside services", lights: [{ id: "courtlistener", name: "CourtListener", ok: true, why: "" }, { id: "stripe", name: "Payments (Stripe)", ok: true, why: "" }] },
    { name: "Products", lights: [{ id: "mcp", name: "MCP door", ok: true, why: "" }, { id: "word", name: "Opus Juris Word", ok: true, why: "", value: "buying open" }] },
  ];
  groups.forEach((g) => g.lights.forEach((l) => Object.assign(l, (change || {})[l.id] || {})));
  return { ok: true, checked_at: "2026-12-30T19:02:00+00:00", problems: 0, not_checked: 0, outside_every_s: 300, groups };
}
const TROUBLE = { stripe: { ok: false, why: WHY.stripe }, codes: { ok: false, why: WHY.codes, value: "2 failed in 24 hours", since: SINCE }, word: { ok: null, why: WHY.word, value: "" } };

/** open({ hash, health, session }): the company screen as a signed-in owner opens it. health: (body, n) => { status?, json } | "offline". */
async function open(o) {
  o = o || {};
  const seen = { calls: [], errors: [] };
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => seen.errors.push(String(e && (e.stack || e.message))));
  const dom = new JSDOM(read(ROOT, "index.html"), { url: "https://app.opusjuris.com/" + (o.hash || ""), runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.BILLING_CONFIG = { supabaseUrl: "https://auth.test", supabaseAnonKey: "anon", apiBase: API };
  let session = o.session === false ? null : { access_token: "tok-owner", user: { email: OWNER } };
  if (session) w.sessionStorage.setItem("oj-account-ref", "@staff");
  w.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session } }), signOut: async () => { session = null; return {}; } } }) };
  let n = 0;
  w.fetch = async (url, init) => {
    url = String(url);
    if (url.indexOf(API + "/api/") !== 0) throw new Error("a call left the page: " + url);
    const p = url.slice(API.length), body = JSON.parse(init.body);
    seen.calls.push([p, body, init.method, (init.headers || {}).Authorization || ""]);
    const a = p === "/api/admin/overview" ? { json: COMPANY } : p === "/api/admin/health" ? await (o.health || (() => ({ json: report() })))(body, ++n) : { status: 404, json: { ok: false, error: "Not in this test." } };
    if (a === "offline") throw new TypeError("Failed to fetch");
    return { status: a.status || 200, ok: !a.status || a.status < 300, json: async () => { if (a.json === undefined) throw new Error("not JSON"); return a.json; } };
  };
  w.Element.prototype.scrollIntoView = function () {};
  w.eval(read(ROOT, "app.js"));
  const h = {
    window: w, document: w.document, seen,
    $: (id) => w.document.getElementById(id),
    shown(id) { for (let e = h.$(id); e && e.nodeType === 1; e = e.parentElement) if (e.classList.contains("hidden")) return false; return !!h.$(id); },
    text: (el) => String((typeof el === "string" ? h.$(el) : el).textContent || "").replace(/\s+/g, " ").trim(),
    settle: async (k) => { for (let i = 0; i < (k || 14); i++) await tick(0); },
    click(el) { (typeof el === "string" ? h.$(el) : el).dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); },
    over(el, type) { el.dispatchEvent(new w.MouseEvent(type || "mouseover", { bubbles: true, relatedTarget: null })); },
    tab: (name) => w.document.querySelector('#nav-owner [data-otab="' + name + '"]'),
    light: (id) => w.document.querySelector('#health-groups [data-light="' + id + '"]'),
    lights: () => [...w.document.querySelectorAll("#health-groups .hl")],
    health: () => seen.calls.filter((c) => c[0] === "/api/admin/health"),
    close: () => w.close(),
  };
  await h.settle();
  return h;
}

test("the company screen has a third tab, Health, that opens the lights and stays put on a refresh", async () => {
  const h = await open({});
  assert.deepStrictEqual([...h.document.querySelectorAll("#nav-owner .nav-item")].map((b) => h.text(b)), ["Firms", "Invoices", "Health"]);
  assert.ok(h.shown("otab-firms") && !h.shown("otab-health") && !h.shown("otab-invoices"));
  assert.strictEqual(h.health().length, 0, "nothing is asked of the server until the page is opened");
  h.click(h.tab("health"));
  await h.settle();
  assert.ok(h.shown("otab-health") && !h.shown("otab-firms") && !h.shown("otab-invoices"));
  assert.strictEqual(h.window.location.hash, "#health");
  assert.ok(h.tab("health").classList.contains("on") && !h.tab("firms").classList.contains("on"));
  assert.deepStrictEqual(h.health(), [["/api/admin/health", {}, "POST", "Bearer tok-owner"]]);
  // to Invoices and to Firms as before, and back to Health within the minute without asking again
  h.click(h.tab("invoices")); await h.settle();
  assert.ok(h.shown("otab-invoices") && !h.shown("otab-health"));
  assert.strictEqual(h.window.location.hash, "#invoices");
  h.click(h.tab("firms")); await h.settle();
  assert.ok(h.shown("otab-firms"));
  assert.strictEqual(h.window.location.hash, "");
  h.click(h.tab("health")); await h.settle();
  assert.strictEqual(h.health().length, 1);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
  // a refresh of the browser on #health opens the lights at once; on #invoices, the invoices
  const again = await open({ hash: "#health" });
  assert.ok(again.shown("otab-health") && again.tab("health").classList.contains("on"));
  assert.strictEqual(again.health().length, 1);
  assert.strictEqual(again.seen.calls.filter((c) => c[0] === "/api/admin/overview").length, 1);
  again.close();
  const inv = await open({ hash: "#invoices" });
  assert.ok(inv.shown("otab-invoices") && !inv.shown("otab-health"));
  assert.strictEqual(inv.health().length, 0);
  inv.close();
});

test("every system working: the groups as rows of green lights, and one line that says so", async () => {
  const h = await open({ hash: "#health" });
  const rows = [...h.document.querySelectorAll("#health-groups .hrow")];
  assert.deepStrictEqual(rows.map((r) => h.text(r.querySelector("h2"))), ["Sign-in and email", "Databases", "Outside services", "Products"]);
  assert.deepStrictEqual(rows.map((r) => r.querySelectorAll(".hl").length), [3, 2, 2, 2]);
  assert.strictEqual(h.lights().length, 9);
  for (const l of h.lights()) {
    assert.ok(l.classList.contains("ok") && !l.classList.contains("bad") && !l.classList.contains("off"));
    assert.ok(l.querySelector("i.dot"), "a light is a dot with its name beside it");
    assert.ok(!l.hasAttribute("title") && !l.hasAttribute("data-tip") && !l.hasAttribute("tabindex"), "a green light explains nothing");
  }
  assert.strictEqual(h.text(h.light("firms")), "Firm databases3 of 3 answer");
  assert.strictEqual(h.text(h.light("firms").querySelector("small")), "3 of 3 answer");
  assert.strictEqual(h.light("mail").getAttribute("aria-label"), "Email: working");
  assert.strictEqual(h.text("health-count"), "All systems working");
  assert.ok(h.$("health-count").classList.contains("ok") && !h.$("health-count").classList.contains("bad"));
  const when = new Date("2026-12-30T19:02:00+00:00").toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  assert.strictEqual(h.text("health-when"), "Checked " + when);
  assert.match(h.text("health-when"), /^Checked \d\d:\d\d$/);
  assert.match(h.text("health-note"), /asked at most every 5 minutes/);
  assert.ok(!h.$("health-groups").querySelector(".skel"), "the placeholders are gone");
  h.close();
});

test("a red light carries its explanation as its tooltip; the line counts the problems; grey is not a problem", async () => {
  const h = await open({ hash: "#health", health: () => ({ json: report(TROUBLE) }) });
  assert.strictEqual(h.text(h.$("health-count").querySelector("span")), "2 problems");
  assert.strictEqual(h.text(h.$("health-count").querySelector("small")), "1 not checked");
  assert.ok(h.$("health-count").classList.contains("bad"));
  const pay = h.light("stripe"), codes = h.light("codes"), word = h.light("word");
  assert.ok(pay.classList.contains("bad") && codes.classList.contains("bad") && word.classList.contains("off"));
  assert.deepStrictEqual(h.lights().filter((l) => l.classList.contains("ok")).length, 6);
  // the explanation, as title and as data-tip, in the server's own words
  assert.strictEqual(pay.getAttribute("title"), WHY.stripe);
  assert.strictEqual(pay.getAttribute("data-tip"), WHY.stripe);
  assert.strictEqual(pay.getAttribute("tabindex"), "0");
  assert.strictEqual(pay.getAttribute("aria-label"), "Payments (Stripe): problem. " + WHY.stripe);
  // with when it began, where the server knows
  const began = new Date(SINCE).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  const sameDay = new Date(SINCE).toDateString() === new Date().toDateString();
  assert.ok(codes.getAttribute("title").startsWith(WHY.codes + " Red since "));
  assert.ok(codes.getAttribute("title").endsWith(began + "."));
  if (sameDay) assert.strictEqual(codes.getAttribute("title"), WHY.codes + " Red since " + began + ".");
  assert.strictEqual(codes.getAttribute("data-tip"), codes.getAttribute("title"));
  assert.strictEqual(h.text(codes.querySelector("small")), "2 failed in 24 hours");
  // a grey light says why it could not be checked, and is counted apart
  assert.strictEqual(word.getAttribute("title"), WHY.word);
  assert.strictEqual(word.getAttribute("aria-label"), "Opus Juris Word: not checked. " + WHY.word);
  assert.ok(!h.light("mail").hasAttribute("title"));
  // one problem is "1 problem"
  h.close();
  const one = await open({ hash: "#health", health: () => ({ json: report({ stripe: TROUBLE.stripe }) }) });
  assert.strictEqual(h.text.call(null, one.$("health-count")), "1 problem");
  one.close();
});

test("the tooltip shows on hover, on focus and on a tap, and never twice", async () => {
  const h = await open({ hash: "#health", health: () => ({ json: report(TROUBLE) }) });
  const pay = h.light("stripe"), mail = h.light("mail");
  assert.strictEqual(h.$("health-tip"), null);
  h.over(pay);
  const tip = h.$("health-tip");
  assert.ok(tip && tip.classList.contains("on") && tip.getAttribute("role") === "tooltip");
  assert.strictEqual(tip.textContent, WHY.stripe);
  assert.ok(!pay.hasAttribute("title"), "the browser's own tooltip does not show beside ours");
  assert.strictEqual(pay.getAttribute("data-tip"), WHY.stripe);
  h.over(pay, "mouseout");
  assert.ok(!tip.classList.contains("on"));
  h.over(mail);
  assert.ok(!tip.classList.contains("on"), "a green light has nothing to say");
  h.light("codes").dispatchEvent(new h.window.FocusEvent("focusin", { bubbles: true }));
  assert.ok(tip.classList.contains("on") && tip.textContent.startsWith(WHY.codes));
  h.light("codes").dispatchEvent(new h.window.FocusEvent("focusout", { bubbles: true }));
  assert.ok(!tip.classList.contains("on"));
  h.click(h.light("word"));
  assert.ok(tip.classList.contains("on"));
  assert.strictEqual(tip.textContent, WHY.word);
  h.document.dispatchEvent(new h.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.ok(!tip.classList.contains("on"));
  assert.strictEqual(h.document.querySelectorAll(".htip").length, 1);
  h.close();
});

test("Refresh asks the server afresh and draws what it says now", async () => {
  let release;
  const h = await open({ hash: "#health", health: async (body, n) => {
    if (n === 1) return { json: report(TROUBLE) };
    await new Promise((done) => { release = done; });
    return { json: report() };
  } });
  assert.strictEqual(h.text(h.$("health-count").querySelector("span")), "2 problems");
  assert.strictEqual(h.text("health-refresh"), "Refresh");
  h.click("health-refresh");
  await h.settle();
  assert.deepStrictEqual(h.health().map((c) => c[1]), [{}, { fresh: true }]);
  assert.ok(h.$("health-refresh").disabled, "one question at a time");
  h.click("health-refresh");
  await h.settle();
  assert.strictEqual(h.health().length, 2);
  release();
  await h.settle();
  assert.ok(!h.$("health-refresh").disabled);
  assert.strictEqual(h.text("health-count"), "All systems working");
  assert.strictEqual(h.lights().filter((l) => l.classList.contains("bad")).length, 0);
  h.close();
});

test("the server gives no report: one red light says the server does not answer, with the reason", async () => {
  const cases = [
    ["offline", /^This page could not reach the server \(api\.test\)\. Check your own internet connection first\./],
    [{ status: 500, json: { ok: false, error: "Something went wrong. Please try again." } }, /^The server answered with an error \(status 500\) instead of the report: Something went wrong\. Please try again\. /],
    [{ status: 502, json: undefined }, /^The server answered with an error \(status 502\) instead of the report\. /],
    [{ status: 403, json: { ok: false, error: "This screen is for Opus Juris staff." } }, /\(status 403\) instead of the report: This screen is for Opus Juris staff\./],
    [{ status: 200, json: { ok: true } }, /^The server answered with an error \(status 200\) instead of the report\./],
  ];
  for (const [answer, reason] of cases) {
    const h = await open({ hash: "#health", health: () => answer });
    assert.strictEqual(h.lights().length, 1);
    const l = h.lights()[0];
    assert.ok(l.classList.contains("bad"));
    assert.strictEqual(h.text(l), "The server does not answer");
    assert.match(l.getAttribute("title"), reason);
    assert.strictEqual(l.getAttribute("data-tip"), l.getAttribute("title"));
    assert.strictEqual(h.text("health-count"), "1 problem");
    assert.ok(h.$("health-count").classList.contains("bad"));
    assert.match(h.text("health-when"), /^Checked \d\d:\d\d$/);
    assert.ok(!h.$("health-refresh").disabled, "Refresh is there to try again");
    assert.ok(h.shown("otab-health"));
    assert.deepStrictEqual(h.seen.errors, []);
    h.close();
  }
  // it comes back: Refresh draws the report
  let up = false;
  const h = await open({ hash: "#health", health: () => (up ? { json: report() } : "offline") });
  assert.strictEqual(h.text("health-count"), "1 problem");
  up = true;
  h.click("health-refresh");
  await h.settle();
  assert.strictEqual(h.text("health-count"), "All systems working");
  assert.strictEqual(h.lights().length, 9);
  h.close();
});

test("a sign-in that has ended goes back to the sign-in form, not to a red light", async () => {
  const h = await open({ hash: "#health", health: () => ({ status: 401, json: { ok: false, error: "Sign in again." } }) });
  assert.ok(h.shown("signin") && !h.shown("app"));
  assert.strictEqual(h.text("signin-err"), "Please sign in again.");
  h.close();
});

test("what the server says is shown as text, never run as a page", async () => {
  const evil = '<img src=x onerror="window.hacked=1"> "quoted" & <b>bold</b>';
  const h = await open({ hash: "#health", health: () => ({ json: report({ stripe: { ok: false, why: evil, name: "<i>Pay</i>", value: "<u>1</u>" } }) }) });
  const l = h.light("stripe");
  assert.strictEqual(l.getAttribute("title"), evil);
  assert.strictEqual(h.text(l), "<i>Pay</i><u>1</u>");
  assert.strictEqual(h.$("health-groups").querySelectorAll("img, b, i:not(.dot), u").length, 0);
  h.over(l);
  assert.strictEqual(h.$("health-tip").textContent, evil);
  assert.strictEqual(h.$("health-tip").children.length, 0);
  assert.strictEqual(h.window.hacked, undefined);
  h.close();
});

test("the page keeps to the house rules: plain marks, no menu of the browser's own, nothing loaded from outside", async () => {
  const html = read(ROOT, "index.html"), js = read(ROOT, "app.js");
  const section = /<section id="otab-health"[\s\S]*?\n      <\/section>/.exec(html)[0];
  assert.ok(!/<select|<script|<link|<img|<iframe|https?:\/\//i.test(section));
  const mine = js.slice(js.indexOf("// ── the owner's Health page ──"), js.indexOf("// ── start ──"));
  assert.ok(mine.length > 2000);
  const h = await open({ hash: "#health", health: () => ({ json: report(TROUBLE) }) });
  const seenText = h.text("otab-health") + " " + h.lights().map((l) => l.getAttribute("title") || "").join(" ") + " " + h.text(h.tab("health"));
  h.close();
  const down = await open({ hash: "#health", health: () => "offline" });
  const downText = down.text("otab-health") + " " + down.lights()[0].getAttribute("title");
  down.close();
  for (const s of [section, seenText, downText, ...(mine.match(/"(?:[^"\\\n]|\\.)*"/g) || [])]) assert.ok(!/[\u2013\u2014]/.test(s), "no em or en dash: " + s.slice(0, 80));
  assert.ok(!/https?:\/\/|\.com\b|\.net\b/.test(mine), "the Health code names no outside address");
  // the page asks for the new script
  assert.match(html, /<script src="app\.js\?v=\d+"><\/script>/);
  // the lights use the page's own colors, fonts and corners
  const css = /\/\* the owner's Health page[\s\S]*?(?=\n  @media \(max-width: 900px\))/.exec(html)[0];
  assert.ok(/var\(--line\)/.test(css) && /var\(--card\)/.test(css) && /var\(--bad-bg\)/.test(css) && /border-radius: 8px/.test(css) && /border-radius: 50%/.test(css));
  assert.ok(!/font-family|@import|url\(/.test(css));
});
