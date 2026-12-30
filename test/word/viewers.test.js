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
  assert.equal(t.pane.screens.statutes.title, "Statutes & Rules");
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
  // an open opinion has the room: the search box and its filters fold away, and the Search switch in its bar
  // brings them back and puts them away again (the owner, 2026-12-30); nothing is asked of the server for it
  const panel = t.$("#ojv-opinions"), sw = t.$(".ojv-bar .ojv-fold");
  assert.ok(panel.classList.contains("ojv-folded") && sw && sw.getAttribute("aria-pressed") === "false" && sw.title === "Show the search box");
  sw.click();
  assert.ok(!panel.classList.contains("ojv-folded") && sw.getAttribute("aria-pressed") === "true" && sw.title === "Hide the search box");
  sw.click();
  assert.ok(panel.classList.contains("ojv-folded") && t.of("search-opinions").length === 0);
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

// One search over several jurisdictions, as the server answers it (word_addin.merge_search): the rows dealt out in
// turn, each naming its jurisdiction, with how many each has; charged once.
function several(b, rowsOf) {
  const per = b.jurisdictions.map((j) => ({ jurisdiction: j, count: rowsOf(j).length, shown: rowsOf(j).length }));
  const results = b.jurisdictions.flatMap((j) => rowsOf(j).map((r) => Object.assign({}, r, { jurisdiction: j })));
  return { ok: true, result: { count: results.length, results, shown: results.length, capped: false, jurisdictions: per }, charged_usd: 0.125, charged_tokens: 0.0025, balance_tokens: 9 };
}

