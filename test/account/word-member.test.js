"use strict";
// The member's page with Opus Juris Word ON: the balance, buying tokens and coming back from the payment page,
// usage, who shares the tokens, the computers, the download, an invitation taken, and every refusal in plain words.
// The back end is stubbed (word-server.js).
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { open, TERMS_VERSION } = require("./harness.js");
const { world, wordServer, WORDS, M1, M2 } = require("./word-server.js");
const { read, ROOT } = require("./harness.js");

const HOLLY = { email: "holly@zztest.test" };
const page = (w, more) => open(Object.assign({ page: "member", server: wordServer(w), session: { email: w.me.email } }, more || {}));
const act = (h, name, n) => h.document.querySelectorAll('[data-act="' + name + '"]')[n || 0];
const rows = (h, sel) => [...h.document.querySelectorAll(sel)].map((r) => [...r.children].map((c) => h.text(c)));
const facts = (h) => [...h.document.querySelectorAll("#word-card .facts > div")].map((d) => [h.text(d.firstChild), h.text(d.lastChild)]);
const mcpCards = (h) => [...h.document.querySelectorAll("#account .page > section.card")];
const SHARER = { me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" }, wallet: { role: "member", holder: "Holly Holder", balance_usd: 312.4, balance_tokens: 6.248, low: false, out: false },
  machines: [], people: [], mine: [{ machine: "", kind: "validate", calls: 3, used_usd: 1.5, used_tokens: 0.03 }], spent: 1.5 };
