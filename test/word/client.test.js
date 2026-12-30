"use strict";
// The pane's client for the server (word/oj-client.js): tokens and their
// renewal, the machine id, refusals as the screens act on them, sign-in
// through Office's dialog, the balance in dollars and tokens, AI by polling.
//   node --test "test/word/*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const h = require("./harness");

const ONLY = ["oj-client.js"];
function client(opts) { return h.open(Object.assign({ only: ONLY, signedIn: true }, opts || {})); }

test("every call carries the bearer token and the machine id", async () => {
  const p = client();
  p.server.routes["/api/addin/tree"] = () => p.server.library({ parent_key: null, nodes: [] });
  await p.win.OJ.call("tree", {});
  const c = p.server.lastTo("/tree");
  assert.strictEqual(c.auth, "Bearer oj_mcpu_a1");
  assert.strictEqual(c.body.machine, "machine-of-this-test-0001");
  assert.strictEqual(p.win.OJ.machineId(), "machine-of-this-test-0001");
  p.close();
});

test("the machine id: the installer's, from the add-in's address, wins and is kept; else one is made and kept", () => {
  let p = h.open({ only: ONLY, search: "?machine=installer-made-id-0123456789" });
  assert.strictEqual(p.win.OJ.machineId(), "installer-made-id-0123456789");
  assert.strictEqual(p.win.localStorage.getItem("ojw.machine"), "installer-made-id-0123456789");
  p.close();
  p = h.open({ only: ONLY });
  const made = p.win.OJ.machineId();
  assert.match(made, /^[A-Za-z0-9_-]{16,128}$/);
  assert.strictEqual(p.win.OJ.machineId(), made);
  p.close();
});

test("a 401 renews the tokens once and the call is made again with the new one", async () => {
  const p = client();
  p.server.routes["/api/addin/tree"] = (b, call) => call.auth === "Bearer " + p.server.access ? p.server.library({ nodes: [] }) : { status: 401, json: { ok: false, error: "Sign in again." } };
  p.server.access = "oj_mcpu_other";     // the one the pane holds has stopped working
  const r = await p.win.OJ.call("tree", {});
  assert.strictEqual(r.ok, true);
  const token = p.server.lastTo("/oauth/token");
  assert.strictEqual(token.body.grant_type, "refresh_token");
  assert.strictEqual(token.body.refresh_token, "oj_mcpr_r1");
  assert.strictEqual(token.body.client_id, "ojc_test");
  assert.strictEqual(p.server.count("/oauth/token"), 1);
  assert.strictEqual(p.server.lastTo("/tree").auth, "Bearer oj_mcpu_a2");
  assert.strictEqual(JSON.parse(p.win.localStorage.getItem("ojw.tokens")).refresh, "oj_mcpr_r2");
  p.close();
});

test("two calls refused at once share one renewal", async () => {
  const p = client();
  p.server.routes["/api/addin/tree"] = (b, call) => call.auth === "Bearer " + p.server.access ? p.server.library({ nodes: [] }) : { status: 401, json: { ok: false } };
  p.server.access = "oj_mcpu_other";
  await Promise.all([p.win.OJ.call("tree", {}), p.win.OJ.call("tree", { parent_key: "x" })]);
  assert.strictEqual(p.server.count("/oauth/token"), 1);
  p.close();
});

test("a sign-in that has ended signs the pane out", async () => {
  const p = client();
  p.server.access = "oj_mcpu_other"; p.server.refresh = "oj_mcpr_other";
  let out = null;
  p.win.OJ.on("signout", (w) => { out = w; });
  await assert.rejects(p.win.OJ.call("tree", {}), (e) => e.code === "signin");
  assert.strictEqual(out.reason, "ended");
  assert.strictEqual(p.win.OJ.signedIn(), false);
  assert.strictEqual(p.win.localStorage.getItem("ojw.tokens"), null);
  p.close();
});

