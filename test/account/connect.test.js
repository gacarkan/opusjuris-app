"use strict";
// The sign-in page (/connect/) in jsdom, the back end stubbed. A sign-in asked for by Opus Juris Word (the back end
// answers /api/connect/info with product: "word") goes straight to the member's form with the product's own words;
// every other sign-in finds the page as it was.
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { JSDOM, VirtualConsole } = require("C:/dev/agnus-dei/node_modules/jsdom");
const { read, ROOT, tick } = require("./harness.js");

const API = "https://api.test";
const INFO = { ok: true, client: "Opus Juris Word", returns_to: "app.opusjuris.com", google: true, microsoft: true };
const WORD = Object.assign({}, INFO, { product: "word", product_name: "Opus Juris Word" });
const MCP = Object.assign({}, INFO, { client: "Claude", returns_to: "claude.ai" });

/** open({ info, hash, answers }): the page as the person's client opens it. answers: path -> (body) => { status?, json }. */
async function open(o) {
  const seen = { calls: [], left: [], errors: [] };
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => { if (/navigation/i.test(String(e && e.message))) seen.left.push("navigation"); else seen.errors.push(String(e && (e.stack || e.message))); });
  const dom = new JSDOM(read(ROOT, "connect", "index.html"), { url: "https://app.opusjuris.com/connect/" + (o.hash === undefined ? "#req=signed-request" : o.hash),
    runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.BILLING_CONFIG = { apiBase: API };
  w.fetch = async (url, init) => {
    url = String(url);
    if (url.indexOf(API + "/api/connect/") !== 0) throw new Error("a call left the page: " + url);
    const p = url.slice(API.length), body = JSON.parse(init.body);
    seen.calls.push([p, body]);
    if (o.offline) throw new TypeError("Failed to fetch");
    const a = p === "/api/connect/info" ? { json: o.info } : ((o.answers || {})[p] || (() => ({ status: 400, json: { ok: false, error: "Not in this test." } })))(body);
    return { status: a.status || 200, ok: !a.status || a.status < 300, json: async () => a.json };
  };
  w.eval(read(ROOT, "connect", "connect.js"));
  const h = {
    window: w, document: w.document, seen,
    $: (id) => w.document.getElementById(id),
    shown(id) { for (let e = h.$(id); e && e.nodeType === 1; e = e.parentElement) if (e.classList.contains("hidden")) return false; return !!h.$(id); },
    text: (el) => String((typeof el === "string" ? h.$(el) : el).textContent || "").replace(/\s+/g, " ").trim(),
    settle: async () => { for (let i = 0; i < 12; i++) await tick(0); },
    type(id, v) { h.$(id).value = v; },
    submit(id) { h.$(id).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); },
    click(id) { h.$(id).dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); },
    async code(digits) { const boxes = [...h.$("code-row").querySelectorAll("input")]; boxes[0].value = digits; boxes[0].dispatchEvent(new w.Event("input", { bubbles: true })); await h.settle(); },
    calls: (re) => seen.calls.filter((c) => re.test(c[0])),
    close: () => w.close(),
  };
  await h.settle();
  return h;
}