const MAX = { me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active" };
const NOBODY = { products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0 };

test("the balance is written in dollars and tokens together", async () => {
  const h = await page(world());
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)");
  const F = h.window.OJWord.format;
  [[312.4, 6.248, "$312.40 (6.248 tokens)"], [400, 8, "$400.00 (8 tokens)"], [399.875, 7.9975, "$399.87 (7.9975 tokens)"], [50, 1, "$50.00 (1 token)"],
    [0, 0, "$0.00 (0 tokens)"], [12.5, 0.25, "$12.50 (0.25 token)"], [1234.5, 24.69, "$1,234.50 (24.69 tokens)"], [0.125, 0.0025, "$0.12 (0.0025 token)"]]
    .forEach(([usd, tok, want]) => assert.strictEqual(F.balanceLine(usd, tok), want));
  assert.strictEqual(F.used(0.125, 0.0025), "$0.125 (0.0025 token)", "a charge keeps its half cent");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Ready");
  assert.strictEqual(h.document.querySelectorAll("#word-card .banner").length, 0, "no note while the balance is good");
  assert.strictEqual(h.text(h.document.querySelector("#account h1")), "Your Opus Juris account");
  assert.strictEqual(h.document.title, "Your account | Opus Juris");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("a low balance and an empty one are said, to the holder and to a person who shares it", async () => {
  let h = await page(world({ wallet: { role: "holder", balance_usd: 18.25, balance_tokens: 0.365, low: true, out: false } }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.warn")), "Your balance is low: under $25. Buy tokens so your work in Word is not stopped.");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "Low balance");
  assert.strictEqual(h.text("word-balance"), "$18.25 (0.365 token)");
  h.close();
  h = await page(world({ wallet: { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true } }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.bad")), "Your balance is used up. The charged tools in Word are off until you buy tokens. Reading and the free checks still work.");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .tag")), "No tokens");
  h.close();
  h = await page(world(Object.assign({}, SHARER, { wallet: Object.assign({}, SHARER.wallet, { balance_usd: 10, balance_tokens: 0.2, low: true }) })));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.warn")), "The balance you use is low: under $25. Ask Holly Holder to buy tokens.");
  h.close();
  h = await page(world({ spent: 200 }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.warn")), "You have reached your spending limit for today. To raise it, write to info@opusjuris.com.");
  h.close();
});

test("the holder's view: buy tokens in $100 steps, usage, sharing, computers, the download, refunds and the limit", async () => {
  const w = world({ days: [{ day: "2026-12-31", calls: 5, used_usd: 85.6, used_tokens: 1.712 }, { day: "2026-12-30", calls: 3, used_usd: 2, used_tokens: 0.04 }] });
  const h = await page(w);
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-top > section")].map((s) => s.id), ["word-card", "word-usage", "word-share", "word-machines"]);
  assert.strictEqual(h.text("word-whose"), "Your prepaid tokens for the Word add-in. No monthly fee.");
  assert.deepStrictEqual(facts(h), [["Spent today", "$12.50 of $200"], ["Computers", "2 of 2"], ["People sharing", "1"]]);
  // buying: a later purchase starts at one step and moves by one step
  assert.strictEqual(h.text("word-amount"), "$100.00 (2 tokens)");
  assert.strictEqual(act(h, "less").disabled, true);
  h.click(act(h, "more")); h.click(act(h, "more"));
  assert.strictEqual(h.text("word-amount"), "$300.00 (6 tokens)");
  assert.strictEqual(h.text(h.document.querySelector("#word-amount-field .sub")), "In steps of $100.");
  h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => [c[1], c[2]]), [[{ usd: 300 }, "Bearer tok-holly@zztest.test"]]);
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  // usage: by day, by kind, by computer, by person, and each person on each computer
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-usage h3")].map((x) => x.textContent), ["By day", "By kind", "By computer", "By person", "By person and computer"]);
  const tables = [...h.document.querySelectorAll("#word-usage table")].map((t) => [...t.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => h.text(c))));
  assert.deepStrictEqual(tables[0], [["Dec 31, 2026", "5", "$85.60 (1.712 tokens)"], ["Dec 30, 2026", "3", "$2.00 (0.04 token)"]]);
  assert.deepStrictEqual(tables[1], [["Citation validation", "5", "$2.50 (0.05 token)"], ["Opinion search", "2", "$0.25 (0.005 token)"], ["AI analysis", "1", "$84.85 (1.697 tokens)"]]);
  assert.deepStrictEqual(tables[2], [["OFFICE-PC", "6", "$2.25 (0.045 token)"], ["Computer 2", "2", "$85.35 (1.707 tokens)"]]);
  assert.deepStrictEqual(tables[3], [["Holly Holder (you)", "8", "$87.60 (1.752 tokens)", "1.752 tokens", "Dec 31, 2026"], ["Gus Guest", "3", "$1.50 (0.03 token)", "0.02 token", "Dec 31, 2026"]]);
  // the holder sees what each person used on each computer (usage's sharing.people[i].computers); a computer with no name is numbered
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-usage table")][4].querySelectorAll("thead th").length, 5);
  assert.deepStrictEqual(tables[4], [["Holly Holder (you)", "OFFICE-PC", "6", "$2.25 (0.045 token)", "Dec 31, 2026"], ["Holly Holder (you)", "Computer 2", "2", "$85.35 (1.707 tokens)", "Dec 31, 2026"],
    ["Gus Guest", "GUS-LAPTOP", "2", "$1.00 (0.02 token)", "Dec 31, 2026"], ["Gus Guest", "Computer 2", "1", "$0.50 (0.01 token)", "Dec 30, 2026"]]);
  // the download and the three steps
  assert.strictEqual(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.strictEqual(h.document.querySelectorAll("#word-card .steps li").length, 3);
  // refunds and the daily limit: both by email
  assert.strictEqual(h.text("word-refunds"), "Tokens do not expire. For a refund of unused tokens, or to raise your daily limit of $200, write to info@opusjuris.com.");
  assert.strictEqual(h.document.querySelector("#word-refunds a").getAttribute("href"), "mailto:info@opusjuris.com");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("a person who uses someone else's tokens sees whose they are, and nothing to buy or share", async () => {
  const h = await page(world(SHARER));
  assert.strictEqual(h.text("word-whose"), "You use Holly Holder's tokens.");
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)");
  assert.strictEqual(act(h, "buy"), undefined, "no buy button");
  assert.strictEqual(h.$("word-amount"), null);
  assert.strictEqual(h.text("word-no-buy"), "Only Holly Holder buys tokens for this balance.");
  assert.strictEqual(h.$("word-share"), null, "sharing is the holder's");
  assert.ok(!h.document.querySelector("#word-usage").textContent.includes("By person"));
  assert.deepStrictEqual(facts(h), [["Spent today", "$1.50 of $200"], ["Computers", "0 of 2"], ["Tokens bought by", "Holly Holder"]]);
  assert.strictEqual(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.strictEqual(h.text(h.document.querySelector("#word-machines .empty")), "No computer yet. One is added when you sign in from Word.");
  assert.strictEqual(h.calls(/\/buy/).length, 0);
  h.close();
});

test("back from the payment page: credited once, the balance, the download link and three install steps", async () => {
  const w = world(Object.assign({}, NOBODY, { paidFor: { cs_live_abc123: { usd: 400 } } }));
  const h = await page(w, { search: "?paid=cs_live_abc123" });
  assert.deepStrictEqual(h.calls(/buy\/done/).map((c) => c[1]), [{ session_id: "cs_live_abc123" }]);
  assert.strictEqual(h.window.location.search, "", "the payment's id is taken out of the address, so a reload does not ask again");
  assert.strictEqual(h.text("flash"), "Payment received. Your balance is $400.00 (8 tokens).");
  assert.ok(h.$("flash").classList.contains("ok"));
  assert.strictEqual(h.text("word-done-title"), "Payment received");
  assert.strictEqual(h.text("word-done-said"), "Your tokens were added. Your balance is $400.00 (8 tokens).");
  assert.strictEqual(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.strictEqual(h.text("word-download"), "Download the installer");
  assert.deepStrictEqual([...h.document.querySelectorAll("#word-done .steps li")].map((li) => h.text(li)),
    ["Close Word, then run the installer you downloaded (OpusJurisWord-Setup-1.0.0.exe).", "Open Word, then click Draft on the Home tab, in the group Opus Juris.", "Sign in with your email address."]);
  assert.strictEqual(h.document.querySelectorAll("#word-download").length, 1, "the download is offered once on the page");
  assert.strictEqual(h.text("word-balance"), "$400.00 (8 tokens)");
  // the page is read again (as after any action): the payment is not sent a second time
  h.click(act(h, "more")); h.click(act(h, "buy")); await h.settle();
  h.window.OJWord.go = () => {};
  assert.strictEqual(h.calls(/buy\/done/).length, 1);
  assert.deepStrictEqual(w.credited, ["cs_live_abc123"]);
  assert.strictEqual(w.wallet.balance_usd, 400);
  h.close();
});

test("a payment that was already added, one that did not go through, and one given up", async () => {
  let w = world({ paidFor: { cs_x1: { usd: 400 } }, credited: ["cs_x1"] });
  let h = await page(w, { search: "?paid=cs_x1" });
  assert.strictEqual(h.text("word-done-said"), "This payment was already added to your balance. Your balance is $312.40 (6.248 tokens).");
  assert.strictEqual(w.wallet.balance_usd, 312.4, "nothing is added twice");
  h.close();
  h = await page(world(), { search: "?paid=cs_unknown" });
  assert.strictEqual(h.text("flash"), WORDS.NOT_PAID);
  assert.ok(h.$("flash").classList.contains("bad"));
  assert.strictEqual(h.$("word-done"), null);
  h.close();
  w = world(); w.refuse["/api/addin/buy/done"] = { status: 403, error: WORDS.NOT_YOURS };
  h = await page(w, { search: "?paid=cs_other" });
  assert.strictEqual(h.text("flash"), WORDS.NOT_YOURS);
  h.close();
  h = await page(world(), { search: "?paid=cancel" });
  assert.strictEqual(h.text("flash"), "No tokens were bought, and nothing was charged.");
  assert.ok(h.$("flash").classList.contains("warn"));
  assert.strictEqual(h.calls(/buy\/done/).length, 0);
  assert.strictEqual(h.window.location.search, "");
  h.close();
  h = await page(world(), { search: "?paid=%3Cscript%3E" });
  assert.strictEqual(h.calls(/buy\/done/).length, 0, "nothing that is not a payment's id is sent");
  h.close();
});

test("back from the payment page signed out: the payment is credited after signing in, once", async () => {
  const w = world(Object.assign({}, NOBODY, { paidFor: { cs_later: { usd: 500 } } }));
  const h = await open({ page: "member", server: wordServer(w), search: "?paid=cs_later" });
  assert.strictEqual(h.calls(/buy\/done/).length, 0);
  assert.strictEqual(h.text(h.document.querySelector("#form-start p")), "Your Opus Juris account.");
  h.type("email", "holly@zztest.test"); h.submit("form-start"); await h.settle();
  await h.code("123456");
  assert.deepStrictEqual(h.calls(/buy\/done/).map((c) => c[1]), [{ session_id: "cs_later" }]);
  assert.strictEqual(h.text("word-balance"), "$500.00 (10 tokens)");
  h.close();
});

test("who shares my tokens: add by email, the waiting invitation, cancel it, remove a person", async () => {
  const w = world(), h = await page(w);
  assert.deepStrictEqual(rows(h, "#word-people .cardrow .what"), [["Gus Guest", "gus@zztest.test. Used $1.50 (0.03 token), 0.02 token this month, last on Dec 31, 2026.", "No allotment: may use the whole balance."]]);
  assert.strictEqual(h.$("word-invitations"), null);
  assert.strictEqual(h.document.querySelector('label[for="word-invite"]').textContent, "Add a person by email");
  // an address that is not one is stopped here
  h.submit("word-invite-form"); await h.settle();
  assert.strictEqual(h.text("word-invite-why"), "Enter the person's email.");
  h.type("word-invite", "not an email"); h.submit("word-invite-form"); await h.settle();
  assert.strictEqual(h.text("word-invite-why"), "Enter a valid email address.");
  assert.strictEqual(h.calls(/share\/invite/).length, 0);
  h.type("word-invite", " Ivy@ZZTEST.test "); h.submit("word-invite-form"); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/invite/).map((c) => c[1]), [{ email: "ivy@zztest.test" }]);
  assert.strictEqual(h.text("word-share-said"), "Invitation sent to ivy@zztest.test. The link works for 14 days.");
  assert.deepStrictEqual(rows(h, "#word-invitations .cardrow .what"), [["ivy@zztest.test", "Invitation sent. It works until Jan 13, 2027."]]);
  assert.strictEqual(h.$("word-invite").value, "", "ready for the next person");
  assert.strictEqual(h.$("word-link"), null);
  // cancel the invitation
  h.click(act(h, "remove-invite")); await h.settle();
  assert.strictEqual(h.text(h.document.querySelector("dialog.ask h2")), "Cancel this invitation?");
  await h.answer(false);
  assert.strictEqual(h.calls(/share\/remove/).length, 0);
  h.click(act(h, "remove-invite")); await h.settle(); await h.answer(true);
  assert.deepStrictEqual(h.calls(/share\/remove/).map((c) => c[1]), [{ invitation_id: "inv1" }]);
  assert.strictEqual(h.$("word-invitations"), null);
  assert.strictEqual(h.text("word-share-said"), "The invitation to ivy@zztest.test was cancelled.");
  // remove a person: asked first; what they used stays
  h.click(act(h, "remove-person")); await h.settle();
  assert.strictEqual(h.text(h.document.querySelector("dialog.ask h2")), "Remove Gus Guest?");
  await h.answer(true);
  assert.deepStrictEqual(h.calls(/share\/remove/)[1][1], { member_id: "m2" });
  assert.strictEqual(h.text(h.document.querySelector("#word-people .acts")), "Removed");
  assert.strictEqual(act(h, "remove-person"), undefined);
  assert.strictEqual(h.text("word-share-said"), "Gus Guest no longer uses your tokens.");
  assert.strictEqual(h.document.activeElement.id, "word-share-title", "the keyboard stays in the card");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("an invitation whose email is not sent hands the holder the link to pass on", async () => {
  for (const [mail, note] of [["off", WORDS.MAIL_OFF], ["failed", WORDS.MAIL_FAILED]]) {
    const h = await page(world({ mail }));
    h.type("word-invite", "ivy@zztest.test"); h.submit("word-invite-form"); await h.settle();
    assert.strictEqual(h.text("word-share-said"), note);
    assert.strictEqual(h.text("word-link"), "https://app.opusjuris.com/member/#invite=oj_wi_made");
    assert.deepStrictEqual(rows(h, "#word-invitations .cardrow .what"), [["ivy@zztest.test", "Invitation made. The email was not sent: give the person the link yourself. It works until Jan 13, 2027."]]);
    h.click(act(h, "copy-link")); await h.settle();
    assert.strictEqual(h.seen.copied, "https://app.opusjuris.com/member/#invite=oj_wi_made");
    h.close();
  }
});

test("my computers: the two machines, and Remove", async () => {
  const w = world(), h = await page(w);
  assert.deepStrictEqual(rows(h, "#word-machines .cardrow .what"), [["OFFICE-PC", "Windows. First used Dec 30, 2026. Last used Dec 31, 2026."], ["Computer 2", "Windows. First used Dec 31, 2026. Last used Dec 31, 2026."]]);
  assert.strictEqual(h.text(h.document.querySelector("#word-machines .tag")), "2 of 2");
  assert.strictEqual(h.text(h.document.querySelector("#word-machines .sub")), "Opus Juris Word works on two computers for each person. Remove one to use another.");
  h.click(act(h, "remove-machine", 1)); await h.settle();
  assert.strictEqual(h.text(h.document.querySelector("dialog.ask h2")), "Remove Computer 2?");
  await h.answer(false);
  assert.strictEqual(h.calls(/machine\/remove/).length, 0);
  h.click(act(h, "remove-machine", 0)); await h.settle(); await h.answer(true);
  assert.deepStrictEqual(h.calls(/machine\/remove/).map((c) => c[1]), [{ remove: M1 }]);
  assert.deepStrictEqual(rows(h, "#word-machines .cardrow .what").map((r) => r[0]), ["Computer 1"]);
  assert.strictEqual(h.text(h.document.querySelector("#word-machines .tag")), "1 of 2");
  assert.strictEqual(h.text("flash"), "OFFICE-PC was removed. Another computer can now sign in.");
  assert.strictEqual(M2, w.machines[0].machine);
  h.close();
});

test("a person with the MCP membership alone: their page as it is, and Add Opus Juris Word leading to the same step", async () => {
  const w = world(Object.assign({}, NOBODY, MAX)), h = await page(w);
  assert.strictEqual(h.text(h.document.querySelector("#account h1")), "Your MCP membership");
  assert.strictEqual(h.document.title, "Your MCP membership | Opus Juris");
  assert.ok(mcpCards(h).length === 5 && mcpCards(h).filter((c) => h.shown(c)).length === 5, "the MCP's cards are as they were");
  assert.strictEqual(h.$("word-top").children.length, 0);
  assert.strictEqual(h.$("word-end").previousElementSibling, mcpCards(h)[4], "the entry is under the MCP's cards");
  assert.strictEqual(h.text("word-add-title"), "Add Opus Juris Word");
  assert.strictEqual(h.$("word-amount"), null, "closed until asked for");
  h.click(act(h, "open")); await h.settle();
  assert.strictEqual(h.document.activeElement.id, "word-add-title");
  assert.strictEqual(h.document.querySelectorAll("#word-add .prices tr").length, 10);
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)");
  assert.strictEqual(act(h, "less").disabled, true);
  h.click(act(h, "buy")); await h.settle();
  assert.strictEqual(h.text("word-accept-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.calls(/\/buy$/).length, 0, "no payment without the terms");
  h.tick_("word-accept"); h.click(act(h, "more")); h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 500, accept_terms: true, terms_version: TERMS_VERSION }]);
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  assert.strictEqual(h.calls(/card-session/).length, 0);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("the Word step asked for by name (#word) opens with what went wrong said, and the amount kept", async () => {
  const w = world(Object.assign({}, NOBODY, MAX));
  const h = await page(w, { hash: "#word", storage: { "oj-word-note": WORDS.PAY_OFF, "oj-word-amount": "700" } });
  assert.strictEqual(h.text("flash"), WORDS.PAY_OFF);
  assert.strictEqual(h.text("word-amount"), "$700.00 (14 tokens)");
  assert.strictEqual(h.window.location.hash, "");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-note"), null);
  h.close();
});

test("a person with Word alone: no MCP cards, no card form, and a way to add the MCP membership", async () => {
  const h = await page(world());
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 0, "the MCP's cards are not theirs");
  assert.strictEqual(h.calls(/card-session/).length, 0, "a card would start the MCP membership: it is not asked for");
  assert.strictEqual(h.text("flash"), "");
  assert.strictEqual(h.document.querySelector(".group"), null);
  const add = h.document.querySelector("#word-add-mcp a");
  assert.strictEqual(add.textContent, "Add the MCP membership");
  assert.strictEqual(add.getAttribute("href"), "../join/?for=mcp");
  h.close();
  // signed up for Word, nothing bought yet: the step, open
  const fresh = await page(world(NOBODY));
  assert.strictEqual(mcpCards(fresh).filter((c) => fresh.shown(c)).length, 0);
  assert.strictEqual(fresh.calls(/card-session/).length, 0);
  assert.strictEqual(fresh.text("word-add-title"), "Opus Juris Word");
  assert.strictEqual(fresh.text("word-amount"), "$400.00 (8 tokens)");
  fresh.close();
  // the server's own word on it wins over the page's reading of the practice areas
  const said = await page(world(Object.assign({}, NOBODY, { mcpSignedUp: true })));
  assert.strictEqual(mcpCards(said).filter((c) => said.shown(c)).length, 4);
  assert.strictEqual(said.calls(/card-session/).length, 1, "an MCP registrant with no card yet is asked for one, as today");
  said.close();
  const not = await page(world(Object.assign({}, NOBODY, { member: "pending", mcpSignedUp: false, me: { email: "max@zztest.test", name: "Max Member", id: "m5" } })));
  assert.strictEqual(mcpCards(not).filter((c) => not.shown(c)).length, 0);
  assert.strictEqual(not.calls(/card-session/).length, 0);
  not.close();
});

test("a person with both sees both sections", async () => {
  const h = await page(world(MAX));
  assert.deepStrictEqual([...h.document.querySelectorAll(".group")].map((g) => g.textContent), ["Opus Juris Word", "MCP membership"]);
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 5);
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)");
  assert.strictEqual(h.text("plan-amt"), "$95");
  assert.strictEqual(h.$("word-add"), null);
  assert.strictEqual(h.$("word-add-mcp"), null);
  assert.strictEqual(h.text(h.document.querySelector("#account h1")), "Your Opus Juris account");
  // an MCP registrant with no card yet who also has Word: both, and the card form as today
  const p = await page(world({ member: "pending", me: { email: "max@zztest.test", name: "Max Member", id: "m5" } }));
  assert.strictEqual(mcpCards(p).filter((c) => p.shown(c)).length, 4);
  assert.strictEqual(p.calls(/card-session/).length, 1);
  p.close();
  h.close();
});

test("the invitation's link, signed out: name and terms, the code, and the member's page showing whose tokens", async () => {
  const w = world(Object.assign({}, NOBODY, { me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" } }));
  const h = await open({ page: "member", server: wordServer(w), hash: "#invite=" + w.inviteToken });
  assert.strictEqual(h.text(h.document.querySelector("#form-start h1")), "You are invited");
  assert.strictEqual(h.text(h.document.querySelector("#form-start p")), "Sign in, or create your account, to use Opus Juris Word on the tokens of the person who invited you. Use the email address the invitation was sent to.");
  assert.strictEqual(h.document.querySelector('label[for="word-name"]').textContent, "Full name");
  assert.strictEqual(h.shown(h.document.querySelector("#form-start .alt")), false);
  assert.strictEqual(h.$("word-amount"), null, "no purchase is asked of an invited person");
  h.submit("form-start"); await h.settle();
  assert.strictEqual(h.text("word-name-why"), "Enter your name.");
  assert.strictEqual(h.text("email-why"), "Enter your email.");
  assert.strictEqual(h.text("word-agree-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.document.activeElement.id, "word-name", "the first thing missing takes the keyboard");
  h.type("word-name", "Gus Guest"); h.type("email", "Gus@ZZTEST.test"); h.tick_("word-agree");
  h.submit("form-start"); await h.settle();
  assert.deepStrictEqual(h.calls(/join|request-code/).map((c) => [c[0], c[1]]), [["/api/addin/join", { email: "gus@zztest.test", name: "Gus Guest", accept_terms: true, terms_version: TERMS_VERSION }]]);
  await h.code("123456");
  assert.deepStrictEqual(h.calls(/share\/accept/).map((c) => [c[1], c[2]]), [[{ token: w.inviteToken, accept_terms: true, terms_version: TERMS_VERSION }, "Bearer tok-gus@zztest.test"]]);
  assert.strictEqual(h.text("flash"), "You now use Holly Holder's tokens in Opus Juris Word.");
  assert.strictEqual(h.text("word-done-title"), "You are in");
  assert.strictEqual(h.text("word-done-said"), "You use Holly Holder's tokens. The balance is $400.00 (8 tokens).");
  assert.strictEqual(h.text("word-whose"), "You use Holly Holder's tokens.");
  assert.strictEqual(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.strictEqual(act(h, "buy"), undefined, "no purchase");
  assert.strictEqual(h.calls(/\/buy/).length, 0);
  assert.strictEqual(h.calls(/card-session/).length, 0);
  assert.strictEqual(h.window.location.hash, "", "the link's token is out of the address");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-invite"), null);
  assert.strictEqual(h.$("word-invited"), null);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("the invitation's link, already signed in: accept with the terms, or not now", async () => {
  const w = world(Object.assign({}, NOBODY, { member: "active", me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" } }));
  let h = await page(w, { hash: "#invite=" + w.inviteToken });
  assert.strictEqual(h.text("word-invited-title"), "You are invited to use Opus Juris Word");
  assert.match(h.text("word-invited"), /You are signed in as gus@zztest\.test\. The invitation must have been sent to this address\./);
  assert.strictEqual(h.$("word-add"), null, "the invitation, not a purchase");
  h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.text("word-accept-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.calls(/share\/accept/).length, 0);
  h.tick_("word-accept"); h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.calls(/share\/accept/).length, 1);
  assert.strictEqual(h.text("word-whose"), "You use Holly Holder's tokens.");
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 5, "their MCP membership is beside it");
  h.close();
  h = await page(world(Object.assign({}, NOBODY, MAX)), { hash: "#invite=" + w.inviteToken });
  h.click(act(h, "decline")); await h.settle();
  assert.strictEqual(h.$("word-invited"), null);
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-invite"), null);
  assert.strictEqual(h.calls(/share\/accept/).length, 0);
  assert.strictEqual(h.text("word-add-title"), "Add Opus Juris Word");
  h.close();
});

test("an invitation that is closed, or for another address, says so in the server's words", async () => {
  // for another address: the link is kept, so the person can sign in with the right one
  let w = world(Object.assign({}, NOBODY, MAX));
  let h = await page(w, { hash: "#invite=" + w.inviteToken });
  h.tick_("word-accept"); h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.text("flash"), WORDS.INVITE_OTHER);
  assert.ok(h.$("word-invited"), "still offered");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-invite"), w.inviteToken);
  h.close();
  // closed or out of time: the link is dropped
  w = world(Object.assign({}, NOBODY, { member: "active", inviteTaken: true, me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" } }));
  h = await page(w, { hash: "#invite=" + w.inviteToken });
  h.tick_("word-accept"); h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.text("flash"), WORDS.INVITE_GONE);
  assert.strictEqual(h.$("word-invited"), null);
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-invite"), null);
  h.close();
  w = world(Object.assign({}, NOBODY, MAX)); w.refuse["/api/addin/share/accept"] = { status: 429, error: WORDS.THROTTLED };
  h = await page(w, { hash: "#invite=" + w.inviteToken });
  h.tick_("word-accept"); h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.text("flash"), WORDS.THROTTLED);
  h.close();
  // a link that is not an invitation's is not one
  h = await page(world(Object.assign({}, NOBODY, MAX)), { hash: "#invite=<script>" });
  assert.strictEqual(h.$("word-invited"), null);
  h.close();
});

test("the holder allots a person tokens: on the person's row, and with an invitation", async () => {
  const BAD = "Enter a number of tokens from 0 to 10,000. Leave it empty for no limit.";
  const w = world(), h = await page(w);
  const lot = () => h.text(h.document.querySelector("#word-people .lot"));
  assert.strictEqual(lot(), "No allotment: may use the whole balance.");
  assert.strictEqual(h.text(act(h, "allot")), "Allot tokens");
  assert.strictEqual(h.$("word-allot-form"), null, "the box opens when asked for");
  h.click(act(h, "allot")); await h.settle();
  assert.strictEqual(h.document.querySelector('label[for="word-allot"]').textContent, "Tokens Gus Guest may use in all (leave empty for no limit)");
  assert.strictEqual(h.document.activeElement.id, "word-allot");
  // a figure that is not one is stopped here
  for (const bad of ["lots", "-1", "10001", "1e3"]) {
    h.type("word-allot", bad); h.submit("word-allot-form"); await h.settle();
    assert.strictEqual(h.text("word-allot-why"), BAD, bad);
  }
  assert.strictEqual(h.calls(/share\/allot/).length, 0);
  h.type("word-allot", " 1.5 "); h.submit("word-allot-form"); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/allot/).map((c) => c[1]), [{ member_id: "m2", tokens: 1.5 }]);
  assert.strictEqual(lot(), "Allotted 1.5 tokens: 1.47 tokens left.");
  assert.strictEqual(h.text("word-share-said"), "Gus Guest may now use 1.5 tokens in all. To give more, raise it.");
  assert.strictEqual(h.$("word-allot-form"), null);
  assert.strictEqual(h.text(act(h, "allot")), "Change allotment");
  assert.strictEqual(h.document.activeElement.id, "word-share-title", "the keyboard stays in the card");
  // changed: the box starts from what is set; Cancel leaves it; emptied: no limit of their own again
  h.click(act(h, "allot")); await h.settle();
  assert.strictEqual(h.$("word-allot").value, "1.5");
  h.click(act(h, "allot-cancel")); await h.settle();
  assert.strictEqual(h.$("word-allot-form"), null);
  assert.strictEqual(h.calls(/share\/allot/).length, 1);
  h.click(act(h, "allot")); await h.settle();
  h.type("word-allot", ""); h.submit("word-allot-form"); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/allot/)[1][1], { member_id: "m2", tokens: null });
  assert.strictEqual(lot(), "No allotment: may use the whole balance.");
  assert.strictEqual(h.text("word-share-said"), "Gus Guest may now use the whole balance.");
  // with an invitation: the allotment is theirs from the moment they accept
  assert.strictEqual(h.document.querySelector('label[for="word-invite-allot"]').textContent, "Tokens they may use (optional)");
  h.type("word-invite", "ivy@zztest.test"); h.type("word-invite-allot", "plenty"); h.submit("word-invite-form"); await h.settle();
  assert.strictEqual(h.text("word-invite-allot-why"), BAD);
  assert.strictEqual(h.calls(/share\/invite/).length, 0);
  h.type("word-invite-allot", "2"); h.submit("word-invite-form"); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/invite/).map((c) => c[1]), [{ email: "ivy@zztest.test", allot_tokens: 2 }]);
  assert.match(h.text(h.document.querySelector("#word-invitations .what span")), /^Invitation sent\. It works until Jan 13, 2027\. Allotted 2 tokens\.$/);
  // the server's refusal is said in its words, and the person can try again
  w.refuse["/api/addin/share/allot"] = { status: 404, error: WORDS.PERSON_NONE };
  h.click(act(h, "allot")); await h.settle();
  h.type("word-allot", "3"); h.submit("word-allot-form"); await h.settle();
  assert.strictEqual(h.text("word-share-said"), WORDS.PERSON_NONE);
  assert.strictEqual(h.$("word-allot-save").disabled, false);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
});

test("a person with an allotment sees what they may still use, and is told when it is used up", async () => {
  const lotted = (wallet) => world(Object.assign({}, SHARER, { wallet: Object.assign({}, SHARER.wallet, wallet) }));
  let h = await page(lotted({ balance_usd: 10, balance_tokens: 0.2, low: true, allot_tokens: 1, allot_used_tokens: 0.8, allot_left_tokens: 0.2 }));
  assert.strictEqual(h.text("word-balance"), "$10.00 (0.2 token)");
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.warn")), "You have 0.2 token left to use. Ask Holly Holder for more.");
  assert.deepStrictEqual(facts(h).filter((f) => f[0] === "Allotted to you"), [["Allotted to you", "1 token, 0.2 token left"]]);
  h.close();
  h = await page(lotted({ balance_usd: 0, balance_tokens: 0, low: true, out: true, allot_tokens: 1, allot_used_tokens: 1, allot_left_tokens: 0 }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.bad")), "You have used the tokens Holly Holder allotted to you. Ask them for more. Reading and the free checks still work.");
  h.close();
  // with no allotment nothing of it is shown, and an empty balance is the holder's to fill
  h = await page(lotted({ balance_usd: 0, balance_tokens: 0, low: true, out: true }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner.bad")), "The balance you use is used up. Ask Holly Holder to buy tokens. Reading and the free checks still work.");
  assert.deepStrictEqual(facts(h).filter((f) => f[0] === "Allotted to you"), []);
  h.close();
});

test("every refusal on the member's page is shown in plain words", async () => {
  const cases = [
    // [what the person does, the route, the refusal, where it is said, the words]
    ["buy", "/api/addin/buy", { status: 503, error: WORDS.PAY_OFF }, "word-said", WORDS.PAY_OFF],
    ["buy", "/api/addin/buy", { status: 400, error: WORDS.AMOUNT_FIRST }, "word-said", WORDS.AMOUNT_FIRST],
    ["buy", "/api/addin/buy", { status: 400, error: WORDS.AMOUNT_STEP }, "word-said", WORDS.AMOUNT_STEP],
    ["buy", "/api/addin/buy", { status: 400, error: WORDS.AMOUNT_MAX }, "word-said", WORDS.AMOUNT_MAX],
    ["buy", "/api/addin/buy", { status: 403, error: WORDS.ONLY_HOLDER_BUYS }, "word-said", WORDS.ONLY_HOLDER_BUYS],
    ["buy", "/api/addin/buy", { status: 403, error: WORDS.SUSPENDED }, "word-said", WORDS.SUSPENDED],
    ["buy", "/api/addin/buy", { status: 500, raw: true }, "word-said", "Something went wrong. Please try again."],
    ["buy", "/api/addin/buy", { status: 404, raw: true }, "word-said", "Opus Juris Word is not available right now. Try again later."],
    ["invite", "/api/addin/share/invite", { status: 400, error: WORDS.INVITE_SELF }, "word-share-said", WORDS.INVITE_SELF],
    ["invite", "/api/addin/share/invite", { status: 409, error: WORDS.INVITE_ALREADY }, "word-share-said", WORDS.INVITE_ALREADY],
    ["invite", "/api/addin/share/invite", { status: 400, error: WORDS.INVITE_BAD_EMAIL }, "word-share-said", WORDS.INVITE_BAD_EMAIL],
    ["invite", "/api/addin/share/invite", { status: 403, error: WORDS.NOT_HOLDER }, "word-share-said", WORDS.NOT_HOLDER],
    ["remove-person", "/api/addin/share/remove", { status: 404, error: WORDS.PERSON_NONE }, "word-share-said", WORDS.PERSON_NONE],
    ["remove-machine", "/api/addin/machine/remove", { status: 404, error: WORDS.MACHINE_NONE }, "flash", WORDS.MACHINE_NONE],
  ];
  for (const [what, route, refusal, where, words] of cases) {
    const w = world(); w.refuse[route] = refusal;
    const h = await page(w);
    if (what === "buy") h.click(act(h, "buy"));
    else if (what === "invite") { h.type("word-invite", "ivy@zztest.test"); h.submit("word-invite-form"); }
    else { h.click(act(h, what)); await h.settle(); await h.answer(true); }
    await h.settle();
    assert.strictEqual(h.text(where), words, what + " " + refusal.status);
    assert.deepStrictEqual(h.seen.gone, [], "nowhere to go after a refusal");
    if (what === "buy") assert.strictEqual(act(h, "buy").disabled, false, "the person can try again");
    assert.ok(!/undefined|\[object|NaN/.test(h.document.body.textContent), "nothing unfinished is shown");
    h.close();
  }
  // the back end not reached
  let w = world(); w.offline["/api/addin/buy"] = true;
  let h = await page(w);
  h.click(act(h, "buy")); await h.settle();
  assert.strictEqual(h.text("word-said"), "The accounts service could not be reached. Try again in a moment.");
  h.close();
  // the installer not ready: said where the link would be, and the rest of the page stands
  h = await page(world({ download: null }));
  assert.strictEqual(h.$("word-download"), null);
  assert.strictEqual(h.text("word-download-none"), WORDS.DOWNLOAD_NONE);
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)");
  h.close();
  // usage not read: said in its card
  w = world(); w.refuse["/api/addin/usage"] = { status: 500, raw: true };
  h = await page(w);
  assert.strictEqual(h.text(h.document.querySelector("#word-usage .empty")), "Usage could not be read just now.");
  h.close();
  // a balance with no wallet yet (a person taken off someone's balance): the server's own reason
  h = await page(world({ wallet: null, people: [], purchases: 0 }));
  assert.strictEqual(h.text(h.document.querySelector("#word-card .banner")), WORDS.NO_WALLET);
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)");
  h.close();
});

test("trouble reading Word never takes the MCP's page down", async () => {
  // an MCP member: the page is whole, and nothing of Word's is drawn
  let w = world(Object.assign({}, NOBODY, MAX)); w.refuse["/api/addin/whoami"] = { status: 500, raw: true };
  let h = await page(w);
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 5);
  assert.strictEqual(h.text("plan-amt"), "$95");
  assert.strictEqual(h.$("word-top").children.length + h.$("word-end").children.length, 0);
  h.close();
  w = world(Object.assign({}, NOBODY, MAX)); w.offline["/api/addin/whoami"] = true;
  h = await page(w);
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 5);
  h.close();
  // a person here for Word alone: told so, and still not asked for a card
  w = world(); w.refuse["/api/addin/whoami"] = { status: 403, error: WORDS.SUSPENDED };
  h = await page(w);
  assert.strictEqual(h.text(h.document.querySelector("#word-error p")), WORDS.SUSPENDED);
  assert.strictEqual(h.calls(/card-session/).length, 0);
  h.close();
  // the sign-in has run out: back to signing in
  w = world(); w.refuse["/api/addin/buy"] = { status: 401, error: "Sign in again." };
  h = await page(w);
  h.click(act(h, "buy")); await h.settle();
  assert.strictEqual(h.shown("signin"), true);
  assert.strictEqual(h.text("err"), "Please sign in again.");
  h.close();
});

test("the prices and the rules are read from one place: the server's numbers change every line that states them", async () => {
  const w = world(Object.assign({}, NOBODY, MAX, { about: { token_usd: 40, first_purchase_usd: 600, purchase_step_usd: 200, max_purchase_usd: 2000, machine_limit: 3, invite_days: 7, daily_limit_usd: 500,
    prices: { validate: { tokens: 0.02 }, search_opinions: { tokens: 0 }, search_statutes: { tokens: 0.005 }, toa: { tokens: 0.5 } } } }));
  const h = await page(w, { hash: "#word" });
  const table = [...h.document.querySelectorAll("#word-add .prices tr")].map((r) => [h.text(r.querySelector("th")), h.text(r.querySelector("td"))]);
  assert.deepStrictEqual(table, [
    ["One token", "$40"],
    ["First purchase", "At least $600 (15 tokens)"],
    ["Later purchases", "Steps of $200 (5 tokens)"],
    ["Monthly fee", "None"],
    ["AI tools in Word", "By use, at the Opus Juris desktop app's rates"],
    ["Citation validation", "0.02 token ($0.80) a call"],
    ["Quotation check", "0.01 token ($0.40) a check"],
    ["Statute and rule search", "0.005 token ($0.20) a search"],
    ["Table of authorities", "0.5 token ($20.00) a call"],
    ["Reading, the library tree, short form, format check, opinion search", "Free"],
  ]);
  const rules = [...h.document.querySelectorAll("#word-add .includes li")].map((li) => h.text(li));
  assert.ok(rules.includes("Each person may spend up to $500 a day. To raise the limit, write to info@opusjuris.com.") && rules.includes("Three computers for each person."));
  assert.strictEqual(h.text("word-amount"), "$600.00 (15 tokens)");
  assert.strictEqual(h.text(h.document.querySelector("#word-amount-field .sub")), "At least $600 the first time, in steps of $200.");
  for (let i = 0; i < 20; i++) h.click(act(h, "more"));
  assert.strictEqual(h.text("word-amount"), "$2,000.00 (50 tokens)");
  h.close();
});

// ── the server's own fields, and its refusals that ask for the terms (word_addin_routes.py as it is now) ──

test("the payment page given up (?paid=cancel): a plain line, no error, and the person is where they can buy again", async () => {
  // a holder: their page as it is, with the line above it
  let h = await page(world(), { search: "?paid=cancel" });
  assert.strictEqual(h.text("flash"), "No tokens were bought, and nothing was charged.");
  assert.ok(!h.$("flash").classList.contains("bad") && !h.$("flash").classList.contains("hidden"), "said plainly, not as an error");
  assert.strictEqual(h.$("word-error"), null);
  assert.strictEqual(h.$("word-done"), null, "nothing is announced as paid");
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)", "the balance is untouched");
  assert.ok(act(h, "buy"), "they can buy again");
  assert.strictEqual(h.calls(/buy\/done/).length, 0, "nothing is asked of the server about a payment that was not made");
  assert.strictEqual(h.window.location.search, "", "a reload does not say it again");
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
  // someone who was adding Word: the step is open again, at the amount's least
  h = await page(world(Object.assign({}, NOBODY, MAX)), { search: "?paid=cancel" });
  assert.strictEqual(h.text("flash"), "No tokens were bought, and nothing was charged.");
  assert.ok(!h.$("flash").classList.contains("bad"));
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)");
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 5, "their membership's page is whole");
  h.close();
  // signed out when they come back: said once they are in, and nothing sent as a payment
  h = await open({ page: "member", server: wordServer(world()), search: "?paid=cancel" });
  h.type("email", "holly@zztest.test"); h.submit("form-start"); await h.settle();
  await h.code("123456");
  assert.strictEqual(h.text("flash"), "No tokens were bought, and nothing was charged.");
  assert.strictEqual(h.calls(/buy\/done/).length, 0);
  h.close();
});

test("whether the next purchase is a first one is the server's word (first_purchase), not whether there is a balance", async () => {
  // a balance but nothing bought into it yet (tokens given by Opus Juris): the first purchase's least
  let h = await page(world({ purchases: 0 }));
  assert.strictEqual(h.text(h.document.querySelector('label[for="word-amount"]')), "First purchase");
  assert.strictEqual(h.text("word-amount"), "$400.00 (8 tokens)");
  assert.strictEqual(act(h, "less").disabled, true);
  h.close();
  // bought before, and the balance since refunded to nothing and its row gone: a later purchase, in single steps
  const w = world({ wallet: null, people: [] });
  const server = wordServer(w);
  h = await open({ page: "member", session: HOLLY, server: (p, b, hd, who) => { const r = server(p, b, hd, who); if (p === "/api/addin/whoami") r.json.first_purchase = false; return r; } });
  assert.strictEqual(h.text(h.document.querySelector('label[for="word-amount"]')), "Amount");
  assert.strictEqual(h.text("word-amount"), "$100.00 (2 tokens)");
  h.close();
});

test("who has the MCP membership is the server's word (mcp_signed_up), whatever the practice areas say", async () => {
  // an MCP registrant who has chosen no practice area yet: still theirs to add a card to
  let w = world(Object.assign({}, NOBODY, { mcpSignedUp: true }));
  let h = await page(w);
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 4);
  assert.strictEqual(h.$("word-add-mcp"), null);
  h.close();
  // a Word-only person whose account somehow lists a practice area: no MCP card, and the card form is never asked for
  w = world({ member: "pending", mcpSignedUp: false });
  h = await page(w);
  assert.strictEqual(mcpCards(h).filter((c) => h.shown(c)).length, 0);
  assert.strictEqual(h.calls(/card-session|card-added|default-card/).length, 0);
  assert.ok(h.$("word-add-mcp"));
  h.close();
  // the server refuses a Word-only person the MCP's card routes (403), and says why in plain words
  h = await page(world(), { search: "?card=cs_fromelsewhere" });
  assert.deepStrictEqual(h.calls(/card-added/).map((c) => c[1]), [{ session_id: "cs_fromelsewhere" }]);
  assert.strictEqual(h.text("flash"), WORDS.MCP_NOT_JOINED);
  assert.strictEqual(h.text("word-balance"), "$312.40 (6.248 tokens)", "their Word page stands");
  assert.strictEqual(h.calls(/card-session/).length, 0);
  h.close();
});

test("the terms are asked for with a purchase when the server says they are not accepted (terms_accepted)", async () => {
  // a holder who accepted them: nothing to tick, and the purchase carries no acceptance
  let h = await page(world());
  assert.strictEqual(h.$("word-accept"), null);
  h.close();
  // a new version since: the box is in the Word card, and nothing is sent until it is ticked
  const w = world({ termsAccepted: false });
  h = await page(w);
  assert.ok(h.$("word-accept"), "the terms are asked for");
  assert.strictEqual(h.document.querySelector("#word-accept-field a").getAttribute("href"), "../agreement/word-terms.html");
  h.click(act(h, "buy")); await h.settle();
  assert.strictEqual(h.text("word-accept-why"), "Read and accept the Opus Juris Word Terms to continue.");
  assert.strictEqual(h.calls(/\/buy$/).length, 0);
  h.tick_("word-accept"); h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 100, accept_terms: true, terms_version: TERMS_VERSION }]);
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  h.close();
  // someone adding Word who accepted the terms when they signed up is not asked again
  h = await page(world(NOBODY));
  assert.strictEqual(h.$("word-accept"), null);
  h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 400 }]);
  h.close();
});

