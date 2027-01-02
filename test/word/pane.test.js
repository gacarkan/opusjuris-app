"use strict";
// The built pane (word/taskpane.html and what it loads) in jsdom, with Office,
// Word and the server stood in for (harness.js).
//   node --test "test/word/*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const h = require("./harness");

const DOC = "The standard is settled. Lepis v. Lepis, 83 N.J. 139, 145 (1980). A complaint must be plausible. " +
  "Ashcroft v. Iqbal, 556 U.S. 662, 678 (2009). The court repeated it. Lepis v. Lepis, 83 N.J. 139, 157 (1980). " +
  "See also Smith v Jones, 123 F3d 456 (2d Cir 1999); N.J.S.A. 2A:15-5.1.";
const OUT_OF_MONEY = "Your balance is used up. Buy tokens on your Opus Juris account page to go on.";
const text = (el) => String(el ? el.textContent : "").replace(/\s+/g, " ").trim();

test("the built pane loads with Office stubbed and shows the signed-out screen", async () => {
  const p = h.open();
  await h.tick(30);
  assert.deepStrictEqual(p.errors, []);
  assert.ok(p.$("ojSignIn"), "a Sign in button");
  assert.strictEqual(p.$("panel").hidden, false);
  assert.match(text(p.$("panel")), /Opus Juris Word/);
  assert.strictEqual(p.$("ojBalance").hidden, true);
  assert.strictEqual(p.$("screen"), null, "no tool screen before sign-in");
  assert.strictEqual(p.server.calls.length, 0, "nothing is asked of the server before sign-in");
  // the right-click commands are the pane's two, with no snippet command
  assert.deepStrictEqual(Object.keys(p.office.associated).sort(), ["ctxDraft", "ctxShortform"]);
  p.close();
});

test("Sign in on that screen goes through the dialog, registers the machine and opens the pane with the balance", async () => {
  const p = h.open();
  await h.until(() => p.$("ojSignIn"));
  p.$("ojSignIn").click();
  const dialog = await h.until(() => p.office.dialogs[0]);
  const q = new URLSearchParams(dialog.url.split("#")[1]);
  p.server.challenge = q.get("code_challenge");
  dialog.message({ code: "oj_mcpc_code", state: q.get("state") });
  await h.until(() => p.$("thread"));
  assert.strictEqual(p.server.count("/machine/register"), 1);
  assert.strictEqual(p.$("ojBalance").hidden, false);
  assert.strictEqual(p.$("ojBalance").textContent, "6.24");
  // tokens alone beside the desktop app's coin; the dollars are in the hover text
  assert.ok(p.$("ojBalance").querySelector("svg.oj-coin") && p.$("ojBalance").getAttribute("data-tooltip") === "Your balance: $312.40 (6.248 tokens). Open your account");
  assert.strictEqual(p.$("ojNotice").hidden, true);
  p.close();
});

test("the home screen has the tools of the product and nothing that is out of it", async () => {
  const p = await h.signedIn();
  const tiles = [...p.doc.querySelectorAll(".tool-tile-label")].map((x) => x.textContent);
  assert.deepStrictEqual(tiles, ["Analysis", "Citations", "Short Form", "ToA", "Opinions", "Statutes", "Quotations", "Privacy"]);
  for (const id of ["snipInsQuery", "snipInsBtn", "selSaveSnip", "attachBtn", "fileInput", "attachRow", "openAppBtn", "finalizeBtn", "sendBackBtn"]) assert.strictEqual(p.$(id), null, id);
  assert.ok(p.$("chatInput") && p.$("spellBtn") && p.$("modeBtn"), "the assistant's box, Proofread and the edit mode are there");
  p.win.OJPane.showScreen("toa");
  assert.ok(p.$("toaGenerateBtn"));
  assert.doesNotMatch(text(p.$("screen")), /Export|finalized/i);
  p.win.OJPane.showScreen("citations");
  assert.ok(p.$("citeScan"));
  for (const id of ["citePdfBtn", "docExtBtn", "snippetsBtn", "statuteLibBtn"]) assert.strictEqual(p.$(id), null, id);
  assert.doesNotMatch(p.$("panel").innerHTML, /snippet|Finalize|External Research|desktop app/i);
  p.close();
});

test("every call the pane makes goes to the server's add-in routes, with the token; none to this computer", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/validate"] = () => p.server.library({ authorities: [], note: "" }, 0.01);
  p.win.OJPane.showScreen("citations");
  p.$("citeScan").click();
  await h.until(() => p.server.count("/validate") === 1);
  await h.tick(20);
  assert.ok(p.server.calls.length >= 3);
  for (const c of p.server.calls) {
    assert.ok(!c.foreign, "a call to " + c.path);
    assert.match(c.path, /^\/(api\/addin|oauth)\//);
  }
  p.close();
});

test("nothing charged starts by itself: opening Citation Review or Legal Analysis asks nothing of the server", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  const before = p.server.calls.length;
  p.win.OJPane.showScreen("citations");
  p.win.OJPane.showScreen("analysis");
  p.win.OJPane.showScreen("toa");
  await h.tick(60);
  assert.strictEqual(p.server.calls.length, before);
  assert.strictEqual(p.server.count("/validate"), 0);
  assert.strictEqual(p.server.count("/ai/start"), 0);
  p.close();
});

test("Validate: one charged call, the server's rows drawn as the pane's citation list, the cost shown quietly", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/validate"] = (b) => { assert.strictEqual(b.text, DOC); return p.server.library({ note: "Checked against the library.", authorities: [
    { type: "case", citation: "Lepis v. Lepis, 83 N.J. 139 (1980)", result: "found", matched_case: "Lepis v. Lepis", court: "Supreme Court of New Jersey", year: "1980" },
    { type: "case", citation: "Smith v. Jones, 123 F.3d 456 (2d Cir. 1999)", result: "wrong_name", matched_case: "Doe v. Roe" },
    { type: "case", citation: "Nobody v. Nothing, 999 F.3d 1 (1st Cir. 2020)", result: "not_found" },
    { type: "statute", citation: "N.J.S.A. 2A:15-5.1", result: "found" }] }, 0.01); };
  p.win.OJPane.showScreen("citations");
  p.$("citeScan").click();
  await h.until(() => p.doc.querySelectorAll(".ck-item").length === 4);
  assert.strictEqual(p.server.count("/validate"), 1);
  const rows = [...p.doc.querySelectorAll(".ck-item")].map((r) => text(r.querySelector(".ck-headline")));
  assert.ok(rows.some((r) => /Lepis/.test(r)) && rows.some((r) => /N\.J\.S\.A\. 2A:15-5\.1/.test(r)));
  assert.strictEqual(p.doc.querySelectorAll(".cstat.ok").length, 2);
  assert.strictEqual(p.doc.querySelectorAll(".cstat.bad").length, 2);
  assert.match(p.$("citeResults").innerHTML, /Wrong case name: in the citation database this cite is Doe v\. Roe/);
  assert.doesNotMatch(p.$("citeResults").innerHTML, /Add the decision|uploaded/);
  assert.strictEqual(text(p.$("ojWorking")), "This cost $0.50 (0.01 tokens).");
  assert.strictEqual(p.$("ojBalance").textContent, "6.23");   // cut off, not rounded: 6.238
  // the owner, 2026-12-30: Citation format stands first, the list has no Sort control and no note under the count
  const cards = [...p.doc.querySelectorAll("#screen > .card")];
  assert.ok(cards[0].querySelector("#styleSeg") && cards[1].id === "citeCard");
  assert.ok(!p.doc.querySelector(".cite-sort") && !p.doc.querySelector(".cite-note") && !/Checked against the library/.test(text(p.$("screen"))));
  // the document edited since the validation: said at the right of the header when the screen is next opened
  assert.strictEqual(p.$("headNote").hidden, true);
  p.word.text = DOC + " One more sentence.";
  p.win.OJPane.showScreen("citations");
  await h.until(() => !p.$("headNote").hidden);
  assert.strictEqual(text(p.$("headNote")), "Document changed since last validation");
  assert.strictEqual(p.$("citeStale").hidden, true, "said once, in the header");
  p.close();
});

