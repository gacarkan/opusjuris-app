"use strict";
// Opus Juris Word with a free token and a trial (the owner, 2026-12-30): when the server says free_tokens is above
// 0, a person signs up with no card and nothing to pay, their page gives the installer at once, and it says how
// the trial stands; once the trial has ended with nothing bought it says so with the way to buy, and with buying
// closed it shows no button that does nothing. With free_tokens at 0 the pages are as they were (the other test
// files run that way). The back end is stubbed (word-server.js).
//   node --test "C:\dev\opusjuris-billing\test\account\word-free.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { open, TERMS_VERSION } = require("./harness.js");
const { world, wordServer, WORDS } = require("./word-server.js");

const DASH = /[\u2012\u2013\u2014\u2015\u2212]/;
const NORA = { email: "nora@zztest.test", name: "Nora New", id: "m9" };
const FREE = { free: 1, trialDays: 7 };
// nobody yet: the Join page's person
const NEW = Object.assign({ member: "word-only", products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0, spent: 0, me: NORA }, FREE);
// signed up, the add-in theirs, never signed in from Word
const SIGNED_UP = Object.assign({}, NEW, { products: ["word"], wallet: { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true } });
const ENDS = "2027-01-06T17:00:00+00:00";
const trial = (over) => Object.assign({ started: true, ends_at: ENDS, days_left: 5, ended: false, bought: false, free_tokens: 1, free_left_tokens: 0.6 }, over || {});
const ON_TRIAL = Object.assign({}, SIGNED_UP, { wallet: { role: "holder", balance_usd: 30, balance_tokens: 0.6, low: false, out: false }, trial: trial(), spent: 20,
  machines: [{ machine: "machine-aaaaaaaaaaaaaaaa", name: "OFFICE-PC", platform: "Windows", first_used: "2026-12-30T17:00:00+00:00", last_used: "2027-01-01T17:00:00+00:00" }] });
const OVER = Object.assign({}, ON_TRIAL, { wallet: { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true },
  trial: trial({ days_left: 0, ended: true, free_left_tokens: 0 }) });