test("a purchase refused with terms_needed shows the terms step, and goes again with the acceptance", async () => {
  const w = world();
  const h = await page(w);
  assert.strictEqual(h.$("word-accept"), null, "the page was told they are accepted");
  h.click(act(h, "more"));
  w.termsAccepted = false;                       // a new version was published since the page was read
  h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/).map((c) => c[1]), [{ usd: 200 }]);
  assert.deepStrictEqual(h.seen.gone, [], "refused: nowhere to go");
  assert.strictEqual(h.text("word-said"), WORDS.TERMS_NEEDED, "the server's own words");
  assert.ok(h.$("word-accept"), "the terms step is shown");
  assert.strictEqual(h.document.activeElement.id, "word-accept", "the keyboard is on the box");
  assert.strictEqual(h.text("word-amount"), "$200.00 (4 tokens)", "the amount chosen is kept");
  assert.strictEqual(act(h, "buy").disabled, false);
  h.tick_("word-accept"); h.click(act(h, "buy")); await h.settle();
  assert.deepStrictEqual(h.calls(/\/buy$/)[1][1], { usd: 200, accept_terms: true, terms_version: TERMS_VERSION });
  assert.deepStrictEqual(h.seen.gone, ["https://checkout.stripe.test/c/pay/cs_test_1"]);
  assert.deepStrictEqual(h.seen.errors, []);
  h.close();
  // the version the server names is not the one this site shows yet: nobody is asked to accept what they cannot read
  const v = world(), g = await page(v);
  v.termsAccepted = false; v.terms = "2099-01";
  g.click(act(g, "buy")); await g.settle();
  assert.strictEqual(act(g, "buy"), undefined);
  assert.strictEqual(g.$("word-accept"), null);
  assert.strictEqual(g.text("word-no-buy"), "Buying tokens is closed until the Opus Juris Word Terms are published here.");
  assert.strictEqual(g.calls(/\/buy$/).length, 1);
  g.close();
});