test("the quotation check: one charged call, its rows, its price said, and the header says when the document has changed since", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/quotations"] = () => p.server.library({ summary: { quotations: 1, confirmed: 1 }, uncited: 0, note: "Each quotation was looked up.",
    quotations: [{ quotation: "a complaint must be plausible", citation: "556 U.S. 662", case_name: "Ashcroft v. Iqbal", result: "confirmed", cited_page: 678, page: 678, detail: "At page 678" }] }, 0.01);
  p.win.OJPane.showScreen("quotes");
  assert.strictEqual(text(p.$("screenHead").querySelector(".screen-title")), "Quotation Check");
  p.$("ojQuotesRun").click();
  await h.until(() => p.doc.querySelector(".oj-q"));
  assert.match(text(p.doc.querySelector(".oj-q")), /Confirmed.*a complaint must be plausible.*Cited to Ashcroft v\. Iqbal, 556 U\.S\. 662 at 678/);
  assert.strictEqual(p.server.lastTo("/quotations").body.text, DOC);
  assert.strictEqual(p.server.count("/quotations"), 1);
  assert.strictEqual(p.$("headNote").hidden, true);
  // the same document: nothing is said when the screen is opened again
  p.win.OJPane.showScreen("quotes");
  await h.until(() => p.doc.querySelector(".oj-q"));
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(p.$("headNote").hidden, true);
  // the document edited since: said at the right of the header, and gone after the next check
  p.word.text = DOC + " One more sentence.";
  p.win.OJPane.showScreen("quotes");
  await h.until(() => !p.$("headNote").hidden);
  assert.strictEqual(text(p.$("headNote")), "Document changed since this check");
  p.$("ojQuotesRun").click();
  await h.until(() => p.server.count("/quotations") === 2 && p.$("headNote").hidden);
  // another screen's header is not written on
  p.word.text = DOC + " And another.";
  p.win.OJPane.showScreen("toa");
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(p.$("headNote").hidden, true);
  p.close();
});

test("a clicked case in the citation list opens in the Opinions panel, a statute in the Statute viewer", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  const opened = [];
  p.win.OJViewers = { openOpinion: (a) => opened.push(["opinion", a.citation, a.page]), openSection: (a) => opened.push(["section", a.citation]) };
  await p.win.OJPane.openCitation("Lepis v. Lepis, 83 N.J. 139, 145 (1980)", "citeFlash", "case");
  await p.win.OJPane.openCitation("N.J.S.A. 2A:15-5.1", "citeFlash", "statute");
  await p.win.OJPane.openCitation("Ashcroft v. Iqbal, 556 U.S. 662 (2009)", "anFlash", "case", "678");
  assert.deepStrictEqual(opened, [["opinion", "Lepis v. Lepis, 83 N.J. 139, 145 (1980)", 145], ["section", "N.J.S.A. 2A:15-5.1"], ["opinion", "Ashcroft v. Iqbal, 556 U.S. 662 (2009)", 678]]);
  p.close();
});

test("short form and the citation format check run in the pane: no call is made", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  const before = p.server.calls.length;
  const post = (b) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  const sf = await p.win.OJBridge.api("/api/shortform", post({ text: DOC, useAI: true }));
  assert.strictEqual(sf.ok, true);
  assert.strictEqual(sf.aiResolved, 0, "no AI step, whatever is asked");
  assert.ok(sf.count >= 1 && sf.replacements.length === sf.count, "the repeated citation is shortened");
  assert.match(sf.text, /The court repeated it\. Lepis, 83 N\.J\. at 157\./);
  // the pane's copy of the app's library gives what the app's own gives
  const own = require(require("path").join(h.APP, "lib", "shortform.js")).convertToShortForm(DOC);
  assert.strictEqual(sf.text, own.text);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sf.replacements)), JSON.parse(JSON.stringify(own.replacements || [])));
  const fc = await p.win.OJBridge.api("/api/check-citation-format", post({ text: DOC, mode: "bluebook" }));
  assert.strictEqual(fc.ok, true);
  const fix = fc.items.find((it) => /Smith v\.? Jones/.test(it.original));
  assert.ok(fix, "the citation typed without its periods is flagged: " + JSON.stringify(fc.items));
  assert.match(fix.suggested, /Smith v\. Jones, 123 F\.3d 456 \(2d Cir\. 1999\)/);
  const toa = await p.win.OJBridge.api("/api/toa-scan", post({ text: DOC }));
  assert.strictEqual(toa.ok, true);
  assert.ok(toa.cases.length >= 3 && toa.statutes.length === 1);
  assert.ok(toa.cases[0].long && toa.cases[0].shorts.length, "each entry has the words Word marks and the entry as the table reads");
  assert.strictEqual(p.server.calls.length, before, "nothing was asked of the server");
  // and through the pane's own button
  p.win.OJPane.showScreen("citations");
  p.$("sfConvert").click();
  await h.until(() => /Short form/.test(text(p.doc.body)) && p.doc.querySelector(".sf-review, .sf-row, [class*=sf-]"), 1500).catch(() => {});
  assert.strictEqual(p.server.calls.length, before);
  p.close();
});

test("the right-click short form converts the selection with no call", async () => {
  const p = await h.signedIn({ doc: { text: DOC, selection: DOC } });
  const before = p.server.calls.length;
  let completed = false;
  p.office.associated.ctxShortform({ completed() { completed = true; } });
  await h.until(() => completed);
  assert.strictEqual(p.server.calls.length, before);
  assert.strictEqual(p.word.inserted.length, 1);
  assert.match(p.word.inserted[0].text, /Lepis, 83 N\.J\. at 157/);
  p.close();
});

test("at zero balance: the charged tools stop with the server's message and Buy tokens; the free tools work", async () => {
  const server = h.fakeServer({ wallet: { balance_tokens: 0, balance_usd: 0, low: true, out: true, role: "holder" } });
  server.routes["/api/addin/validate"] = () => ({ status: 402, json: { ok: false, error: OUT_OF_MONEY, buy_tokens: true } });
  server.routes["/api/addin/quotations"] = () => server.library({ summary: { quotations: 1, confirmed: 1 }, uncited: 0, note: "Each quotation was looked up.",
    quotations: [{ quotation: "a complaint must be plausible", citation: "556 U.S. 662", case_name: "Ashcroft v. Iqbal", result: "confirmed", cited_page: 678, page: 678, detail: "At page 678" }] });
  const p = await h.signedIn({ server, doc: { text: DOC } });
  // the bar and the notice say so, with Buy tokens
  assert.strictEqual(p.$("ojBalance").textContent, "0.00");
  assert.strictEqual(p.$("ojNotice").hidden, false);
  assert.match(text(p.$("ojNotice")), /Your balance is used up\..*Buy tokens/);
  // a charged tool: refused, nothing sent
  p.win.OJPane.showScreen("citations");
  p.$("citeScan").click();
  await h.until(() => /balance is used up/.test(text(p.$("citeResults"))));
  assert.strictEqual(server.count("/validate"), 0, "the refusal is known already: the call is not made");
  // Buy tokens opens the member page in the browser
  p.$("ojNotice").querySelector(".oj-buy").click();
  assert.deepStrictEqual(p.office.opened, ["https://app.opusjuris.com/member/"]);
  // the quotation check is a charged lookup (the owner, 2026-12-30): refused the same way, nothing sent
  p.win.OJPane.showScreen("quotes");
  p.$("ojQuotesRun").click();
  await h.until(() => /balance is used up/.test(text(p.$("ojQuotesOut"))));
  assert.strictEqual(server.count("/quotations"), 0);
  // free: short form, the format check and the table's entries (the pane)
  const sf = await p.win.OJBridge.api("/api/shortform", { body: JSON.stringify({ text: DOC }) });
  assert.ok(sf.ok && sf.count >= 1);
  p.win.OJPane.showScreen("toa");
  await h.until(() => !p.$("toaPreview").classList.contains("sk-ghost") && /Cases \(\d+\)/.test(text(p.$("toaPreview"))));
  assert.match(text(p.$("toaPreview")), /Lepis v\. Lepis, 83 N\.J\. 139 \(1980\)/);
  p.close();
});

