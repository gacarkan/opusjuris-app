"use strict";
// The Word pane's two viewers (word/oj-viewers.js): the Opinions panel and the Statute viewer, in jsdom with the
// pane's globals stubbed (OJ, OJPane, AnalysisAskAi) and the desktop app's own files loaded as the build loads them.
//   node --test C:\dev\opusjuris-billing\test\word\viewers.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const APP = "C:/dev/agnus-dei";
const { JSDOM } = require(APP + "/node_modules/jsdom");
const ROUTE = require(APP + "/lib/authority-route.js");
const SRC = path.join(__dirname, "..", "..", "word", "oj-viewers.js");
const LIBS = ["lib/bluebook.js", "lib/citations.js", "lib/statutes.js", "lib/assistant-link/ui/portal/authority-text.js", "lib/assistant-link/ui/portal/citing.js"];
const SEC = "\u00a7";

const TWOMBLY = {
  found: true, id: "op1", case_name: "Bell Atlantic Corp. v. Twombly", citation: "550 U.S. 544", citations: ["550 U.S. 544", "127 S. Ct. 1955"],
  court: "Supreme Court of the United States", date_filed: "2007-05-21", docket: "05-1126", year: "2007", times_cited: 1234,
  paged: true, pages_of: "550 U.S.", court_cite: "scotus", judges: "Souter", from: 0, to: 420, total: 420, more: false,
  text: "Opening words of the opinion on its first page.\n\n[*555] While a complaint attacked by a motion to dismiss does not need detailed factual allegations, " +
    "see Conley v. Gibson, 355 U.S. 41, 47 (1957), a formulaic recitation will not do.\n\n[*556] Asking for plausible grounds does not impose a probability requirement. " +
    "See 42 U.S.C. " + SEC + " 1983.",
};
const CONLEY = {
  found: true, id: "op2", case_name: "Conley v. Gibson", citation: "355 U.S. 41", court: "Supreme Court of the United States", year: "1957",
  paged: true, pages_of: "355 U.S.", court_cite: "scotus", from: 0, to: 90, total: 90, more: false,
  text: "The first page of Conley.\n\n[*47] The accepted rule about a complaint.\n\n[*48] More of it.",
};
const LONG_1 = { found: true, id: "op3", case_name: "Long v. Winded", citation: "10 F.3d 1", year: "1993", paged: true, pages_of: "10 F.3d", court_cite: "2d Cir.",
  text: "Part one starts here.\n\n[*2] Second page words.", from: 0, to: 100, total: 300, more: true };
const LONG_2 = { found: true, id: "op3", case_name: "Long v. Winded", citation: "10 F.3d 1", year: "1993", paged: true, pages_of: "10 F.3d",
  text: "[*3] Third page words.\n\n[*4] Fourth page words.", from: 100, to: 200, total: 300, more: true };
const LONG_3 = { found: true, id: "op3", case_name: "Long v. Winded", citation: "10 F.3d 1", year: "1993", paged: true, pages_of: "10 F.3d",
  text: "[*5] Fifth page words.\n\n[*6] The end.", from: 200, to: 300, total: 300, more: false };
const ROWS = [
  { id: "op1", case_name: "Bell Atlantic Corp. v. Twombly", citation: "550 U.S. 544", citations: ["550 U.S. 544", "127 S. Ct. 1955"], court: "Supreme Court of the United States", docket: "05-1126", year: "2007", times_cited: 1234 },
  { id: "op2", case_name: "Conley v. Gibson", citation: "355 U.S. 41", court: "Supreme Court of the United States", year: "1957" },
];

const SECTION_1332 = {
  found: true, citation: "28 U.S.C. 1332", short_citation: "28 U.S.C. " + SEC + " 1332", heading: "Diversity of citizenship; amount in controversy; costs", collection: "U.S. Code",
  key: "us/28/1332", node_key: "usc/28/85/1332", type: "statute", path: ["Title 28", "Chapter 85"], from: 0, to: 400, total: 400, more: false,
  notes: "See also Bell Atlantic Corp. v. Twombly, 550 U.S. 544, 556 (2007).", source_url: "https://uscode.house.gov/",
  text: "The district courts have these powers.\n(a) The district courts shall have original jurisdiction of all civil actions between:\n(1) citizens of different States;\n" +
    "(2) citizens of a State and citizens or subjects of a foreign state;\n(b) Except when express provision therefor is otherwise made.",
};
const NJ = (n) => ({
  found: true, citation: "N.J.S.A. 2A:15-5." + n, heading: "Heading of 5." + n, collection: "New Jersey Statutes", key: "nj/2A:15-5." + n,
  node_key: "nj_statute/2A/15/5." + n, type: "statute", path: ["Title 2A", "Chapter 15"], from: 0, to: 200, total: 200, more: false,
  text: "a. In all negligence actions the first rule applies.\nb. The second rule applies to the rest.",
});
const TREE = {
  "": [
    { node_key: "usc", node_type: "root", heading: "U.S. Code", is_leaf: false },
    { node_key: "ny_statute", node_type: "root", heading: "New York Consolidated Laws", is_leaf: false },
    { node_key: "nj_statute", node_type: "root", heading: "New Jersey Statutes", is_leaf: false },
    { node_key: "nj_court_rule", node_type: "root", heading: "New Jersey Rules of Court", is_leaf: false },
  ],
  "nj_statute": [{ node_key: "nj_statute/2A", node_type: "title", num: "2A", heading: "Administration of Civil and Criminal Justice", is_leaf: false }],
  "nj_statute/2A": [{ node_key: "nj_statute/2A/15", node_type: "chapter", num: "15", heading: "Actions", is_leaf: false }],
  "nj_statute/2A/15": [1, 2, 3].map((n) => ({ node_key: "nj_statute/2A/15/5." + n, node_type: "section", num: "2A:15-5." + n, heading: "Heading of 5." + n, is_leaf: true, section_citation_key: "nj/2A:15-5." + n })),
};

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 8));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }
function refused(code, message) { return Object.assign(new Error(message), { code }); }