const MAX = { me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active", products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0 };

const join = (w, more) => open(Object.assign({ page: "join", server: wordServer(w) }, more || {}));
const page = (w, more) => open(Object.assign({ page: "member", server: wordServer(w), session: { email: w.me.email } }, more || {}));
const choose = async (h, what) => { const r = h.document.querySelector('input[name="word-want"][value="' + what + '"]'); r.checked = true; r.dispatchEvent(new h.window.Event("change", { bubbles: true })); await h.settle(); };
const fill = (h) => { h.type("name", "Nora New"); h.type("email", "Nora@ZZTEST.test"); };
const items = (h, sel) => [...h.document.querySelectorAll(sel)].map((li) => h.text(li));
const facts = (h) => [...h.document.querySelectorAll("#word-card .facts > div")].map((d) => [h.text(d.firstChild), h.text(d.lastChild)]);
const banners = (h) => [...h.document.querySelectorAll("#word-card .banner")].map((b) => [b.className.replace(/\s*word-note|banner\s*/g, "").trim(), h.text(b)]);
const act = (h, name) => h.document.querySelector('[data-act="' + name + '"]');
const TRIAL_LINES = [
  "No monthly fee.",
  "No card is needed to start.",
  "You get 1 free token and 7 days to try it.",
  "The trial starts the first time you sign in from Word on your computer.",
  "The free token is given once for each person and once for each computer.",
  "After 7 days, you buy tokens to go on. The first purchase is at least $400.",
  "What is left of the free token ends with the trial.",
];
const PRICES = [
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
];
const RULES = [
  "Tokens you buy do not expire.",
  "Unused tokens you bought are refunded when you ask by email at info@opusjuris.com. A free token is not refunded.",
  "Each person may spend up to $200 a day. To raise the limit, write to info@opusjuris.com.",
  "Two computers for each person.",
  "You may share your tokens: each person you add signs in with their own account.",
  "Windows desktop Word only, for now.",
  "The MCP membership does not cover use in Word.",
];
const INSTALL = [
  "Close Word, then run the installer you downloaded (OpusJurisWord-Setup-1.0.0.exe).",
  "Open Word, then click Draft on the Home tab, in the group Opus Juris.",
  "Sign in with your email address.",
];

// ── the Join page ──
test("the Join page with a free token: what a person gets is said from the server's numbers, and nothing is bought on the way in", async () => {
  for (const buying of [false, true]) {                 // the sign-up is open whether or not tokens can be bought yet
    const h = await join(world(Object.assign({}, NEW, { buying })), { search: "?for=word" });
    assert.strictEqual(h.document.querySelector('input[name="word-want"]:checked').value, "word");
    assert.deepStrictEqual(items(h, "label.choice b"), ["MCP membership", "Opus Juris Word", "Both"]);
    assert.strictEqual(h.text(h.document.querySelectorAll("label.choice")[1].querySelector("span > span")), "The add-in for Microsoft Word. No monthly fee. You get 1 free token and 7 days to try it.");
    assert.strictEqual(h.text("word-pitch-title"), "Try it for 7 days.");
    assert.strictEqual(h.text(h.document.querySelector("#word-pitch .then")), "No monthly fee. No card is needed to start.");
    assert.deepStrictEqual(items(h, "#word-trial li"), TRIAL_LINES.slice(2));
    assert.deepStrictEqual([...h.window.OJWord.trialLines()], TRIAL_LINES);
    // the price list is as it was, and the rules say which tokens do not expire and which are refunded
    assert.deepStrictEqual([...h.document.querySelectorAll("#word-pitch .prices tr")].map((r) => [h.text(r.querySelector("th")), h.text(r.querySelector("td"))]), PRICES);
    assert.deepStrictEqual(items(h, "#word-pitch .ticks:not(#word-trial) li"), RULES);
    // no amount to choose, no payment said, and the terms to accept
    assert.strictEqual(h.$("word-amount-field"), null);
    assert.strictEqual(h.document.querySelectorAll('[data-act="less"], [data-act="more"], [data-act="buy"]').length, 0);
    assert.strictEqual(h.shown("word-agree-field"), true);
    assert.strictEqual(h.text(h.document.querySelector(".next")), "Next, we email you a code. Then your account page gives you the installer. No card is needed.");
    await choose(h, "both");
    assert.strictEqual(h.text(h.document.querySelector(".next")), "Next, we email you a code. Your MCP trial starts when you add a card. Opus Juris Word needs no card to start.");
    assert.strictEqual(h.shown("word-pitch-title"), false, "one headline on the page");
    ["word-agree-field", "word-pitch", "area1", "agree", "pitch-title"].forEach((id) => assert.strictEqual(h.shown(id), true, id));
    await choose(h, "mcp");
    assert.match(h.text(h.document.querySelector(".next")), /Your trial starts when you add a card/);
    ["word-agree-field", "word-pitch"].forEach((id) => assert.strictEqual(h.shown(id), false, id));
    assert.deepStrictEqual(h.seen.errors, []);
    h.close();
  }
});

test("the words follow the server's numbers: another number of tokens or days, and no end at all", async () => {
  let h = await join(world(Object.assign({}, NEW, { free: 2, trialDays: 14 })), { search: "?for=word" });
  assert.deepStrictEqual([...h.window.OJWord.trialLines()], [
    "No monthly fee.",
    "No card is needed to start.",
    "You get 2 free tokens and 14 days to try it.",
    "The trial starts the first time you sign in from Word on your computer.",
    "The free tokens are given once for each person and once for each computer.",
    "After 14 days, you buy tokens to go on. The first purchase is at least $400.",
    "What is left of the free tokens ends with the trial.",
  ]);
  assert.strictEqual(h.text("word-pitch-title"), "Try it for 14 days.");
  h.close();
  h = await join(world(Object.assign({}, NEW, { free: 0.5, trialDays: 1 })), { search: "?for=word" });
  assert.strictEqual(h.window.OJWord.trialLines()[2], "You get 0.5 free token and 1 day to try it.");
  assert.strictEqual(h.window.OJWord.trialLines()[5], "After 1 day, you buy tokens to go on. The first purchase is at least $400.");
  h.close();
  // no end set (trial_days 0): a free token, and no trial is spoken of
  h = await join(world(Object.assign({}, NEW, { trialDays: 0 })), { search: "?for=word" });
  assert.deepStrictEqual([...h.window.OJWord.trialLines()], [
    "No monthly fee.",
    "No card is needed to start.",
    "You get 1 free token to try it.",
    "It is added the first time you sign in from Word on your computer.",
    "The free token is given once for each person and once for each computer.",
    "When it is used up, you buy tokens to go on. The first purchase is at least $400.",
  ]);
  assert.strictEqual(h.text("word-pitch-title"), "Try it with 1 free token.");
  assert.ok(!/trial/i.test(h.text("word-pitch")), "no trial is named when there is no end");
  h.close();
  // the first purchase's least is the server's
  const w = world(NEW); w.about = { first_purchase_usd: 500 };
  h = await join(w, { search: "?for=word" });
  assert.strictEqual(h.window.OJWord.trialLines()[5], "After 7 days, you buy tokens to go on. The first purchase is at least $500.");
  h.close();
});

test("free_tokens at 0: the Join page and its rules are as they were, whatever trial_days says", async () => {
  let h = await join(world(Object.assign({}, NEW, { free: 0, trialDays: 7 })), { search: "?for=word" });
  assert.deepStrictEqual([...h.window.OJWord.trialLines()], []);
  assert.strictEqual(h.$("word-trial"), null);
  assert.strictEqual(h.text("word-pitch-title"), "Pay only for what you use.");
  assert.strictEqual(h.shown("word-amount-field"), true);
  assert.deepStrictEqual(items(h, "#word-pitch .ticks li").slice(0, 2), ["Tokens do not expire.", "Unused tokens are refunded when you ask by email at info@opusjuris.com."]);
  assert.match(h.text(h.document.querySelector(".next")), /Then you pay on our payment processor's page/);
  h.close();
  // and with buying closed there is no Word on the Join page at all, as before
  h = await join(world(Object.assign({}, NEW, { free: 0, buying: false })), { search: "?for=word" });
  assert.strictEqual(h.document.querySelectorAll('[id^="word-"], .choices').length, 0);
  h.close();
  // a server that says nothing of free tokens (an older one): the same
  const w = world(Object.assign({}, NEW, { free: 0 })); w.about = { free_tokens: undefined, trial_days: undefined };
  h = await join(w, { search: "?for=word" });
  assert.strictEqual(h.text("word-pitch-title"), "Pay only for what you use.");
  h.close();
  // sign-up closed (no terms shown): no Word, free token or not
  h = await join(world(Object.assign({}, NEW, { terms: "" })), { search: "?for=word" });
  assert.strictEqual(h.document.querySelectorAll('[id^="word-"], .choices').length, 0);
  h.close();
});

test("Word alone with a free token: name, email, the terms, the code, and on to their own page with nothing paid", async () => {
  const w = world(Object.assign({}, NEW, { buying: false })), h = await join(w, { search: "?for=word" });
  h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("word-agree-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.calls(/join/).length, 0);
  fill(h); h.tick_("word-agree");
  h.submit("form-start"); await h.settle();
  assert.deepStrictEqual(h.calls(/join/).map((c) => [c[0], c[1], c[2]]),
    [["/api/addin/join", { email: "nora@zztest.test", name: "Nora New", accept_terms: true, terms_version: TERMS_VERSION }, ""]]);
  assert.deepStrictEqual(w.products, ["word"], "registering gave the add-in");
  await h.code("123456");
  assert.strictEqual(h.calls(/\/buy/).length, 0, "nothing is bought");
  assert.strictEqual(h.calls(/join/).length, 1);
  assert.deepStrictEqual(h.seen.gone, ["../member/#word"]);
  assert.strictEqual(h.text("word-status"), "Taking you to your account page.");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-new"), "1");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-note"), null);
  assert.strictEqual(h.calls(/\/api\/member\/join/).length, 0, "no MCP registration");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("both with a free token: the MCP's registration, then Word added to the account once the code is in, and on to the card step", async () => {
  const w = world(Object.assign({}, NEW, { member: "pending", termsAccepted: false })), h = await join(w);
  await choose(h, "both");
  fill(h); h.type("area1", "Family Law"); h.tick_("agree"); h.tick_("word-agree");
  h.submit("form-start"); await h.settle();
  assert.deepStrictEqual(h.calls(/join/).map((c) => c[0]), ["/api/member/join"], "one registration and one emailed code");
  await h.code("123456");
  assert.deepStrictEqual(h.calls(/addin\/join/).map((c) => [c[1], c[2]]), [[{ accept_terms: true, terms_version: TERMS_VERSION }, "Bearer tok-nora@zztest.test"]]);
  assert.deepStrictEqual(w.products, ["word"]);
  assert.strictEqual(h.calls(/\/buy/).length, 0);
  assert.deepStrictEqual(h.seen.gone, ["../member/#welcome"], "the member's page asks for the card that starts the MCP trial");
  h.close();
  // Word could not be added just then: their page says why, and offers the step again
  const w2 = world(Object.assign({}, NEW, { member: "pending", termsAccepted: false })), h2 = await join(w2);
  await choose(h2, "both");
  fill(h2); h2.type("area1", "Family Law"); h2.tick_("agree"); h2.tick_("word-agree");
  h2.submit("form-start"); await h2.settle();
  w2.refuse["/api/addin/join"] = { status: 429, error: WORDS.THROTTLED };
  await h2.code("123456");
  assert.deepStrictEqual(h2.seen.gone, ["../member/#word"]);
  assert.strictEqual(h2.window.sessionStorage.getItem("oj-word-note"), WORDS.THROTTLED);
  assert.strictEqual(h2.window.sessionStorage.getItem("oj-word-new"), null);
  h2.close();
});

// ── the member's page ──
test("after sign-up: the installer and the three steps with nothing bought, and no button that does nothing while buying is closed", async () => {
  const w = world(Object.assign({}, SIGNED_UP, { buying: false }));
  const h = await page(w, { hash: "#word", storage: { "oj-word-new": "1" } });
  assert.strictEqual(h.text("flash"), "You are signed up for Opus Juris Word. Download the installer below, then sign in from Word.");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-new"), null, "said once");
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-top > section")].map((s) => s.id), ["word-card", "word-usage", "word-share", "word-machines"]);
  assert.strictEqual(h.text("word-balance"), "$0.00 (0 tokens)");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Not started");
  assert.deepStrictEqual(banners(h), [["ok", "Your free token is added the first time you sign in from Word on your computer. Your 7-day trial starts then."]]);
  // the download, without a purchase
  assert.strictEqual(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.strictEqual(h.text("word-download"), "Download the installer");
  assert.deepStrictEqual(items(h, "#word-card ol.steps li"), INSTALL);
  // buying is closed: said plainly, and no Buy button or amount is drawn
  assert.strictEqual(h.text("word-no-buy"), "Buying tokens is not open yet. It opens soon.");
  assert.strictEqual(h.document.querySelectorAll('[data-act="buy"], [data-act="less"], [data-act="more"], #word-amount').length, 0);
  assert.strictEqual(h.calls(/\/buy/).length, 0);
  assert.strictEqual(h.text("word-refunds"), "Tokens you buy do not expire. A free token is not refunded. For a refund of unused tokens you bought, or to raise your daily limit of $200, write to info@opusjuris.com.");
  assert.strictEqual(h.text(h.document.querySelector("#word-machines .empty")), "No computer yet. One is added when you sign in from Word.");
  // no MCP card form for a person who came for Word alone
  assert.strictEqual(h.calls(/card-session/).length, 0);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
  // buying open: the same page, with the way to buy beside the download (a first purchase)
  const h2 = await page(world(SIGNED_UP));
  assert.strictEqual(h2.$("word-no-buy"), null);
  assert.strictEqual(h2.text(act(h2, "buy")), "Buy tokens");
  assert.strictEqual(h2.text("word-amount"), "$400.00 (8 tokens)");
  assert.strictEqual(h2.text(h2.document.querySelector("#word-amount-field .sub")), "At least $400 the first time, in steps of $100.");
  assert.ok(h2.$("word-download"), "and the installer needs no purchase");
  assert.strictEqual(h2.text("flash"), "", "nothing is announced on an ordinary visit");
  h2.close();
  // the installer is not there yet: said, and the steps stay
  const h3 = await page(world(Object.assign({}, SIGNED_UP, { download: null })));
  assert.strictEqual(h3.text("word-download-none"), WORDS.DOWNLOAD_NONE);
  assert.strictEqual(h3.$("word-download"), null);
  h3.close();
});

test("signed in from Word on a computer that already had its free token: none was added, and the page does not promise one there", async () => {
  const h = await page(world(Object.assign({}, SIGNED_UP, { machines: ON_TRIAL.machines })));
  assert.deepStrictEqual(banners(h), [["warn", "No free token has been added. One is added when you sign in from Word on a computer that has not had one."]]);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "No tokens");
  assert.strictEqual(h.text(act(h, "buy")), "Buy tokens");
  assert.ok(h.$("word-download"));
  h.close();
});

test("on trial: the days left, what is left of the free token, and Buy tokens when buying is open", async () => {
  let h = await page(world(ON_TRIAL));
  assert.strictEqual(h.text("word-balance"), "$30.00 (0.6 token)");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "On trial");
  assert.deepStrictEqual(banners(h), [["ok", "Your trial has 5 days left. It ends on Jan 6, 2027. What is left of your free token ends then. After that, you buy tokens to go on."]]);
  assert.deepStrictEqual(facts(h), [["Free token left", "0.6 token"], ["Trial", "5 days left"], ["Spent today", "$20.00 of $200"], ["Computers", "1 of 2"], ["People sharing", "0"]]);
  assert.strictEqual(h.text(act(h, "buy")), "Buy tokens");
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)", "their first purchase");
  h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 400 }]);
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  h.close();
  // the last day; buying closed: no button
  h = await page(world(Object.assign({}, ON_TRIAL, { buying: false, trial: trial({ days_left: 1, free_left_tokens: 1 }), wallet: { role: "holder", balance_usd: 50, balance_tokens: 1, low: false, out: false } })));
  assert.strictEqual(banners(h)[0][1], "Your trial has 1 day left. It ends on Jan 6, 2027. What is left of your free token ends then. After that, you buy tokens to go on.");
  assert.deepStrictEqual(facts(h).slice(0, 2), [["Free token left", "1 token"], ["Trial", "1 day left"]]);
  assert.strictEqual(h.text("word-no-buy"), "Buying tokens is not open yet. It opens soon.");
  assert.strictEqual(act(h, "buy"), null);
  h.close();
  // the free token used up before the trial's end: out of balance as anyone is, and still on trial
  h = await page(world(Object.assign({}, ON_TRIAL, { wallet: { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true }, trial: trial({ free_left_tokens: 0 }) })));
  assert.deepStrictEqual(banners(h).map((b) => b[0]), ["bad", "ok"]);
  assert.strictEqual(banners(h)[0][1], "Your balance is used up. The charged tools in Word are off until you buy tokens. Reading and the free checks still work.");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "No tokens");
  assert.deepStrictEqual(facts(h).slice(0, 2), [["Free token left", "0 tokens"], ["Trial", "5 days left"]]);
  h.close();
  // bought during the trial: the rest of the free token is theirs until its end, and nothing tells them to buy
  h = await page(world(Object.assign({}, ON_TRIAL, { purchases: 1, wallet: { role: "holder", balance_usd: 430, balance_tokens: 8.6, low: false, out: false }, trial: trial({ bought: true }) })));
  assert.deepStrictEqual(banners(h), [["ok", "Your trial has 5 days left. It ends on Jan 6, 2027. What is left of your free token ends then."]]);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Ready");
  assert.strictEqual(h.text("word-amount"), "$100.00 (2 tokens)", "a later purchase");
  h.close();
  // no end set: the free token, and no trial spoken of
  h = await page(world(Object.assign({}, ON_TRIAL, { trialDays: 0, trial: trial({ ends_at: null, days_left: null }) })));
  assert.deepStrictEqual(banners(h), []);
  assert.deepStrictEqual(facts(h)[0], ["Free token left", "0.6 token"]);
  assert.ok(!facts(h).some((f) => f[0] === "Trial"));
  h.close();
});

