/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/assistant-link/ui/portal/authority-text.js. Do not edit. */
"use strict";

(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OJAuthorityText = api;
})(typeof self !== "undefined" ? self : this, function () {

  var PAGE_MARK = /\[\*\d+\]/g;

  function trim(s) { return String(s == null ? "" : s).trim(); }
  function sq(s) { return trim(s).replace(/\s+/g, " "); }

  function readCall(a, caseRef) {
    var x = a || {}, args = { citation: trim(x.citation) };
    if (caseRef) args.case_ref = String(caseRef);
    return { name: x.kind === "case" ? "show_opinion" : "show_authority", arguments: args };
  }
  function keyOf(a) { var x = a || {}; return (x.kind === "case" ? "case:" : "law:") + sq(x.citation).toLowerCase(); }

  function spansIn(text, spans) {
    var n = String(text || "").length, out = [], last = 0;
    (Array.isArray(spans) ? spans : []).slice().sort(function (a, b) { return (a && b) ? a.start - b.start : 0; }).forEach(function (s) {
      if (!s || typeof s !== "object") return;
      var a = Number(s.start), b = Number(s.end);
      if (!(a >= last) || !(b > a) || b > n || !trim(s.citation)) return;
      if (s.kind !== "case" && s.kind !== "statute" && s.kind !== "rule") return;
      out.push({ start: a, end: b, kind: s.kind, citation: trim(s.citation), case_name: trim(s.case_name) });
      last = b;
    });
    return out;
  }

  function paragraphsOf(text) {
    var t = String(text || ""), out = [], re = /\n[ \t]*\n+/g, at = 0, m;
    while ((m = re.exec(t)) !== null) { if (trim(t.slice(at, m.index))) out.push([at, m.index]); at = m.index + m[0].length; }
    if (trim(t.slice(at))) out.push([at, t.length]);
    return out;
  }

  var BULLET = /^(?:[\u2022\u00b7\u25e6\u25aa\u25cf\u2023\u2043*]|[-\u2013\u2014])\s+\S/;
  function markOf(line, letterDot) {
    var s = String(line || "");
    if (BULLET.test(s)) return "bullet";
    if (letterDot && /^[a-z]{1,2}\.\s/.test(s)) return "ldot";
    var m = s.match(/^(\d{1,3}(?:-[a-z]{1,2})?\.)\s|^\(([^)\s]{1,6})\)(?=\s|\(|$)/);
    if (!m) return null;
    if (m[1]) return "num";
    if (/^\d+$/.test(m[2])) return "pnum";
    if (/^[ivxlcdm]{2,}$/.test(m[2])) return "roman";
    if (/^[A-Z]+$/.test(m[2])) return "ualpha";
    return "alpha";
  }
  function lawBlocks(text, letterDot) {
    var t = String(text || ""), blocks = [], cur = null, at = 0;
    t.split("\n").forEach(function (line) {
      var a = at, b = at + line.length;
      at = b + 1;
      var lead = line.length - line.replace(/^\s+/, "").length, body = line.slice(lead);
      if (!trim(body)) { cur = null; return; }
      var mk = markOf(body, letterDot);
      if (!cur || mk) { cur = { ranges: [], mark: mk }; blocks.push(cur); }
      cur.ranges.push([a + lead, b - (line.length - line.replace(/\s+$/, "").length)]);
    });

    blocks.forEach(function (bk, i) {
      if (bk.mark !== "alpha" || !/^\(i\)/.test(t.slice(bk.ranges[0][0]))) return;
      for (var j = i + 1; j < blocks.length; j++) { if (blocks[j].mark) { if (/^\(ii\)/.test(t.slice(blocks[j].ranges[0][0]))) bk.mark = "roman"; break; } }
    });
    var levelOf = {}, next = 1;
    var above = 0;
    blocks.forEach(function (bk) {

      if (bk.mark === "bullet") { bk.level = Math.min(above + 1, 4); return; }
      if (!bk.mark) bk.level = 1;
      else {
        if (!levelOf[bk.mark]) { levelOf[bk.mark] = Math.min(next, 4); next++; }
        bk.level = levelOf[bk.mark];
      }
      above = bk.level;
    });
    return blocks;
  }

  var B = (typeof module !== "undefined" && module.exports && typeof require === "function") ? require("../../../bluebook")
    : (typeof self !== "undefined" ? self.OpusBluebook || null : null);

  var STATE_REPORTERS = [["N.Y.", /^(N\.Y\.|A\.D\.|Misc\.|N\.Y\.S\.)/], ["N.J.", /^N\.J\./], ["Cal.", /^Cal\./], ["Fla.", /^Fla\./]];
  var US_REPORTERS = /^(U\.S\.|S\.\s?Ct\.|L\.\s?Ed\.)/;

  function pinRange(a, b) {
    a = trim(a); b = trim(b);
    if (!a) return "";
    if (!b || b === a || Number(b) < Number(a)) return a;
    var keep = b.length;
    if (b.length === a.length) { var i = 0; while (i < a.length - 2 && a[i] === b[i]) i++; keep = b.length - i; }
    return a + "-" + b.slice(b.length - keep);
  }

  function courtPart(courtCite, reporter) {
    var c = sq(courtCite);
    if (!c || /^scotus$/i.test(c) || US_REPORTERS.test(reporter)) return "";
    if (B) c = B.toBluebookCitation("(" + c + " 1999)").slice(1, -6).trim();
    STATE_REPORTERS.forEach(function (st) {
      if (st[1].test(reporter) && (c === st[0] || c.indexOf(st[0] + " ") === 0)) c = c.slice(st[0].length).trim();
    });
    return c === "Super. Ct. App. Div." ? "App. Div." : c;
  }

  function caseCite(sc, from, to) {
    var x = sc || {}, cites = [trim(x.citation)].concat(Array.isArray(x.citations) ? x.citations : []).map(sq).filter(Boolean);
    var cite = cites[0] || "", pin = "", of = sq(x.pages_of);
    if (x.paged && of) {
      var hit = cites.filter(function (c) { return c.indexOf(of + " ") === 0; })[0];
      if (hit) cite = hit;
    }
    var m = /^(\d+)\s+(.+?)\s+(\d+)$/.exec(cite), reporter = m ? m[2] : "";
    if (x.paged && of && m && cite.indexOf(of + " ") === 0) pin = pinRange(from || m[3], to || from || m[3]);
    var year = trim(x.year) || trim(x.date_filed).slice(0, 4), court = courtPart(x.court_cite, reporter);
    var paren = (court ? court + " " : "") + year;
    var rest = cite + (pin ? ", " + pin : "") + (paren ? " (" + paren + ")" : "");
    var name = sq(x.case_name);
    if (B) { rest = B.toBluebookCitation(rest); name = name ? B.toBluebookCitation(B.t6CaseName(name)) : ""; }
    return { name: name, rest: rest };
  }
  function lawCite(sc) { var c = sq((sc || {}).citation); return { name: "", rest: B ? B.toBluebookSection(c) : c }; }
  function citeText(c) { return (c.name ? c.name + ", " : "") + c.rest; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function citeHtml(c) { return (c.name ? "<i>" + esc(c.name) + "</i>, " : "") + esc(c.rest); }

  function singleQuotes(t) { return String(t).replace(/\u201c|\u201d/g, "\"").replace(/"/g, "'"); }
  function quoteWith(passage, c) {
    var p = typeof passage === "string" ? { text: passage } : (passage || {});
    var paras = trim(p.text).split(/\n{2,}/).map(function (x) { return singleQuotes(sq(x)); }).filter(Boolean);
    if (!paras.length) return { text: citeText(c) + ".", html: citeHtml(c) + "." };
    var t = paras.join("\n\n"), end = /[.?!]['\u2019]?$/.test(t) ? "" : ".";
    var html = p.html ? p.html : paras.map(esc).join("<br><br>");
    return { text: "\u201c" + t + end + "\u201d " + citeText(c) + ".",
             html: "\u201c" + html + end + "\u201d " + citeHtml(c) + "." };
  }

  function passage(range, law) {
    var frag = range.cloneContents();
    Array.prototype.forEach.call(frag.querySelectorAll(".pg"), function (n) { n.parentNode.removeChild(n); });
    var found = frag.querySelectorAll(law ? ".lv" : "p"), blocks = found.length ? Array.prototype.slice.call(found) : [frag];
    var parts = blocks.map(function (b) { return sq(b.textContent); }).filter(Boolean);
    return { text: parts.join(law ? "\n" : "\n\n"), html: parts.map(function (x) { return esc(singleQuotes(x)); }).join(law ? "<br>" : "<br><br>") };
  }
  function pagesOf(body, range) {
    var from = "", to = "", page = function (pg) { return trim(pg.textContent).replace(/^\*/, ""); };
    Array.prototype.forEach.call(body.querySelectorAll(".pg"), function (pg) {
      var at = range.comparePoint(pg, 0);
      if (at < 0) from = to = page(pg); else if (at === 0) to = page(pg);
    });
    return [from, to || from];
  }

  function copies(body, range, sc, law) {
    var p = passage(range, law), pg = law ? [] : pagesOf(body, range);
    if (!p.text) return null;
    return { quoted: quoteWith(p, law ? lawCite(sc) : caseCite(sc, pg[0], pg[1])), plain: { text: p.text, html: p.html } };
  }

  return { pinRange: pinRange, courtPart: courtPart, caseCite: caseCite, lawCite: lawCite, citeText: citeText, citeHtml: citeHtml, singleQuotes: singleQuotes, quoteWith: quoteWith, passage: passage, pagesOf: pagesOf, copies: copies, PAGE_MARK: PAGE_MARK, readCall: readCall, keyOf: keyOf, spansIn: spansIn, paragraphsOf: paragraphsOf, lawBlocks: lawBlocks };
});
