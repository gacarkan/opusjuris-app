/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/assistant-link/ui/portal/citing.js. Do not edit. */
"use strict";

(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OJCiting = api;
})(typeof self !== "undefined" ? self : this, function () {
  var PAGE = 50;
  var SORTS = [["date-desc", "Newest"], ["date-asc", "Oldest"], ["cited", "Most cited"], ["court", "Court"], ["name", "Name"]];
  var STATUS = [["", "All"], ["pub", "Published"], ["unp", "Unpublished"]];

  function trim(s) { return String(s == null ? "" : s).trim(); }
  function low(s) { return trim(s).toLowerCase(); }
  function yearOf(r) { return Number(trim(r && r.year) || trim(r && r.date_filed).slice(0, 4)) || 0; }

  function pubClass(r) { var s = low(r && r.precedential_status); return s.indexOf("publ") === 0 ? "pub" : s.indexOf("unpub") === 0 ? "unp" : "oth"; }

  function dispClass(d) { var s = low(d); return /revers|vacat/.test(s) ? "bad" : /affirm/.test(s) ? "good" : ""; }
  function counts(rows) {
    var c = { pub: 0, unp: 0, oth: 0 };
    (rows || []).forEach(function (r) { c[pubClass(r)]++; });
    return c;
  }
  function courtsOf(rows) {
    var seen = {}, out = [];
    (rows || []).forEach(function (r) { var c = trim(r && r.court); if (c && !seen[c]) { seen[c] = 1; out.push(c); } });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }

  function filtered(rows, f) {
    var q = low(f && f.q), st = (f && f.status) || "", court = trim(f && f.court);
    return (rows || []).filter(function (r) {
      if (!r || typeof r !== "object") return false;
      if (q) {
        var hay = (trim(r.case_name) + " " + trim(r.citation) + " " + (Array.isArray(r.citations) ? r.citations.join(" ") : "")).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      if (st && pubClass(r) !== st) return false;
      if (court && trim(r.court) !== court) return false;
      return true;
    });
  }
  function sorted(rows, sort) {
    var arr = (rows || []).slice();
    var byName = function (a, b) { return trim(a.case_name).localeCompare(trim(b.case_name)); };
    var newest = function (a, b) { return (yearOf(b) - yearOf(a)) || trim(b.date_filed).localeCompare(trim(a.date_filed)) || byName(a, b); };
    if (sort === "date-asc") arr.sort(function (a, b) { return (yearOf(a) - yearOf(b)) || trim(a.date_filed).localeCompare(trim(b.date_filed)) || byName(a, b); });
    else if (sort === "name") arr.sort(byName);
    else if (sort === "cited") arr.sort(function (a, b) { return ((Number(b.times_cited) || 0) - (Number(a.times_cited) || 0)) || newest(a, b); });
    else if (sort === "court") arr.sort(function (a, b) { return trim(a.court).localeCompare(trim(b.court)) || newest(a, b); });
    else arr.sort(newest);
    return arr;
  }

  function call(x) {
    var id = trim(x && x.id), cite = trim(x && x.citation);
    return { name: "citing_opinions", arguments: id ? { id: id } : { citation: cite } };
  }

  function label(name) { return "Cited: " + (trim(name) || "decision"); }
  function tabKey(decisionKey) { return "citing:" + String(decisionKey || ""); }
  function plural(n, one, many) { return n.toLocaleString("en-US") + " " + (n === 1 ? one : (many || one + "s")); }

  function summary(sc) {
    var n = Array.isArray(sc && sc.results) ? sc.results.length : 0;
    if (!n) return "No decision in the library cites this case.";
    var total = Number(sc.total) || 0;
    if (sc.capped && total > n) return plural(n, "decision") + " listed, of the " + total.toLocaleString("en-US") + " citations of this case in the citation database.";
    return plural(n, "decision") + (n === 1 ? " cites" : " cite") + " this case.";
  }

  function draw(doc, K, pane, sc, on) {
    var rows = Array.isArray(sc && sc.results) ? sc.results.filter(function (r) { return r && typeof r === "object"; }) : [];
    var f = { q: "", status: "", court: "" }, sort = "date-desc", shown = PAGE;
    var el = function (tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var fit = function () { if (on && on.fit) on.fit(); };
    pane.textContent = "";
    pane.classList.add("citing");
    var name = trim(sc && sc.case_name), cite = trim(sc && sc.citation);
    var head = el("div", "cgh");
    head.appendChild(el("span", "cgl", "Decisions citing "));
    head.appendChild(el("span", "cgn", name || cite || "this case"));
    if (name && cite) head.appendChild(el("span", "cgc", ", " + cite));
    pane.appendChild(head);
    pane.appendChild(el("div", "cgs", summary(sc)));
    if (!rows.length) return { redraw: function () {} };

    var c = counts(rows), bar = el("div", "cgbar"), leg = el("div", "cgleg");
    [["pub", "Published"], ["unp", "Unpublished"], ["oth", "Other"]].forEach(function (k) {
      if (!c[k[0]]) return;
      var seg = el("span", "sg " + k[0]); seg.style.width = (c[k[0]] / rows.length * 100).toFixed(1) + "%"; bar.appendChild(seg);
      var lg = el("span", "lg"); lg.appendChild(el("span", "d " + k[0])); lg.appendChild(doc.createTextNode(k[1] + " ")); lg.appendChild(el("span", "n", String(c[k[0]]))); leg.appendChild(lg);
    });
    pane.appendChild(bar); pane.appendChild(leg);

    var ctl = el("div", "cgctl");
    var find = el("input", "cgfind"); find.type = "text"; find.maxLength = 120; find.placeholder = "Filter by case or citation"; find.setAttribute("aria-label", "Filter by case or citation");
    ctl.appendChild(find);
    var mkSeg = function (cls, labelText, items, cur, pick) {
      var g = el("span", "seg " + cls); g.setAttribute("role", "group"); g.setAttribute("aria-label", labelText);
      items.forEach(function (it) { var b = el("button", "", it[1]); b.type = "button"; b.setAttribute("data-v", it[0]); g.appendChild(b); });
      K.pressed(g, cur);
      K.seg(g, function (v) { K.pressed(g, v); pick(v); });
      return g;
    };
    ctl.appendChild(mkSeg("cgsort", "Sort", SORTS, sort, function (v) { sort = v; shown = PAGE; list(); }));
    if (c.pub && (c.unp || c.oth)) ctl.appendChild(mkSeg("cgstat", "Status", STATUS, "", function (v) { f.status = v; shown = PAGE; list(); }));
    pane.appendChild(ctl);

    var courts = courtsOf(rows), cbtn = null, cbox = null;
    if (courts.length > 1) {
      var cw = el("div", "cgcourt");
      cbtn = el("button", "btn cgcb", "All courts"); cbtn.type = "button"; cbtn.setAttribute("aria-expanded", "false");
      cbox = el("div", "cgcl hide"); cbox.setAttribute("role", "listbox"); cbox.setAttribute("aria-label", "Court");
      var pickCourt = function (v) {
        f.court = v; shown = PAGE;
        cbtn.textContent = v || "All courts";
        cbox.classList.add("hide"); cbtn.setAttribute("aria-expanded", "false");
        var os = cbox.querySelectorAll(".opt");
        for (var i = 0; i < os.length; i++) os[i].setAttribute("aria-selected", String(os[i].getAttribute("data-v") === v));
        list();
      };
      [""].concat(courts).forEach(function (v) {
        var o = el("div", "opt", v || "All courts"); o.setAttribute("role", "option"); o.setAttribute("tabindex", "0"); o.setAttribute("data-v", v); o.setAttribute("aria-selected", String(v === ""));
        o.addEventListener("click", function () { pickCourt(v); });
        o.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pickCourt(v); } });
        cbox.appendChild(o);
      });
      cbtn.addEventListener("click", function () {
        var open = cbox.classList.contains("hide");
        cbox.classList.toggle("hide", !open); cbtn.setAttribute("aria-expanded", String(open)); fit();
      });
      cw.appendChild(cbtn); cw.appendChild(cbox);
      pane.appendChild(cw);
    }

    var note = el("div", "cgnote"), box = el("div", "cglist"), more = el("button", "btn more hide", "More");
    more.type = "button";
    more.addEventListener("click", function () { shown += PAGE; list(); });
    pane.appendChild(note); pane.appendChild(box); pane.appendChild(more);

    function row(r) {
      var w = el("div", "cgrow");
      var nm = el("a", "cite cgname" + (on && on.isOpen && on.isOpen(r) ? " open" : ""), trim(r.case_name) || trim(r.citation) || "Decision");
      nm.setAttribute("role", "link"); nm.setAttribute("tabindex", "0");
      if (on && on.keyOf) nm.setAttribute("data-key", on.keyOf(r));
      var go = function (ev) { if (ev) ev.preventDefault(); if (on && on.open) on.open(r, nm); };
      nm.addEventListener("click", go);
      nm.addEventListener("auxclick", function (ev) { if (ev.button === 1) go(ev); });
      nm.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") go(ev); });
      w.appendChild(nm);
      var cites = (Array.isArray(r.citations) && r.citations.length ? r.citations : [r.citation]).filter(Boolean).slice(0, 4).join(", ");
      if (cites) w.appendChild(el("div", "cgcite", cites));
      var meta = el("div", "cgmeta"), y = yearOf(r);
      var bit = function (node) { if (meta.childNodes.length) meta.appendChild(el("span", "sep", "·")); meta.appendChild(node); };
      if (trim(r.court)) bit(el("span", "", trim(r.court)));
      if (y) bit(el("span", "", String(y)));
      if (trim(r.disposition)) { var d = el("span", "pill " + dispClass(r.disposition), trim(r.disposition)); d.title = "This decision's own disposition"; bit(d); }
      var pc = pubClass(r);
      if (pc !== "oth") bit(el("span", "pill " + (pc === "pub" ? "good" : "warn"), trim(r.precedential_status)));
      if (Number(r.times_cited) > 0) bit(el("span", "cgn", "Cited by " + Number(r.times_cited).toLocaleString("en-US")));
      if (meta.childNodes.length) w.appendChild(meta);
      return w;
    }
    function list() {
      var got = sorted(filtered(rows, f), sort);
      box.textContent = "";
      note.textContent = got.length === rows.length ? "" : (got.length ? plural(got.length, "decision") + " of " + rows.length + " shown by the filters." : "No citing decision matches the filters.");
      var last = null;
      got.slice(0, shown).forEach(function (r) {
        if (sort === "court") { var g = trim(r.court) || "Court not named"; if (g !== last) { last = g; box.appendChild(el("div", "cggrp", g)); } }
        box.appendChild(row(r));
      });
      more.classList.toggle("hide", got.length <= shown);
      if (got.length > shown) more.textContent = "More (" + (got.length - shown).toLocaleString("en-US") + ")";
      fit();
    }
    find.addEventListener("input", function () { f.q = find.value; shown = PAGE; list(); });
    list();
    return { redraw: list };
  }

  return { PAGE: PAGE, SORTS: SORTS, yearOf: yearOf, pubClass: pubClass, dispClass: dispClass, counts: counts, courtsOf: courtsOf,
           filtered: filtered, sorted: sorted, call: call, label: label, tabKey: tabKey, summary: summary, draw: draw };
});
