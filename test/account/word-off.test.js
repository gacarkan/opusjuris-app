"use strict";
// With Opus Juris Word off, /join/ and /member/ are exactly as they were: the same things drawn at every step,
// the same calls made to the back end (but for the one question "is Word on?"), the same leaving of the page.
// "Before" is the pages as they stood before Word (test/account/baseline); "now" is the working files.
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const { open, mcpServer } = require("./harness.js");

// However the server answers the question while Word is off, or does not answer it at all.
const OFF = ["404", "offline", "says-off", "no-word", "not-json", "error"];

// One walk through a page; the same walk is made on the page as it was and as it is, and every step is compared.
async function walk(o, steps) {
  const h = await open(o);
  // The archived member page predates the shared sign-in copy and the Download tab.
  // Include those two expected differences without changing the archived files.
  if (o.which === "before" && o.page === "member") {
    h.document.querySelector("#form-start > p").textContent = "Your Opus Juris Word or MCP account.";
    h.document.querySelector("#account > div.page").id = "member-home";
  }
  // Manuals are available with or without Word. Compare the original account experience
  // separately from the new, static links to the documentation.
  if (o.which === "now" && o.page === "member") {
    const links = [...h.document.querySelectorAll('a[href^="../manuals/"]')];
    assert.deepStrictEqual(links.map(a => a.textContent), ["Manuals", "Manuals", "Explore the MCP manual"]);
    assert.deepStrictEqual(links.map(a => a.getAttribute("href")), ["../manuals/", "../manuals/", "../manuals/#mcp"]);
    for (const a of links) {
      assert.strictEqual(a.rel, "noopener");
      if (a.closest("#connect-card")) a.parentElement.remove();
      else a.remove();
    }
  }
  const shapes = [h.shape()];
  for (const step of steps) { await step(h); await h.settle(); shapes.push(h.shape()); }
  const out = { shapes, calls: h.calls().filter((c) => c[0] !== "/api/addin/about"), about: h.calls(/^\/api\/addin\/about$/).length,
    addin: h.calls(/^\/api\/addin\//).length, navigations: h.seen.navigations, gone: h.seen.gone, errors: h.seen.errors, other: h.seen.other,
    title: h.document.title, word: h.document.querySelectorAll('[id^="word-"], .wordgroup, .choices').length };
  h.close();
  return out;
}
async function same(t, o, steps) {
  const before = await walk(Object.assign({}, o, { which: "before", server: mcpServer(o.member, "404") }), steps);
  assert.deepStrictEqual(before.errors, [], "the page as it was runs cleanly in the harness");
  assert.strictEqual(before.addin, 0);
  for (const off of OFF) {
    await t.test("the server " + off, async () => {
      const now = await walk(Object.assign({}, o, { which: "now", server: mcpServer(o.member, off) }), steps);
      assert.deepStrictEqual(now.errors, []);
      assert.strictEqual(now.shapes.length, before.shapes.length);
      now.shapes.forEach((s, i) => assert.strictEqual(s, before.shapes[i], "step " + i + " draws what it drew before"));
      assert.deepStrictEqual(now.calls, before.calls, "the same calls, in the same order, with the same words");
      assert.strictEqual(now.about, 1, "Word is asked about once");
      assert.strictEqual(now.addin, 1, "and nothing else of the add-in's is called");
      assert.strictEqual(now.navigations, before.navigations);
      assert.deepStrictEqual(now.gone, []);
      assert.deepStrictEqual(now.other, [], "no file of Word's is read");
      assert.strictEqual(now.title, before.title);
      assert.strictEqual(now.word, 0, "no element of Word's is in the page");
    });
  }
  return before;
}

test("Word off: the Join page, from open to the emailed code and on to the member's page", async (t) => {
  const before = await same(t, { page: "join", member: "pending" }, [
    (h) => h.click("more-areas"),
    (h) => h.submit("form-start"),                                  // nothing filled in: each field says what is missing
    (h) => { h.type("name", "Max Member"); h.type("email", "Max@ZZTEST.test"); h.type("area1", "Family Law"); h.type("area2", "Tax"); },
    (h) => h.submit("form-start"),                                  // the MCP's agreement is still not ticked
    (h) => { h.tick_("agree"); h.submit("form-start"); },
    (h) => h.code("000000"),                                        // a wrong code
    (h) => h.click("again"),
    (h) => h.code("123456"),
  ]);
  assert.deepStrictEqual(before.calls.map((c) => c[0]), ["/api/member/areas", "/api/member/join", "/api/member/request-code"]);
  assert.deepStrictEqual(before.calls[1][1], { email: "max@zztest.test", name: "Max Member", practice_areas: ["Family Law", "Tax"], accept_terms: true, terms_version: "1.1" });
  assert.strictEqual(before.navigations, 1, "to the member's page");
});

test("Word off: the Join page asked for by Word's own links is still the MCP's page", async (t) => {
  await same(t, { page: "join", member: "pending", search: "?for=word" }, [(h) => h.submit("form-start")]);
  await same(t, { page: "join", member: "pending", search: "?for=both" }, []);
});

test("Word off: a member already signed in who opens the Join page goes to their page", async (t) => {
  const before = await same(t, { page: "join", member: "active", session: { email: "max@zztest.test" } }, []);
  assert.strictEqual(before.navigations, 1);
  await same(t, { page: "join", member: "active", session: { email: "max@zztest.test" }, search: "?for=mcp" }, []);
});

test("Word off: the member's page, from sign-in through the cards, the practice areas and cancelling", async (t) => {
  const before = await same(t, { page: "member", member: "active" }, [
    (h) => h.submit("form-start"),
    (h) => { h.type("email", "nobody@elsewhere.test"); h.submit("form-start"); },   // refused: no such member
    (h) => { h.type("email", "max@zztest.test"); h.submit("form-start"); },
    (h) => h.code("123456"),
    (h) => h.click(h.document.querySelector("[data-remove]")),
    (h) => h.answer(false),
    (h) => h.click(h.document.querySelector("[data-remove]")),
    (h) => h.answer(true),
    (h) => h.click(h.document.querySelector("[data-default]")),
    (h) => { h.type("area2", "Tax"); h.click("save-areas"); },
    (h) => h.click("cancel"),
    (h) => h.answer(true),
    (h) => h.click("add-card"),
    (h) => h.click("add-card"),
    (h) => h.click("copy-url"),
  ]);
  assert.ok(before.calls.some((c) => c[0] === "/api/member/overview") && before.calls.some((c) => c[0] === "/api/member/remove-card") && before.calls.some((c) => c[0] === "/api/member/cancel"));
});

test("Word off: a new member arriving with #welcome is asked for a card, and the saved card is announced", async (t) => {
  const before = await same(t, { page: "member", member: "pending", session: { email: "max@zztest.test" }, hash: "#welcome" }, [
    async (h) => { await h.seen.checkout.onComplete(); },
  ]);
  assert.ok(before.calls.some((c) => c[0] === "/api/member/card-session") && before.calls.some((c) => c[0] === "/api/member/card-added"));
  await same(t, { page: "member", member: "pending", session: { email: "max@zztest.test" }, stripe: false }, []);   // no form here: off to the processor's page
});

test("Word off: back from the processor's card page, a payment due, a suspended member, an address that is no member's", async (t) => {
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" }, search: "?card=cs_abc" }, []);
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" }, search: "?card=cancel" }, []);
  await same(t, { page: "member", member: "past_due", session: { email: "max@zztest.test" } }, []);
  await same(t, { page: "member", member: "blocked", session: { email: "max@zztest.test" } }, []);
  await same(t, { page: "member", member: "none", session: { email: "max@zztest.test" } }, []);
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" } }, [(h) => h.click("signout")]);
});

test("Word off: addresses that are Word's own (a payment's return, an invitation, the Word step) change nothing", async (t) => {
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" }, search: "?paid=cs_abc" }, []);
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" }, search: "?paid=cancel" }, []);
  await same(t, { page: "member", member: "active", session: { email: "max@zztest.test" }, hash: "#word" }, []);
  await same(t, { page: "member", member: "active", hash: "#invite=oj_wi_abcdefghijklmnopqrstuvwxyz0123456789" }, [(h) => h.submit("form-start")]);
  await same(t, { page: "member", member: "pending", session: { email: "max@zztest.test" }, storage: { "oj-word-invite": "oj_wi_abcdefghijklmnopqrstuvwxyz", "oj-word-note": "x" } }, []);
});
