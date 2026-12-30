"use strict";
// The Join page with Opus Juris Word ON: the choice of what to sign up for, what Word costs, the first purchase's
// amount, the Word terms, and on to the payment page the server names. The back end is stubbed (word-server.js).
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { open, TERMS_VERSION } = require("./harness.js");
const { world, wordServer, WORDS } = require("./word-server.js");

const NEW = { member: "word-only", products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0, me: { email: "nora@zztest.test", name: "Nora New", id: "m9" } };
const join = (w, more) => open(Object.assign({ page: "join", server: wordServer(w) }, more || {}));
const choose = async (h, what) => { const r = h.document.querySelector('input[name="word-want"][value="' + what + '"]'); r.checked = true; r.dispatchEvent(new h.window.Event("change", { bubbles: true })); await h.settle(); };
const fill = (h) => { h.type("name", "Nora New"); h.type("email", "Nora@ZZTEST.test"); };

test("the choice: the MCP membership as today, Opus Juris Word, or both", async () => {
  const h = await join(world(NEW));
  const options = [...h.document.querySelectorAll('input[name="word-want"]')];
  assert.deepStrictEqual(options.map((o) => o.value), ["mcp", "word", "both"]);
  assert.strictEqual(h.document.querySelector("#word-want legend").textContent, "What would you like?");
  assert.deepStrictEqual([...h.document.querySelectorAll("label.choice b")].map((b) => b.textContent), ["MCP membership", "Opus Juris Word", "Both"]);
  assert.match(h.text(h.document.querySelector("label.choice")), /\$95 a month after a 7-day free trial/);
  // the MCP membership is chosen to begin with, and its page is whole: nothing of Word's is drawn but the choice
  assert.strictEqual(options[0].checked, true);
  ["word-amount-field", "word-agree-field", "word-pitch"].forEach((id) => assert.strictEqual(h.shown(id), false, id));
  ["area1", "agree", "pitch-title", "more-areas"].forEach((id) => assert.strictEqual(h.shown(id), true, id));
  assert.match(h.text(h.document.querySelector(".next")), /Your trial starts when you add a card/);

  await choose(h, "word");
  ["word-amount-field", "word-agree-field", "word-pitch", "word-pitch-title", "name", "email"].forEach((id) => assert.strictEqual(h.shown(id), true, id));
  ["area1", "agree", "pitch-title", "more-areas"].forEach((id) => assert.strictEqual(h.shown(id), false, id));
  assert.match(h.text(h.document.querySelector(".next")), /we email you a code\. Then you pay on our payment processor's page/);
  assert.strictEqual(h.document.querySelector("label.choice.on input").value, "word");

  await choose(h, "both");
  ["word-amount-field", "word-agree-field", "word-pitch", "area1", "agree", "pitch-title"].forEach((id) => assert.strictEqual(h.shown(id), true, id));
  assert.strictEqual(h.shown("word-pitch-title"), false, "one headline on the page");

  await choose(h, "mcp");
  ["word-amount-field", "word-agree-field", "word-pitch"].forEach((id) => assert.strictEqual(h.shown(id), false, id));
  assert.match(h.text(h.document.querySelector(".next")), /Your trial starts when you add a card/);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("what Word costs is said in plain words, as a short table and the rules", async () => {
  const h = await join(world(NEW), { search: "?for=word" });
  assert.strictEqual(h.document.querySelector('input[name="word-want"]:checked').value, "word", "the address asked for Word");
  const rows = [...h.document.querySelectorAll("#word-pitch .prices tr")].map((r) => [h.text(r.querySelector("th")), h.text(r.querySelector("td"))]);
  assert.deepStrictEqual(rows, [
    ["One token", "$50"],
    ["First purchase", "At least $400 (8 tokens)"],
    ["Later purchases", "Steps of $100 (2 tokens)"],
    ["Monthly fee", "None"],
    ["AI tools in Word", "By use, at the Opus Juris desktop app's rates"],
    ["Citation validation", "0.01 token ($0.50) a call"],
    ["Quotation check", "0.01 token ($0.50) a check"],
    ["Opinion search", "0.0025 token ($0.125) a search"],
    ["Statute and rule search", "0.0025 token ($0.125) a search"],
    ["Reading, the library tree, short form, table of authorities, format check", "Free"],
  ]);
  assert.strictEqual(h.text(h.document.querySelector("#word-pitch .prices caption")), "What Opus Juris Word costs");
  const rules = [...h.document.querySelectorAll("#word-pitch .ticks li")].map((li) => h.text(li));
  assert.deepStrictEqual(rules, [
    "Tokens do not expire.",
    "Unused tokens are refunded when you ask by email at info@opusjuris.com.",
    "Each person may spend up to $200 a day. To raise the limit, write to info@opusjuris.com.",
    "Two computers for each person.",
    "You may share your tokens: each person you add signs in with their own account.",
    "Windows desktop Word only, for now.",
    "The MCP membership does not cover use in Word.",
  ]);
  const terms = h.document.querySelector("#word-agree-field a");
  assert.strictEqual(terms.getAttribute("href"), "../agreement/word-terms.html");
  assert.strictEqual(terms.textContent, "Opus Juris Word Terms");
  h.close();
});

test("the amount: never under $400 on a first purchase, never off the $100 steps", async () => {
  const h = await join(world(NEW), { search: "?for=word" });
  const less = h.document.querySelector('[data-act="less"]'), more = h.document.querySelector('[data-act="more"]'), shown = () => h.text("word-amount");
  assert.strictEqual(shown(), "$400.00 (8 tokens)");
  assert.strictEqual(less.textContent, "$100 less"); assert.strictEqual(more.textContent, "$100 more");
  assert.strictEqual(less.disabled, true, "nothing under the least");
  h.click(less); h.click(less);
  assert.strictEqual(shown(), "$400.00 (8 tokens)");
  h.click(more);
  assert.strictEqual(shown(), "$500.00 (10 tokens)");
  assert.strictEqual(less.disabled, false);
  h.click(more); h.click(less); h.click(less); h.click(less);
  assert.strictEqual(shown(), "$400.00 (8 tokens)");
  for (let i = 0; i < 200; i++) h.click(more);
  assert.strictEqual(shown(), "$10,000.00 (200 tokens)", "one purchase, at most");
  assert.strictEqual(more.disabled, true);
  // the rule itself, whatever it is handed
  const W = h.window.OJWord;
  [[0, 400], [-100, 400], [399, 400], [400, 400], [449, 400], [450, 500], [451, 500], [1234.56, 1200], ["700", 700], ["x", 400], [NaN, 400], [null, 400], [1e9, 10000], [Infinity, 10000]]
    .forEach(([given, want]) => assert.strictEqual(W.amountOf(given, true), want, "first purchase, given " + given));
  [[0, 100], [-5, 100], [100, 100], [149, 100], [150, 200], [399, 400], [10050, 10000], ["x", 100]]
    .forEach(([given, want]) => assert.strictEqual(W.amountOf(given, false), want, "a later purchase, given " + given));
  for (let usd = -50; usd <= 10500; usd += 7) {
    const a = W.amountOf(usd, true), b = W.amountOf(usd, false);
    assert.ok(a >= 400 && a <= 10000 && a % 100 === 0 && b >= 100 && b <= 10000 && b % 100 === 0, String(usd));
  }
  h.close();
});

test("Word alone: name, email and the Word terms; then the code; then the payment page the server names", async () => {
  const w = world(NEW), h = await join(w, { search: "?for=word" });
  h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("name-why"), "Enter your name.");
  assert.strictEqual(h.text("email-why"), "Enter your email.");
  assert.strictEqual(h.text("word-agree-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.text("area1-why"), "", "no practice area is asked of a person who takes Word alone");
  assert.strictEqual(h.text("agree-why"), "", "nor the MCP's agreement");
  assert.strictEqual(h.calls(/join/).length, 0);
  fill(h); h.tick_("word-agree"); h.click(h.document.querySelector('[data-act="more"]'));
  h.submit("form-start"); await h.settle();
  assert.deepStrictEqual(h.calls(/join/).map((c) => [c[0], c[1]]), [["/api/addin/join", { email: "nora@zztest.test", name: "Nora New", accept_terms: true, terms_version: TERMS_VERSION }]]);
  assert.strictEqual(h.shown("form-code"), true);
  assert.strictEqual(h.text("sent-to"), "nora@zztest.test");
  await h.code("123456");
  const buy = h.calls(/\/buy$/);
  assert.deepStrictEqual(buy.map((c) => c[1]), [{ usd: 500, accept_terms: true, terms_version: TERMS_VERSION }]);
  assert.strictEqual(buy[0][2], "Bearer tok-nora@zztest.test", "signed in with the code");
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"], "the page goes to the address the server gave, and only there");
  assert.strictEqual(h.seen.navigations, 0);
  assert.strictEqual(h.text("word-status"), "Taking you to the payment page.");
  assert.strictEqual(h.calls(/\/api\/member\/join/).length, 0, "no MCP registration");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("both: the MCP's own registration with its agreement and practice areas, the Word terms beside it, then the payment page", async () => {
  const w = world(NEW), h = await join(w);
  await choose(h, "both");
  fill(h); h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("area1-why"), "Choose your main practice area.");
  assert.strictEqual(h.text("agree-why"), "Read and accept the MCP Membership Agreement to join.");
  assert.strictEqual(h.text("word-agree-why"), "Read and accept the Opus Juris Word Terms to continue.");
  h.type("area1", "Family Law"); h.tick_("agree"); h.tick_("word-agree");
  h.submit("form-start"); await h.settle();
  assert.deepStrictEqual(h.calls(/join/).map((c) => [c[0], c[1]]), [["/api/member/join", { email: "nora@zztest.test", name: "Nora New", practice_areas: ["Family Law"], accept_terms: true, terms_version: "1.1" }]],
    "one registration and one emailed code");
  await h.code("123456");
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 400, accept_terms: true, terms_version: TERMS_VERSION }]);
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  h.close();
});

test("the MCP membership chosen with Word on: registered exactly as today, and on to the member's page", async () => {
  const w = world(NEW), h = await join(w);
  fill(h); h.type("area1", "Tax"); h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("agree-why"), "Read and accept the MCP Membership Agreement to join.");
  assert.strictEqual(h.$("word-agree-why"), null);
  h.tick_("agree"); h.submit("form-start"); await h.settle();
  await h.code("123456");
  assert.deepStrictEqual(h.calls().filter((c) => !/about|areas/.test(c[0])).map((c) => [c[0], c[1]]),
    [["/api/member/join", { email: "nora@zztest.test", name: "Nora New", practice_areas: ["Tax"], accept_terms: true, terms_version: "1.1" }]]);
  assert.strictEqual(h.seen.navigations, 1, "to ../member/#welcome");
  assert.deepStrictEqual(h.seen.gone, []);
  h.close();
});

test("a refusal at the payment step sends the person to their own page, which says it in the server's words", async () => {
  for (const [route, refusal, words] of [
    ["/api/addin/buy", { status: 503, error: WORDS.PAY_OFF }, WORDS.PAY_OFF],
    ["/api/addin/buy", { status: 400, error: WORDS.AMOUNT_FIRST }, WORDS.AMOUNT_FIRST],
    ["/api/addin/buy", { status: 500, raw: true }, "Something went wrong. Please try again."],
  ]) {
    const w = world(NEW); w.refuse[route] = refusal;
    const h = await join(w, { search: "?for=word" });
    fill(h); h.tick_("word-agree"); h.submit("form-start"); await h.settle();
    await h.code("123456");
    assert.deepStrictEqual(h.seen.gone, ["../member/#word"]);
    assert.strictEqual(h.window.sessionStorage.getItem("oj-word-note"), words);
    assert.strictEqual(h.window.sessionStorage.getItem("oj-word-amount"), "400");
    h.close();
  }
  // an address that is not a secure page is never followed
  const w = world(NEW); w.payUrl = "javascript:alert(1)";
  const h = await join(w, { search: "?for=word" });
  fill(h); h.tick_("word-agree"); h.submit("form-start"); await h.settle();
  await h.code("123456");
  assert.deepStrictEqual(h.seen.gone, ["../member/#word"]);
  h.close();
});

test("the server's refusals of a Word sign-up are shown as it words them", async () => {
  for (const [refusal, words] of [
    [{ status: 503, error: WORDS.JOIN_CLOSED }, WORDS.JOIN_CLOSED],
    [{ status: 400, error: WORDS.JOIN_TERMS }, WORDS.JOIN_TERMS],
    [{ status: 429, error: WORDS.THROTTLED }, WORDS.THROTTLED],
    [{ status: 403, error: WORDS.SUSPENDED }, WORDS.SUSPENDED],
    [{ status: 502, raw: true }, "Something went wrong. Please try again."],
  ]) {
    const w = world(NEW); w.refuse["/api/addin/join"] = refusal;
    const h = await join(w, { search: "?for=word" });
    fill(h); h.tick_("word-agree"); h.submit("form-start"); await h.settle();
    assert.strictEqual(h.text("err"), words);
    assert.strictEqual(h.shown("form-code"), false, "no code step after a refusal");
    h.close();
  }
  const w = world(NEW); w.offline["/api/addin/join"] = true;
  const h = await join(w, { search: "?for=word" });
  fill(h); h.tick_("word-agree"); h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("err"), "The accounts service could not be reached. Try again in a moment.");
  h.close();
});