// The pane, as this file's piece meets it.
function mount(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><html><body><div id="screen"></div></body></html>', { runScripts: "outside-only", pretendToBeVisual: true, url: "https://app.opusjuris.com/word/" });
  const w = dom.window, d = w.document;
  LIBS.concat(o.libs || []).forEach((f) => w.eval(fs.readFileSync(path.join(APP, f), "utf8")));
  const t = { w, d, calls: [], puts: [], ais: [], menus: [], scrolled: [], copied: [], toasts: [], shown: [], mode: o.mode || "bluebook",
    prefs: Object.assign({ opinion_jurisdictions: [], statute_jurisdictions: [] }, o.prefs || {}) };
  t.routes = Object.assign({
    "search-opinions": () => ({ ok: true, result: { count: ROWS.length, results: ROWS }, charged_usd: 0.0025, charged_tokens: 0.0025, balance_tokens: 9 }),
    "read-opinion": (b) => {
      const by = b.id || b.citation;
      if (by === "op3" || by === "10 F.3d 1") return { ok: true, result: b.offset >= 200 ? LONG_3 : b.offset >= 100 ? LONG_2 : LONG_1 };
      if (by === "op2" || by === "355 U.S. 41") return { ok: true, result: CONLEY };
      if (by === "op1" || by === "550 U.S. 544") return { ok: true, result: TWOMBLY };
      return { ok: true, result: { found: false, candidates: [ROWS[1]], justia_url: "https://law.justia.com/lawsearch?query=x" } };
    },
    "search-statutes": (b) => ({ ok: true, result: { jurisdiction: b.jurisdiction || "federal", count: 1, results: [{ citation: "N.J.S.A. 2A:15-5.1", heading: "Heading of 5.1", key: "nj/2A:15-5.1", type: "statute" }] }, charged_tokens: 0.0025 }),
    "read-section": (b) => {
      const by = b.key || b.citation;
      const m = /5\.(\d)$/.exec(by);
      if (by === "us/28/1332" || /1332/.test(by)) return { ok: true, result: SECTION_1332 };
      if (m) return { ok: true, result: NJ(m[1]) };
      return { ok: true, result: { found: false } };
    },
    "tree": (b) => ({ ok: true, result: { parent_key: b.parent_key || null, nodes: TREE[b.parent_key || ""] || [] } }),
    "citing": () => { throw refused("failed", "Not found."); },
  }, o.routes || {});
  w.OJ = {
    call(route, body) { t.calls.push({ route, body }); return Promise.resolve().then(() => { if (!t.routes[route]) throw refused("failed", "No such route."); return t.routes[route](body || {}); }); },
    prefs: { get: () => Promise.resolve(t.prefs), put: (p) => { t.puts.push(p); Object.assign(t.prefs, p); return Promise.resolve(t.prefs); } },
    ai(kind, body) { t.ais.push({ kind, body }); return Promise.resolve({ result: { text: "The answer." }, cost: 0.01, balance: 9 }); },
  };
  w.OJLocal = { kindsForCitation: ROUTE.kindsForCitation };
  // the selection menu: a stub that keeps what it was given, or (o.realMenu) the app's own file
  if (!o.realMenu) w.AnalysisAskAi = { attach(opts) { t.menus.push(opts); return { destroy() { opts.destroyed = true; } }; } };
  const pane = w.OJPane = {
    screens: {}, cur: "home",
    el: (id) => d.getElementById(id),
    esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
    toast: (msg, bad) => t.toasts.push([msg, !!bad]),
    current: () => pane.cur,
    showScreen(name) {
      pane.cur = name; t.shown.push(name);
      const s = pane.screens[name], box = d.getElementById("screen");
      if (!s) { box.innerHTML = '<div class="other">' + name + "</div>"; return; }
      box.innerHTML = s.render(); s.wire();
    },
    copy: (text) => t.copied.push(text),
    citeMode: () => t.mode,
    refusalHtml: (e) => '<div class="refused" data-code="' + e.code + '">' + e.message + "</div>",
  };
  w.Element.prototype.scrollIntoView = function () { t.scrolled.push(this); };
  w.eval(fs.readFileSync(SRC, "utf8"));
  t.pane = pane;
  t.$ = (sel) => d.querySelector(sel);
  t.$$ = (sel) => Array.from(d.querySelectorAll(sel));
  t.of = (route) => t.calls.filter((c) => c.route === route);
  t.type = (sel, text) => { const i = t.$(sel); i.value = text; i.dispatchEvent(new w.Event("input", { bubbles: true })); return i; };
  t.key = (node, key) => node.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  t.search = async (text) => { t.key(t.type(".ojv-q", text), "Enter"); await settle(); };
  // a selection of some words inside one element's text
  t.range = (fromEl, fromWords, toEl, toWords) => {
    const find = (root, words, end) => {
      const walker = d.createTreeWalker(root, 4, null); let n;
      while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf(words); if (i >= 0) return [n, end ? i + words.length : i]; }
      throw new Error("words not in the text: " + words);
    };
    const r = d.createRange(), a = find(fromEl, fromWords, false), b = find(toEl || fromEl, toWords || fromWords, true);
    r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
    return r;
  };
  t.menu = () => t.menus[t.menus.length - 1];
  return t;
}