test("a low balance shows the warning with Buy tokens, and the tools go on", async () => {
  const server = h.fakeServer({ wallet: { balance_tokens: 0.248, balance_usd: 12.4, low: true, out: false, role: "holder" } });
  const p = await h.signedIn({ server });
  assert.strictEqual(p.$("ojNotice").hidden, false);
  assert.match(text(p.$("ojNotice")), /Your balance is low: \$12\.40 \(0\.248 tokens\)\..*Buy tokens/);
  assert.match(p.$("ojBalance").className, /low/);
  assert.strictEqual(p.win.OJ.blocked(), null);
  p.close();
});

test("someone using another person's balance is told to ask them, with no Buy button", async () => {
  const server = h.fakeServer({ wallet: { balance_tokens: 0, balance_usd: 0, low: true, out: true, role: "member", holder: "Dana Holder" } });
  server.routes["/api/addin/whoami"] = null;
  const p = h.open({ server, signedIn: true });
  await h.until(() => p.$("thread"));
  server.routes["/api/addin/validate"] = () => ({ status: 402, json: { ok: false, error: "The balance you draw on is used up. Ask Dana Holder to buy tokens.", buy_tokens: true } });
  p.win.OJ.blocked() && (p.win.OJ.blocked().message = "The balance you draw on is used up. Ask Dana Holder to buy tokens.");
  p.win.OJShell.paintBalance();
  assert.match(text(p.$("ojNotice")), /Ask Dana Holder to buy tokens/);
  assert.strictEqual(p.$("ojNotice").querySelector(".oj-buy"), null);
  p.close();
});

test("a third computer: the person's computers are shown with Remove, and removing one lets this one in", async () => {
  const server = h.fakeServer();
  server.machines = [{ machine: "first-computer-000000", name: "", platform: "Word PC 16.0" }, { machine: "second-computer-00000", name: "", platform: "Word PC 16.0" }];
  const p = h.open({ server, signedIn: true, registered: false });
  await h.until(() => p.doc.querySelectorAll(".oj-machine-x").length === 2);
  assert.match(text(p.$("panel")), /Two computers are already registered/);
  assert.match(text(p.$("panel")), /2 are already registered/, "the server's own words");
  assert.strictEqual(p.$("screen"), null, "the tools are not open");
  p.doc.querySelector('.oj-machine-x[data-machine="first-computer-000000"]').click();
  await h.until(() => p.$("thread"));
  assert.strictEqual(server.lastTo("/machine/remove").body.remove, "first-computer-000000");
  assert.deepStrictEqual(server.machines.map((m) => m.machine), ["second-computer-00000", p.win.OJ.machineId()]);
  assert.strictEqual(p.$("ojBalance").textContent, "6.24");
  p.close();
});

test("the account screen: balance, spending, prices, the person's computers, Sign out", async () => {
  const p = await h.signedIn();
  p.$("ojBalance").click();
  await h.until(() => p.$("ojSignOut"));
  const s = text(p.$("screen"));
  assert.match(s, /Pat Example.*pat@example\.test/);
  assert.match(s, /\$312\.40 \(6\.248 tokens\)/);
  assert.match(s, /Spent today: \$1\.50 \(0\.03 tokens\) of \$200\.00/);
  assert.match(s, /Citation validation\s*\$0\.50 \(0\.01 tokens\)/);
  assert.match(s, /Opinion search\s*\$0\.125 \(0\.0025 tokens\)/);
  assert.match(s, /Statute or rule search\s*\$0\.125 \(0\.0025 tokens\)/);
  p.doc.querySelector('.oj-menu-row[data-go="machines"]').click();
  await h.until(() => p.doc.querySelector(".oj-machine-x"));
  assert.match(text(p.$("screen")), /This computer/);
  p.$("backBtn").click();
  await h.until(() => p.$("ojSignOut"));
  p.$("ojSignOut").click();
  await h.until(() => p.$("ojSignIn"));
  assert.strictEqual(p.win.localStorage.getItem("ojw.tokens"), null);
  assert.strictEqual(p.$("ojBalance").hidden, true);
  assert.strictEqual(p.$("screen"), null);
  // the sign-in is ended on the server too: its tokens stop working there, not only here
  await h.until(() => p.server.ended === 1);
  const out = p.server.calls.filter((c) => c.path === "/api/addin/signout");
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].auth, "Bearer oj_mcpu_a1");
  assert.deepStrictEqual(out[0].body, { refresh_token: "oj_mcpr_r1" });
  assert.strictEqual(text(p.doc.querySelector(".oj-gate-note") || null), "", "nothing is said of it: the person asked to sign out");
  p.close();
});