test("the trial has ended and nothing was bought: said in the server's words, with Buy tokens; buying closed, no dead button", async () => {
  let h = await page(world(OVER));
  assert.deepStrictEqual(banners(h), [["bad", "Your 7-day trial has ended. Buy tokens to go on. The first purchase is $400."]]);
  assert.strictEqual(banners(h)[0][1], WORDS.TRIAL_ENDED);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Trial ended");
  assert.strictEqual(h.text("word-balance"), "$0.00 (0 tokens)");
  assert.ok(!facts(h).some((f) => /Trial|Free token/.test(f[0])), "nothing is left of it to count");
  assert.strictEqual(h.text(act(h, "buy")), "Buy tokens");
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)");
  assert.strictEqual(act(h, "less").disabled, true, "never under the first purchase's least");
  assert.ok(h.$("word-download"), "the installer stays theirs");
  h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 400 }]);
  h.close();
  h = await page(world(Object.assign({}, OVER, { buying: false })));
  assert.strictEqual(banners(h)[0][1], WORDS.TRIAL_ENDED);
  assert.strictEqual(h.text("word-no-buy"), "Buying tokens is not open yet. It opens soon.");
  assert.strictEqual(h.document.querySelectorAll('[data-act="buy"], [data-act="less"], [data-act="more"]').length, 0);
  h.close();
  // they bought after it ended: an ordinary customer, and no word of the trial
  h = await page(world(Object.assign({}, OVER, { purchases: 1, wallet: { role: "holder", balance_usd: 400, balance_tokens: 8, low: false, out: false }, trial: trial({ days_left: 0, ended: true, bought: true, free_left_tokens: 0 }) })));
  assert.deepStrictEqual(banners(h), []);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Ready");
  assert.ok(!/trial/i.test(h.text("word-card")));
  h.close();
});