test("the file is plain: no dash characters, no request wording, and it names both screens", () => {
  const src = fs.readFileSync(SRC, "utf8");
  assert.ok(!/[\u2013\u2014]/.test(src), "an en or em dash is in the file");
  assert.ok(!/\p{Extended_Pictographic}/u.test(src.replace(/[\u2022\u203a\u00b7\u00a7]/g, "")), "an emoji is in the file");
  assert.ok(!/Rewrite the|You are|memorandum voice/i.test(src), "request wording for a model is in the file");
  const t = mount();
  assert.equal(t.pane.screens.opinions.title, "Opinions");
  assert.equal(t.pane.screens.statutes.title, "Statutes and rules");
  for (const k of ["openOpinion", "openSection", "showOpinions", "showStatutes"]) assert.equal(typeof t.w.OJViewers[k], "function");
  assert.equal(t.pane.screens.opinions.back, undefined, "nothing to go back to yet: the header's Back goes home");
});

test("a charged search runs on Enter and on the button, never on typing; the results are rows", async () => {
  const t = mount();
  t.w.OJViewers.showOpinions();
  await settle();
  const q = t.type(".ojv-q", "twom");
  t.key(q, "b"); t.type(".ojv-q", "twombly");
  q.dispatchEvent(new t.w.Event("change", { bubbles: true }));
  q.dispatchEvent(new t.w.Event("blur"));
  await tick(700); await settle();
  assert.equal(t.of("search-opinions").length, 0, "typing searched");
  t.key(q, "Enter");
  await settle();
  assert.deepEqual(t.of("search-opinions").map((c) => c.body), [{ query: "twombly" }]);
  const rows = t.$$(".ojv-list .ojv-row");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector(".ojv-row-name").textContent, "Bell Atlantic Corp. v. Twombly");
  assert.equal(rows[0].querySelector(".ojv-row-cite").textContent, "550 U.S. 544, 127 S. Ct. 1955");
  assert.equal(rows[0].querySelector(".ojv-row-meta").textContent, "Supreme Court of the United States \u00b7 No. 05-1126 \u00b7 2007 \u00b7 Cited by 1,234");
  assert.match(t.$(".ojv-count").textContent, /^2 decisions\.$/);
  assert.match(t.$(".ojv-where").textContent, /Charged 0\.0025 token\./);
  t.$(".ojv-go").click();
  await settle();
  assert.equal(t.of("search-opinions").length, 2, "the button searches");
  // an empty box asks nothing
  t.type(".ojv-q", "   "); t.$(".ojv-go").click();
  await settle();
  assert.equal(t.of("search-opinions").length, 2);
  assert.match(t.$(".ojv-msg").textContent, /Enter a citation or a case name/);

  // the Statute viewer the same
  t.w.OJViewers.showStatutes();
  await settle();
  const s = t.type(".ojv-q", "comparative negligence");
  t.key(s, "e");
  await tick(700);
  assert.equal(t.of("search-statutes").length, 0, "typing searched the statutes");
  t.key(s, "Enter");
  await settle();
  assert.equal(t.of("search-statutes").length, 1);
  assert.equal(t.$(".ojv-results .ojv-row .ojv-row-name").textContent, "N.J.S.A. 2A:15-5.1");
  t.$("#ojv-statutes .ojv-go").click();
  await settle();
  assert.equal(t.of("search-statutes").length, 2);
});

test("the filters go with the search as the server takes them", async () => {
  const t = mount();
  t.w.OJViewers.showOpinions();
  await settle();
  t.$(".ojv-ftog").click();
  t.$('.ojv-checks input[data-v="supreme"]').click();
  t.$('.ojv-checks input[data-v="appellate"]').click();
  t.$('.ojv-checks input[data-v="2"]').click();
  t.type(".ojv-court", "Second Circuit");
  assert.equal(t.of("search-opinions").length, 0);
  await t.search("iqbal");
  assert.deepEqual(t.of("search-opinions")[0].body, { query: "iqbal", level: "supreme,appellate", circuit: "2", court: "Second Circuit" });
});

test("a refused search shows the refusal while a decision already open still reads", async () => {
  const t = mount();
  t.w.OJViewers.showOpinions();
  await settle();
  await t.search("twombly");
  t.$(".ojv-list .ojv-row").click();
  await settle();
  assert.deepEqual(t.of("read-opinion")[0].body, { id: "op1" });
  assert.match(t.$(".ojv-optext").textContent, /plausible grounds/);
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Bell Atlantic Corp. v. Twombly");

  t.routes["search-opinions"] = () => { throw refused("balance", "Your balance is used up. Buy tokens on your Opus Juris account page to go on."); };
  const text = t.$(".ojv-optext");
  await t.search("another case");
  assert.equal(t.$(".ojv-msg .refused").getAttribute("data-code"), "balance");
  assert.match(t.$(".ojv-msg").textContent, /Your balance is used up/);
  assert.match(t.$(".ojv-optext").textContent, /plausible grounds/, "the decision open is still there");
  assert.equal(t.$(".ojv-optext"), text, "and was not drawn again: the person keeps their place in it");
  assert.equal(t.$(".ojv-go").disabled, false);

  // the Statute viewer the same: its refusal stands over the section open and the tree, which go on working
  t.routes["search-statutes"] = () => { throw refused("balance", "Your balance is used up. Buy tokens on your Opus Juris account page to go on."); };
  t.w.OJViewers.openSection({ key: "nj/2A:15-5.2" });
  await settle(); await settle();
  await t.search("anything");
  assert.equal(t.$("#ojv-statutes .ojv-msg .refused").getAttribute("data-code"), "balance");
  assert.match(t.$(".ojv-lawtext").textContent, /the first rule applies/);
  const trees = t.of("tree").length;
  t.$('.ojv-trow[data-node="ny_statute"]').click();
  await settle();
  assert.equal(t.of("tree").length, trees + 1, "the tree still opens");
  t.$(".ojv-next").click();
  await settle();
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.3");
  t.pane.screens.statutes.back(); t.pane.screens.statutes.back();
  await settle();
  assert.equal(t.pane.cur, "opinions");

  // reading is free and goes on: a cited case opens, and the citing list is asked for
  const link = t.$$(".ojv-optext a.ojv-cite").find((a) => a.getAttribute("data-kind") === "case");
  assert.equal(link.getAttribute("data-cite"), "355 U.S. 41");
  link.click();
  await settle();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Conley v. Gibson");
  assert.equal(t.$(".ojv-msg").textContent, "", "the refusal goes when the person moves on");
  // back at the results with a refused search: the refusal stands where the results would be
  t.pane.screens.opinions.back(); t.pane.screens.opinions.back();
  await settle();
  assert.equal(t.$$(".ojv-list .ojv-row").length, 2);
  await t.search("a third");
  assert.equal(t.$$(".ojv-list .ojv-row").length, 0);
  assert.ok(t.$(".ojv-msg .refused"));
});