// The owner, 2027-01-01: "mcp and standalone word plugin have online interactive tutorials in their help section use these",
// "in word tutorial a click takes them to the tutorial in the default browser".
test("Help and tutorials: every chapter of the online Word tutorial, each opened in the person's browser and never in the pane", async () => {
  const p = await h.signedIn();
  p.$("ojBalance").click();
  await h.until(() => p.$("ojSignOut"));
  const row = p.doc.querySelector('.oj-menu-row[data-go="help"]');
  assert.ok(row, "the account screen has the row"); assert.strictEqual(text(row), "Help and tutorials");
  const before = p.server.calls.length;
  row.click();
  await h.until(() => p.doc.querySelector(".oj-tut"));
  const rows = Array.from(p.doc.querySelectorAll(".oj-tut"));
  // the chapters are the manual's own: the file the accounts site serves is read here, so a renamed chapter fails this test
  const win = {}; new Function("window", fs.readFileSync(path.join(__dirname, "..", "..", "manuals", "word.js"), "utf8"))(win);
  const chapters = win.OJManuals.word;
  assert.deepStrictEqual(rows.map((r) => r.getAttribute("data-tut")), chapters.map((c) => c.slug).concat([""]));
  assert.deepStrictEqual(rows.slice(0, -1).map((r) => text(r.querySelector(".oj-row-t"))), chapters.map((c) => c.title));
  assert.strictEqual(text(rows[rows.length - 1]), "All tutorials");
  assert.match(text(p.$("screen")), /opens in your browser/); assert.match(text(p.$("screen")), /info@opusjuris\.com/);
  for (const r of rows) r.click();
  assert.deepStrictEqual(p.office.opened, chapters.map((c) => "https://app.opusjuris.com/manuals/#word/" + c.slug).concat(["https://app.opusjuris.com/manuals/#word"]));
  assert.strictEqual(p.doc.querySelector("iframe"), null, "nothing of the tutorial is shown inside the pane");
  assert.strictEqual(p.server.calls.length, before, "help asks nothing of the server, so it costs nothing");
  assert.strictEqual(p.doc.querySelectorAll(".oj-tut").length, rows.length, "the help screen stays as it was");
  p.$("backBtn").click();
  await h.until(() => p.$("ojSignOut"));
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test("signed out, the first-time link opens the tutorial's first chapter in the browser", async () => {
  const p = h.open();
  await h.tick(30);
  const a = p.$("ojGateHelp");
  assert.ok(a); assert.strictEqual(text(a), "Open the tutorial");
  a.click();
  assert.deepStrictEqual(p.office.opened, ["https://app.opusjuris.com/manuals/#word/start"]);
  assert.ok(p.$("ojSignIn"), "the signed-out screen is still there");
  assert.strictEqual(p.server.calls.length, 0);
  p.close();
});

test("who shares my tokens: invite by email, each person's usage, remove a person and an invitation", async () => {
  const server = h.fakeServer();
  const sharing = { people: [
    { member_id: "m1", email: "pat@example.test", name: "Pat Example", holder: true, calls: 12, used_usd: 3.5, used_tokens: 0.07, last_used: "2026-12-29T10:00:00" },
    { member_id: "m2", email: "sam@example.test", name: "", holder: false, calls: 4, used_usd: 1.25, used_tokens: 0.025, used_month_tokens: 0.025, allot_tokens: 1, allot_left_tokens: 0.975, last_used: "2026-12-28T10:00:00" }],
    invitations: [{ id: "i1", email: "lee@example.test", mail_sent: true, expires: "2027-01-12T10:00:00", allot_tokens: 2 }] };
  server.routes["/api/addin/share/list"] = () => ({ status: 200, json: { ok: true, sharing } });
  server.routes["/api/addin/share/invite"] = (b) => ({ status: 200, json: { ok: true, mail: "off", link: "https://app.opusjuris.com/word/#invite=oj_wi_test", note: "The invitation was made. Email is not being sent yet: give the person the link yourself.", sharing } });
  server.routes["/api/addin/share/remove"] = (b) => { if (b.member_id) sharing.people = sharing.people.filter((x) => x.member_id !== b.member_id); if (b.invitation_id) sharing.invitations = []; return { status: 200, json: { ok: true, sharing } }; };
  const p = await h.signedIn({ server });
  p.win.OJPane.showScreen("account");
  await h.until(() => p.doc.querySelector('.oj-menu-row[data-go="sharing"]'));
  p.doc.querySelector('.oj-menu-row[data-go="sharing"]').click();
  await h.until(() => p.doc.querySelector(".oj-person-x"));
  const people = text(p.$("ojPeople"));
  assert.match(people, /Pat Example You.*\$3\.50 \(0\.07 tokens\), 12 calls/);
  assert.match(people, /sam@example\.test.*\$1\.25 \(0\.025 tokens\), 4 calls/);
  assert.strictEqual(p.doc.querySelectorAll(".oj-person-x").length, 1, "the holder is not removable");
  // what the holder allotted a person is shown beside their use; the holder has none
  assert.match(people, /sam@example\.test.*4 calls · allotted 1 token, 0\.975 tokens left · last used/);
  assert.ok(!/Pat Example You[^\n]*allotted/.test(people.split("sam@example.test")[0]), "no allotment on the holder's own row");
  assert.match(text(p.$("ojInvites")), /lee@example\.test/);
  assert.match(text(p.$("ojInvites")), /allotted 2 tokens/);
  p.$("ojInviteEmail").value = "kim@example.test";
  p.$("ojInviteBtn").click();
  await h.until(() => p.$("ojLinkText"));
  assert.strictEqual(server.lastTo("/share/invite").body.email, "kim@example.test");
  assert.strictEqual(p.$("ojLinkText").value, "https://app.opusjuris.com/word/#invite=oj_wi_test");
  assert.match(text(p.$("ojShareLink")), /give the person the link yourself/);
  p.doc.querySelector(".oj-person-x").click();
  await h.until(() => !p.doc.querySelector(".oj-person-x"));
  assert.strictEqual(server.lastTo("/share/remove").body.member_id, "m2");
  p.doc.querySelector(".oj-invite-x").click();
  await h.until(() => p.$("ojInvCard").hidden);
  assert.strictEqual(server.lastTo("/share/remove").body.invitation_id, "i1");
  p.close();
});

test("an invited person sees whose balance they use", async () => {
  const server = h.fakeServer({ wallet: { balance_tokens: 3, balance_usd: 150, low: false, out: false, role: "member", holder: "Dana Holder" } });
  const p = await h.signedIn({ server });
  p.win.OJPane.showScreen("account");
  await h.until(() => p.$("ojSignOut"));
  assert.match(text(p.$("screen")), /You use the balance of Dana Holder\./);
  assert.strictEqual(p.doc.querySelector('.oj-menu-row[data-go="sharing"]'), null);
  assert.strictEqual(p.$("screen").querySelector(".oj-buy"), null, "only the holder buys");
  p.close();
});

test("usage: by computer and kind of call", async () => {
  const server = h.fakeServer();
  server.routes["/api/addin/usage"] = () => ({ status: 200, json: { ok: true, mine: [
    { machine: "machine-of-this-test-0001", kind: "validate", calls: 3, used_usd: 1.5, used_tokens: 0.03 },
    { machine: "machine-of-this-test-0001", kind: "read_opinion", calls: 9, used_usd: 0, used_tokens: 0 },
    { machine: "another-machine-00001", kind: "memo-analyze", calls: 1, used_usd: 4.2, used_tokens: 0.084 }],
    spending: { limit_usd: 200, limit_tokens: 4, spent_usd: 1.5, spent_tokens: 0.03, period: "day" }, sharing: null } });
  const p = await h.signedIn({ server });
  p.win.OJPane.showScreen("usage");
  await h.until(() => p.doc.querySelector(".oj-group"));
  const s = text(p.$("ojUsage"));
  assert.match(s, /This computer\s*\$1\.50 \(0\.03 tokens\)/);
  assert.match(s, /Citation validation \(3\)\s*\$1\.50 \(0\.03 tokens\)/);
  assert.match(s, /Opening an opinion \(9\)\s*\$0\.00 \(0 tokens\)/);
  assert.match(s, /Another computer\s*\$4\.20 \(0\.084 tokens\).*Document analysis \(1\)/);
  p.close();
});

test("the file's id is written into the document's settings when something is first kept, and Remove metadata keeps it", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  assert.strictEqual(p.office.settings["ojw.file"], undefined, "an opened document is not touched");
  assert.strictEqual(p.server.count("/analysis/get"), 0, "a document with no id has nothing kept: nothing is asked");
  const id = await p.win.OJBridge.doc.id();
  assert.match(id, /^[A-Za-z0-9]{32}$/);
  assert.strictEqual(p.office.settings["ojw.file"], id);
  assert.ok(p.office.saved >= 1, "the settings were saved into the document");
  // Remove metadata clears the properties and every custom property, and the id stays
  assert.deepStrictEqual(p.word.customProps, ["Client", "Matter"]);
  p.win.OJPane.showScreen("privacy");
  p.$("removeMetaBtn").click();
  await h.until(() => /Properties cleared/.test(text(p.$("metaFlash"))));
  assert.deepStrictEqual(p.word.customProps, []);
  assert.strictEqual(p.word.author, "");
  assert.strictEqual(p.office.settings["ojw.file"], id);
  assert.strictEqual(await p.win.OJBridge.doc.id(), id);
  // even if something took the setting with the properties, it is written back
  delete p.office.settings["ojw.file"];
  await p.win.OJBridge.doc.keep();
  assert.strictEqual(p.office.settings["ojw.file"], id);
  p.close();
});

test("the analysis saved for a file is asked for when the document opens, and shown", async () => {
  const server = h.fakeServer();
  server.analyses["file-id-of-this-document-01"] = { citeStyle: "nj", analysis: { text: "OVERALL\nBottom line: the motion is sound.", sig: "0:0", at: 1767000000000 } };
  const p = await h.signedIn({ server, doc: { text: DOC }, office: { settings: { "ojw.file": "file-id-of-this-document-01" } } });
  assert.strictEqual(server.lastTo("/analysis/get").body.file, "file-id-of-this-document-01");
  assert.strictEqual(server.lastTo("/analysis/get").body.machine, "machine-of-this-test-0001");
  p.win.OJPane.showScreen("analysis");
  await h.until(() => /the motion is sound/.test(text(p.$("anOut"))));
  assert.strictEqual(server.count("/ai/start"), 0, "showing a saved analysis starts none");
  assert.strictEqual(p.win.OJPane.citeMode(), "nj", "the document's citation style came back with it");
  p.close();
});

test("Analyze: the AI contract's start and result, the review drawn, its cost shown, and saved under the file's id", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  let asked = 0;
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "job-9" } });
  p.server.routes["/api/addin/ai/result"] = () => (++asked < 2) ? { status: 200, json: { ok: true, status: "working" } }
    : { status: 200, json: { ok: true, status: "done", result: { text: "OVERALL\nBottom line: plausibility is argued well.\n\n**Authority support**\n- **Ashcroft v. Iqbal, 556 U.S. 662 (2009).** It says so." },
        cost: { tokens: 0.0084, usd: 0.42 }, balance: { tokens: 6.2396, usd: 311.98, low: false } } };
  p.win.OJPane.showScreen("analysis");
  p.$("anRunBtn").click();
  await h.until(() => p.$("ojStop"));
  assert.match(text(p.$("ojWorking")), /Reviewing the document\.\.\.\s*Stop waiting/);
  await h.until(() => /plausibility is argued well/.test(text(p.$("anOut"))));
  const start = p.server.lastTo("/ai/start").body;
  assert.strictEqual(start.kind, "memo-analyze");
  assert.strictEqual(start.text, DOC);
  assert.match(start.file, /^[A-Za-z0-9]{32}$/, "the file's id goes with the analysis, so the server can keep it for the file");
  assert.strictEqual(start.file, p.office.settings["ojw.file"]);
  assert.strictEqual(start.machine, "machine-of-this-test-0001");
  assert.strictEqual(p.server.lastTo("/ai/result").body.job, "job-9");
  assert.strictEqual(text(p.$("ojWorking")), "This cost $0.42 (0.0084 tokens).");
  assert.ok(p.$("ojBalance").textContent === "6.23" && p.$("ojBalance").getAttribute("data-tooltip").includes("$311.98 (6.2396 tokens)"));
  // kept for the file: the id is made now, and the analysis put under it
  await h.until(() => p.server.count("/analysis/put") === 1);
  const put = p.server.lastTo("/analysis/put").body;
  assert.strictEqual(put.file, p.office.settings["ojw.file"]);
  assert.match(put.analysis.analysis.text, /plausibility is argued well/);
  // a case the analysis names opens in the Opinions panel
  const opened = [];
  p.win.OJViewers = { openOpinion: (a) => opened.push(a.citation), openSection: () => {} };
  const link = p.$("anOut").querySelector(".an-caselink");
  assert.ok(link, "the case is a link");
  link.click();
  assert.match(opened[0], /Ashcroft v\. Iqbal, 556 U\.S\. 662/);
  p.close();
});