test("an invitation refused with terms_needed asks for the terms, and is taken with the acceptance", async () => {
  // an MCP member invited, who the page was told has accepted the terms: no box
  const w = world(Object.assign({}, NOBODY, { member: "active", termsAccepted: true, me: { email: "gus@zztest.test", name: "Gus Guest", id: "m2" } }));
  const h = await page(w, { hash: "#invite=" + w.inviteToken });
  assert.strictEqual(h.$("word-accept"), null);
  w.termsAccepted = false;
  h.click(act(h, "accept")); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/accept/).map((c) => c[1]), [{ token: w.inviteToken }]);
  assert.strictEqual(h.text("flash"), WORDS.TERMS_NEEDED);
  assert.ok(h.$("word-invited"), "the invitation is still theirs to take");
  assert.ok(h.$("word-accept"), "with the terms to accept");
  assert.strictEqual(h.window.sessionStorage.getItem("oj-word-invite"), w.inviteToken);
  h.click(act(h, "accept")); await h.settle();
  assert.strictEqual(h.calls(/share\/accept/).length, 1, "not sent again without the box");
  h.tick_("word-accept"); h.click(act(h, "accept")); await h.settle();
  assert.deepStrictEqual(h.calls(/share\/accept/)[1][1], { token: w.inviteToken, accept_terms: true, terms_version: TERMS_VERSION });
  assert.strictEqual(h.text("word-whose"), "You use Holly Holder's tokens.");
  assert.strictEqual(h.$("word-invited"), null);
  h.close();
});