test("openOpinion opens at the star page, and Back returns to the calling screen", async () => {
  const t = mount();
  t.pane.showScreen("validate");
  t.w.OJViewers.openOpinion({ citation: "550 U.S. 544", page: "556" });
  await settle();
  assert.equal(t.pane.cur, "opinions");
  assert.deepEqual(t.of("read-opinion")[0].body, { citation: "550 U.S. 544" });
  const at = t.$(".ojv-optext .pg.ojv-at");
  assert.equal(at.textContent, "*556");
  assert.ok(t.scrolled.includes(at), "the page's mark was not scrolled to");
  assert.equal(t.$$(".ojv-optext .pg").length, 2);
  assert.equal(t.of("search-opinions").length, 0, "opening is not a search");
  // the header's Back and the panel's own arrow are the same way back
  assert.equal(typeof t.pane.screens.opinions.back, "function");
  assert.ok(t.$(".ojv-bar .ojv-back"));
  t.$(".ojv-bar .ojv-back").click();
  assert.equal(t.pane.cur, "validate");
  assert.ok(t.$(".other"));
  assert.equal(t.pane.screens.opinions.back, undefined);

  // a page in a later part: the parts are read until its mark is there
  t.w.OJViewers.openOpinion({ id: "op3", page: "*5" });
  await settle(); await settle();
  assert.deepEqual(t.of("read-opinion").slice(1).map((c) => c.body), [{ id: "op3" }, { id: "op3", offset: 100 }, { id: "op3", offset: 200 }]);
  assert.equal(t.$(".ojv-optext .pg.ojv-at").textContent, "*5");
  assert.equal(t.$(".ojv-more").hidden, true, "nothing more to read");
  assert.equal(t.pane.screens.opinions.back(), true);
  assert.equal(t.pane.cur, "validate");
});

test("a long decision: More reads the next part under the part shown", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ id: "op3" });
  await settle();
  assert.equal(t.of("read-opinion").length, 1);
  assert.equal(t.$(".ojv-more").hidden, false);
  assert.doesNotMatch(t.$(".ojv-optext").textContent, /Third page/);
  t.$(".ojv-more").click();
  await settle();
  assert.deepEqual(t.of("read-opinion")[1].body, { id: "op3", offset: 100 });
  assert.match(t.$(".ojv-optext").textContent, /Second page words\.[\s\S]*Third page words\./);
  assert.equal(t.$(".ojv-more").hidden, false);
});

test("Back goes back inside the panel first: the decision before, then the results", async () => {
  const t = mount();
  t.w.OJViewers.showOpinions();
  await settle();
  await t.search("twombly");
  t.$(".ojv-list .ojv-row").click();
  await settle();
  t.$$(".ojv-optext a.ojv-cite").find((a) => a.getAttribute("data-kind") === "case").click();
  await settle();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Conley v. Gibson");
  assert.equal(t.$(".ojv-optext .pg.ojv-at").textContent, "*47", "a cited case opens at the page it is cited at");
  t.pane.screens.opinions.back();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Bell Atlantic Corp. v. Twombly");
  assert.equal(t.of("read-opinion").length, 2, "a decision read once is not read again");
  t.pane.screens.opinions.back();
  assert.equal(t.$$(".ojv-list .ojv-row").length, 2);
  assert.equal(t.pane.screens.opinions.back, undefined);
  assert.equal(t.pane.cur, "opinions");
});

test("a statute cited in a decision opens the Statute viewer, and Back returns to the decision", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  const law = t.$$(".ojv-optext a.ojv-cite").find((a) => a.getAttribute("data-kind") === "statute");
  assert.match(law.getAttribute("data-cite"), /42 U\.S\.C\. . 1983/);
  law.click();
  await settle();
  assert.equal(t.pane.cur, "statutes");
  assert.match(t.of("read-section")[0].body.citation, /42 U\.S\.C\. . 1983/);
  t.pane.screens.statutes.back();
  await settle();
  assert.equal(t.pane.cur, "opinions");
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Bell Atlantic Corp. v. Twombly");
  // and from the section's notes, a case opens in the Opinions panel
  t.w.OJViewers.openSection({ key: "us/28/1332" });
  await settle();
  const c = t.$(".ojv-notes a.ojv-cite");
  assert.equal(c.getAttribute("data-kind"), "case");
  c.click();
  await settle();
  assert.equal(t.pane.cur, "opinions");
  assert.equal(t.$(".ojv-optext .pg.ojv-at").textContent, "*556");
});