test("refusals come back with the server's words and the code the screens act on", async () => {
  const p = client();
  const said = (status, body) => () => ({ status, json: Object.assign({ ok: false }, body) });
  const R = p.server.routes;
  R["/api/addin/validate"] = said(402, { error: "Your balance is used up. Buy tokens on your Opus Juris account page to go on.", buy_tokens: true });
  R["/api/addin/search-opinions"] = said(403, { error: "You have reached your spending limit for today. Write to info@opusjuris.com to raise it.", spending_limit: true });
  R["/api/addin/quotations"] = said(429, { error: "Too many requests. Wait a minute and try again." });
  R["/api/addin/format-check"] = said(501, { error: "This check is not available in the add-in yet." });
  R["/api/addin/read-opinion"] = said(403, { error: "This account does not have the Word add-in." });
  R["/api/addin/analysis/put"] = said(413, { error: "The analysis is too long to save." });
  R["/api/addin/ai/start"] = said(403, { error: "Ten analyses an hour.", code: "limit" });
  const code = async (route) => { try { await p.win.OJ.call(route, {}); return "ok"; } catch (e) { return e.code + "|" + e.message; } };
  assert.strictEqual(await code("validate"), "balance|Your balance is used up. Buy tokens on your Opus Juris account page to go on.");
  p.server.wallet.out = false;
  assert.strictEqual(await code("quotations"), "busy|Too many requests. Wait a minute and try again.");
  assert.strictEqual(await code("format-check"), "notready|This check is not available in the add-in yet.");
  assert.strictEqual(await code("read-opinion"), "refused|This account does not have the Word add-in.");
  assert.strictEqual(await code("analysis/put"), "input|The analysis is too long to save.");
  // the balance is fine again (whoami says so), so the next charged call is asked of the server
  assert.match(await code("search-opinions"), /^cap\|You have reached your spending limit for today/);
  p.server.down = true;
  assert.strictEqual(await code("tree"), "offline|Could not reach Opus Juris. Check your connection and try again.");
  p.close();
});

test("the AI contract's refusal codes", async () => {
  const p = client();
  for (const [code, status, want] of [["balance", 402, "balance"], ["cap", 403, "cap"], ["limit", 403, "busy"], ["product", 403, "refused"], ["input", 400, "input"]]) {
    p.server.routes["/api/addin/ai/start"] = () => ({ status, json: { ok: false, error: "Said by the server.", code } });
    p.server.routes["/api/addin/whoami"] = undefined;
    const ai = p.win.OJ.ai("proofread", { text: "x" });
    await assert.rejects(ai, (e) => e.code === want && e.message === "Said by the server.", code);
    await p.win.OJ.whoami();   // the balance is in fact fine: charged calls are open again
  }
  p.close();
});