test("the daily limit is the server's: none named, none stated; a person's own limit is the one their page names", async () => {
  // about's daily_limit_usd is null when the limit is off or is not counted by the day
  let w = world(Object.assign({}, NOBODY, MAX, { cap: null }));
  let h = await page(w, { hash: "#word" });
  assert.strictEqual(h.window.OJWord.rules.dayLimitUsd, null);
  const rules = [...h.document.querySelectorAll("#word-add .includes li")].map((li) => h.text(li));
  assert.ok(!rules.some((l) => /a day|daily/.test(l)), rules.join(" | "));
  assert.ok(rules.includes("Tokens do not expire.") && rules.includes("Two computers for each person."));
  assert.match(h.text("word-accept-field"), /including prepaid tokens and the charges for use\.$/);
  assert.ok(!/undefined|null|NaN/.test(h.$("word-add").textContent), "nothing unfinished where the limit was");
  h.close();
  h = await page(world({ cap: null }));
  assert.strictEqual(h.text("word-refunds"), "Tokens do not expire. For a refund of unused tokens, write to info@opusjuris.com.");
  assert.deepStrictEqual(facts(h)[0], ["Spent today", "$12.50"]);
  h.close();
  // counted by the month: no daily limit is stated anywhere, and the person's page says what they spent this month
  h = await page(world({ capPeriod: "month" }));
  assert.strictEqual(h.window.OJWord.rules.dayLimitUsd, null);
  assert.strictEqual(h.text("word-refunds"), "Tokens do not expire. For a refund of unused tokens, write to info@opusjuris.com.");
  assert.deepStrictEqual(facts(h)[0], ["Spent this month", "$12.50 of $200"]);
  h.close();
  // a limit staff raised for this person is the one their page names
  const server = wordServer(world());
  h = await open({ page: "member", session: HOLLY, server: (p, b, hd, who) => { const r = server(p, b, hd, who); if (p === "/api/addin/whoami") r.json.spending.limit_usd = 500; return r; } });
  assert.strictEqual(h.text("word-refunds"), "Tokens do not expire. For a refund of unused tokens, or to raise your daily limit of $500, write to info@opusjuris.com.");
  h.close();
});