test("Copy with citation for a decision gives the pin page; Brief ready and the ask go to OJ.ai", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  const m = t.menu(), body = t.$(".ojv-optext");
  assert.equal(m.root, body);
  assert.equal(m.citeStyle(), "bluebook");
  const paras = body.querySelectorAll("p");
  const one = t.range(paras[2], "plausible grounds");
  assert.deepEqual({ ...m.cite("plausible grounds", one) }, {
    plain: "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007)",
    html: "<i>Bell Atl. Corp. v. Twombly</i>, 550 U.S. 544, 556 (2007)",
  });
  // across two pages, and the page marks stay out of what is copied
  const two = t.range(paras[1], "While a complaint", paras[2], "plausible grounds");
  assert.equal(m.cite("x", two).plain, "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 555-56 (2007)");
  const marks = t.d.createRange();
  marks.setStartBefore(paras[1].firstChild); marks.setEndAfter(paras[2].lastChild);
  assert.doesNotMatch(m.cleanText("x", marks), /\*55/);
  assert.match(m.cleanText("x", marks), /^While a complaint[\s\S]*\n\nAsking for plausible grounds/);
  // the first page, before any mark
  assert.equal(m.cite("x", t.range(paras[0], "Opening words")).plain, "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 544 (2007)");
  // New Jersey underlines the name
  t.mode = "nj";
  assert.match(m.cite("x", one).html, /^<u>Bell Atl\. Corp\. v\. Twombly<\/u>, /);
  t.mode = "bluebook";

  // Brief ready: its own kind, with the selection and the citation; no wording of ours
  const ready = m.ready.buildPrompt("plausible grounds", one);
  assert.equal(m.ready.label, "Brief ready");
  const r1 = await m.aiCall({ text: "plausible grounds", revisePrompt: ready.revisePrompt, temperature: 0.2 });
  assert.deepEqual({ ...r1 }, { text: "The answer." });
  assert.deepEqual(JSON.parse(JSON.stringify(t.ais[0])), { kind: "brief-ready", body: { selection: "plausible grounds", citation: "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007)" } });
  // the ask: the person's words as the instruction
  const asked = m.ask.buildPrompt("plausible grounds", "What does this require?");
  assert.equal(asked, "What does this require?");
  const sel = t.w.getSelection(); sel.removeAllRanges(); sel.addRange(one);
  body.dispatchEvent(new t.w.MouseEvent("mouseup", { bubbles: true }));
  await tick();
  await m.aiCall({ text: "plausible grounds", revisePrompt: asked, temperature: 0.3 });
  assert.deepEqual(JSON.parse(JSON.stringify(t.ais[1])), { kind: "ask", body: { selection: "plausible grounds", citation: "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007)", instruction: "What does this require?" } });
  // a refused call comes back as its words
  t.w.OJ.ai = () => Promise.reject(refused("balance", "Your balance is used up."));
  assert.deepEqual({ ...(await m.aiCall({ text: "plausible grounds", revisePrompt: "Why?" })) }, { error: "Your balance is used up." });
  // Copy citation, without a pin
  t.$(".ojv-copycite").click();
  assert.deepEqual(t.copied, ["Bell Atl. Corp. v. Twombly, 550 U.S. 544 (2007)"]);
});

test("Copy with citation for a section gives the subsection", async () => {
  const t = mount();
  t.w.OJViewers.openSection({ key: "us/28/1332" });
  await settle();
  const m = t.menu(), body = t.$(".ojv-lawtext"), lv = body.querySelectorAll(".lv");
  assert.equal(lv.length, 5);
  assert.equal(lv[2].querySelector(".num").textContent, "(1)");
  assert.ok(lv[2].classList.contains("lv2"), "a paragraph sits under its subsection");
  const cite = (r) => m.cite("x", r).plain;
  assert.equal(cite(t.range(lv[3], "foreign state")), "28 U.S.C. " + SEC + " 1332(a)(2)");
  assert.equal(cite(t.range(lv[2], "different States")), "28 U.S.C. " + SEC + " 1332(a)(1)");
  assert.equal(cite(t.range(lv[1], "original jurisdiction")), "28 U.S.C. " + SEC + " 1332(a)");
  assert.equal(cite(t.range(lv[4], "express provision")), "28 U.S.C. " + SEC + " 1332(b)");
  // across two provisions: the span; within one and its own paragraph: that one
  assert.equal(cite(t.range(lv[2], "citizens", lv[3], "foreign state")), "28 U.S.C. " + SEC + " 1332(a)(1)-(a)(2)");
  assert.equal(cite(t.range(lv[1], "original", lv[2], "different")), "28 U.S.C. " + SEC + " 1332(a)");
  // where no subsection can be told, the section alone
  assert.equal(cite(t.range(lv[0], "these powers")), "28 U.S.C. " + SEC + " 1332");
  assert.equal(m.cleanText("x", t.range(lv[3], "(2)", lv[3], "foreign state")), "(2) citizens of a State and citizens or subjects of a foreign state");
  // Brief ready carries the subsection
  const ready = m.ready.buildPrompt("foreign state", t.range(lv[3], "foreign state"));
  await m.aiCall({ text: "foreign state", revisePrompt: ready.revisePrompt });
  assert.deepEqual(JSON.parse(JSON.stringify(t.ais[0])), { kind: "brief-ready", body: { selection: "foreign state", citation: "28 U.S.C. " + SEC + " 1332(a)(2)" } });
  t.$(".ojv-copycite").click();
  assert.deepEqual(t.copied, ["28 U.S.C. " + SEC + " 1332"]);

  // New Jersey's lettered subsections, in the New Jersey style: the library's own form
  const nj = mount({ mode: "nj" });
  nj.w.OJViewers.openSection({ key: "nj/2A:15-5.2" });
  await settle();
  const b = nj.$(".ojv-lawtext").querySelectorAll(".lv");
  assert.equal(b[1].querySelector(".num").textContent, "b.");
  assert.equal(nj.menu().cite("x", nj.range(b[1], "second rule")).plain, "N.J.S.A. 2A:15-5.2(b)");
});