test("Analyze, its answer lost on the way: asked for again, the review drawn, and what it cost shown once", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  let asked = 0, starts = 0;
  const costs = [];
  p.win.OJ.on("cost", (c) => costs.push(c));
  p.server.routes["/api/addin/ai/start"] = () => { starts++; return { status: 200, json: { ok: true, job: "job-lost-9" } }; };
  p.server.routes["/api/addin/ai/result"] = () => {
    asked++;
    if (asked === 1) return { status: 200, json: { ok: true, status: "working" } };
    if (asked === 2) return { status: 200, json: undefined };            // the answer was handed over and cut short on the way
    if (asked === 3) return { status: 502, json: undefined };            // then a gateway's error
    return { status: 200, json: { ok: true, status: "done", again: true, result: { text: "OVERALL\nBottom line: plausibility is argued well." },
      cost: { tokens: "0.0084", usd: "0.42" }, balance: { tokens: 6.2396, usd: 311.98, low: false, out: false } } };
  };
  p.win.OJPane.showScreen("analysis");
  p.$("anRunBtn").click();
  await h.until(() => /plausibility is argued well/.test(text(p.$("anOut"))));
  assert.strictEqual(asked, 4);
  assert.strictEqual(starts, 1, "the analysis was not started again, so it was charged once");
  assert.strictEqual(text(p.$("anFlash")), "", "the person was told of no error");
  assert.strictEqual(costs.length, 1, "one cost");
  assert.strictEqual(text(p.$("ojWorking")), "This cost $0.42 (0.0084 tokens).");
  assert.strictEqual(p.doc.querySelectorAll(".oj-cost").length, 1, "one cost line");
  assert.ok(p.$("ojBalance").textContent === "6.23" && p.$("ojBalance").getAttribute("data-tooltip").includes("$311.98 (6.2396 tokens)"));
  await h.until(() => p.server.count("/analysis/put") === 1);
  p.close();
});

test("Analyze refused for the balance: the server's message in the screen, nothing saved", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 402, json: { ok: false, error: OUT_OF_MONEY, code: "balance" } });
  p.server.wallet = { balance_tokens: 0, balance_usd: 0, low: true, out: true, role: "holder" };
  p.win.OJPane.showScreen("analysis");
  p.$("anRunBtn").click();
  await h.until(() => /balance is used up/.test(text(p.$("anFlash"))));
  assert.match(text(p.$("ojNotice")), /balance is used up.*Buy tokens/);
  assert.strictEqual(p.server.count("/analysis/put"), 0);
  assert.strictEqual(p.$("ojWorking").hidden, true);
  p.close();
});

test("Proofread and Find redactions go through the AI contract and are drawn as the pane draws them", async () => {
  const p = await h.signedIn({ doc: { text: "Teh plaintiff, John Q. Public of 12 Elm Street, moved." } });
  const results = { "proofread": { items: [{ find: "Teh", replace: "The", why: "spelling" }] },
    "detect-redactions": { items: [{ category: "Name", text: "John Q. Public", count: 1 }, { category: "Address", text: "12 Elm Street", count: 1 }] } };
  let kind = "";
  p.server.routes["/api/addin/ai/start"] = (b) => { kind = b.kind; return { status: 200, json: { ok: true, job: "j-" + b.kind } }; };
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: results[kind], cost: { tokens: 0.001, usd: 0.05 }, balance: { tokens: 6.247, usd: 312.35, low: false } } });
  p.$("spellBtn").click();
  await h.until(() => p.doc.querySelector(".spell-fix"));
  assert.match(text(p.doc.querySelector(".spell-row")), /Teh.*The/);
  p.doc.querySelector(".spell-fix").click();
  await h.until(() => /^The plaintiff/.test(p.word.text));
  p.win.OJPane.showScreen("privacy");
  p.$("redactScan").click();
  await h.until(() => p.doc.querySelectorAll(".rd-item").length === 2);
  assert.match(text(p.$("redactPanel")), /Name.*John Q\. Public.*Address.*12 Elm Street/);
  assert.deepStrictEqual(p.server.calls.filter((c) => c.path.endsWith("/ai/start")).map((c) => c.body.kind), ["proofread", "detect-redactions"]);
  p.close();
});

