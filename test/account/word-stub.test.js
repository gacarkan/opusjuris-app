"use strict";
// The stubbed back end (word-server.js) against the server's own code: every answer the account pages' tests are
// given has the keys the server gives, no more and no fewer; the refusals are in the server's words; the numbers are
// the server's. The two files are read from the back end's project when it is beside this one (or where
// OPUS_BACKEND_DIR says); without it these tests are skipped, and say so.
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./harness.js");
const S = require("./word-server.js");

const BACKEND = path.resolve(process.env.OPUS_BACKEND_DIR || path.join(ROOT, "..", "opusjuris-backend"));
const have = ["word_addin_routes.py", "word_addin.py", "app.py"].every((f) => fs.existsSync(path.join(BACKEND, f)));
const skip = have ? false : "the back end's source is not at " + BACKEND;
const src = (f) => fs.readFileSync(path.join(BACKEND, f), "utf8").replace(/\r\n/g, "\n");
const ROUTES = have ? src("word_addin_routes.py") : "", RULES = have ? src("word_addin.py") : "";

// A function's text: from its def to the next thing at the left margin.
function fn(text, name) {
  const at = text.search(new RegExp("^def " + name + "\\(", "m"));
  assert.ok(at >= 0, "the server has " + name + "()");
  const rest = text.slice(at + 4), end = rest.search(/^(?:def |class |@|[A-Z_]+ = |# )/m);
  return text.slice(at, at + 4 + (end < 0 ? rest.length : end));
}
const keysIn = (text) => [...new Set([...text.matchAll(/"([a-z_]+)":/g)].map((m) => m[1]))].sort();
const returned = (text, from) => { const at = text.lastIndexOf(from || "return "); assert.ok(at >= 0); return text.slice(at); };
const keys = (o) => Object.keys(o).sort();
const constant = (text, name) => { const m = new RegExp("^" + name + " = \\(?(?:Decimal\\()?([^\\n#]+?)\\)?\\s*(?:#.*)?$", "m").exec(text); assert.ok(m, name + " is in the server"); return m[1].trim(); };
const said = (text, name) => { const m = new RegExp("^" + name + " = \\(?\"((?:[^\"\\\\]|\\\\.)*)\"\\)?$", "m").exec(text); return m ? m[1] : null; };
const HOLLY = () => S.world();
const SHARER = () => S.world({ wallet: { role: "member", holder: "Holly Holder", balance_usd: 10, balance_tokens: 0.2, low: true, out: false }, people: [] });

test("who am I: the stub answers with the server's keys", { skip }, () => {
  assert.deepStrictEqual(keys(S.whoami(HOLLY())), keysIn(returned(fn(ROUTES, "whoami"), "return S.out(")));
  // the balance: what wa.balance shows, with the role, and its holder for someone drawing on another's
  const balance = keysIn(returned(fn(RULES, "balance"))).filter((k) => !k.startsWith("_"));
  assert.deepStrictEqual(keys(S.whoami(HOLLY()).wallet), balance.concat(["role"]).sort());
  assert.deepStrictEqual(keys(S.whoami(SHARER()).wallet), balance.concat(["role", "holder"]).sort());
  assert.match(fn(ROUTES, "_wallet_view"), /if role == "member":\n\s+v\["holder"\]/);
  assert.strictEqual(S.whoami(S.world({ wallet: null })).wallet, null);
  assert.deepStrictEqual(keys(S.whoami(HOLLY()).spending), keysIn(returned(fn(RULES, "spending"))));
  assert.deepStrictEqual(keys(S.whoami(HOLLY()).machines[0]), keysIn(fn(ROUTES, "_machines")));
  assert.deepStrictEqual(keys(S.whoami(HOLLY()).favorites), [...constant(RULES, "PREF_LISTS").matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort());
  // the holder alone is given the sharing; who am I carries no computers
  assert.match(fn(ROUTES, "whoami"), /"sharing": wa\.sharing\(db, m\) if wallet and wallet\["role"\] == "holder" else None/);
  assert.strictEqual(S.whoami(SHARER()).sharing, null);
  assert.ok(!("computers" in S.whoami(HOLLY()).sharing.people[0]));
  // the fields the pages go by, as the server works them out
  assert.match(fn(RULES, "mcp_signed_up"), /startswith\("word-"\)/);
  assert.match(fn(ROUTES, "_first_purchase"), /return not own or db\.purchases\(own\["id"\]\) == 0/);
  const me = S.whoami(HOLLY());
  assert.deepStrictEqual([me.mcp_signed_up, me.first_purchase, me.terms_accepted, typeof me.terms_version], [false, false, true, "string"]);
  assert.strictEqual(S.whoami(SHARER()).first_purchase, true, "nothing was bought into a balance of their own");
});

test("what anyone may know: the stub's answer is the server's, key for key and number for number", { skip }, () => {
  const a = S.about(HOLLY());
  assert.deepStrictEqual(keys(a), keysIn(returned(fn(RULES, "about"))).concat(["ok"]).sort());
  assert.match(fn(ROUTES, "about"), /dict\(\{"ok": True\}, \*\*wa\.about\(store\(\)\)\)/);
  assert.strictEqual(a.token_usd, Number(constant(RULES, "TOKEN_USD")));
  assert.strictEqual(a.first_purchase_usd, Number(constant(RULES, "FIRST_MIN_USD")));
  assert.strictEqual(a.purchase_step_usd, Number(constant(RULES, "STEP_USD")));
  assert.strictEqual(a.max_purchase_usd, Number(constant(RULES, "MAX_USD")));
  assert.strictEqual(a.machine_limit, Number(constant(RULES, "MACHINES")));
  assert.strictEqual(a.invite_days, Number(constant(RULES, "INVITE_DAYS")));
  assert.strictEqual(a.low_under_usd, Number(constant(RULES, "LOW_USD_DEFAULT")));
  assert.strictEqual(a.daily_limit_usd, Number(constant(RULES, "CAP_USD_DEFAULT")));
  // null when the limit is off or is not counted by the day
  assert.match(fn(RULES, "about"), /"daily_limit_usd": float\(cap\) if cap is not None and cap_period\(\) == "day" else None/);
  assert.strictEqual(S.about(S.world({ cap: null })).daily_limit_usd, null);
  assert.strictEqual(S.about(S.world({ capPeriod: "month" })).daily_limit_usd, null);
  assert.deepStrictEqual(keys(a.prices.validate), keysIn(returned(fn(RULES, "prices_shown"))));
  assert.ok("citing" in a.prices, "the citing list has a price row (nothing)");
});

test("usage: day by day, and for the holder each person on each computer", { skip }, () => {
  const u = S.usage(S.world({ days: [{ day: "2026-12-31", calls: 1, used_usd: 0.5, used_tokens: 0.01 }] }));
  const route = fn(ROUTES, "usage");
  assert.deepStrictEqual(keys(u), keysIn(returned(route, "return S.out(")));
  assert.deepStrictEqual(keys(u.mine[0]), keysIn(route.slice(route.indexOf("mine = ["), route.indexOf("w, role ="))));
  assert.deepStrictEqual(keys(u.days[0]), keysIn(returned(fn(RULES, "usage_days"))));
  assert.match(route, /p\["computers"\] = by\.get\(str\(p\["member_id"\]\), \[\]\)/);
  const computer = keysIn(fn(RULES, "usage_computers").split('"""').pop());
  u.sharing.people.forEach((p) => { assert.ok(Array.isArray(p.computers), "each person has their computers"); p.computers.forEach((c) => assert.deepStrictEqual(keys(c), computer)); });
  assert.ok(u.sharing.people.some((p) => !p.holder && p.computers.length), "someone other than the holder used a computer");
  assert.strictEqual(S.usage(SHARER()).sharing, null, "someone drawing on another's balance sees nobody else's");
  // the people: each key the stub gives is one the server sets, for the holder, a person, and one removed since
  const sharing = fn(RULES, "sharing"), w = HOLLY();
  w.people.push({ member_id: "m7", email: "old@zztest.test", name: "Old Hand", removed: true, calls: 2, used_usd: 1, used_tokens: 0.02, last_used: "2026-12-30T12:00:00+00:00" });
  const rows = S.sharing(w).people;
  assert.deepStrictEqual(rows.map((p) => [!!p.holder, !!p.removed]), [[true, false], [false, false], [false, true]]);
  rows.forEach((p) => Object.keys(p).forEach((k) => assert.match(sharing, new RegExp('"' + k + '":|\\b' + k + "="), k + " is set by the server's sharing()")));
  const all = [...new Set(rows.flatMap((p) => Object.keys(p)))].sort();
  assert.deepStrictEqual(all, [...new Set(keysIn(sharing.slice(0, sharing.indexOf('return {"people"'))).concat(["calls", "used_usd", "used_tokens", "used_month_tokens", "last_used"]))].sort());
  // an allotment: every person on the balance carries allot_tokens (null: none), and what is left of it once one is set
  assert.ok(rows[1].allot_tokens === null && !("allot_left_tokens" in rows[1]) && !("allot_tokens" in rows[0]) && !("allot_tokens" in rows[2]));
  w.people[0].allot_tokens = 1;
  assert.deepStrictEqual([S.sharing(w).people[1].allot_tokens, S.sharing(w).people[1].allot_left_tokens], [1, 0.97]);
  assert.match(sharing, /if r\.get\("allot_tokens"\) is not None:\n\s+r\.update\(allot_left_tokens=/);
  // the person themselves is shown what they may still use (wa.shown_for), with the three figures beside it
  const shown = fn(RULES, "shown_for");
  assert.match(shown, /left = max\(Decimal\(0\), min\(b\["_tokens"\], a\["left"\]\)\)/);
  const lotted = S.whoami(S.world({ wallet: { role: "member", holder: "Holly Holder", balance_usd: 10, balance_tokens: 0.2, low: true, out: false, allot_tokens: 1, allot_used_tokens: 0.8, allot_left_tokens: 0.2 }, people: [] })).wallet;
  for (const k of ["allot_tokens", "allot_used_tokens", "allot_left_tokens"]) { assert.ok(k in lotted, k); assert.match(shown, new RegExp("\\b" + k + "=float\\(")); }
  assert.match(fn(ROUTES, "_wallet_view"), /wa\.shown_for\(db, w, role, m\["id"\]\)/);
  assert.strictEqual(rows[2].name, "", "someone removed since is listed by their email alone");
  w.invitations.push({ id: "inv1", email: "ivy@zztest.test", mail_sent: true, expires: "2027-01-13T15:00:00+00:00" });
  assert.deepStrictEqual(keys(S.sharing(w).invitations[0]), keysIn(sharing.slice(sharing.indexOf('"invitations"') + 14)));
});

test("the terms: a purchase or an invitation without them is refused as the server refuses it", { skip }, () => {
  const w = S.world({ termsAccepted: false });
  const r = S.termsCarried(w, {});
  // 400 { ok: false, error, terms_needed: true, terms_version }
  assert.match(fn(ROUTES, "_refusal"), /body = \{"ok": False, "error": str\(e\)\}/);
  assert.match(fn(ROUTES, "_refusal"), /body\.update\(terms_needed=True, terms_version=e\.version\)/);
  assert.match(RULES, /class TermsNeeded\(Refusal\):[\s\S]{0,300}Refusal\.__init__\(self, TERMS_NEEDED, 400\)/);
  assert.deepStrictEqual(r, { status: 400, json: { ok: false, error: said(RULES, "TERMS_NEEDED"), terms_needed: true, terms_version: w.terms } });
  // what carries them, as wa.terms_carried reads it: the box ticked (true itself), for the version now shown
  const carried = fn(RULES, "terms_carried");
  assert.match(carried, /if accept is True and str\(version or ""\) == current:/);
  assert.strictEqual(S.termsCarried(w, { accept_terms: true, terms_version: w.terms }), null);
  for (const body of [{ accept_terms: true }, { accept_terms: "yes", terms_version: w.terms }, { accept_terms: true, terms_version: "another" }]) assert.strictEqual(S.termsCarried(w, body).status, 400);
  assert.strictEqual(S.termsCarried(S.world({ termsAccepted: true }), {}), null, "accepted already: nothing is asked");
  assert.match(carried, /raise Refusal\(TERMS_CLOSED, 503\)/);
  assert.deepStrictEqual(S.termsCarried(S.world({ termsAccepted: false, terms: "" }), { accept_terms: true, terms_version: "" }), { status: 503, json: { ok: false, error: said(RULES, "TERMS_CLOSED") } });
  // both routes ask, the purchase after its amount is checked and the invitation after its link is
  const buy = fn(ROUTES, "buy"), accept = fn(ROUTES, "share_accept");
  assert.ok(buy.indexOf("wa.purchase_refusal") < buy.indexOf("wa.terms_carried") && buy.indexOf("wa.terms_carried") > 0);
  assert.ok(accept.indexOf("wa.invitation_for") < accept.indexOf("wa.terms_carried") && accept.indexOf("wa.terms_carried") < accept.indexOf("wa.accept("));
});

test("every refusal the stub words is in the server's own words, and every route it answers is one the server has", { skip }, async () => {
  const app = src("app.py");
  const pattern = (words) => new RegExp("^" + words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%d|%s/g, ".+") + "$");
  let checked = 0;
  for (const [name, words] of Object.entries(S.WORDS)) {
    const theirs = said(RULES, name) || said(ROUTES, name);
    if (theirs !== null) { assert.match(words, pattern(theirs), name); checked++; continue; }
    // said where it is refused, not kept under a name
    assert.ok(ROUTES.includes('"' + words + '"') || RULES.includes('"' + words + '"') || name === "SUSPENDED", name + ": " + words);
  }
  assert.ok(checked >= 20, "the named refusals were compared: " + checked);
  // the routes
  const theirs = new Set([...ROUTES.matchAll(/@bp\.route\("\/([a-z/-]+)"/g)].map((m) => m[1]));
  const server = S.wordServer(S.world());
  for (const route of ["about", "join", "whoami", "usage", "machines", "download", "buy", "buy/done", "machine/remove", "share/invite", "share/allot", "share/remove", "share/list", "share/accept"]) {
    assert.ok(theirs.has(route), "the server has /api/addin/" + route);
    assert.notStrictEqual(await server("/api/addin/" + route, {}, { Authorization: "Bearer tok-holly@zztest.test" }, { email: "holly@zztest.test" }), null, "the stub answers " + route);
  }
  // the three members' routes a Word-only person is refused (403, in the server's words)
  assert.strictEqual((app.match(/word_addin_routes\.mcp_joined\(m\)/g) || []).length, 3);
  for (const route of ["card-session", "card-added", "default-card"]) {
    const at = app.indexOf('@app.route("/api/member/' + route + '"');
    assert.ok(at > 0 && app.slice(at, at + 700).includes("word_addin_routes.mcp_joined(m)"), route + " asks whether they joined the MCP");
    assert.deepStrictEqual(server("/api/member/" + route, {}, {}, {}), { status: 403, json: { ok: false, error: said(RULES, "MCP_NOT_JOINED") } });
  }
  assert.match(fn(ROUTES, "mcp_joined"), /raise S\.Refused\(wa\.MCP_NOT_JOINED, 403\)/);
  assert.strictEqual(S.wordServer(S.world({ member: "active" }))("/api/member/card-session", {}, {}, {}).json.ok, true, "a member's card form is as it was");
  // where the server sends a person back to this site: the invitation after the #, the payment in ?paid=
  assert.match(fn(RULES, "invite_link"), /"#invite=" \+ str\(token\)/);
  assert.match(fn(RULES, "invite"), /token = "oj_wi_" \+ secrets\.token_urlsafe\(32\)/);
  assert.match(fn(RULES, "paid_link"), /"paid=" \+ str\(session\)/);
  assert.match(fn(ROUTES, "buy"), /success_url=wa\.paid_link\(S\.PORTAL_URL\), cancel_url=wa\.paid_link\(S\.PORTAL_URL, "cancel"\)/);
  assert.match(fn(ROUTES, "buy_done"), /re\.match\(r"\^cs_\[A-Za-z0-9_\]\+\$", sid\)/);
});

test("the free token and the trial: what the stub answers is what the server answers", { skip }, () => {
  // who am I and what anyone may know carry the two numbers; who am I carries the person's own trial, with wa.trial's keys
  assert.match(fn(ROUTES, "whoami"), /"free_tokens": float\(wa\.free_tokens\(\)\), "trial_days": wa\.trial_days\(\), "trial": wa\.trial\(db, m\["id"\]\)/);
  assert.match(fn(RULES, "about"), /"free_tokens": float\(free_tokens\(\)\), "trial_days": trial_days\(\)/);
  assert.deepStrictEqual(keys(S.trialOf(HOLLY())), keysIn(returned(fn(RULES, "trial"))));
  assert.deepStrictEqual(keys(S.whoami(HOLLY()).trial), keysIn(returned(fn(RULES, "trial"))));
  assert.deepStrictEqual([S.about(HOLLY()).free_tokens, S.about(HOLLY()).trial_days, S.whoami(HOLLY()).free_tokens, S.whoami(HOLLY()).trial_days], [0, 0, 0, 0], "off unless the world says otherwise");
  // the trial's days mean nothing while no free tokens are given
  assert.match(fn(RULES, "trial_days"), /if free_tokens\(\) <= 0:\n\s+return 0/);
  assert.strictEqual(S.about(S.world({ free: 0, trialDays: 7 })).trial_days, 0);
  assert.strictEqual(S.about(S.world({ free: 1, trialDays: 7 })).trial_days, 7);
  // a holder whose trial has ended and who never bought may not use it, in the server's words; anyone else as before
  assert.match(fn(RULES, "trial_refusal"), /if role != "holder" or trial_days\(\) <= 0:\n\s+return None/);
  // stopped: the trial over and nothing bought; or signed in from Word on a computer that has had its trial, and nothing bought
  assert.match(fn(RULES, "trial_refusal"), /if a\["bought"\]:\n\s+return None\n\s+if a\["ended"\]:\n\s+return trial_ended_words\(\)/);
  assert.match(fn(RULES, "trial_refusal"), /if not a\["started"\] and db\.machines\(w\["holder_member_id"\]\):\n\s+return TRIAL_USED % FIRST_MIN_USD/);
  assert.match(fn(RULES, "trial_ended_words"), /return TRIAL_ENDED % \(trial_days\(\), FIRST_MIN_USD\)/);
  const over = { free: 1, trialDays: 7, purchases: 0, trial: { started: true, ended: true, days_left: 0 } };
  const me = S.whoami(S.world(over));
  assert.deepStrictEqual([me.may_use, me.why_not], [false, said(RULES, "TRIAL_ENDED").replace("%d", "7").replace("%d", constant(RULES, "FIRST_MIN_USD"))]);
  assert.strictEqual(S.whoami(S.world(Object.assign({}, over, { purchases: 1 }))).may_use, true, "they bought once");
  assert.strictEqual(S.whoami(S.world(Object.assign({}, over, { free: 0 }))).may_use, true, "no free tokens given: no trial is counted");
  assert.strictEqual(S.whoami(S.world(Object.assign({}, over, { wallet: { role: "member", holder: "Holly Holder", balance_usd: 10, balance_tokens: 0.2, low: true, out: false } }))).may_use, true,
    "someone drawing on another's balance is never stopped by the trial");
  // registering gives the add-in only while free tokens are given; by session only when no email is named
  assert.match(fn(ROUTES, "join"), /if wa\.free_tokens\(\) > 0 and "email" not in b:\n\s+return _join_signed_in\(b, ip\)/);
  assert.match(fn(ROUTES, "_join_signed_in"), /wa\.terms_carried\(db, m\["id"\], b\.get\("accept_terms"\), b\.get\("terms_version"\)\)/);
  assert.match(fn(ROUTES, "_join_signed_in"), /return S\.out\(\{"ok": True, "existing": True, "signed_in": True\}\)/);
  assert.match(fn(RULES, "enroll"), /if free_tokens\(\) <= 0:\n\s+return False/);
  assert.match(fn(RULES, "enroll"), /db\.add_product\(m\["id"\], PRODUCT, FREE_SOURCE\)\n\s+db\.make_wallet\(m\["id"\]\)/);
  const signed = { Authorization: "Bearer tok-nora@zztest.test" }, who = { email: "nora@zztest.test" };
  const fresh = () => S.world({ free: 1, trialDays: 7, products: [], wallet: null, purchases: 0, termsAccepted: false });
  let w = fresh();
  assert.deepStrictEqual(S.wordServer(w)("/api/addin/join", { accept_terms: true, terms_version: w.terms }, signed, who).json, { ok: true, existing: true, signed_in: true });
  assert.deepStrictEqual([w.products, w.wallet.balance_tokens, w.wallet.out], [["word"], 0, true]);
  w = fresh();
  assert.strictEqual(S.wordServer(w)("/api/addin/join", {}, signed, who).json.terms_needed, true);
  assert.strictEqual(S.wordServer(w)("/api/addin/join", { accept_terms: true, terms_version: w.terms }, {}, {}).status, 401);
  assert.deepStrictEqual(w.products, []);
  w = fresh(); w.free = 0;
  assert.strictEqual(S.wordServer(w)("/api/addin/join", { accept_terms: true, terms_version: w.terms }, signed, who).status, 400, "with no free tokens a request with no email is a sign-up with a bad address");
  assert.deepStrictEqual(S.wordServer(w)("/api/addin/join", { email: "nora@zztest.test", name: "Nora", accept_terms: true, terms_version: w.terms }, {}, {}).json, { ok: true, existing: false });
  assert.deepStrictEqual(w.products, [], "and registering gives no add-in");
});