test("a machine that is not on the person's list is registered and the call made again", async () => {
  const p = client({ registered: false });
  p.win.localStorage.setItem("ojw.machine", "machine-of-this-test-0002");
  p.server.routes["/api/addin/tree"] = (b) => p.server.machines.some((m) => m.machine === b.machine) ? p.server.library({ nodes: [] }) : { status: 409, json: { ok: false, error: "This computer is not registered yet. Sign in again from the add-in." } };
  const r = await p.win.OJ.call("tree", {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(p.server.count("/machine/register"), 1);
  assert.strictEqual(p.server.lastTo("/machine/register").body.machine, "machine-of-this-test-0002");
  assert.strictEqual(p.server.count("/tree"), 2);
  p.close();
});

test("a third machine is refused with the code that shows the person's machines", async () => {
  const p = client({ registered: false });
  p.server.machines = [{ machine: "first-computer-000000" }, { machine: "second-computer-00000" }];
  await assert.rejects(p.win.OJ.afterSignIn(), (e) => e.code === "machines" && /2 are already registered/.test(e.message));
  p.close();
});

test("sign-in: the dialog opens on this site with PKCE and scope word, and its code is traded with the verifier", async () => {
  const p = h.open({ only: ONLY });
  assert.strictEqual(p.win.OJ.signedIn(), false);
  const done = p.win.OJ.signIn();
  const dialog = await h.until(() => p.office.dialogs[0]);
  assert.ok(dialog.url.startsWith("https://app.opusjuris.com/word/signin.html#"), dialog.url);
  const q = new URLSearchParams(dialog.url.split("#")[1]);
  assert.strictEqual(q.get("scope"), "word");
  assert.strictEqual(q.get("response_type"), "code");
  assert.strictEqual(q.get("code_challenge_method"), "S256");
  assert.strictEqual(q.get("redirect_uri"), "https://app.opusjuris.com/word/signed-in.html");
  assert.strictEqual(q.get("client_id"), "ojc_test");
  assert.match(q.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(!/code_verifier/.test(dialog.url));
  p.server.challenge = q.get("code_challenge");
  // the registration named this site's last page as the only place the code may go
  assert.deepStrictEqual(p.server.lastTo("/oauth/register").body.redirect_uris, ["https://app.opusjuris.com/word/signed-in.html"]);
  dialog.message({ code: "oj_mcpc_code", state: q.get("state") });
  const me = await done;
  assert.strictEqual(me.email, "pat@example.test");
  assert.strictEqual(dialog.closed, true);
  const trade = p.server.calls.find((c) => c.path === "/oauth/token");
  assert.strictEqual(trade.body.grant_type, "authorization_code");
  assert.strictEqual(trade.body.redirect_uri, "https://app.opusjuris.com/word/signed-in.html");
  assert.match(trade.body.code_verifier, /^[A-Za-z0-9]{64}$/);
  // then the machine, then who the person is
  const paths = p.server.calls.map((c) => c.path);
  assert.deepStrictEqual(paths.slice(-2), ["/api/addin/machine/register", "/api/addin/whoami"]);
  assert.strictEqual(p.server.lastTo("/machine/register").body.machine, p.win.OJ.machineId());
  assert.strictEqual(JSON.parse(p.win.localStorage.getItem("ojw.tokens")).access, "oj_mcpu_a1");
  assert.strictEqual(p.win.OJ.signedIn(), true);
  p.close();
});

test("sign-in: an answer with another state, from another site, or a closed window signs nobody in", async () => {
  let p = h.open({ only: ONLY });
  let done = p.win.OJ.signIn();
  let dialog = await h.until(() => p.office.dialogs[0]);
  dialog.message({ code: "oj_mcpc_code", state: "not-the-one" });
  await assert.rejects(done, (e) => e.code === "failed");
  assert.strictEqual(p.server.count("/oauth/token"), 0);
  assert.strictEqual(p.win.OJ.signedIn(), false);
  p.close();

  p = h.open({ only: ONLY });
  done = p.win.OJ.signIn();
  dialog = await h.until(() => p.office.dialogs[0]);
  const q = new URLSearchParams(dialog.url.split("#")[1]);
  dialog.message({ code: "oj_mcpc_code", state: q.get("state") }, "https://elsewhere.example");   // not this site's page: not heard
  await h.tick(20);
  assert.strictEqual(p.server.count("/oauth/token"), 0);
  dialog.closedByPerson();
  await assert.rejects(done, (e) => e.code === "stopped");
  p.close();
});

test("sign out forgets the tokens and says so", () => {
  const p = client();
  let out = null;
  p.win.OJ.on("signout", (w) => { out = w; });
  p.win.OJ.signOut();
  assert.strictEqual(p.win.localStorage.getItem("ojw.tokens"), null);
  assert.strictEqual(p.win.OJ.signedIn(), false);
  assert.strictEqual(out.reason, "asked");
  p.close();
});

test("the balance line is dollars and tokens together", async () => {
  const p = client();
  const OJ = p.win.OJ;
  assert.strictEqual(OJ.money(312.4, 6.248), "$312.40 (6.248 tokens)");
  assert.strictEqual(OJ.money(0.5, 0.01), "$0.50 (0.01 tokens)");
  assert.strictEqual(OJ.money(0.125, 0.0025), "$0.125 (0.0025 tokens)");
  assert.strictEqual(OJ.money(50, 1), "$50.00 (1 token)");
  assert.strictEqual(OJ.money(12500, 250), "$12,500.00 (250 tokens)");
  assert.strictEqual(OJ.money(0, 0), "$0.00 (0 tokens)");
  await OJ.whoami();
  assert.strictEqual(OJ.balanceText(), "$312.40 (6.248 tokens)");
  // a charged answer carries the balance after it
  p.server.routes["/api/addin/search-opinions"] = () => p.server.library({ count: 0, results: [] }, 0.0025);
  let cost = null;
  OJ.on("cost", (c) => { cost = c; });
  await OJ.call("search-opinions", { query: "smith" });
  assert.strictEqual(OJ.balanceText(), "$312.275 (6.2455 tokens)");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cost.cost)), { tokens: 0.0025, usd: 0.125 });
  p.close();
});

test("at zero the charged calls stop with the server's message, and the free ones go on", async () => {
  const p = client();
  const OJ = p.win.OJ;
  p.server.wallet = { balance_tokens: 0, balance_usd: 0, low: true, out: true, role: "holder" };
  p.server.routes["/api/addin/validate"] = () => ({ status: 402, json: { ok: false, error: "Your balance is used up. Buy tokens on your Opus Juris account page to go on.", buy_tokens: true } });
  p.server.routes["/api/addin/quotations"] = () => p.server.library({ quotations: [] });
  p.server.routes["/api/addin/read-opinion"] = () => p.server.library({ found: true, text: "The text." });
  await assert.rejects(OJ.call("validate", { text: "x" }), (e) => e.code === "balance");
  assert.strictEqual(OJ.blocked().code, "balance");
  // the next charged call is refused without being sent (the balance is looked at first, free)
  const sent = p.server.count("/validate");
  await assert.rejects(OJ.call("search-statutes", { query: "x" }), (e) => e.code === "balance" && /balance is used up/.test(e.message));
  assert.strictEqual(p.server.count("/search-statutes"), 0);
  assert.strictEqual(p.server.count("/validate"), sent);
  // free calls are not held back
  assert.strictEqual((await OJ.call("quotations", { text: "x" })).ok, true);
  assert.strictEqual((await OJ.call("read-opinion", { citation: "1 U.S. 1" })).result.text, "The text.");
  // tokens bought: the charged calls are open again
  p.server.wallet = { balance_tokens: 8, balance_usd: 400, low: false, out: false, role: "holder" };
  p.server.routes["/api/addin/search-statutes"] = () => p.server.library({ results: [] }, 0.0025);
  assert.strictEqual((await OJ.call("search-statutes", { query: "x" })).ok, true);
  assert.strictEqual(OJ.blocked(), null);
  p.close();
});