test("the assistant: the person's words, the selection and the document go as the contract says; the reply can replace the selection", async () => {
  const p = await h.signedIn({ doc: { text: DOC, selection: "A complaint must be plausible." } });
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "j-chat" } });
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { reply: "A complaint must state a plausible claim.", edits: [{ find: "A complaint must be plausible.", replace: "A complaint must state a plausible claim." }] },
    cost: { tokens: "0.002", usd: "0.1" }, balance: { tokens: 6.246, usd: 312.3, low: false, out: false } } });
  p.$("chatInput").value = "Tighten this.";
  p.$("chatSend").click();
  await h.until(() => p.doc.querySelector('.reply-actions [data-a="apply-confirm"]'));
  const start = p.server.lastTo("/ai/start").body;
  assert.strictEqual(start.kind, "edit-chat");
  assert.strictEqual(start.instruction, "Tighten this.");
  assert.strictEqual(start.selection, "A complaint must be plausible.");
  assert.strictEqual(start.text, DOC);
  assert.deepStrictEqual(start.history, []);
  assert.strictEqual(start.sources, undefined, "no attachments");
  p.doc.querySelector('.reply-actions [data-a="apply-confirm"]').click();
  await h.until(() => p.word.inserted.length === 1);
  assert.strictEqual(p.word.inserted[0].text, "A complaint must state a plausible claim.");
  assert.strictEqual(text(p.$("ojWorking")), "This cost $0.10 (0.002 tokens).", "the server writes a cost as text: it is read as a number");
  // the next turn carries what was said before; an answer to a question offers nothing to put over the selection
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { reply: "Yes: Iqbal states that standard." }, cost: { tokens: "0.001", usd: "0.05" }, balance: { tokens: 6.245, usd: 312.25, low: false, out: false } } });
  p.$("chatInput").value = "Is that the standard?";
  p.$("chatSend").click();
  await h.until(() => /Iqbal states that standard/.test(text(p.$("thread"))));
  assert.deepStrictEqual(p.server.lastTo("/ai/start").body.history.map((m) => m.role), ["user", "assistant"]);
  const last = [...p.doc.querySelectorAll(".bubble.assistant")].pop();
  assert.deepStrictEqual([...last.querySelectorAll(".reply-actions [data-a]")].map((b) => b.getAttribute("data-a")), ["copy"]);
  assert.strictEqual(p.word.inserted.length, 1, "nothing more went into the document");
  p.close();
});

test("the assistant's proposed changes to the document are listed and applied when the person says so", async () => {
  const p = await h.signedIn({ doc: { text: DOC, selection: "" } });
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "j-edits" } });
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { reply: "Two changes.", edits: [{ find: "The standard is settled.", replace: "The standard is well settled." }] }, cost: { tokens: 0.002, usd: 0.1 }, balance: { tokens: 6.246, usd: 312.3, low: false } } });
  p.$("chatInput").value = "Strengthen the first sentence.";
  p.$("chatSend").click();
  await h.until(() => p.doc.querySelector('[data-a="apply-edits"]'));
  assert.match(text(p.doc.querySelector(".oj-edit")), /The standard is settled\..*The standard is well settled\./);
  assert.strictEqual(p.word.inserted.length, 0, "Confirm first: nothing is changed until Apply");
  p.close();
});

test("selecting text in the analysis: Brief ready and the ask carry no prompt wording, only the selection and the person's words", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  let given = null;
  p.win.AnalysisAskAi = { attach(o) { given = o; return { destroy() {} }; } };
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "j-a" } });
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { text: "Brief-ready text." }, cost: { tokens: 0.001, usd: 0.05 }, balance: { tokens: 6.2, usd: 310, low: false } } });
  p.win.OJPane.showScreen("analysis");
  assert.ok(given, "the selection menu is attached to the analysis");
  const ready = given.ready.buildPrompt("The passage.");
  assert.strictEqual((await given.aiCall({ text: "The passage.", revisePrompt: ready.revisePrompt })).text, "Brief-ready text.");
  let b = p.server.lastTo("/ai/start").body;
  assert.strictEqual(b.kind, "brief-ready");
  assert.strictEqual(b.selection, "The passage.");
  assert.strictEqual(b.instruction, undefined);
  await given.aiCall({ text: "The passage.", revisePrompt: given.ask.buildPrompt("The passage.", "Is this still good law?") });
  b = p.server.lastTo("/ai/start").body;
  assert.strictEqual(b.kind, "ai-revise");
  assert.strictEqual(b.instruction, "Is this still good law?");
  assert.strictEqual(b.selection, "The passage.");
  p.close();
});

test("signing out leaves nothing of the person's work in the pane", async () => {
  const server = h.fakeServer();
  server.analyses["file-id-of-this-document-01"] = { analysis: { text: "OVERALL\nBottom line: private.", sig: "0:0", at: 1767000000000 } };
  const p = await h.signedIn({ server, doc: { text: DOC }, office: { settings: { "ojw.file": "file-id-of-this-document-01" } } });
  assert.match(p.win.OJPane._.analysis().acc, /private/);
  p.win.OJ.signOut();
  await h.until(() => p.$("ojSignIn"));
  assert.strictEqual(p.win.OJPane._.analysis().acc, "");
  assert.strictEqual(p.win.OJPane._.analysis().done, false);
  assert.doesNotMatch(p.doc.body.innerHTML, /private/);
  p.close();
});