test("favorites are saved through OJ.prefs.put and searches default to them", async () => {
  const t = mount({ prefs: { opinion_jurisdictions: ["NJ"], statute_jurisdictions: ["nj"] } });
  t.w.OJViewers.showOpinions();
  await settle();
  assert.match(t.$(".ojv-jval").textContent, /Favorites \(NJ\)/);
  t.$(".ojv-jbtn").click();
  assert.equal(t.$('.ojv-star[data-j="NJ"]').getAttribute("aria-pressed"), "true");
  assert.equal(t.$$(".ojv-jopt .ojv-jname")[0].textContent, "New Jersey", "favorites come first");
  t.$('.ojv-star[data-j="NY"]').click();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.puts)), [{ opinion_jurisdictions: ["NJ", "NY"] }]);
  assert.equal(t.$('.ojv-star[data-j="NY"]').getAttribute("aria-pressed"), "true");
  assert.equal(t.of("search-opinions").length, 0, "a star is not a search");
  await t.search("summary judgment");
  assert.deepEqual(t.of("search-opinions").map((c) => c.body), [{ query: "summary judgment", jurisdiction: "NJ" }, { query: "summary judgment", jurisdiction: "NY" }]);
  assert.equal(t.$$(".ojv-list .ojv-row").length, 2, "the same decision found twice is listed once");
  assert.match(t.$(".ojv-where").textContent, /Searched New Jersey and New York\. Charged 0\.005 token\./);
  // one jurisdiction picked for this search (the list stays open after a star, and shuts on a pick)
  t.$('.ojv-jname[data-j="federal"]').click();
  assert.equal(t.$(".ojv-jlist"), null);
  assert.equal(t.$(".ojv-jval").textContent, "Federal");
  await t.search("summary judgment");
  assert.deepEqual(t.of("search-opinions")[2].body, { query: "summary judgment", jurisdiction: "federal" });
  // a star taken away is saved too
  t.$(".ojv-jbtn").click();
  t.$('.ojv-star[data-j="NJ"]').click();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.puts[1])), { opinion_jurisdictions: ["NY"] });

  // the Statute viewer has its own favorites: its searches default to them and its tree lists them first
  t.w.OJViewers.showStatutes();
  await settle();
  assert.deepEqual(t.$$(".ojv-tree > .ojv-tnode > .ojv-trow").map((r) => r.getAttribute("data-node")), ["nj_statute", "nj_court_rule", "usc", "ny_statute"]);
  await t.search("comparative negligence");
  assert.deepEqual(t.of("search-statutes")[0].body, { query: "comparative negligence", jurisdiction: "NJ" });
  t.$("#ojv-statutes .ojv-jbtn").click();
  t.$('#ojv-statutes .ojv-star[data-j="NY"]').click();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.puts[2])), { statute_jurisdictions: ["NJ", "NY"] });
  assert.deepEqual(t.$$(".ojv-tree > .ojv-tnode > .ojv-trow").map((r) => r.getAttribute("data-node")), ["nj_statute", "nj_court_rule", "ny_statute", "usc"]);

  // a favorite that cannot be saved is put back, and said
  t.w.OJ.prefs.put = () => Promise.reject(refused("offline", "You are offline."));
  t.$('#ojv-statutes .ojv-star[data-j="FL"]').click();
  await settle();
  assert.equal(t.$('#ojv-statutes .ojv-star[data-j="FL"]').getAttribute("aria-pressed"), "false");
  assert.deepEqual(t.toasts, [["You are offline.", true]]);
});