test("favorites are saved through OJ.prefs.put and searches default to them", async () => {
  const t = mount({ prefs: { opinion_jurisdictions: ["NJ"], statute_jurisdictions: ["nj"] }, routes: {
    "search-opinions": (b) => (b.jurisdictions ? several(b, (j) => (j === "NJ" ? [ROWS[0]] : [ROWS[1]]))
      : { ok: true, result: { count: ROWS.length, results: ROWS }, charged_usd: 0.125, charged_tokens: 0.0025, balance_tokens: 9 }) } });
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
  assert.equal(t.$(".ojv-jnote"), null, "nothing says several searches are charged: one search is one charge");
  assert.ok(!/searches are charged|search for each/i.test(t.$("#ojv-opinions").textContent));
  await t.search("summary judgment");
  assert.deepEqual(t.of("search-opinions").map((c) => c.body), [{ query: "summary judgment", jurisdictions: ["NJ", "NY"] }], "one call for both favorites");
  assert.equal(t.$$(".ojv-list .ojv-row").length, 2);
  assert.equal(t.$(".ojv-where").textContent, "Searched New Jersey (1) and New York (1). Charged 0.0025 token.");
  // one jurisdiction picked for this search (the list stays open after a star, and shuts on a pick)
  t.$('.ojv-jname[data-j="federal"]').click();
  assert.equal(t.$(".ojv-jlist"), null);
  assert.equal(t.$(".ojv-jval").textContent, "Federal");
  await t.search("summary judgment");
  assert.deepEqual(t.of("search-opinions")[1].body, { query: "summary judgment", jurisdiction: "federal" });
  assert.equal(t.of("search-opinions").length, 2, "two searches so far, two calls");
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
  // an open section has the room, as an open opinion does: the search box, its controls and the results fold away
  // behind the Search switch in the section's bar (the owner, 2026-12-30)
  const law = t.$("#ojv-statutes"), lawSw = t.$(".ojv-sec .ojv-bar .ojv-fold");
  assert.ok(law.classList.contains("ojv-folded") && law.classList.contains("ojv-reading") && lawSw && lawSw.title === "Show the search box");
  lawSw.click();
  assert.ok(!law.classList.contains("ojv-folded") && lawSw.getAttribute("aria-pressed") === "true");
  lawSw.click();
  assert.ok(law.classList.contains("ojv-folded"));
  // the library switch is an icon with its words in the hover text, and stands in the section's bar too
  const libs = t.$$(".ojv-libtog");
  assert.ok(libs.length === 2 && t.$(".ojv-sec .ojv-bar .ojv-libtog") && libs.every((b) => b.textContent === "" && b.querySelector("svg") && b.title === "Hide the library tree"));
  assert.equal(t.$(".ojv-lawgrid").classList.contains("ojv-libopen"), true);
  t.$(".ojv-libtog").click();
  assert.ok(t.$$(".ojv-libtog").every((b) => b.title === "Show the library tree" && b.getAttribute("aria-pressed") === "false"));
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
  assert.equal(t.$(".ojv-citingmsg").textContent, "Not found.", "a refusal is said in the server's own words, under the links");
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

test("the citing list is the server's own (free): asked for by the decision's id, drawn, and each of its ways of having none", async () => {
  const LIST = { found: true, id: "op1", case_name: "Bell Atlantic Corp. v. Twombly", citation: "550 U.S. 544", count: 2, capped: false, total: 2, results: [
    { id: "op9", case_name: "Ashcroft v. Iqbal", citation: "556 U.S. 662", court: "Supreme Court of the United States", year: "2009", precedential_status: "Published", times_cited: 900 },
    { id: "op2", case_name: "Conley v. Gibson", citation: "355 U.S. 41", court: "Supreme Court of the United States", year: "1957", precedential_status: "Published" }] };
  const t = mount({ routes: { citing: () => ({ ok: true, result: LIST, charged_usd: 0, charged_tokens: 0, balance_tokens: 9 }) } });
  t.w.OJViewers.openOpinion({ id: "op1" });
  await settle();
  assert.equal(t.of("citing").length, 0, "nothing is asked until the person asks");
  t.$(".ojv-cited").click();
  await settle();
  assert.deepEqual(t.of("citing").map((c) => c.body), [{ id: "op1" }], "one call, by the decision's id");
  assert.match(t.$(".ojv-citing .cgs").textContent, /2 decisions cite this case\./);
  assert.deepEqual(t.$$(".ojv-citing .cgrow a.cgname").map((a) => a.textContent), ["Ashcroft v. Iqbal", "Conley v. Gibson"]);
  assert.ok(!/not available|Charged/.test(t.$("#ojv-opinions").textContent), "it is there, and it is free");
  // back to the decision and again: the list is kept, not asked for twice
  t.pane.screens.opinions.back();
  assert.match(t.$(".ojv-optext").textContent, /plausible grounds/);
  t.$(".ojv-cited").click();
  await settle();
  assert.equal(t.of("citing").length, 1);
  assert.ok(t.$(".ojv-citing .cgrow"));

  // a decision opened by its citation alone is asked for by its id once the server has said it
  const c = mount({ routes: { citing: () => ({ ok: true, result: { found: true, id: "op2", count: 0, capped: false, results: [] } }) } });
  c.w.OJViewers.openOpinion({ citation: "355 U.S. 41" });
  await settle();
  c.$(".ojv-cited").click();
  await settle();
  assert.deepEqual(c.of("citing")[0].body, { id: "op2" });
  assert.match(c.$(".ojv-citing").textContent, /No decision in the library cites this case/i);

  // the case is not in the library's citation graph; the calls-a-minute limit; the connection
  for (const [route, words] of [
    [() => ({ ok: true, result: { found: false, count: 0, results: [] } }), "This case is not in the library."],
    [() => { throw refused("busy", "Too many requests. Wait a minute and try again."); }, "Too many requests. Wait a minute and try again."],
    [() => { throw refused("offline", "Could not reach Opus Juris. Check your connection and try again."); }, "Could not reach Opus Juris. Check your connection and try again."],
    [() => ({ ok: true, result: {} }), "The citing decisions could not be listed. Try again."]]) {
    const n = mount({ routes: { citing: route } });
    n.w.OJViewers.openOpinion({ id: "op1" });
    await settle();
    n.$(".ojv-cited").click();
    await settle();
    assert.equal(n.$(".ojv-citingmsg").textContent, words);
    assert.match(n.$(".ojv-optext").textContent, /plausible grounds/, "the decision stays as it is");
    assert.equal(n.$(".ojv-citing"), null);
    // and it can be asked for again
    n.$(".ojv-cited").click();
    await settle();
    assert.equal(n.of("citing").length, 2);
  }
});

test("several favorites are ONE charged search: one call with the list, the rows from the server's one answer, each jurisdiction's count or error said quietly", async () => {
  const NJ_ROWS = [{ id: "j1", case_name: "Brill v. Guardian Life", citation: "142 N.J. 520", court: "Supreme Court of New Jersey", year: "1995" },
    { id: "both", case_name: "Shared v. Decision", citation: "1 A.3d 1", court: "Supreme Court of New Jersey", year: "2010" }];
  const NY_ROWS = [{ id: "n1", case_name: "Alvarez v. Prospect Hosp.", citation: "68 N.Y.2d 320", court: "Court of Appeals of New York", year: "1986" }];
  const answers = [];
  const t = mount({ prefs: { opinion_jurisdictions: ["NJ", "NY", "federal", "FL"], statute_jurisdictions: ["NJ", "NY"] }, routes: {
    "search-opinions": (b) => {
      const a = { ok: true, result: { count: 36, shown: 3, capped: false,
        results: [Object.assign({ jurisdiction: "NJ" }, NJ_ROWS[0]), Object.assign({ jurisdiction: "NY" }, NY_ROWS[0]), Object.assign({ jurisdiction: "NJ" }, NJ_ROWS[1])],
        jurisdictions: [{ jurisdiction: "NJ", count: 2, shown: 2 }, { jurisdiction: "NY", count: 34, shown: 1 }, { jurisdiction: "federal", count: 0, shown: 0 },
          { jurisdiction: "FL", error: "That jurisdiction is not in the library." }] }, charged_usd: 0.125, charged_tokens: 0.0025, balance_tokens: 9 };
      answers.push(a);
      return a;
    },
    "search-statutes": (b) => ({ ok: true, result: { count: 2, shown: 2, capped: false,
      results: [{ jurisdiction: "NJ", citation: "N.J.S.A. 2A:15-5.1", heading: "Comparative negligence", key: "nj/2A:15-5.1", type: "statute" },
        { jurisdiction: "NY", citation: "CPLR 1411", heading: "Damages recoverable when contributory negligence", key: "ny/cplr/1411", type: "statute" }],
      jurisdictions: [{ jurisdiction: "NJ", count: 1, shown: 1, searched: "New Jersey" }, { jurisdiction: "NY", count: 1, shown: 1, searched: "New York" }],
      not_searched: ["TX"] }, charged_usd: 0.125, charged_tokens: 0.0025 }) } });
  t.w.OJViewers.showOpinions();
  await settle();
  assert.match(t.$(".ojv-jval").textContent, /Favorites \(NJ, NY, federal, FL\)/);
  assert.ok(!/charged/i.test(t.$(".ojv-fbox").textContent), "no note about several charges");
  // the filters go with the one call; the server keeps a circuit to the federal courts
  t.$(".ojv-ftog").click();
  t.$('.ojv-checks input[data-v="appellate"]').click();
  t.$('.ojv-checks input[data-v="2"]').click();
  await t.search("summary judgment");
  assert.equal(t.of("search-opinions").length, 1, "four favorites, one call");
  assert.deepEqual(t.of("search-opinions")[0].body, { query: "summary judgment", level: "appellate", circuit: "2", jurisdictions: ["NJ", "NY", "federal", "FL"] });
  assert.ok(!("jurisdiction" in t.of("search-opinions")[0].body));
  // the rows are the server's one list, in its order
  assert.deepEqual(t.$$(".ojv-list .ojv-row .ojv-row-name").map((r) => r.textContent), ["Brill v. Guardian Life", "Alvarez v. Prospect Hosp.", "Shared v. Decision"]);
  assert.equal(t.$(".ojv-count").textContent, "36 decisions, first 3 shown.");
  // each jurisdiction's count, and the charge, once; the one that gave no answer in a quiet line of its own
  assert.equal(t.$(".ojv-where").textContent, "Searched New Jersey (2), New York (34) and Federal (0). Charged 0.0025 token.");
  assert.deepEqual(t.$$(".ojv-jsaid").map((n) => [n.textContent, n.classList.contains("muted")]), [["Florida: That jurisdiction is not in the library.", true]]);
  assert.equal(t.$(".ojv-msg").textContent, "", "an error for one jurisdiction is not a refusal of the search");
  assert.equal((t.$("#ojv-opinions").textContent.match(/Charged/g) || []).length, 1, "one charge is said");
  // a row opens as any other
  t.$$(".ojv-list .ojv-row")[1].click();
  await settle();
  assert.deepEqual(t.of("read-opinion")[0].body, { id: "n1" });

  // statutes and rules the same way, with the kind of law; each row says which jurisdiction it is of
  t.w.OJViewers.showStatutes();
  await settle();
  t.$('.ojv-type button[data-v="statute"]').click();
  await t.search("comparative negligence");
  assert.deepEqual(t.of("search-statutes").map((c) => c.body), [{ query: "comparative negligence", type: "statute", jurisdictions: ["NJ", "NY"] }]);
  assert.deepEqual(t.$$(".ojv-results .ojv-row .ojv-row-meta").map((r) => r.textContent), ["Statute \u00b7 New Jersey", "Statute \u00b7 New York"]);
  assert.equal(t.$("#ojv-statutes .ojv-where").textContent, "Searched New Jersey (1) and New York (1). Charged 0.0025 token.");
  assert.deepEqual(t.$$("#ojv-statutes .ojv-jsaid").map((n) => n.textContent), ["Not searched this time: Texas."]);
  // a citation typed still goes to its own jurisdiction alone, as one search
  await t.search("CPLR 3212");
  assert.deepEqual(t.of("search-statutes")[1].body, { query: "CPLR 3212", type: "statute", jurisdiction: "NY" });
});

test("at most twelve favorites go in one search, and a refused search is one call with nothing listed", async () => {
  const many = ["NJ", "NY", "federal", "FL", "TX", "CA", "PA", "OH", "IL", "MA", "CT", "DE", "MD", "VA"];
  const t = mount({ prefs: { opinion_jurisdictions: many }, routes: { "search-opinions": (b) => several(b, (j) => (j === "NJ" ? [ROWS[0]] : [])) } });
  t.w.OJViewers.showOpinions();
  await settle();
  await t.search("twombly");
  assert.equal(t.of("search-opinions").length, 1);
  assert.deepEqual(t.of("search-opinions")[0].body.jurisdictions, many.slice(0, 12));
  assert.match(t.$(".ojv-where").textContent, /^Searched New Jersey \(1\), New York \(0\), .* and Delaware \(0\)\. Only the first 12 favorites are searched at once\. Charged 0\.0025 token\.$/);
  assert.equal(t.$$(".ojv-list .ojv-row").length, 1);

  // refused for the balance: one call, the refusal with its Buy tokens where the results would be
  const r = mount({ prefs: { opinion_jurisdictions: ["NJ", "NY", "FL"] }, routes: { "search-opinions": () => { throw refused("balance", "Your balance is used up. Buy tokens to go on."); } } });
  r.w.OJViewers.showOpinions();
  await settle();
  await r.search("twombly");
  assert.equal(r.of("search-opinions").length, 1, "not one call for each favorite");
  assert.equal(r.$(".ojv-msg .refused").getAttribute("data-code"), "balance");
  assert.equal(r.$$(".ojv-list .ojv-row").length, 0);
  assert.equal(r.$(".ojv-go").disabled, false, "the person can search again");
  // the library answered for none of them (the server charges nothing and says why)
  r.routes["search-opinions"] = () => { throw refused("input", "The library did not answer. Try again in a minute."); };
  await r.search("twombly");
  assert.match(r.$(".ojv-msg").textContent, /The library did not answer/);
  // an answer in the old shape (no list of jurisdictions) still reads
  const o = mount({ prefs: { opinion_jurisdictions: ["NJ", "NY"] } });
  o.w.OJViewers.showOpinions();
  await settle();
  await o.search("twombly");
  assert.equal(o.$$(".ojv-list .ojv-row").length, 2);
  assert.equal(o.$(".ojv-where").textContent, "Searched New Jersey and New York. Charged 0.0025 token.");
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