// ── the two viewers, inside the built pane (their own tests: viewers.test.js) ──
function library(p) {
  const s = p.server;
  s.routes["/api/addin/search-opinions"] = () => s.library({ count: 1, results: [{ id: "op1", case_name: "Lepis v. Lepis", citation: "83 N.J. 139", court: "Supreme Court of New Jersey", year: "1980", times_cited: 1200 }] }, 0.0025);
  s.routes["/api/addin/read-opinion"] = () => s.library({ found: true, id: "op1", case_name: "Lepis v. Lepis", citation: "83 N.J. 139", court: "Supreme Court of New Jersey", date_filed: "1980-05-01", paged: true,
    text: "[*139] First page of the decision.\n\n[*145] The standard is changed circumstances. See N.J.S.A. 2A:34-23.", from: 0, to: 100, total: 100, more: false });
  s.routes["/api/addin/search-statutes"] = () => s.library({ jurisdiction: "NJ", count: 1, results: [{ citation: "N.J.S.A. 2A:34-23", heading: "Alimony, maintenance", key: "nj:2A:34-23", type: "statute" }] }, 0.0025);
  s.routes["/api/addin/read-section"] = () => s.library({ found: true, citation: "N.J.S.A. 2A:34-23", heading: "Alimony, maintenance", key: "nj:2A:34-23", type: "statute", path: ["Title 2A", "Chapter 34"], text: "a. Pending any matrimonial action the court may make such order.\n\nb. In all actions the court shall consider the following.", from: 0, to: 120, total: 120, more: false });
  s.routes["/api/addin/tree"] = () => s.library({ parent_key: null, nodes: [] });
  s.routes["/api/addin/citing"] = () => ({ status: 404, json: undefined });
}
const type = (p, el, v) => { el.value = v; el.dispatchEvent(new p.win.Event("input", { bubbles: true })); };
const enter = (p, el) => el.dispatchEvent(new p.win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

test("in the pane, an opinion search is charged, so it runs on Enter or Search and never while typing; opening the result is free", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  library(p);
  p.doc.querySelector('.tool-tile[data-screen="opinions"]').click();
  const q = await h.until(() => p.doc.querySelector("#ojv-opinions .ojv-q"));
  for (const part of ["l", "le", "lep", "lepis"]) { type(p, q, part); await h.tick(60); }
  await h.tick(300);
  assert.strictEqual(p.server.count("/search-opinions"), 0, "typing searches nothing");
  enter(p, q);
  await h.until(() => p.doc.querySelector(".ojv-row"));
  assert.strictEqual(p.server.count("/search-opinions"), 1);
  assert.strictEqual(p.server.lastTo("/search-opinions").body.query, "lepis");
  assert.strictEqual(text(p.$("ojWorking")), "This cost $0.125 (0.0025 tokens).");
  assert.ok(p.$("ojBalance").textContent === "6.24" && p.$("ojBalance").getAttribute("data-tooltip").includes("$312.275 (6.2455 tokens)"));
  p.doc.querySelector(".ojv-go").click();
  await h.until(() => p.server.count("/search-opinions") === 2);
  const balance = p.$("ojBalance").getAttribute("data-tooltip");   // the exact figure: the bar shows two decimals
  p.doc.querySelector(".ojv-row").click();
  await h.until(() => /changed circumstances/.test(text(p.$("screen"))));
  assert.strictEqual(p.server.lastTo("/read-opinion").body.id, "op1");
  assert.strictEqual(p.$("ojBalance").getAttribute("data-tooltip"), balance, "reading costs nothing");
  p.close();
});

test("in the pane, a case clicked in another screen opens in the Opinions panel at its page, and Back returns there", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  library(p);
  p.win.OJPane.showScreen("citations");
  await p.win.OJPane.openCitation("Lepis v. Lepis, 83 N.J. 139, 145 (1980)", "citeFlash", "case");
  await h.until(() => p.win.OJPane.current() === "opinions" && /changed circumstances/.test(text(p.$("screen"))));
  assert.match(p.server.lastTo("/read-opinion").body.citation, /83 N\.J\. 139/);
  assert.strictEqual(p.server.count("/search-opinions"), 0, "opening a cited case is not a search");
  p.$("backBtn").click();
  await h.until(() => p.win.OJPane.current() === "citations");
  assert.ok(p.$("citeScan"));
  // a statute opens in the Statute viewer, and its Back returns too
  await p.win.OJPane.openCitation("N.J.S.A. 2A:34-23", "citeFlash", "statute");
  await h.until(() => p.win.OJPane.current() === "statutes" && /Pending any matrimonial action/.test(text(p.$("screen"))));
  assert.strictEqual(p.server.count("/search-statutes"), 0);
  p.$("backBtn").click();
  await h.until(() => p.win.OJPane.current() === "citations");
  p.close();
});

test("in the pane, a favorite jurisdiction is saved with the account", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  library(p);
  p.win.OJPane.showScreen("opinions");
  const pick = await h.until(() => p.doc.querySelector("#ojv-opinions .ojv-jbtn"));
  pick.click();
  const star = await h.until(() => p.doc.querySelector(".ojv-star"));
  star.click();
  await h.until(() => p.server.count("/preferences/put") === 1);
  const sent = p.server.lastTo("/preferences/put").body.favorites;
  assert.strictEqual(sent.opinion_jurisdictions.length, 1);
  assert.deepStrictEqual(p.server.favorites.opinion_jurisdictions, sent.opinion_jurisdictions);
  p.close();
});

test("bookmarks: the button beside a title, kept with the account, and the list set out as a table of authorities", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  library(p);
  // the bar has the bookmarks icon, left of the tokens
  const icon = p.$("ojMarks");
  assert.ok(icon && !icon.hidden && icon.nextElementSibling === p.$("ojBalance") && icon.getAttribute("aria-label") === "Bookmarks");
  p.server.bookmarks = [
    { kind: "rule", title: "R. 4:46-2 Motion and proceedings thereon", citation: "R. 4:46-2", ref: "nj:r:4:46-2" },
    { kind: "case", title: "Crews v. Crews", citation: "164 N.J. 11 (2000)", ref: "op9" },
    { kind: "statute", title: "N.J.S.A. 2A:15-5.2", citation: "N.J.S.A. 2A:15-5.2", ref: "" },
    { kind: "case", title: "Ashcroft v. Iqbal", citation: "556 U.S. 662 (2009)", ref: "" }];
  // an opinion is opened: the button at the right of its title, not yet on; pressing it keeps the bookmark
  p.win.OJViewers.openOpinion({ citation: "83 N.J. 139" });
  const mk = await h.until(() => p.doc.querySelector("#ojv-opinions .ojv-ttl .ojv-mark"));
  await h.until(() => p.server.count("/preferences/get") >= 1);
  assert.strictEqual(mk.getAttribute("aria-pressed"), "false");
  mk.click();
  await h.until(() => p.server.count("/preferences/put") === 1 && mk.getAttribute("aria-pressed") === "true" && !mk.disabled);
  assert.deepStrictEqual(p.server.lastTo("/preferences/put").body, { bookmark: { kind: "case", title: "Lepis v. Lepis", citation: "83 N.J. 139 (1980)", ref: "op1" }, on: true });
  assert.strictEqual(p.server.spent, undefined, "nothing is charged for a bookmark");
  // the list: cases, statutes, rules, each in alphabetical order
  icon.click();
  await h.until(() => p.win.OJPane.current() === "bookmarks" && p.doc.querySelector(".ojv-mkrow"));
  assert.strictEqual(text(p.$("screenHead").querySelector(".screen-title")), "Bookmarks");
  assert.deepStrictEqual([...p.doc.querySelectorAll(".ojv-mkhd")].map(text), ["Cases (3)", "Statutes (1)", "Rules (1)"]);
  assert.deepStrictEqual([...p.doc.querySelectorAll(".ojv-mkt")].map(text), ["Ashcroft v. Iqbal", "Crews v. Crews", "Lepis v. Lepis", "N.J.S.A. 2A:15-5.2", "R. 4:46-2 Motion and proceedings thereon"]);
  // a row opens the authority (free), and Back returns to the list
  const reads = p.server.count("/read-section");
  p.doc.querySelectorAll(".ojv-mkopen")[3].click();
  await h.until(() => p.win.OJPane.current() === "statutes" && p.server.count("/read-section") === reads + 1);
  assert.strictEqual(p.server.lastTo("/read-section").body.citation, "N.J.S.A. 2A:15-5.2");
  p.$("backBtn").click();
  await h.until(() => p.win.OJPane.current() === "bookmarks" && p.doc.querySelector(".ojv-mkrow"));
  // removing one from the list
  p.doc.querySelectorAll(".ojv-mkrm")[0].click();
  await h.until(() => p.doc.querySelectorAll(".ojv-mkrow").length === 4);
  assert.deepStrictEqual(p.server.lastTo("/preferences/put").body.on, false);
  assert.deepStrictEqual([...p.doc.querySelectorAll(".ojv-mkhd")].map(text), ["Cases (2)", "Statutes (1)", "Rules (1)"]);
  assert.strictEqual(p.server.count("/search-opinions") + p.server.count("/search-statutes"), 0, "nothing here is a search");
  p.close();
});