test("a sign-in for Opus Juris Word goes straight to the member's form, with the product's words", async () => {
  const h = await open({ info: WORD, answers: {
    "/api/connect/member-code": () => ({ json: { ok: true } }),
    "/api/connect/approve": () => ({ status: 401, json: { ok: false, error: "That code is wrong." } }),
    "/api/connect/microsoft": () => ({ status: 400, json: { ok: false, error: "Microsoft sign-in is not set up." } }),
  } });
  assert.deepStrictEqual(h.seen.calls[0], ["/api/connect/info", { req: "signed-request" }]);
  assert.strictEqual(h.window.location.hash, "", "the request is out of the address");
  assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in to Opus Juris Word");
  assert.strictEqual(h.shown("form-member"), true, "the member's form at once");
  assert.strictEqual(h.shown("form-sign"), false, "no client code and password");
  assert.strictEqual(h.shown("form-code"), false);
  assert.strictEqual(h.text(h.document.querySelector("#form-member .plain")), "Your Opus Juris account. We email you a code.");
  assert.ok(!/MCP/.test(h.text("form-member")), "nothing about the MCP membership");
  assert.strictEqual(h.shown("as-firm"), false, "a firm's account is not offered");
  assert.strictEqual(h.document.activeElement.id, "member-email", "the keyboard is in the email box");
  assert.strictEqual(h.text("client"), "Opus Juris Word");
  assert.strictEqual(h.text("err"), "");
  // Microsoft is offered to a member when it is on; Google is a firm's
  assert.strictEqual(h.shown("microsoft"), true);
  assert.strictEqual(h.shown("google"), false);
  h.click("microsoft"); await h.settle();
  assert.deepStrictEqual(h.calls(/microsoft$/).map((c) => c[1]), [{ req: "signed-request", member: true }]);
  assert.strictEqual(h.text("err"), "Microsoft sign-in is not set up.");
  // the emailed code
  h.type("member-email", " holly@zztest.test "); h.submit("form-member"); await h.settle();
  assert.deepStrictEqual(h.calls(/member-code$/).map((c) => c[1]), [{ req: "signed-request", email: "holly@zztest.test" }]);
  assert.strictEqual(h.shown("form-code"), true);
  assert.strictEqual(h.shown("form-member"), false);
  assert.strictEqual(h.text("code-label"), "Code sent to holly@zztest.test");
  assert.strictEqual(h.shown("microsoft"), false, "nothing else to press while the code is typed");
  await h.code("123456");
  assert.deepStrictEqual(h.calls(/approve$/).map((c) => c[1]), [{ req: "signed-request", member: true, email: "holly@zztest.test", code: "123456" }]);
  assert.strictEqual(h.text("err"), "That code is wrong.");
  assert.strictEqual(h.shown("form-sign"), false, "the firm's form never comes up");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("a sign-in for Word: the name is the server's, Microsoft shows only when it is on, and no account is said in the server's words", async () => {
  let h = await open({ info: Object.assign({}, WORD, { product_name: undefined, microsoft: false, google: false }), answers: {
    "/api/connect/member-code": () => ({ status: 404, json: { ok: false, error: "No Opus Juris account uses that email. Sign up for Opus Juris Word on the accounts site." } }) } });
  assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in to Opus Juris Word", "the name when the server gives none");
  assert.strictEqual(h.shown("microsoft"), false);
  assert.strictEqual(h.shown("google-block"), false);
  h.type("member-email", "nobody@zztest.test"); h.submit("form-member"); await h.settle();
  assert.strictEqual(h.text("err"), "No Opus Juris account uses that email. Sign up for Opus Juris Word on the accounts site.");
  assert.strictEqual(h.shown("form-member"), true);
  h.close();
  h = await open({ info: Object.assign({}, WORD, { product_name: "Opus Juris Word (test)" }) });
  assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in to Opus Juris Word (test)");
  // the link to the firm's form is not there to press, and pressing it by other means does nothing
  h.click("as-firm"); await h.settle();
  assert.strictEqual(h.shown("form-sign"), false);
  assert.strictEqual(h.shown("form-member"), true);
  h.close();
});

test("a sign-in for Word, back from Microsoft: its answer is checked at once, and a refusal returns to the member's form", async () => {
  const h = await open({ info: WORD, hash: "#req=signed-request&m=microsoft-note", answers: {
    "/api/connect/approve": () => ({ status: 403, json: { ok: false, error: "This account does not have the Word add-in. Sign up for it on the Opus Juris accounts site." } }) } });
  assert.deepStrictEqual(h.calls(/approve$/).map((c) => c[1]), [{ req: "signed-request", microsoft: "microsoft-note" }]);
  assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in to Opus Juris Word");
  assert.strictEqual(h.text("err"), "This account does not have the Word add-in. Sign up for it on the Opus Juris accounts site.");
  assert.strictEqual(h.shown("form-member"), true, "back to the emailed code");
  assert.strictEqual(h.shown("form-sign"), false, "not to a firm's client code");
  assert.strictEqual(h.shown("microsoft"), true);
  assert.strictEqual(h.shown("as-firm"), false);
  h.close();
  // Microsoft's own page was given up
  const g = await open({ info: WORD, hash: "#req=signed-request&m_err=1" });
  assert.strictEqual(g.text("err"), "Microsoft sign-in did not finish.");
  assert.strictEqual(g.shown("form-member"), true);
  assert.strictEqual(g.calls(/approve$/).length, 0);
  g.close();
});

test("every other sign-in finds the page as it was: the firm's form first, the member's on request", async () => {
  for (const info of [MCP, Object.assign({}, MCP, { product: "mcp" }), Object.assign({}, MCP, { product: "" }), Object.assign({}, MCP, { product_name: "Opus Juris Word" })]) {
    const h = await open({ info, answers: { "/api/connect/approve": () => ({ status: 401, json: { ok: false, error: "Wrong password." } }),
      "/api/connect/microsoft": () => ({ status: 400, json: { ok: false, error: "No." } }) } });
    assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in");
    assert.strictEqual(h.shown("form-sign"), true);
    assert.strictEqual(h.shown("form-member"), false);
    assert.strictEqual(h.document.activeElement.id, "ref");
    assert.strictEqual(h.shown("google"), true);
    assert.strictEqual(h.shown("microsoft"), true);
    assert.strictEqual(h.text("as-member"), "MCP member? Sign in with your email");
    // a firm's account, as always
    h.type("ref", "ABC123"); h.type("email", "a@firm.test"); h.type("password", "pw"); h.submit("form-sign"); await h.settle();
    assert.deepStrictEqual(h.calls(/approve$/).map((c) => c[1]), [{ req: "signed-request", ref: "ABC123", email: "a@firm.test", password: "pw" }]);
    h.click("microsoft"); await h.settle();
    assert.deepStrictEqual(h.calls(/microsoft$/).map((c) => c[1]), [{ req: "signed-request", ref: "ABC123" }]);
    // the member's form on request, with its own words, and the way back
    h.click("as-member"); await h.settle();
    assert.strictEqual(h.shown("form-member"), true);
    assert.strictEqual(h.shown("form-sign"), false);
    assert.strictEqual(h.text(h.document.querySelector("#form-member .plain")), "Your Opus Juris MCP membership. We email you a code.");
    assert.strictEqual(h.shown("google"), false);
    assert.strictEqual(h.shown("microsoft"), true);
    assert.strictEqual(h.shown("as-firm"), true);
    h.click("as-firm"); await h.settle();
    assert.strictEqual(h.shown("form-sign"), true);
    assert.strictEqual(h.shown("form-member"), false);
    assert.strictEqual(h.text(h.document.querySelector("#ready h1")), "Sign in");
    assert.deepStrictEqual(h.seen.errors, []);
    h.close();
  }
  // back from Google for a firm's account: checked at once, as before
  const g = await open({ info: MCP, hash: "#req=signed-request&g=google-note", answers: { "/api/connect/approve": () => ({ status: 401, json: { ok: false, error: "No account." } }) } });
  assert.deepStrictEqual(g.calls(/approve$/).map((c) => c[1]), [{ req: "signed-request", google: "google-note" }]);
  assert.strictEqual(g.shown("form-sign"), true);
  assert.strictEqual(g.shown("form-member"), false);
  g.close();
  // a request that has run out, and no request at all
  const old = await open({ info: { ok: false, error: "Sign-in expired. Start again." } });
  assert.strictEqual(old.shown("none"), true);
  assert.strictEqual(old.text("none-text"), "Sign-in expired. Start again.");
  old.close();
  const none = await open({ info: WORD, hash: "" });
  assert.strictEqual(none.shown("none"), true);
  assert.strictEqual(none.seen.calls.length, 0);
  none.close();
});

test("the page loads the script that knows about Word: its mark was raised", () => {
  const html = read(ROOT, "connect", "index.html");
  const v = Number((/<script src="connect\.js\?v=(\d+)"><\/script>/.exec(html) || [])[1]);
  assert.ok(v >= 5, "connect.js?v= is raised when the script changes: " + v);
  const src = read(ROOT, "connect", "connect.js");
  assert.ok(/j\.product === "word"/.test(src) && /j\.product_name \|\| "Opus Juris Word"/.test(src));
  assert.ok(!/[\u2013\u2014]/.test(src.slice(src.indexOf("A sign-in asked for by Opus Juris Word"), src.indexOf("(function () {"))), "no dash in the new words");
});