test("a person who uses someone else's tokens is told nothing of a trial", async () => {
  const h = await page(world(Object.assign({}, FREE, { me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" },
    wallet: { role: "member", holder: "Holly Holder", balance_usd: 312.4, balance_tokens: 6.248, low: false, out: false }, machines: [], people: [], mine: [], spent: 0 })));
  assert.deepStrictEqual(banners(h), []);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Ready");
  assert.ok(!facts(h).some((f) => /Trial|Free token/.test(f[0])) && !/trial/i.test(h.text("word-card")));
  assert.strictEqual(h.text("word-no-buy"), "Only Holly Holder buys tokens for this balance.");
  h.close();
});

test("an MCP member adds Word on their own page with no purchase: the terms, one click, and the installer", async () => {
  const w = world(Object.assign({}, MAX, FREE, { buying: false }));
  const h = await page(w);
  assert.strictEqual(h.$("word-card"), null);
  assert.strictEqual(h.text(act(h, "open")), "Add Opus Juris Word");
  h.click(act(h, "open")); await h.settle();
  assert.strictEqual(h.text("word-add-title"), "Add Opus Juris Word");
  assert.deepStrictEqual(items(h, "#word-add #word-trial li"), TRIAL_LINES);
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-add .prices tr")].map((r) => [h.text(r.querySelector("th")), h.text(r.querySelector("td"))]), PRICES);
  assert.deepStrictEqual(items(h, "#word-add .includes:not(#word-trial) li"), RULES);
  assert.strictEqual(h.document.querySelectorAll('#word-add [data-act="buy"], #word-amount, #word-add .secure').length, 0, "no amount, no payment");
  assert.strictEqual(h.text(act(h, "start")), "Get Opus Juris Word");
  // the terms first
  h.click(act(h, "start")); await h.settle();
  assert.strictEqual(h.text("word-accept-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.calls(/addin\/join/).length, 0);
  h.tick_("word-accept"); h.click(act(h, "start")); await h.settle();
  assert.deepStrictEqual(h.calls(/addin\/join/).map((c) => [c[1], c[2]]), [[{ accept_terms: true, terms_version: TERMS_VERSION }, "Bearer tok-max@zztest.test"]]);
  assert.strictEqual(h.calls(/\/buy/).length, 0);
  // their page now has Word beside the membership, with the installer
  assert.strictEqual(h.text("flash"), "Opus Juris Word was added. Download the installer below, then sign in from Word.");
  assert.ok(h.$("word-card") && h.$("word-download"));
  assert.strictEqual(h.$("word-add"), null);
  assert.deepStrictEqual(items(h, "h2.group"), ["Opus Juris Word", "MCP membership"]);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Not started");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
  // free_tokens at 0 with buying closed: no step is offered, as before
  const h0 = await page(world(Object.assign({}, MAX, { buying: false })));
  assert.strictEqual(h0.document.querySelectorAll('[id^="word-"]').length - h0.document.querySelectorAll("#word-top, #word-end").length, 0);
  h0.close();
});

test("a person who registered for Word before free tokens were given starts with one click, and a refusal is said in the server's words", async () => {
  // an account for Word alone, the terms accepted then, no add-in yet
  const w = world(Object.assign({}, NEW, { buying: false }));
  let h = await page(w);
  assert.strictEqual(h.text("word-add-title"), "Opus Juris Word");
  assert.deepStrictEqual(items(h, "#word-add #word-trial li"), TRIAL_LINES);
  assert.strictEqual(h.$("word-accept"), null, "they accepted the terms when they signed up");
  h.click(act(h, "start")); await h.settle();
  assert.deepStrictEqual(h.calls(/addin\/join/).map((c) => c[1]), [{}]);
  assert.ok(h.$("word-card") && h.$("word-download"));
  h.close();
  // the server asks for the terms after all (a new version): they are shown, and the step goes again with them
  const w2 = world(Object.assign({}, NEW, { buying: false }));
  h = await page(w2);
  w2.termsAccepted = false;
  h.click(act(h, "start")); await h.settle();
  assert.strictEqual(h.text("word-said"), WORDS.TERMS_NEEDED);
  assert.ok(h.$("word-accept"), "the terms are asked for");
  assert.strictEqual(h.$("word-card"), null);
  h.tick_("word-accept"); h.click(act(h, "start")); await h.settle();
  assert.deepStrictEqual(h.calls(/addin\/join/).map((c) => c[1]), [{}, { accept_terms: true, terms_version: TERMS_VERSION }]);
  assert.ok(h.$("word-card"));
  h.close();
  // any other refusal: in the server's words, and the button is there to try again
  for (const [refusal, words] of [[{ status: 429, error: WORDS.THROTTLED }, WORDS.THROTTLED], [{ status: 500, raw: true }, "Something went wrong. Please try again."]]) {
    const w3 = world(Object.assign({}, NEW, { buying: false }));
    w3.refuse["/api/addin/join"] = refusal;
    h = await page(w3);
    h.click(act(h, "start")); await h.settle();
    assert.strictEqual(h.text("word-said"), words);
    assert.strictEqual(act(h, "start").disabled, false);
    assert.strictEqual(h.$("word-card"), null);
    h.close();
  }
});

test("who am I is the server's latest word on the free token, whatever the page was told a minute ago", async () => {
  // what anyone may know said no free token (it may be a minute old); who am I says there is one
  const w = world(ON_TRIAL); w.about = { free_tokens: 0, trial_days: 0 };
  let h = await page(w);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "On trial");
  assert.strictEqual(h.window.OJWord.rules.freeTokens, 1);
  assert.strictEqual(h.window.OJWord.rules.trialDays, 7);
  h.close();
  // and the other way: switched off since, the page is as it was for anyone
  const w0 = world(Object.assign({}, ON_TRIAL, { free: 0, trialDays: 0 })); w0.about = { free_tokens: 1, trial_days: 7 };
  h = await page(w0);
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Ready");
  assert.deepStrictEqual(banners(h), []);
  assert.strictEqual(h.text("word-refunds"), "Tokens do not expire. For a refund of unused tokens, or to raise your daily limit of $200, write to info@opusjuris.com.");
  h.close();
});

test("no em or en dash, nothing unfinished, and every field labelled in what the pages draw with a free token", async () => {
  const states = [
    ["join", world(NEW), { search: "?for=both" }],
    ["join", world(Object.assign({}, NEW, { trialDays: 0 })), { search: "?for=word" }],
    ["member", world(Object.assign({}, SIGNED_UP, { buying: false })), { hash: "#word", storage: { "oj-word-new": "1" } }],
    ["member", world(ON_TRIAL), {}],
    ["member", world(OVER), {}],
    ["member", world(Object.assign({}, OVER, { buying: false })), {}],
    ["member", world(Object.assign({}, MAX, FREE)), { hash: "#word" }],
    ["member", world(NEW), {}],
  ];
  for (const [which, w, more] of states) {
    const h = await open(Object.assign({ page: which, server: wordServer(w), session: which === "member" ? { email: w.me.email } : null }, more));
    const roots = [...h.document.querySelectorAll('[id^="word-"], .choices, #form-start, #flash')];
    assert.ok(roots.length > 0);
    roots.forEach((el) => {
      const text = el.textContent + " " + [...el.querySelectorAll("[aria-label], [title]")].map((x) => (x.getAttribute("aria-label") || "") + (x.getAttribute("title") || "")).join(" ");
      assert.ok(!DASH.test(text), which + " #" + el.id + ": " + text.slice(0, 200));
      assert.ok(!/undefined|\[object|NaN|null/.test(text), which + " #" + el.id + " shows something unfinished: " + text.slice(0, 300));
    });
    const mine = [...h.document.querySelectorAll('[id^="word-"], .choices')];
    const inside = (sel) => mine.flatMap((r) => [...r.querySelectorAll(sel)].concat(r.matches(sel) ? [r] : []));
    inside("input, output, select").forEach((el) => {
      const labelled = el.closest("label") || (el.id && h.document.querySelector('label[for="' + el.id + '"]')) || el.getAttribute("aria-label");
      assert.ok(labelled, which + ": " + el.outerHTML.slice(0, 80) + " has a label");
    });
    inside("button, a").forEach((el) => assert.ok(h.text(el).length > 1, which + ": " + el.outerHTML.slice(0, 80) + " says what it does"));
    inside("button").forEach((el) => assert.ok(el.getAttribute("type") === "button" || el.closest("form"), "a button outside a form does not submit"));
    inside("[role=status], [aria-live]").forEach((el) => assert.ok(el.id, "a place that speaks can be found"));
    const ids = [...h.document.querySelectorAll("[id]")].map((e) => e.id);
    assert.strictEqual(new Set(ids).size, ids.length, which + ": " + ids.filter((x, i) => ids.indexOf(x) !== i).join(", "));
    assert.deepStrictEqual(h.seen.errors, []);
    h.close();
  }
});
