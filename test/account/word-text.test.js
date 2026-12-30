"use strict";
// The words of Opus Juris Word on the accounts site: no em or en dash in any new text (the files, and what the
// pages draw), the terms draft says what the script's one list of rules says, every field has a label, and
// nothing is loaded from another site.
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { open, read, ROOT, TERMS_FILE, TERMS_VERSION } = require("./harness.js");
const { world, wordServer } = require("./word-server.js");

const DASH = /[\u2012\u2013\u2014\u2015\u2212]/;
const NOBODY = { products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0 };
const MAX = { me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active" };

test("no em or en dash in the new files", () => {
  const css = read(ROOT, "member", "member.css");
  const files = { "member/word.js": read(ROOT, "member", "word.js"), "agreement/word-terms.html": TERMS_FILE,
    "member/member.css (Word's part)": css.slice(css.indexOf("/* Opus Juris Word (word.js)")),
    "member/member.js": read(ROOT, "member", "member.js") };
  assert.ok(files["member/member.css (Word's part)"].length > 500);
  for (const [name, text] of Object.entries(files)) {
    if (name === "member/member.js") {
      // the lines that name Word; the file's own older comments are not this change's
      const lines = text.split(/\r?\n/).filter((l) => /\bW\b|Word/.test(l));
      assert.ok(lines.length >= 9, "the hooks are there");
      lines.forEach((l) => assert.ok(!DASH.test(l), name + ": " + l));
    } else {
      const at = text.search(DASH);
      assert.strictEqual(at, -1, name + " has a dash at " + at + ": " + text.slice(Math.max(0, at - 40), at + 40));
    }
  }
});

test("no em or en dash in anything the pages draw for Word", async () => {
  const states = [
    ["join", world(NOBODY), { search: "?for=both" }],
    ["member", world({ days: [{ day: "2026-12-31", calls: 5, used_usd: 85.6, used_tokens: 1.712 }], invitations: [{ id: "inv1", email: "ivy@zztest.test", mail_sent: false, expires: "2027-01-13T15:00:00+00:00" }] }), {}],
    ["member", world({ wallet: { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true }, spent: 200, download: null }), {}],
    ["member", world({ wallet: { role: "member", holder: "Holly Holder", balance_usd: 5, balance_tokens: 0.1, low: true, out: false }, people: [] }), {}],
    ["member", world(Object.assign({}, NOBODY, MAX)), { hash: "#word" }],
    ["member", world(Object.assign({}, NOBODY, MAX)), { hash: "#invite=oj_wi_abcdefghijklmnopqrstuvwxyz0123456789" }],
    ["member", world(NOBODY), {}],
    ["member", world(Object.assign({}, NOBODY, { paidFor: { cs_a: { usd: 400 } } })), { search: "?paid=cs_a" }],
    ["member", world(NOBODY), { session: null, hash: "#invite=oj_wi_abcdefghijklmnopqrstuvwxyz0123456789" }],
  ];
  for (const [page, w, more] of states) {
    const h = await open(Object.assign({ page, server: wordServer(w), session: page === "member" ? { email: w.me.email } : null }, more));
    const roots = [...h.document.querySelectorAll('[id^="word-"], .choices, #form-start, #flash')];
    assert.ok(roots.length > 0);
    roots.forEach((el) => {
      const text = el.textContent + " " + [...el.querySelectorAll("[aria-label], [title]")].map((x) => (x.getAttribute("aria-label") || "") + (x.getAttribute("title") || "")).join(" ");
      assert.ok(!DASH.test(text), page + " #" + el.id + ": " + text.slice(0, 200));
      assert.ok(!/undefined|\[object|NaN/.test(text), page + " #" + el.id + " shows something unfinished");
    });
    assert.deepStrictEqual(h.seen.errors, []);
    h.close();
  }
});

test("the terms are one file, in force under a dated version, and say what the script's rules say", async () => {
  const h = await open({ page: "join", server: wordServer(world(NOBODY)) });
  const R = h.window.OJWord.rules, F = h.window.OJWord.format;
  const text = TERMS_FILE.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  assert.doesNotMatch(TERMS_FILE, /DRAFT/, "the approved text, with no draft marking left (the owner, 2026-12-30: 'the draft is good')");
  assert.match(TERMS_VERSION, /^20\d\d-\d\d-\d\d$/, "a dated version: the one the server names and each person's acceptance records");
  // the free trial (the owner, 2026-12-30): a token and 7 days, then the first purchase; the free token is never refunded
  const plain = TERMS_FILE.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const words of ["receives 1 free token and a 7-day trial", "No card is needed to start", "One free trial is given for each person and for each computer",
    "At the end of the trial you must buy tokens to keep using Opus Juris Word", "The free token is not refunded"]) assert.ok(plain.includes(words), "the terms say: " + words);
  assert.ok(TERMS_FILE.includes('<span id="v">' + TERMS_VERSION + "</span>"), "the version shown is the version the pages compare");
  const says = (words) => assert.ok(text.includes(words), "the terms say: " + words);
  says("One token is " + F.whole(R.tokenUsd));
  says("at least " + F.whole(R.firstUsd) + " (" + F.tokens(R.firstUsd / R.tokenUsd) + ")");
  says("in steps of " + F.whole(R.stepUsd) + " (" + F.tokens(R.stepUsd / R.tokenUsd) + ")");
  says("Tokens you buy do not expire.");
  says("Unused tokens you bought are refunded on written request");
  says(R.mail);
  says("up to " + F.whole(R.dayLimitUsd) + " in one day");
  says("on two computers");
  says("The link works for " + R.inviteDays + " days");
  says("A citation validation call costs " + R.priced.find((p) => p.kind === "validate").tokens + " token");
  says("An opinion search costs " + R.priced.find((p) => p.kind === "search_opinions").tokens + " token");
  says("A statute and rule search costs " + R.priced.find((p) => p.kind === "search_statutes").tokens + " token");
  says("A quotation check costs " + R.priced.find((p) => p.kind === "quotations").tokens + " token");
  says("the library tree, short form, the table of authorities and the format check are free");
  says("AI tools in Word are charged by use, at the rates of the Opus Juris desktop application");
  says("AI output must be reviewed by the lawyer");
  says("Only the holder buys tokens");
  says("Microsoft Word for Windows, the desktop program, only");
  says("does not cover any use in Word");
  assert.strictEqual(R.machines, 2);
  // the rules are in the script once: no page or other script states a Word price
  ["join/index.html", "member/index.html", "member/member.js", "member/forms.js"].forEach((f) => {
    const src = read(ROOT, ...f.split("/"));
    assert.ok(!/\$400|\$100\b|0\.0025|0\.01 token|info@opusjuris\.com/.test(src), f + " states none of Word's prices or rules");
  });
  h.close();
});

test("every field Word draws has a label, every button says what it does, and tables name their columns", async () => {
  const states = [
    ["join", world(NOBODY), { search: "?for=both" }],
    ["member", world({ days: [{ day: "2026-12-31", calls: 5, used_usd: 85.6, used_tokens: 1.712 }] }), {}],
    ["member", world(Object.assign({}, NOBODY, MAX)), { hash: "#word" }],
    ["member", world(Object.assign({}, NOBODY, MAX)), { hash: "#invite=oj_wi_abcdefghijklmnopqrstuvwxyz0123456789" }],
    ["member", world(NOBODY), { session: null, hash: "#invite=oj_wi_abcdefghijklmnopqrstuvwxyz0123456789" }],
  ];
  for (const [page, w, more] of states) {
    const h = await open(Object.assign({ page, server: wordServer(w), session: page === "member" ? { email: w.me.email } : null }, more));
    const mine = [...h.document.querySelectorAll('[id^="word-"], .choices')];
    const inside = (sel) => mine.flatMap((r) => [...r.querySelectorAll(sel)].concat(r.matches(sel) ? [r] : []));
    inside("input, output, select").forEach((el) => {
      const labelled = el.closest("label") || (el.id && h.document.querySelector('label[for="' + el.id + '"]')) || el.getAttribute("aria-label");
      assert.ok(labelled, page + ": " + el.outerHTML.slice(0, 80) + " has a label");
    });
    inside("button, a").forEach((el) => assert.ok(h.text(el).length > 1, page + ": " + el.outerHTML.slice(0, 80) + " says what it does"));
    inside("button").forEach((el) => assert.ok(el.getAttribute("type") === "button" || el.closest("form"), "a button outside a form does not submit"));
    inside("table").forEach((t) => assert.ok(t.querySelectorAll("th[scope]").length > 0, "a table names its rows or columns"));
    inside("[role=status], [aria-live]").forEach((el) => assert.ok(el.id, "a place that speaks can be found"));
    // each id is used once, so a label points at one field
    const ids = [...h.document.querySelectorAll("[id]")].map((e) => e.id);
    assert.strictEqual(new Set(ids).size, ids.length, page + ": " + ids.filter((x, i) => ids.indexOf(x) !== i).join(", "));
    h.close();
  }
});

test("nothing new is loaded from another site, and no call leaves for anywhere but the accounts service", async () => {
  const before = { join: read(ROOT, "test", "account", "baseline", "join.index.html.txt"), member: read(ROOT, "test", "account", "baseline", "member.index.html.txt") };
  const outside = (html) => (html.match(/(?:src|href)="https?:\/\/[^"]+"/g) || []).sort();
  assert.deepStrictEqual(outside(read(ROOT, "join", "index.html")), outside(before.join));
  assert.deepStrictEqual(outside(read(ROOT, "member", "index.html")), outside(before.member));
  const src = read(ROOT, "member", "word.js");
  assert.deepStrictEqual(src.match(/https?:\/\/[a-z0-9.-]+/gi) || [], [], "word.js names no other site");
  assert.ok(!/@import|url\(\s*["']?https?:/.test(read(ROOT, "member", "member.css").split("/* Opus Juris Word (word.js)")[1]));
  // the terms page loads what the agreement page loads, and no more
  assert.deepStrictEqual(outside(TERMS_FILE), outside(read(ROOT, "agreement", "index.html")));
  const h = await open({ page: "member", server: wordServer(world()), session: { email: "holly@zztest.test" } });
  assert.deepStrictEqual(h.seen.other, ["../agreement/word-terms.html"], "the one file read beside the service's routes");
  assert.ok(h.calls().every((c) => /^\/api\/(addin|member)\//.test(c[0])));
  h.close();
});