test("Word is on but nobody can sign up yet: the Join page stays the MCP's alone", async () => {
  for (const [why, over, more] of [
    ["the server names no terms", { terms: "" }, {}],
    ["the terms file is another version than the server names", { terms: "9.9" }, {}],
    ["the terms file cannot be read", {}, { termsFile: false }],
    ["buying is not open", { buying: false }, {}],
  ]) {
    const h = await join(world(Object.assign({}, NEW, over)), Object.assign({ search: "?for=word" }, more));
    assert.strictEqual(h.document.querySelectorAll('[id^="word-"], .choices').length, 0, why);
    fill(h); h.type("area1", "Tax"); h.tick_("agree"); h.submit("form-start"); await h.settle();
    assert.deepStrictEqual(h.calls(/join/).map((c) => c[0]), ["/api/member/join"], why);
    h.close();
  }
});

test("a signed-in person on the Join page: to the Word step on their page, or kept here to add the MCP membership", async () => {
  const w = world();
  let h = await join(w, { session: { email: "holly@zztest.test" }, search: "?for=word" });
  assert.strictEqual(h.seen.navigations, 1);       // ../member/#word
  h.close();
  h = await join(w, { session: { email: "holly@zztest.test" }, search: "?for=mcp" });
  assert.strictEqual(h.seen.navigations, 0, "a person with Word alone adds the MCP membership here");
  assert.strictEqual(h.$("email").value, "holly@zztest.test");
  assert.strictEqual(h.document.querySelector('input[name="word-want"]:checked').value, "mcp");
  h.close();
  h = await join(w, { session: { email: "holly@zztest.test" } });
  assert.strictEqual(h.seen.navigations, 1, "as always");
  h.close();
});