test("a typed state citation searches its own jurisdiction", async () => {
  const t = mount({ prefs: { statute_jurisdictions: ["FL"] } });
  t.w.OJViewers.showStatutes();
  await settle();
  const asked = async (q) => { await t.search(q); const c = t.of("search-statutes"); return c[c.length - 1].body; };
  assert.deepEqual(await asked("N.J.S.A. 2A:15-5.1"), { query: "N.J.S.A. 2A:15-5.1", jurisdiction: "NJ" });
  assert.match(t.$(".ojv-where").textContent, /Searched New Jersey, the citation's jurisdiction\./);
  assert.deepEqual(await asked("CPLR 3212"), { query: "CPLR 3212", jurisdiction: "NY" });
  assert.deepEqual(await asked("R. 4:46-2"), { query: "R. 4:46-2", jurisdiction: "NJ" });
  assert.deepEqual(await asked("28 U.S.C. 1332"), { query: "28 U.S.C. 1332", jurisdiction: "federal" });
  assert.deepEqual(await asked("statute of frauds"), { query: "statute of frauds", jurisdiction: "FL" }, "plain words go to the favorites");
  assert.equal(t.of("search-statutes").length, 5);
  // the kind of law goes with it
  t.$('.ojv-type button[data-v="court_rule"]').click();
  assert.deepEqual(await asked("summary judgment"), { query: "summary judgment", jurisdiction: "FL", type: "court_rule" });
  // no favorite and nothing picked: the server decides
  const none = mount();
  none.w.OJViewers.showStatutes();
  await settle();
  await none.search("statute of frauds");
  assert.deepEqual(none.of("search-statutes")[0].body, { query: "statute of frauds" });
  assert.match(none.$(".ojv-where").textContent, /Searched Federal\./);
});

test("openSection opens the tree down to the section, with its breadcrumbs, notes and the sections beside it", async () => {
  const t = mount();
  t.pane.showScreen("validate");
  t.w.OJViewers.openSection({ key: "nj/2A:15-5.2" });
  await settle(); await settle();
  assert.equal(t.pane.cur, "statutes");
  assert.deepEqual(t.of("read-section")[0].body, { key: "nj/2A:15-5.2" });
  assert.deepEqual(t.of("tree").map((c) => c.body.parent_key || "").sort(), ["", "nj_statute", "nj_statute/2A", "nj_statute/2A/15"]);
  const on = t.$$(".ojv-trow.ojv-active");
  assert.equal(on.length, 1);
  assert.equal(on[0].getAttribute("data-node"), "nj_statute/2A/15/5.2");
  assert.equal(on[0].textContent, SEC + " 2A:15-5.2Heading of 5.2");
  for (const k of ["nj_statute", "nj_statute/2A", "nj_statute/2A/15"]) assert.equal(t.$('.ojv-trow[data-node="' + k + '"]').getAttribute("aria-expanded"), "true");
  assert.equal(t.$('.ojv-trow[data-node="usc"]').getAttribute("aria-expanded"), "false");
  assert.equal(t.$(".ojv-crumbs").textContent, "New Jersey Statutes \u203a Title 2A \u203a Chapter 15");
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.2");
  assert.equal(t.of("search-statutes").length, 0, "opening and the tree are not searches");

  // previous and next, from the section's siblings in the tree
  const prev = t.$(".ojv-prev"), next = t.$(".ojv-next");
  assert.equal(prev.disabled, false); assert.equal(next.disabled, false);
  assert.match(next.title, /Next section: . 2A:15-5\.3 Heading of 5\.3/);
  next.click();
  await settle();
  assert.deepEqual(t.of("read-section")[1].body, { key: "nj/2A:15-5.3" });
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.3");
  assert.equal(t.$(".ojv-next").disabled, true, "the last of its chapter");
  assert.equal(t.$(".ojv-trow.ojv-active").getAttribute("data-node"), "nj_statute/2A/15/5.3");
  t.$(".ojv-prev").click();
  await settle();
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.2");
  t.$(".ojv-prev").click();
  await settle();
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.1");
  assert.equal(t.$(".ojv-prev").disabled, true);
  assert.equal(t.of("tree").length, 4, "a level of the tree is read once");
  // a row of the tree opens its section
  t.$('.ojv-trow[data-node="nj_statute/2A/15/5.3"]').click();
  await settle();
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.3");
  // Back: the sections before, then the screen the person came from
  const back = () => t.pane.screens.statutes.back();
  back(); assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.1");
  back(); back(); back();
  assert.equal(t.$(".ojv-lawttl .ojv-tn").textContent, "N.J.S.A. 2A:15-5.2");
  back();
  assert.equal(t.pane.cur, "validate");
  assert.equal(t.pane.screens.statutes.back, undefined);

  // a section with notes and a cited subsection; the tree can be put away and is remembered so
  t.w.OJViewers.openSection({ key: "us/28/1332" });
  await settle();
  assert.match(t.$(".ojv-notes").textContent, /See also Bell Atlantic/);
  assert.equal(t.$(".ojv-lawgrid").classList.contains("ojv-libopen"), true);
  t.$(".ojv-libtog").click();
  assert.equal(t.$(".ojv-lawgrid").classList.contains("ojv-libopen"), false);
  assert.equal(t.w.localStorage.getItem("ojv.lib"), "0");
});

test("the citing list's failure does not break the reader; when the route answers, the list opens", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  assert.equal(t.$(".ojv-cited").textContent, "Cited by 1,234");
  t.$(".ojv-cited").click();
  await settle();
  assert.deepEqual(t.of("citing")[0].body, { id: "op1" });
  assert.equal(t.$(".ojv-citingmsg").textContent, "The citing decisions list is not available yet.");
  assert.match(t.$(".ojv-optext").textContent, /plausible grounds/);
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Bell Atlantic Corp. v. Twombly");
  assert.equal(t.menu().root, t.$(".ojv-optext"), "the selection menu is still on the text");
  // a link in the text still opens
  t.$$(".ojv-optext a.ojv-cite")[0].click();
  await settle();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Conley v. Gibson");

  // the route once it exists, in tool_citing_opinions' shape
  t.routes.citing = () => ({ ok: true, result: { found: true, id: "op2", case_name: "Conley v. Gibson", citation: "355 U.S. 41", count: 1, capped: false,
    results: [{ id: "op1", case_name: "Bell Atlantic Corp. v. Twombly", citation: "550 U.S. 544", court: "Supreme Court of the United States", year: "2007", precedential_status: "Published", times_cited: 1234 }] } });
  t.$(".ojv-cited").click();
  await settle();
  assert.match(t.$(".ojv-citing .cgs").textContent, /1 decision cites this case\./);
  assert.equal(t.$(".ojv-citing .cgrow a.cgname").textContent, "Bell Atlantic Corp. v. Twombly");
  t.$(".ojv-citing .cgrow a.cgname").click();
  await settle();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Bell Atlantic Corp. v. Twombly");
  t.pane.screens.opinions.back();
  assert.ok(t.$(".ojv-citing .cgrow"), "Back returns to the citing list");
  t.pane.screens.opinions.back();
  assert.equal(t.$(".ojv-ttl .ojv-tn").textContent, "Conley v. Gibson");
});