test("applying a suggested authority asks the AI contract for the changes and hands them to the analysis", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "j-case" } });
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { edits: [{ find: "The standard is settled.", replace: "The standard is settled. Crews v. Crews, 164 N.J. 11 (2000)." }], note: "Added after the first sentence." },
    cost: { tokens: 0.004, usd: 0.2 }, balance: { tokens: 6.244, usd: 312.2, low: false } } });
  const r = await p.win.OJBridge.api("/api/apply-case", { method: "POST", body: JSON.stringify({ text: DOC, cite: "Crews v. Crews, 164 N.J. 11 (2000)", why: "It states the standard.", fix: false }) });
  const start = p.server.lastTo("/ai/start").body;
  assert.strictEqual(start.kind, "apply-case");
  assert.strictEqual(start.text, DOC);
  assert.deepStrictEqual(start["case"], { citation: "Crews v. Crews, 164 N.J. 11 (2000)", why: "It states the standard.", fix: false });
  assert.strictEqual(start.citation, "Crews v. Crews, 164 N.J. 11 (2000)");
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.edits.length, 1);
  assert.match(r.edits[0].replace, /Crews v\. Crews/);
  // none proposed: the pane is told so, in the server's words
  p.server.routes["/api/addin/ai/result"] = () => ({ status: 200, json: { ok: true, status: "done", result: { edits: [], note: "The document already cites it." }, cost: { tokens: 0.001, usd: 0.05 }, balance: { tokens: 6.243, usd: 312.15, low: false } } });
  const none = await p.win.OJBridge.api("/api/apply-case", { method: "POST", body: JSON.stringify({ text: DOC, cite: "x" }) });
  assert.strictEqual(none.error, "The document already cites it.");
  p.close();
});

test("a path of the desktop bridge that is not in the product has no answer", async () => {
  const p = await h.signedIn();
  const before = p.server.calls.length;
  for (const path of ["/api/snippets", "/api/sections", "/api/finalize", "/api/handoff", "/api/sync-back", "/api/commands", "/api/file-text", "/api/manual-upload"]) {
    await assert.rejects(p.win.OJBridge.api(path, {}), (e) => e.code === "notready", path);
  }
  assert.strictEqual(p.server.calls.length, before);
  p.close();
});

test("an analysis the server kept by itself (the pane had gone) is shown when the document opens again", async () => {
  const server = h.fakeServer();
  server.analyses["file-id-of-this-document-02"] = { kind: "memo-analyze", text: "OVERALL\nBottom line: kept by the server." };
  const p = await h.signedIn({ server, doc: { text: DOC }, office: { settings: { "ojw.file": "file-id-of-this-document-02" } } });
  p.win.OJPane.showScreen("analysis");
  await h.until(() => /kept by the server/.test(text(p.$("anOut"))));
  assert.strictEqual(server.count("/ai/start"), 0);
  p.close();
});

test("Stop waiting ends the wait at once, also while the server is still answering the question", async () => {
  const p = await h.signedIn({ doc: { text: DOC } });
  p.server.routes["/api/addin/ai/start"] = () => ({ status: 200, json: { ok: true, job: "j-slow" } });
  const real = p.win.fetch;
  let hanging = 0;
  p.win.fetch = (url, init) => /ai\/result/.test(String(url)) ? (hanging++, new Promise(() => {})) : real(url, init);
  p.win.OJPane.showScreen("analysis");
  p.$("anRunBtn").click();
  await h.until(() => hanging === 1 && p.$("ojStop"));
  p.$("ojStop").click();
  await h.until(() => /Stopped waiting/.test(text(p.$("anFlash"))));
  assert.strictEqual(p.$("ojWorking").hidden, true);
  assert.strictEqual(p.$("anRunBtn").disabled, false);
  p.close();
});

test("the citation format check has its own button: free, in the pane, also at zero balance", async () => {
  const server = h.fakeServer({ wallet: { balance_tokens: 0, balance_usd: 0, low: true, out: true, role: "holder" } });
  const p = await h.signedIn({ server, doc: { text: DOC } });
  p.win.OJPane.showScreen("citations");
  const before = server.calls.length;
  p.$("ojFmtBtn").click();
  await h.until(() => p.doc.querySelector(".oj-fmt-row"));
  assert.match(text(p.$("ojFmtOut")), /1 citation is not in NJ form/, "the document cites New Jersey authorities: its style was read from it");
  // only the words that change are marked: the old struck, the new beside it
  assert.deepStrictEqual([...p.doc.querySelectorAll(".oj-fmt-row .ck-fix-old")].map(text), ["v", "F3d", "Cir"]);
  assert.deepStrictEqual([...p.doc.querySelectorAll(".oj-fmt-row .ck-fix-new")].map(text), ["v.", "F.3d", "Cir."]);
  assert.ok(p.doc.querySelector(".oj-fmt-apply") && p.doc.querySelector(".oj-fmt-goto"));
  assert.strictEqual(server.calls.length, before, "no call is made");
  p.close();
});

test("the account screen's free line names each free thing once, in words, whatever the server's price list carries", async () => {
  // the server's list as it is today (word_call_prices): it has rows for short form and the format check, which the
  // pane once printed raw ("shortform, format") and then named again
  const FULL = { validate: { tokens: 0.01, usd: 0.5 }, search_opinions: { tokens: 0.0025, usd: 0.125 }, search_statutes: { tokens: 0.0025, usd: 0.125 },
    read_opinion: { tokens: 0, usd: 0 }, read_section: { tokens: 0, usd: 0 }, citing: { tokens: 0, usd: 0 }, tree: { tokens: 0, usd: 0 },
    quotations: { tokens: 0.01, usd: 0.5 }, toa: { tokens: 0, usd: 0 }, shortform: { tokens: 0, usd: 0 }, format: { tokens: 0, usd: 0 } };
  const freeLine = (p) => { const m = /Free: [^.]*\./.exec(text(p.$("screen"))); return m ? m[0] : ""; };
  const once = (line, words) => line.split(words).length - 1;
  for (const prices of [FULL, null]) {
    const p = await h.signedIn();
    if (prices) {
      const route = "/api/addin/whoami";
      const f = (body, call) => { delete p.server.routes[route]; const r = p.server.answer(route, body, call.auth); p.server.calls.pop(); p.server.routes[route] = f; r.json.prices = prices; return r; };
      p.server.routes[route] = f;
    }
    p.$("ojBalance").click();
    await h.until(() => p.$("ojSignOut") && (!prices || /Quotation check/.test(text(p.$("screen")))));
    const line = freeLine(p);
    assert.ok(line, "the free line is there");
    assert.doesNotMatch(line, /shortform|\bformat,|read_|_/, "no raw name of a call: " + line);
    assert.strictEqual(once(line, "short form"), 1, line);
    assert.strictEqual(once(line, "citation format check"), 1, line);
    assert.match(line, /opening an opinion/);
    if (prices) {
      assert.strictEqual(line, "Free: opening an opinion, opening a statute or rule, citing decisions, browsing the library, table of authorities, short form, citation format check.");
      assert.match(text(p.$("screen")), /Quotation check\s*\$0\.50 \(0\.01 tokens\)/);
    } else {
      assert.strictEqual(line, "Free: opening an opinion, citing decisions, short form, citation format check.");
    }
    p.close();
  }
});