test("the three install steps say what the installer's last page says, and name the file the download gives", async () => {
  const nsi = read(ROOT, "installer", "opus-juris-word.nsi"), manifest = read(ROOT, "word", "manifest.xml");
  // the installer's own words, and the ribbon's labels they come from
  assert.ok(nsi.includes('"Open Word, then click Draft on the Home tab (group Opus Juris) and sign in."'));
  assert.match(manifest, /<bt:String id="open\.label" DefaultValue="Draft" \/>/);
  assert.match(manifest, /<bt:String id="group\.label" DefaultValue="Opus Juris" \/>/);
  assert.match(read(ROOT, "installer", "build.js"), /"OpusJurisWord-Setup-" \+ info\.version/);
  const h = await page(world());
  const steps = [...h.document.querySelectorAll("#word-card .steps li")].map((li) => h.text(li));
  assert.deepStrictEqual(steps, ["Close Word, then run the installer you downloaded (OpusJurisWord-Setup-1.0.0.exe).",
    "Open Word, then click Draft on the Home tab, in the group Opus Juris.", "Sign in with your email address."]);
  assert.ok(!/on the ribbon/.test(steps.join(" ")), "the old words are gone");
  const S = h.window.OJWord.installSteps;
  assert.strictEqual(h.window.OJWord.rules.installer, "OpusJurisWord-Setup");
  // the file's name is read from the download's address when it is the installer's; else the steps say how it starts
  assert.strictEqual(S("https://dl.zztest.test/a/b/OpusJurisWord-Setup-2.3.10.exe?x=1")[0], "Close Word, then run the installer you downloaded (OpusJurisWord-Setup-2.3.10.exe).");
  for (const url of ["https://drive.zztest.test/file/d/abc123/view", "https://dl.zztest.test/evil<script>.exe", "https://dl.zztest.test/Other-Setup.exe", ""])
    assert.strictEqual(S(url)[0], "Close Word, then run the installer you downloaded (its name starts with OpusJurisWord-Setup).", url);
  h.close();
  // the installer not ready yet: the steps are still the same three
  const none = await page(world({ download: null }));
  assert.strictEqual([...none.document.querySelectorAll("#word-card .steps li")].map((li) => none.text(li))[0], "Close Word, then run the installer you downloaded (its name starts with OpusJurisWord-Setup).");
  none.close();
});