test("find in text and the text size, which is remembered", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  const before = t.calls.length;
  t.type(".ojv-findin", "complaint");
  assert.equal(t.$$(".ojv-optext mark.ojv-hit").length, 1);
  assert.equal(t.$(".ojv-findn").textContent, "1 of 1");
  t.type(".ojv-findin", "a");
  assert.equal(t.$$(".ojv-optext mark.ojv-hit").length, 0, "one letter finds nothing");
  t.type(".ojv-findin", "ON");
  const n = t.$$(".ojv-optext mark.ojv-hit").length;
  assert.ok(n > 1);
  assert.ok(t.$(".ojv-optext mark.ojv-cur"));
  t.key(t.$(".ojv-findin"), "Enter");
  assert.equal(t.$(".ojv-findn").textContent, "2 of " + n);
  t.type(".ojv-findin", "");
  assert.equal(t.$$(".ojv-optext mark").length, 0);
  assert.match(t.$(".ojv-optext").textContent, /does not need detailed factual allegations/);
  assert.equal(t.calls.length, before, "finding in the text asks nothing of the server");

  t.$('.ojv-size button[data-v="l"]').click();
  assert.equal(t.w.localStorage.getItem("ojv.size"), "l");
  assert.equal(t.$("#ojv-opinions").style.getPropertyValue("--ojv-z"), "1.18");
  assert.equal(t.$('.ojv-size button[data-v="l"]').getAttribute("aria-pressed"), "true");
});

test("a decision the library does not have, and one that cannot be read", async () => {
  const t = mount();
  t.w.OJViewers.openOpinion({ citation: "1 Nowhere 2" });
  await settle();
  assert.match(t.$(".ojv-nheld").textContent, /This case is not in the library\./);
  assert.equal(t.$(".ojv-view a.ojv-lk").getAttribute("href"), "https://law.justia.com/lawsearch?query=x");
  assert.equal(t.$(".ojv-list .ojv-row .ojv-row-name").textContent, "Conley v. Gibson");
  t.routes["read-opinion"] = () => { throw refused("cap", "You have opened many decisions in a short time. Try again later."); };
  t.w.OJViewers.openOpinion({ citation: "2 Nowhere 3" });
  await settle();
  assert.equal(t.$(".ojv-refused .refused").getAttribute("data-code"), "cap");
  t.w.OJViewers.openOpinion({});
  assert.deepEqual(t.toasts, [["There is no citation to open.", true]]);
});

test("the links in a text are the app's own: the same with lib/authority-spans.js on the page as without", async () => {
  const links = async (libs) => {
    const t = mount({ libs });
    t.w.OJViewers.openOpinion({ id: "op1" });
    await settle();
    return t.$$(".ojv-optext a.ojv-cite").map((a) => [a.getAttribute("data-kind"), a.getAttribute("data-cite"), a.getAttribute("data-name") || "", a.textContent]);
  };
  const own = await links([]), theirs = await links(["lib/authority-spans.js"]);
  assert.deepEqual(own, theirs);
  assert.deepEqual(own, [
    ["case", "355 U.S. 41", "Conley v. Gibson", "Conley v. Gibson, 355 U.S. 41, 47 (1957)"],
    ["statute", "42 U.S.C. " + SEC + " 1983", "", "42 U.S.C. " + SEC + " 1983"],
  ]);
});

test("with the app's own selection menu: selecting opens it, and its buttons copy, cite and ask", async () => {
  const t = mount({ realMenu: true, libs: ["lib/analysis-ask-ai.js"] });
  const clips = [];
  Object.defineProperty(t.w.navigator, "clipboard", { configurable: true, value: { writeText: (x) => { clips.push(x); return Promise.resolve(); } } });
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  const body = t.$(".ojv-optext"), para = body.querySelectorAll("p")[2];
  const sel = t.w.getSelection();
  const select = (range) => { sel.empty(); sel.addRange(range); };
  select(t.range(para, "plausible grounds"));
  para.dispatchEvent(new t.w.MouseEvent("mouseup", { bubbles: true }));
  await settle();
  const pop = t.$(".an-ai-pop");
  assert.ok(pop && pop.classList.contains("open"), "the menu did not open on the selection");
  assert.ok(!body.contains(pop), "the menu is not put inside the text");
  assert.equal(pop.querySelector(".an-ai-pop-ready").textContent.trim(), "Brief ready");
  pop.querySelector(".an-ai-pop-copy").click();
  pop.querySelector(".an-ai-pop-copycite").click();
  await settle();
  assert.deepEqual(clips, ["plausible grounds", '"plausible grounds" Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007).']);
  pop.querySelector(".an-ai-pop-ready").click();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.ais[0])), { kind: "brief-ready", body: { selection: "plausible grounds", citation: "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007)" } });
  assert.equal(pop.querySelector(".an-ai-pop-result").textContent, "The answer.");
  const inp = pop.querySelector(".an-ai-pop-input");
  inp.value = "What does this require?";
  pop.querySelector(".an-ai-pop-send").click();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.ais[1])), { kind: "ask", body: { selection: "plausible grounds", citation: "Bell Atl. Corp. v. Twombly, 550 U.S. 544, 556 (2007)", instruction: "What does this require?" } });
  // a right click on the selected words leaves them selected and the menu up, with no browser menu over it
  select(t.range(para, "plausible grounds"));
  para.dispatchEvent(new t.w.MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 2 }));
  assert.ok(pop.classList.contains("open"), "a right click on the selection closed the menu");
  const ctx = new t.w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  para.dispatchEvent(ctx);
  assert.equal(ctx.defaultPrevented, true);
  // a section's menu the same: the subsection in what is copied
  t.w.OJViewers.openSection({ key: "us/28/1332" });
  await settle();
  const lv = t.$(".ojv-lawtext").querySelectorAll(".lv")[3];
  select(t.range(lv, "citizens of a State"));
  lv.dispatchEvent(new t.w.MouseEvent("mouseup", { bubbles: true }));
  await settle();
  const pops = t.$$(".an-ai-pop.open");
  assert.equal(pops.length, 1);
  pops[0].querySelector(".an-ai-pop-copycite").click();
  await settle();
  assert.equal(clips[clips.length - 1], '"citizens of a State" 28 U.S.C. ' + SEC + " 1332(a)(2).");
});