test("Buy tokens opens the member page, or the page the server names when it is this site's", () => {
  const p = client();
  const OJ = p.win.OJ;
  assert.strictEqual(OJ.buyUrl(), "https://app.opusjuris.com/member/");
  assert.strictEqual(OJ.buyUrl({ buyUrl: "https://app.opusjuris.com/word/" }), "https://app.opusjuris.com/word/");
  OJ.openBrowser(OJ.buyUrl());
  assert.deepStrictEqual(p.office.opened, ["https://app.opusjuris.com/member/"]);
  p.close();
});

test("AI: started, asked for until it is done, the cost and the balance after it", async () => {
  const p = client();
  const OJ = p.win.OJ;
  let asked = 0;
  p.server.routes["/api/addin/ai/start"] = (b) => ({ status: 200, json: { ok: true, job: "job-1" } });
  p.server.routes["/api/addin/ai/result"] = () => (++asked < 3)
    ? { status: 200, json: { ok: true, status: "working" } }
    : { status: 200, json: { ok: true, status: "done", result: { items: [{ find: "teh", replace: "the", why: "spelling" }] }, cost: { tokens: 0.0084, usd: 0.42 }, balance: { tokens: 6.2396, usd: 311.98, low: false } } };
  const seen = [];
  OJ.on("working", (w) => seen.push(w.on));
  let cost = null;
  OJ.on("cost", (c) => { cost = c; });
  const got = await OJ.ai("proofread", { text: "teh law" });
  const start = p.server.lastTo("/ai/start").body;
  assert.strictEqual(start.kind, "proofread");
  assert.strictEqual(start.text, "teh law");
  assert.strictEqual(start.machine, "machine-of-this-test-0001");
  assert.strictEqual(p.server.lastTo("/ai/result").body.job, "job-1");
  assert.strictEqual(p.server.lastTo("/ai/result").body.machine, "machine-of-this-test-0001");
  assert.strictEqual(asked, 3);
  assert.deepStrictEqual(seen, [true, false]);
  assert.strictEqual(got.result.items[0].replace, "the");
  assert.strictEqual(OJ.money(cost.cost.usd, cost.cost.tokens), "$0.42 (0.0084 tokens)");
  assert.strictEqual(OJ.balanceText(), "$311.98 (6.2396 tokens)");
  p.close();
});

test("AI: a failed job says why, and the person can stop waiting", async () => {
  const p = client();
  const OJ = p.win.OJ;
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "job-2" } });
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "failed", error: "The assistant could not read the document." } });
  await assert.rejects(OJ.ai("analyze", { text: "x" }), (e) => e.code === "failed" && e.message === "The assistant could not read the document.");
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "working" } });
  let stop = null;
  OJ.on("working", (w) => { if (w.on) stop = w.stop; });
  const waiting = OJ.ai("memo-analyze", { text: "x" });
  await h.until(() => p.server.count("/ai/result") >= 2);
  stop();
  await assert.rejects(waiting, (e) => e.code === "stopped");
  const n = p.server.count("/ai/result");
  await h.tick(30);
  assert.strictEqual(p.server.count("/ai/result"), n, "nothing is asked after the person stopped waiting");
  p.close();
});

test("favorites are kept with the account", async () => {
  const p = client();
  const OJ = p.win.OJ;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await OJ.prefs.get())), { opinion_jurisdictions: [], statute_jurisdictions: [] });
  await OJ.prefs.put({ opinion_jurisdictions: ["NJ", "NY"] });
  assert.deepStrictEqual(p.server.lastTo("/preferences/put").body.favorites, { opinion_jurisdictions: ["NJ", "NY"] });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await OJ.prefs.get())).opinion_jurisdictions, ["NJ", "NY"]);
  p.close();
});
