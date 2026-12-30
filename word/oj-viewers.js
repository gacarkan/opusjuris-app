/* Opus Juris Word: the pane's two viewers, the Opinions panel and the Statute viewer.
 *
 *   window.OJViewers = { openOpinion({ id?, citation?, page? }), openSection({ key?, citation? }), showOpinions(), showStatutes() }
 *   OJPane.screens.opinions and OJPane.screens.statutes (title, render, wire, and back while there is somewhere to go back to)
 *
 * Adapted from the desktop app and the portal pages (C:\dev\agnus-dei): the rows, filters and jurisdiction lists of
 * portal/opinion-search.js; the text with its links, the details, the library tree opened down to a section and the
 * breadcrumbs of portal/reader.js; the citing list of portal/citing.js (drawn by it); the citations of
 * portal/authority-text.js; the spans of lib/authority-spans.js; the subsection a selection lies in of
 * statute-viewer.js (outlinePaths, quoteCiteForRange); the selection menu of lib/analysis-ask-ai.js.
 *
 * A search is charged, so it runs only on Enter or the Search button: one search is one call and one charge, in one
 * jurisdiction or in several favorites at once. Opening a decision or a section, the tree and the citing list are
 * free and keep working when a search is refused.
 */
(function () {
  "use strict";
  var win = window, doc = document;
  if (win.OJViewers) return;

  var OP = "opinions", ST = "statutes";
  var HIST_MAX = 50, DOCS_MAX = 12, SEEK_PARTS = 60;
  var FAN = 12;   // the favorites one search looks in at most (the server's own limit for one search)
  // what Brief ready hands the selection menu as its request: tells the two actions apart in aiCall, never sent anywhere
  var READY = "[[oj:brief-ready]]";

  // ── small things ────────────────────────────────────────────────────────
  function trim(s) { return String(s == null ? "" : s).trim(); }
  function sq(s) { return trim(s).replace(/\s+/g, " "); }
  function low(s) { return sq(s).toLowerCase(); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, text, on) { var b = el("button", cls, text); b.type = "button"; if (on) b.addEventListener("click", on); return b; }
  function plural(n, one, many) { return Number(n).toLocaleString("en-US") + " " + (n === 1 ? one : (many || one + "s")); }
  function listWords(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function XT() { return win.OJAuthorityText; }
  function pane() { return win.OJPane || {}; }
  function current() { try { return pane().current ? String(pane().current() || "") : ""; } catch (_) { return ""; } }
  function toast(msg, bad) { try { if (pane().toast) pane().toast(msg, !!bad); } catch (_) {} }
  function citeMode() { try { return (pane().citeMode && pane().citeMode()) || "bluebook"; } catch (_) { return "bluebook"; } }
  function call(route, body) {
    return Promise.resolve().then(function () {
      if (!win.OJ || typeof win.OJ.call !== "function") throw new Error("The add-in is not connected.");
      return win.OJ.call(route, body || {});
    });
  }
  function resultOf(r) { return r && typeof r === "object" && r.result && typeof r.result === "object" ? r.result : {}; }
  // a refused call, as the pane words it (with its Buy tokens button when it is about the balance)
  function refusal(e) {
    try { if (pane().refusalHtml) return String(pane().refusalHtml(e) || ""); } catch (_) {}
    return '<div class="err-line">' + esc((e && e.message) || "That did not work. Try again.") + "</div>";
  }
  function lsGet(k) { try { return win.localStorage.getItem(k); } catch (_) { return null; } }
  function lsSet(k, v) { try { win.localStorage.setItem(k, v); } catch (_) {} }
  function alive(node) { return !!node && doc.documentElement.contains(node); }
  // what scrolls a node: the nearest box that does, else the page
  function scrollerOf(node) {
    for (var p = node; p && p.nodeType === 1 && p !== doc.body; p = p.parentElement) {
      var cs = null;
      try { cs = win.getComputedStyle(p); } catch (_) { cs = null; }
      if (cs && /(auto|scroll)/.test(cs.overflowY || "") && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return doc.scrollingElement || doc.documentElement;
  }
  function into(node, block) { try { if (node && node.scrollIntoView) node.scrollIntoView({ block: block || "start", inline: "nearest" }); } catch (_) {} }
  function tokens(n) { n = Math.round(Number(n) * 10000) / 10000; return n > 0 ? "Charged " + n + (n > 1 ? " tokens." : " token.") : ""; }

  var ICON = {
    back: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 6 9 12 15 18"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 15 12 9 18 15"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    caret: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><line x1="16" y1="16" x2="21" y2="21"/></svg>',
    mark: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>',
    markOn: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
    // the library tree at the left of the Statute viewer: a pane with its side column, and an arrow that folds it away or brings it out
    railIn: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="16 9 13 12 16 15"/></svg>',
    railOut: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="13 9 16 12 13 15"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 14.8 8.9 21 9.7 16.5 14.1 17.6 20.5 12 17.4 6.4 20.5 7.5 14.1 3 9.7 9.2 8.9"/></svg>',
  };

  // ── jurisdictions and the favorites among them (kept with the account: OJ.prefs) ──
  // The states and territories the library knows (opinion-search.js STATES).
  var STATES = [
    ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"],
    ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"],
    ["GU", "Guam"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
    ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"],
    ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
    ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"],
    ["ND", "North Dakota"], ["MP", "Northern Mariana Islands"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
    ["PA", "Pennsylvania"], ["PR", "Puerto Rico"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
    ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VI", "Virgin Islands"], ["VA", "Virginia"],
    ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
  ];
  var LEVELS = [["supreme", "Supreme"], ["appellate", "Appellate"], ["district", "District"], ["bankruptcy", "Bankruptcy"], ["trial", "Trial"], ["special", "Special"]];
  var CIRCUITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "DC", "Federal"];
  var TYPES = [["", "All"], ["statute", "Statutes"], ["court_rule", "Court rules"], ["regulation", "Regulations"]];
  var LAW_KIND = { statute: "Statute", court_rule: "Court rule", regulation: "Regulation", other: "Law" };

  // "NY", "N.Y.", "new york" -> "NY"; "fed" -> "federal"; anything else -> ""
  function jurOf(v) {
    var s = low(v);
    if (!s) return "";
    if (s === "federal" || s === "fed" || s === "us" || s === "u.s." || s === "united states") return "federal";
    var code = s.replace(/[.\s]/g, "").toUpperCase();
    for (var i = 0; i < STATES.length; i++) if (STATES[i][0] === code || low(STATES[i][1]) === s) return STATES[i][0];
    return "";
  }
  function jurName(code) {
    if (code === "federal") return "Federal";
    for (var i = 0; i < STATES.length; i++) if (STATES[i][0] === code) return STATES[i][1];
    return code || "";
  }
  // a library collection ("nj_statute", "ny_court_rule", "usc", "rule") -> its jurisdiction
  function jurOfKind(kind) {
    var m = /^([a-z]{2})_/.exec(String(kind || "").split("/")[0]);
    return (m && m[1] !== "us" && jurOf(m[1])) || "federal";
  }
  function codes(v) {
    var out = [];
    (Array.isArray(v) ? v : []).forEach(function (x) { var c = jurOf(x); if (c && out.indexOf(c) < 0) out.push(c); });
    return out;
  }
  var PREF = { opinion: "opinion_jurisdictions", statute: "statute_jurisdictions" };
  var favs = { opinion: [], statute: [] }, prefsP = null;
  function loadPrefs() {
    if (!prefsP) {
      prefsP = Promise.resolve().then(function () { return win.OJ.prefs.get(); }).then(function (p) {
        p = p || {};
        favs.opinion = codes(p[PREF.opinion]); favs.statute = codes(p[PREF.statute]);
      });
      prefsP.catch(function () { prefsP = null; });   // asked again the next time a viewer is shown
    }
    return prefsP.catch(function () {});
  }
  function toggleFav(kind, code, redraw) {
    var before = favs[kind], list = before.slice(), i = list.indexOf(code), body = {};
    if (i < 0) list.push(code); else list.splice(i, 1);
    favs[kind] = list; redraw();
    body[PREF[kind]] = list;
    return Promise.resolve().then(function () { return win.OJ.prefs.put(body); }).then(function (p) {
      if (p && Array.isArray(p[PREF[kind]])) favs[kind] = codes(p[PREF[kind]]);
    }, function (e) {
      favs[kind] = before;
      toast((e && e.message) || "The favorite could not be saved.", true);
    }).then(redraw);
  }
  var ALL_WORDS = { opinion: "All jurisdictions", statute: "Federal, or the state the search names" };
  // S.jsel: null for the favorites (none starred: everything), "" for everything, else one jurisdiction
  function pickLabel(kind, S) {
    if (S.jsel === null) return favs[kind].length ? "Favorites (" + favs[kind].join(", ") + ")" : ALL_WORDS[kind];
    return S.jsel ? jurName(S.jsel) : ALL_WORDS[kind];
  }
  // Where one search looks: the state a typed citation names (statutes), else what is picked, else the favorites
  // (all of them in the one search, at most FAN).
  function whereFor(kind, S, q) {
    if (kind === "statute") {
      var kinds = null;
      try { kinds = win.OJLocal && win.OJLocal.kindsForCitation ? win.OJLocal.kindsForCitation(q) : null; } catch (_) { kinds = null; }
      if (Array.isArray(kinds)) return { list: [kinds.length ? jurOfKind(kinds[0]) : "federal"], typed: true };
    }
    if (S.jsel === null) return favs[kind].length ? { list: favs[kind].slice(0, FAN), cut: favs[kind].length > FAN } : { list: [""] };
    return { list: [S.jsel] };
  }
  var CUT_WORDS = " Only the first " + FAN + " favorites are searched at once.";
  function whereWords(w) {
    var names = w.list.filter(Boolean).map(jurName);
    if (!names.length) return "";
    return "Searched " + listWords(names) + (w.typed ? ", the citation's jurisdiction" : "") + "." + (w.cut ? CUT_WORDS : "");
  }
  // a jurisdiction as the server names it, in the pane's words
  function placeName(v) { var c = jurOf(v); return c ? jurName(c) : trim(v); }
  // one of a search's jurisdictions: the pane's name for it, else the library's own name for where it looked
  function perName(x) { return jurOf(x.jurisdiction) ? placeName(x.jurisdiction) : trim(x.searched) || trim(x.jurisdiction); }
  // One search over several jurisdictions, as the server says it went (result.jurisdictions, result.not_searched):
  // the line under the count, with how many each jurisdiction has, and a quiet line for each that gave no answer.
  function severalWords(per, w) {
    var got = per.filter(function (x) { return !trim(x.error); }).map(function (x) {
      return perName(x) + " (" + (Number(x.count) || 0).toLocaleString("en-US") + ")";
    });
    return (got.length ? "Searched " + listWords(got) + "." : "") + (w.cut ? CUT_WORDS : "");
  }
  function severalNotes(per, late) {
    var out = per.filter(function (x) { return trim(x.error); }).map(function (x) { return perName(x) + ": " + trim(x.error); });
    var left = (Array.isArray(late) ? late : []).map(placeName).filter(Boolean);
    if (left.length) out.push("Not searched this time: " + listWords(left) + ".");
    return out;
  }
  function drawNotes(box, res) {
    (res.notes || []).forEach(function (n) { box.appendChild(el("div", "muted ojv-where ojv-jsaid", n)); });
  }
  // The jurisdiction's button and, opened, its list: each row a star (a favorite or not) and the name (search there).
  function drawPicker(host, kind, S, changed) {
    host.textContent = "";
    var redraw = function () { if (alive(host)) drawPicker(host, kind, S, changed); changed(true); };
    var b = button("btn sm ojv-jbtn", "", function () { S.jopen = !S.jopen; S.jfind = ""; drawPicker(host, kind, S, changed); var f = host.querySelector(".ojv-jfind"); if (f) { try { f.focus(); } catch (_) {} } });
    b.setAttribute("aria-expanded", String(!!S.jopen));
    b.appendChild(el("span", "ojv-jlab", "Jurisdiction: "));
    b.appendChild(el("span", "ojv-jval", pickLabel(kind, S)));
    host.appendChild(b);
    if (!S.jopen) return;
    var box = el("div", "ojv-jlist"), find = el("input", "input ojv-jfind"), opts = el("div", "ojv-jopts");
    find.type = "text"; find.placeholder = "Find a state"; find.setAttribute("aria-label", "Find a state"); find.value = S.jfind || "";
    opts.setAttribute("role", "listbox");
    var pick = function (v) { S.jsel = v; S.jopen = false; drawPicker(host, kind, S, changed); changed(false); };
    var wide = function (label, v) {
      var o = button("ojv-jname ojv-jwide" + (S.jsel === v ? " ojv-on" : ""), label, function () { pick(v); });
      o.setAttribute("role", "option"); o.setAttribute("aria-selected", String(S.jsel === v));
      opts.appendChild(o);
    };
    var list = function () {
      opts.textContent = "";
      var q = low(S.jfind), f = favs[kind];
      if (!q) {
        if (f.length) wide("Favorites (" + f.join(", ") + ")", null);
        wide(ALL_WORDS[kind], f.length ? "" : (S.jsel === null ? null : ""));
      }
      var all = [["federal", "Federal"]].concat(STATES);
      var rows = f.map(function (c) { return [c, jurName(c)]; }).concat(all.filter(function (c) { return f.indexOf(c[0]) < 0; }));
      rows.filter(function (c) { return !q || low(c[1]).indexOf(q) >= 0 || low(c[0]) === q; }).forEach(function (c) {
        var fav = f.indexOf(c[0]) >= 0, row = el("div", "ojv-jopt" + (S.jsel === c[0] ? " ojv-on" : ""));
        var star = button("ojv-star", "", function () { toggleFav(kind, c[0], redraw); });
        star.innerHTML = ICON.star;
        star.setAttribute("aria-pressed", String(fav));
        star.setAttribute("aria-label", fav ? "Remove " + c[1] + " from favorites" : "Add " + c[1] + " to favorites");
        star.title = fav ? "A favorite. Click to remove it." : "Make it a favorite";
        star.setAttribute("data-j", c[0]);
        var nm = button("ojv-jname", c[1], function () { pick(c[0]); });
        nm.setAttribute("role", "option"); nm.setAttribute("aria-selected", String(S.jsel === c[0])); nm.setAttribute("data-j", c[0]);
        row.appendChild(star); row.appendChild(nm); opts.appendChild(row);
      });
      if (!opts.childNodes.length) opts.appendChild(el("div", "muted", "None."));
    };
    find.addEventListener("input", function () { S.jfind = find.value; list(); });   // narrows this list only: nothing is asked of the server
    find.addEventListener("keydown", function (ev) { if (ev.key === "Escape") { S.jopen = false; drawPicker(host, kind, S, changed); } });
    box.appendChild(find); box.appendChild(opts); host.appendChild(box);
    list();
  }

  // ── the citations a text carries, as places in it (lib/authority-spans.js; that file itself when the page has it) ──
  var MAX_SPAN_TEXT = 300000, MAX_SPANS = 2000;
  var SPACED = /\b\d{1,4}\s+((?:[A-Z]\.\s+)+(?:[A-Z]\.|\d{1,2}(?:st|nd|rd|d|th)\b))/g;
  var LONG_ABBR = /^(?:Advert|Assocs|Comput|Consol|Constr|Distrib|Enters|Petrol|Pharms|Reprod|Subcomm|Telecomms?|Transp)$/;
  function spansOf(text) {
    var A = win.AuthoritySpans, got = [];
    try { got = A && A.authoritySpans ? A.authoritySpans(text).spans : localSpans(text); } catch (_) { got = []; }
    return XT().spansIn(text, got);
  }
  function localSpans(text) {
    var C = win.Citations, S = win.Statutes, src = String(text == null ? "" : text).slice(0, MAX_SPAN_TEXT);
    if (!src.trim() || (!C && !S)) return [];
    // the text the extractors read (a reporter's spaced initials closed up, dashes made hyphens) and where each of its characters was
    var flat = src, at = null, drop = null, m;
    if (C) {
      SPACED.lastIndex = 0;
      while ((m = SPACED.exec(src)) !== null) {
        var at0 = m.index + m[0].length - m[1].length, gap = /\.(\s+)/g, g;
        while ((g = gap.exec(m[1])) !== null) {
          if (g.index + g[0].length >= m[1].length) break;
          for (var k = 0; k < g[1].length; k++) (drop || (drop = {}))[at0 + g.index + 1 + k] = true;
        }
      }
      if (drop || C.sanitizeCiteDashes(src) !== src) {
        var out = []; at = [];
        for (var i = 0; i < src.length; i++) {
          if (drop && drop[i]) continue;
          var d = C.sanitizeCiteDashes(src.charAt(i));
          for (var j = 0; j < d.length; j++) { out.push(d.charAt(j)); at.push(i); }
        }
        at.push(src.length); flat = out.join("");
      }
    }
    var nameOf = function (cite) {
      var name = "";
      try { name = String(C.writtenCaseName(cite) || ""); } catch (_) { name = ""; }
      name = name.replace(/\s+/g, " ").replace(/[,(\s]+$/, "").replace(/^In\s+(?=Matter\s+of\b)/, "").trim();
      return /[A-Za-z]/.test(name) ? name : "";
    };
    var reporterOf = function (cite) {
      var rest = cite;
      try { rest = String(C.splitCaseName(cite).rest || "") || cite; } catch (_) { rest = cite; }
      var r = rest.match(/(\d{1,4})\s+([A-Z][A-Za-z0-9.'\u2019 ]*?)\s+(\d{1,5})(?![\dA-Za-z])/);
      if (!r) return "";
      return r[1] + " " + r[2].replace(/\s+/g, " ").trim().replace(/\b([A-Z])\.\s+(?=[A-Z]\.|\d{1,2}(?:st|nd|rd|d|th)\b)/g, "$1.") + " " + r[3];
    };
    // where the name's walk back ran into the sentence before
    var sentenceCut = function (lead) {
      var cutAt = -1, s, re = /([A-Za-z']+)\.["\u201d\u2019)\]]?\s+(?=[A-Z])/g;
      while ((s = re.exec(lead)) !== null) {
        var after = lead.slice(s.index + s[0].length);
        if (/^(?:See|Cf\.|Accord|Compare|But|E\.g\.)[\s,]/.test(after) || (/[a-z]{5,}$/.test(s[1]) && !LONG_ABBR.test(s[1]))) cutAt = s.index + s[0].length;
      }
      return cutAt < 0 ? lead : lead.slice(cutAt);
    };
    var all = [];
    if (C && C.buildCitationRegex) {
      var re = C.buildCitationRegex(), again = C.buildCitationRegex();
      while ((m = re.exec(flat)) !== null && all.length < MAX_SPANS) {
        if (m.index === re.lastIndex) re.lastIndex++;
        var whole = m[0], end = m.index + whole.replace(/[,\s]+$/, "").length, start = m.index + (whole.length - whole.replace(/^\s+/, "").length);
        if (!C.hasTrailingYearDelim(flat.slice(start, end))) {
          var ext = C.matchCiteExtension(flat.slice(m.index + whole.length));
          if (ext) {
            end = m.index + whole.length + ext.raw.length - (ext.raw.length - ext.raw.replace(/[,\s]+$/, "").length);
            var tab = flat.slice(m.index + whole.length, end).indexOf("\t");
            if (tab !== -1) end = m.index + whole.length + flat.slice(m.index + whole.length, m.index + whole.length + tab).replace(/[,\s]+$/, "").length;
          }
        }
        var lead = flat.slice(start, end), gaps = [], gre = /\n[ \t]*\n|\t|\n/g, gm;
        var vs = /\sv\.?\s/i.test(nameOf(lead.replace(/\s+/g, " ")));
        while ((gm = gre.exec(lead)) !== null) gaps.push(gm.index + gm[0].length);
        for (var gi = gaps.length - 1; gi >= 0; gi--) {
          var rest = lead.slice(gaps[gi]);
          again.lastIndex = 0;
          var hit = again.exec(rest);
          if (hit && !rest.slice(0, hit.index).trim() && (!vs || /\sv\.?\s/i.test(nameOf(rest.replace(/\s+/g, " "))))) {
            start += gaps[gi] + (rest.length - rest.replace(/^\s+/, "").length);
            lead = flat.slice(start, end);
            break;
          }
        }
        start = end - sentenceCut(lead).replace(C.SIGNAL_WORDS_RE, "").length;
        if (end - start >= 5) all.push({ start: start, end: end, kind: "case" });
      }
    }
    var laws = [];
    try { laws = S && S.scanSpans ? (S.scanSpans(flat) || []) : []; } catch (_) { laws = []; }
    laws.forEach(function (x) { if (x && x.end > x.start) all.push({ start: x.start, end: x.end, kind: x.kind === "rule" ? "rule" : "statute", cite: x.cite }); });
    all.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var spans = [], last = -1;
    for (var n = 0; n < all.length && spans.length < MAX_SPANS; n++) {
      var x = all[n];
      if (x.start < last) continue;
      var written = flat.slice(x.start, x.end).replace(/\s+/g, " ").trim();
      var span = { start: at ? at[x.start] : x.start, end: at ? at[x.end - 1] + 1 : x.end, kind: x.kind };
      if (x.kind === "case") {
        var cite = C.normalizeVDot(written);
        span.citation = reporterOf(cite) || cite;
        var nm = nameOf(cite);
        if (nm) span.case_name = nm;
      } else span.citation = S.canonOf(String(x.cite || written).replace(/\s+/g, " ").trim());
      if (!span.citation) continue;
      spans.push(span); last = x.end;
    }
    return spans;
  }

  // ── text with links (reader.js plain / stretch / paragraphs / lawText): all put in as text, never as markup ──
  function plain(box, s, marks) {
    if (!marks) { box.appendChild(doc.createTextNode(s)); return; }
    var re = XT().PAGE_MARK, at = 0, mm;
    re.lastIndex = 0;
    while ((mm = re.exec(s)) !== null) {
      if (mm.index > at) box.appendChild(doc.createTextNode(s.slice(at, mm.index)));
      box.appendChild(el("span", "pg", mm[0].slice(1, -1)));
      at = mm.index + mm[0].length;
    }
    if (at < s.length) box.appendChild(doc.createTextNode(s.slice(at)));
  }
  function stretch(box, text, a, b, spans, marks) {
    var at = a;
    spans.forEach(function (sp) {
      if (sp.end <= a || sp.start >= b) return;
      var s0 = Math.max(sp.start, a), s1 = Math.min(sp.end, b);
      if (s0 > at) plain(box, text.slice(at, s0), marks);
      var link = el("a", "ojv-cite", text.slice(s0, s1));
      link.setAttribute("role", "link"); link.setAttribute("tabindex", "0");
      link.setAttribute("data-kind", sp.kind); link.setAttribute("data-cite", sp.citation);
      if (sp.case_name) link.setAttribute("data-name", sp.case_name);
      box.appendChild(link);
      at = s1;
    });
    if (at < b) plain(box, text.slice(at, b), marks);
  }
  function paragraphs(box, text, marks) {
    var spans = spansOf(text);
    XT().paragraphsOf(text).forEach(function (p) { var e = doc.createElement("p"); stretch(e, text, p[0], p[1], spans, marks); box.appendChild(e); });
  }
  var MARK_LEAD = /^((?:\([^)\s]{1,6}\))+|\d{1,3}(?:-[a-z]{1,2})?\.|[a-z]{1,2}\.)/;
  // a law's text, its subsections indented; -> each block's enumerators, for the subsection a selection lies in
  function lawText(box, text, letterDot) {
    var spans = spansOf(text), rows = [];
    XT().lawBlocks(text, letterDot).forEach(function (bk, bi) {
      var e = el("div", "lv lv" + bk.level + (bk.mark === "bullet" ? " bul" : "")), whole = "";
      e.setAttribute("data-i", String(bi));
      bk.ranges.forEach(function (r, i) {
        if (i) e.appendChild(doc.createTextNode(" "));
        whole += (i ? " " : "") + text.slice(r[0], r[1]);
        var a = r[0];
        if (i === 0 && bk.mark && bk.mark !== "bullet") {
          var mk = text.slice(a, r[1]).match(MARK_LEAD);
          if (mk && !spans.some(function (sp) { return sp.start < a + mk[0].length && sp.end > a; })) { e.appendChild(el("span", "num", mk[0])); a += mk[0].length; }
        }
        stretch(e, text, a, r[1], spans, false);
      });
      box.appendChild(e);
      var mks = bk.mark && bk.mark !== "bullet" ? blockMarks(whole) : null, t = whole.trim();
      rows.push({ marks: mks && mks.marks, rest: mks ? mks.rest.slice(0, 24) : "", text: t.slice(0, 24), end: t.slice(-12) });
    });
    return rows;
  }
  // a link pressed: a decision opens in the Opinions panel, a statute or a rule in the Statute viewer
  function wireLinks(box) {
    var go = function (a) {
      var cite = a.getAttribute("data-cite");
      if (a.getAttribute("data-kind") === "case") {
        // the page it is cited at: the first number after the reporter's first page
        var t = sq(a.textContent), i = t.indexOf(cite), pin = i >= 0 ? /^,\s*(\d{1,5})\b/.exec(t.slice(i + cite.length)) : null;
        api.openOpinion({ citation: cite, case_name: a.getAttribute("data-name") || "", page: pin ? pin[1] : "" });
      } else api.openSection({ citation: cite });
    };
    box.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a.ojv-cite") : null;
      if (!a || !box.contains(a)) return;
      var s = win.getSelection ? win.getSelection() : null;
      if (s && !s.isCollapsed && trim(String(s))) return;   // words being selected across a link, not a press
      ev.preventDefault(); go(a);
    });
    box.addEventListener("keydown", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a.ojv-cite") : null;
      if (a && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); go(a); }
    });
  }

  // ── the subsection a selection lies in (statute-viewer.js: readMarker, outlinePaths, quoteCiteForRange), for
  // text that comes plain: the outline is read from the enumerators themselves, and where it cannot be told for
  // certain no subsection is named ──
  var ROMAN = { i: 1, v: 5, x: 10, l: 50 };
  function romanValue(s) {
    var n = 0, i;
    for (i = 0; i < s.length; i++) {
      var v = ROMAN[s.charAt(i)], next = ROMAN[s.charAt(i + 1)] || 0;
      if (!v) return 0;
      n += v < next ? -v : v;
    }
    if (n < 1 || n > 49) return 0;
    var back = "", left = n;
    [[40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].forEach(function (p) { while (left >= p[0]) { back += p[1]; left -= p[0]; } });
    return back === s ? n : 0;
  }
  function letterValue(s) { return /^([a-z])\1*$/.test(s) ? (s.length - 1) * 26 + (s.charCodeAt(0) - 96) : 0; }
  function readMarker(raw) {
    var paren = raw.charAt(0) === "(";
    var inner = paren ? raw.slice(1, -1) : raw.slice(0, -1);
    var m = inner.match(/^([0-9]+|[a-z]+|[A-Z]+)(?:[-.]([0-9A-Za-z]+))?$/);
    if (!m) return null;
    var base = m[1], form = paren ? "p" : "d", reads = [];
    if (/^[0-9]/.test(base)) reads.push({ kind: form + "n", val: parseInt(base, 10) });
    else {
      var lw = base.toLowerCase(), up = base !== lw, lv = letterValue(lw), rv = romanValue(lw);
      if (lv) reads.push({ kind: form + (up ? "A" : "a"), val: lv });
      if (rv) reads.push({ kind: form + (up ? "R" : "r"), val: rv });
    }
    if (!reads.length) return null;
    reads.forEach(function (r) { r.suf = m[2] || ""; r.label = "(" + inner + ")"; });
    return { form: form, base: base, suf: m[2] || "", reads: reads };
  }
  // a block's enumerators: the one it opens with, each part of a compound "(g)(1)", and one riding on the same line
  function blockMarks(text) {
    var lead = (String(text).match(MARK_LEAD) || [])[1];
    if (!lead) return null;
    var marks = lead.charAt(0) === "(" ? lead.match(/\([^)]*\)/g) : [lead];
    var rest = String(text).slice(lead.length), m;
    while ((m = rest.match(/^\s*(\([^)\s]{1,6}\))(?=\s|\()/)) && readMarker(m[1])) { marks.push(m[1]); rest = rest.slice(m[0].length); }
    return { marks: marks, rest: rest };
  }
  var UNREAD_MARK_RE = /^(?:[A-Za-z]{1,2}\.|[IVXLCDM]{2,6}\.|\d{1,3}[A-Za-z]?[.)]|[A-Za-z]{1,2}\)|Subd(?:ivision)?\.?\s*\d+\.?)\s/;
  var XREF_REST_RE = /^\s*(?:(?:of|or|and|through|above|hereof|thereof)\b|[,;.)])/;
  var PARA_END_RE = /(?:[.;:,!?)\]"'\u201d\u2019\u2014\u2013-]|\b(?:and|or))$/;
  function outlinePaths(blocks, sectionTail, hardWrapped) {
    var toks = [], stack = [], lost = false;
    var per = blocks.map(function (b) {
      var from = toks.length;
      (b.marks || []).forEach(function (raw) { toks.push(readMarker(raw)); });
      return { from: from, to: toks.length };
    });
    if (toks[0] && toks[0].form === "d" && sectionTail && toks[0].base === sectionTail) lost = true;
    var has = function (kind) { return stack.some(function (s) { return s.kind === kind; }); };
    var put = function (at, r) { stack.length = at; stack.push(r); return true; };
    var nextOf = function (prev, r) { return r.kind === prev.kind && (r.suf ? (r.val === prev.val && r.suf > prev.suf) : r.val === prev.val + 1); };
    var laterOf = function (prev, r) { return r.kind === prev.kind && (r.val > prev.val || (r.val === prev.val && r.suf > prev.suf)); };
    function after(ti, t) {
      var upper = t.base === "I";
      for (var k = ti + 1; k < toks.length; k++) {
        var o = toks[k];
        if (!o || o.form !== t.form || o.suf || (o.base !== o.base.toLowerCase()) !== upper) continue;
        var lw = o.base.toLowerCase();
        if (lw === "ii") return "r";
        if (lw === "j" || lw === "i") return "a";
      }
      return "";
    }
    function place(ti) {
      var t = toks[ti], k, j;
      if (!t) return false;
      var reads = t.reads;
      if (reads.length === 2 && !t.suf && t.base.toLowerCase() === "i") {
        var hint = after(ti, t);
        if (hint === "r") reads = [reads[1]];
        else if (hint === "a") reads = [reads[0]];
        else {
          for (k = stack.length - 1; k >= 0; k--) if (nextOf(stack[k], reads[0])) return put(k, reads[0]);
          if (has(reads[0].kind)) return false;
          reads = [reads[1]];
        }
      }
      for (k = stack.length - 1; k >= 0; k--) for (j = 0; j < reads.length; j++) if (nextOf(stack[k], reads[j])) return put(k, reads[j]);
      for (j = reads.length - 1; j >= 0; j--) if (reads[j].val === 1 && !reads[j].suf && !has(reads[j].kind)) return put(stack.length, reads[j]);
      if (reads.length !== 1) return false;
      for (k = stack.length - 1; k >= 0; k--) if (laterOf(stack[k], reads[0])) return put(k, reads[0]);
      if (reads[0].val === 2 && !reads[0].suf && !has(reads[0].kind)) return put(stack.length, reads[0]);
      return false;
    }
    return blocks.map(function (b, bi) {
      if (lost) return "";
      if (!b.marks) { if (UNREAD_MARK_RE.test(b.text)) lost = true; return ""; }
      var prev = bi > 0 ? blocks[bi - 1] : null;
      if (XREF_REST_RE.test(b.rest) || (hardWrapped && prev && (bi > 1 || prev.marks) && !PARA_END_RE.test(prev.end))) { lost = true; return ""; }
      for (var ti = per[bi].from; ti < per[bi].to; ti++) if (!place(ti)) { lost = true; return ""; }
      return stack.map(function (s) { return s.label; }).join("");
    });
  }
  // the first and last text nodes that carry selected words (a triple click ends its range at the start of the next block)
  function selectedTextEnds(range) {
    var top = range.commonAncestorContainer;
    if (top.nodeType === 3) return { first: top, last: top };
    var walker = doc.createTreeWalker(top, 4, null), n, first = null, last = null;
    while ((n = walker.nextNode())) {
      if (!range.intersectsNode(n)) { if (first) break; continue; }
      var s = n.nodeValue || "";
      var part = s.slice(n === range.startContainer ? range.startOffset : 0, n === range.endContainer ? range.endOffset : s.length);
      if (!/\S/.test(part)) continue;
      if (!first) first = n;
      last = n;
    }
    return { first: first || range.startContainer, last: last || range.endContainer };
  }
  function provisionSpan(a, b) {
    if (!a || !b) return "";
    if (b.indexOf(a) === 0) return a;
    if (a.indexOf(b) === 0) return b;
    return a + "-" + b;
  }
  function isNj(cite) { return /N\.?\s?J\.?\s?S\.?\s?A|^N\.J\./i.test(trim(cite)); }
  // a section's citation as it is copied: Bluebook's form, or the library's own in the New York and New Jersey styles
  function lawBase(sc) {
    var c = sq(sc && sc.citation).replace(/\.$/, "");
    if (!c) return "";
    return citeMode() === "bluebook" ? XT().lawCite({ citation: c }).rest : c;
  }
  // the section's citation down to the subsection(s) the selected words lie in; the section alone when it cannot be told
  function sectionCite(d, range) {
    var base = lawBase(d.sc), path = "";
    if (!base) return "";
    var constitution = /const/i.test(trim(d.sc.citation)) || /constitution/.test(trim(d.sc.node_key).split("/")[0]);
    if (range && !constitution && d.bodyEl && d.rows && d.bodyEl.contains(range.startContainer) && d.bodyEl.contains(range.endContainer)) {
      try {
        var tail = (sq(d.sc.citation).replace(/\.$/, "").match(/([0-9A-Za-z]+)$/) || [])[1] || "";
        var paths = outlinePaths(d.rows, tail, !isNj(d.sc.citation)), ends = selectedTextEnds(range);
        var at = function (node) {
          var e = node && (node.nodeType === 1 ? node : node.parentElement), b = e && e.closest ? e.closest(".lv") : null;
          return b && b.parentNode === d.bodyEl ? (paths[Number(b.getAttribute("data-i"))] || "") : "";
        };
        path = provisionSpan(at(ends.first), at(ends.last));
      } catch (_) { path = ""; }
    }
    if (!path) return base;
    var paren = base.match(/^(.*\S)(\s+\([^()]*\))$/);   // "§ 437c (West)" keeps its parenthetical last
    return paren ? paren[1] + path + paren[2] : base + path;
  }
  // a decision's citation with the reporter's page(s) the selected words are on (authority-text.js pagesOf, caseCite)
  function opinionCite(d, range) {
    var X = XT(), pg = range && d.bodyEl ? X.pagesOf(d.bodyEl, range) : ["", ""];
    var c = X.caseCite(d.sc, pg[0], pg[1]), tag = citeMode() === "nj" ? "u" : "i";
    return { plain: X.citeText(c), html: (c.name ? "<" + tag + ">" + esc(c.name) + "</" + tag + ">, " : "") + esc(c.rest) };
  }

  // ── text size, kept on this computer ────────────────────────────────────
  var ZOOM = { s: 0.9, m: 1, l: 1.18 }, size = ZOOM[lsGet("ojv.size")] ? lsGet("ojv.size") : "m";
  function applySize() {
    [op.root, st.root].forEach(function (r) { if (r) r.style.setProperty("--ojv-z", String(ZOOM[size])); });
    var bs = doc.querySelectorAll(".ojv-size button");
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", String(bs[i].getAttribute("data-v") === size));
  }
  function sizeSeg() {
    var g = el("span", "ojv-seg ojv-size");
    g.setAttribute("role", "group"); g.setAttribute("aria-label", "Text size");
    [["s", "S", "Small text"], ["m", "M", "Medium text"], ["l", "L", "Large text"]].forEach(function (x) {
      var b = button("", x[1], function () { size = x[0]; lsSet("ojv.size", size); applySize(); });
      b.setAttribute("data-v", x[0]); b.title = x[2]; b.setAttribute("aria-pressed", String(x[0] === size));
      g.appendChild(b);
    });
    return g;
  }

  // ── find in the text shown (nothing is asked of the server) ─────────────
  function makeFinder(getBox) {
    var bar = el("span", "ojv-find"), inp = el("input", "input ojv-findin"), count = el("span", "ojv-findn muted", "");
    inp.type = "text"; inp.placeholder = "Find in text"; inp.setAttribute("aria-label", "Find in text"); inp.maxLength = 120;
    var hits = [], at = -1;
    function clear() {
      hits.forEach(function (m) { var p = m.parentNode; if (!p) return; p.replaceChild(doc.createTextNode(m.textContent), m); p.normalize(); });
      hits = []; at = -1;
    }
    function go(i) {
      if (!hits.length) return;
      if (hits[at]) hits[at].classList.remove("ojv-cur");
      at = (i + hits.length) % hits.length;
      hits[at].classList.add("ojv-cur");
      into(hits[at], "center");
      count.textContent = (at + 1) + " of " + hits.length;
    }
    function run(keep) {
      var was = at;
      clear();
      var box = getBox(), q = inp.value.toLowerCase();
      if (!box || q.trim().length < 2) { count.textContent = ""; return; }
      var walker = doc.createTreeWalker(box, 4, null), nodes = [], n;
      while ((n = walker.nextNode())) if (!(n.parentNode && n.parentNode.closest && n.parentNode.closest(".pg, button, .ojv-label, .ojv-note"))) nodes.push(n);
      nodes.forEach(function (node) {
        var text = node.nodeValue, lw = text.toLowerCase(), i = lw.indexOf(q), last = 0;
        if (i < 0 || hits.length >= 2000) return;
        var frag = doc.createDocumentFragment();
        while (i >= 0 && hits.length < 2000) {
          if (i > last) frag.appendChild(doc.createTextNode(text.slice(last, i)));
          var m = el("mark", "ojv-hit", text.slice(i, i + q.length));
          frag.appendChild(m); hits.push(m);
          last = i + q.length; i = lw.indexOf(q, last);
        }
        if (last < text.length) frag.appendChild(doc.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
      if (!hits.length) { count.textContent = "None"; return; }
      if (keep && was >= 0) { at = Math.min(was, hits.length - 1); hits[at].classList.add("ojv-cur"); count.textContent = (at + 1) + " of " + hits.length; }
      else go(0);
    }
    inp.addEventListener("input", function () { run(false); });
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); go(at + (ev.shiftKey ? -1 : 1)); }
      else if (ev.key === "Escape") { inp.value = ""; run(false); }
    });
    var prev = button("ojv-ib", "", function () { go(at - 1); }), next = button("ojv-ib", "", function () { go(at + 1); });
    prev.innerHTML = ICON.up; prev.setAttribute("aria-label", "Previous match"); prev.title = "Previous match";
    next.innerHTML = ICON.down; next.setAttribute("aria-label", "Next match"); next.title = "Next match";
    bar.appendChild(inp); bar.appendChild(count); bar.appendChild(prev); bar.appendChild(next);
    return { bar: bar, again: function () { if (inp.value) run(true); }, value: function () { return inp.value; }, set: function (v) { inp.value = v || ""; if (v) run(false); } };
  }

  // ── the selection menu (lib/analysis-ask-ai.js): Copy, Copy with citation, Brief ready, and the free-form ask ──
  // o: { law, cite(range) -> { plain, html } }. No request wording is made here: Brief ready goes to OJ.ai as its
  // own kind, and the ask carries only the person's words.
  // Any scrolling of the text lets the menu go; scrolling inside the menu's own answer, the tree or a list does not.
  var SCROLLS = (function () {
    var held = [];
    return {
      addEventListener: function (type, fn) {
        var w = function (ev) { var t = ev.target; if (t && t.nodeType === 1 && t.closest && t.closest(".an-ai-pop, .ojv-tree, .ojv-jopts")) return; fn(ev); };
        held.push([fn, w]); doc.addEventListener(type, w, true);
      },
      removeEventListener: function (type, fn) {
        held = held.filter(function (h) { if (h[0] !== fn) return true; doc.removeEventListener(type, h[1], true); return false; });
      },
    };
  })();
  // one menu at a time: the one on the text shown. It goes with the text it was on.
  function dropMenus() {
    [op, st].forEach(function (S) {
      if (S.menu && S.menu.destroy) { try { S.menu.destroy(); } catch (_) {} }
      S.menu = null;
    });
  }
  function attachMenu(S, root, o) {
    dropMenus();
    var A = win.AnalysisAskAi;
    if (!A || typeof A.attach !== "function" || !root) return;
    var last = null, held = null;
    var norm = function (s) { return String(s == null ? "" : s).replace(/\s+/g, ""); };
    var inRoot = function () {
      var s = win.getSelection ? win.getSelection() : null;
      if (!s || s.isCollapsed || !s.rangeCount) return null;
      var r = s.getRangeAt(0);
      return root.contains(r.startContainer) && root.contains(r.endContainer) ? r : null;
    };
    var note = function () { win.setTimeout(function () { var r = inRoot(); if (r) last = r.cloneRange(); }, 0); };
    root.addEventListener("mouseup", note);
    root.addEventListener("keyup", note);
    // a right click on selected words keeps them selected and the menu up, in place of the browser's own menu
    root.addEventListener("mousedown", function (ev) { if (ev.button === 2 && inRoot()) ev.stopPropagation(); });
    root.addEventListener("contextmenu", function (ev) { if (inRoot()) ev.preventDefault(); });
    // the passage without the page marks, and its citation
    var about = function (range, text) {
      var out = { selection: trim(text), citation: "" };
      try { if (range) out.selection = XT().passage(range, !!o.law).text || out.selection; } catch (_) {}
      try { out.citation = (o.cite(range) || {}).plain || ""; } catch (_) {}
      return out;
    };
    S.menu = A.attach({
      root: root,
      scroller: SCROLLS,
      citeStyle: function () { return citeMode(); },
      cleanText: function (text, range) { try { return XT().passage(range, !!o.law).text || text; } catch (_) { return text; } },
      cite: function (text, range) { try { return o.cite(range); } catch (_) { return null; } },
      ready: {
        label: "Brief ready",
        tooltip: "The selection as brief ready text, with its citation",
        buildPrompt: function (text, range) { held = about(range, text); return { revisePrompt: READY, busyLabel: "Making it brief ready..." }; },
      },
      ask: { buildPrompt: function (sel, q) { return q; }, busyLabel: "Asking..." },
      aiCall: function (d) {
        var ready = !!d && d.revisePrompt === READY, text = (d && d.text) || "";
        var a = ready && held ? held : about(last && norm(last.toString()) === norm(text) ? last : null, text);
        var body = { selection: a.selection, citation: a.citation };
        if (!ready) body.instruction = String((d && d.revisePrompt) || "");
        held = null;
        return Promise.resolve().then(function () { return win.OJ.ai(ready ? "brief-ready" : "ask", body); }).then(function (r) {
          var t = r && r.result && r.result.text;
          return t ? { text: String(t) } : { error: "No answer came back. Try again." };
        }, function (e) { return { error: (e && e.message) || "That did not work. Try again." }; });
      },
    });
  }

  // ── what both viewers share: where a person came from, and the way back ──
  var arriving = "";   // the screen this file is opening itself: its way back is kept, where a visit from the pane's own menu starts fresh
  function enter(name) { arriving = name; dropMenus(); try { pane().showScreen(name); } catch (_) { arriving = ""; } }
  function arrived(S, name) {
    var mine = arriving === name;
    arriving = "";
    if (!mine) S.hist = S.hist.filter(function (h) { return h.v !== "screen"; });
  }
  function remember(S, entry) { S.hist.push(entry); if (S.hist.length > HIST_MAX) S.hist.shift(); }
  function backButton(S, go) {
    var b = button("btn sm ojv-back", "", go), to = S.hist[S.hist.length - 1];
    b.innerHTML = ICON.back + "<span>Back</span>";
    b.title = !to ? "Back" : to.v === "results" ? "Back to the results" : to.v === "screen" ? "Back to where you were" : "Back to what you were reading";
    b.setAttribute("aria-label", b.title);
    return b;
  }
  function drawMsg(box, m) {
    if (!box) return;
    box.textContent = "";
    if (!m) return;
    if (m.html) { box.innerHTML = m.html; return; }
    box.appendChild(el("div", m.bad ? "err-line" : "muted", m.text));
  }
  function searchRow(S, placeholder, go) {
    var row = el("div", "ojv-searchrow"), box = el("div", "search-box"), inp = el("input", "search-input ojv-q");
    inp.type = "text"; inp.placeholder = placeholder; inp.setAttribute("aria-label", placeholder); inp.maxLength = 300;
    inp.autocomplete = "off"; inp.spellcheck = false; inp.value = S.q;
    // typing only keeps the words: a search is charged, so it is made on Enter or the button and never as the person types
    inp.addEventListener("input", function () { S.q = inp.value; });
    inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); S.q = inp.value; go(); } });
    inp.addEventListener("focus", function () { box.classList.add("focus"); });
    inp.addEventListener("blur", function () { box.classList.remove("focus"); });
    box.appendChild(inp);
    var b = button("btn primary ojv-go", "Search", function () { S.q = inp.value; go(); });
    b.disabled = !!S.busy;
    row.appendChild(box); row.appendChild(b);
    return row;
  }
  function keepDoc(S, d) {
    S.docs[d.key] = d;
    S.order = S.order.filter(function (k) { return k !== d.key; }).concat([d.key]);
    while (S.order.length > DOCS_MAX) {
      var k = S.order[0], used = S.hist.some(function (h) { return h.key === k; }) || (S.view && S.view.key === k);
      if (used) break;
      S.order.shift(); delete S.docs[k];
      Object.keys(S.alias).forEach(function (a) { if (S.alias[a] === k) delete S.alias[a]; });
    }
  }

  // ══ the Opinions panel ══════════════════════════════════════════════════
  var op = { root: null, q: "", levels: [], circuits: [], court: "", jsel: null, jopen: false, jfind: "", fopen: false, res: null, busy: false,
             msg: null, view: { v: "results" }, hist: [], docs: {}, alias: {}, order: [], menu: null, io: null, find: "" };

  function opKey(x) { var id = trim(x && x.id); return id ? "id:" + id : "case:" + low(x && x.citation); }
  function opDoc(x) {
    var key = opKey(x);
    key = op.alias[key] || key;
    var d = op.docs[key];
    if (!d) d = { key: key, ask: trim(x.id) ? { id: trim(x.id) } : { citation: sq(x.citation) }, label: trim(x.case_name) || sq(x.citation) || "Decision", parts: [], next: 0 };
    keepDoc(op, d);
    return d;
  }
  function opArgs(q, j) {
    var a = { query: q };
    if (j) a.jurisdiction = j;
    if (op.levels.length) a.level = op.levels.join(",");
    if (op.circuits.length && (!j || j === "federal")) a.circuit = op.circuits.join(",");   // circuits are federal
    if (trim(op.court)) a.court = trim(op.court);
    return a;
  }
  // One search is ONE call and one charge, whatever the number of jurisdictions: one jurisdiction (or none) goes as
  // it always did; several favorites go as one list, and the server looks in each and gives one list back, each row
  // naming its jurisdiction, with how many each one has or why one gave no answer.
  function runSearch(S, kind, route, argsFor, keyOf, done) {
    var q = trim(S.q);
    if (S.busy) return;
    if (!q) { S.msg = { text: kind === "opinion" ? "Enter a citation or a case name." : "Enter a citation or some words of the heading.", bad: true }; done(null); return; }
    var where = whereFor(kind, S, q), several = where.list.length > 1, res = null, failed = null;
    var body = several ? Object.assign(argsFor(q, ""), { jurisdictions: where.list.slice() }) : argsFor(q, where.list[0]);
    S.busy = true; S.msg = { text: "Searching..." }; done(null);
    call(route, body).then(function (r) {
      var got = resultOf(r), list = Array.isArray(got.results) ? got.results : [], rows = [], seen = {}, said = "";
      list.forEach(function (x) {
        if (!x || typeof x !== "object") return;
        var k = keyOf(x);
        if (k && seen[k]) return;
        seen[k] = 1; rows.push(x);
      });
      var per = several && Array.isArray(got.jurisdictions) ? got.jurisdictions.filter(function (x) { return x && typeof x === "object" && trim(x.jurisdiction); }) : null;
      if (!several && kind === "statute" && !where.list[0] && trim(got.jurisdiction)) said = "Searched " + placeName(got.jurisdiction) + ".";
      res = { q: q, rows: rows, count: Math.max(Number(got.count) || 0, rows.length), several: several,
              words: [said || (per ? severalWords(per, where) : whereWords(where)), tokens(r && r.charged_tokens)].filter(Boolean).join(" "),
              notes: per ? severalNotes(per, got.not_searched) : [] };
    }).then(null, function (e) { failed = e || new Error("The search did not answer."); }).then(function () {
      S.busy = false;
      S.msg = failed ? { html: refusal(failed) } : null;
      done(failed ? null : res, failed);
    });
  }
  function opSearch() {
    runSearch(op, "opinion", "search-opinions", opArgs, opKey, function (res, failed) {
      var was = op.view;
      if (res) {
        op.res = res;
        // the results, with the way back to the decision that was open
        if (op.view.v !== "results") { keepScroll(); remember(op, op.view); op.view = { v: "results" }; }
      } else if (failed && op.view.v === "results") op.res = null;   // the refusal stands where the results would be
      // a decision being read stays as it is, where it is: only the line under the search changes
      if (op.view.v === "results" || op.view !== was) drawOp(); else drawOpTop();
    });
  }

  function keepScroll() {
    if (!op.root || op.view.v !== "opinion") return;
    var d = op.docs[op.view.key];
    if (d && d.bodyEl && alive(d.bodyEl)) d.scroll = scrollerOf(op.root).scrollTop;
  }
  function opGo(view) {
    if (op.view.v === view.v && op.view.key === view.key) { drawOp(); return; }
    keepScroll();
    remember(op, op.view);
    op.view = view; op.msg = null;
    drawOp();
  }
  function opBack() {
    var h = op.hist.pop();
    if (!h) return false;
    keepScroll();
    op.msg = null;
    if (h.v === "screen") { op.view = h.prev || { v: "results" }; enter(h.name); return true; }
    op.view = h;
    drawOp();
    return true;
  }

  function opRow(x) {
    var row = el("div", "ojv-row");
    row.setAttribute("role", "link"); row.setAttribute("tabindex", "0");
    row.appendChild(el("div", "ojv-row-name", trim(x.case_name) || trim(x.citation) || "Decision"));
    var cites = (Array.isArray(x.citations) && x.citations.length ? x.citations : [x.citation]).filter(Boolean).slice(0, 4).join(", ");
    if (cites) row.appendChild(el("div", "ojv-row-cite", cites));
    var year = trim(x.year) || trim(x.date_filed).slice(0, 4);
    var meta = [trim(x.court), trim(x.docket) ? "No. " + trim(x.docket).replace(/^No\.?\s*/i, "") : "", year, Number(x.times_cited) > 0 ? "Cited by " + Number(x.times_cited).toLocaleString("en-US") : ""].filter(Boolean);
    if (meta.length) row.appendChild(el("div", "ojv-row-meta", meta.join(" \u00b7 ")));
    var go = function () { api.openOpinion({ id: x.id, citation: x.citation, case_name: x.case_name }); };
    row.addEventListener("click", go);
    row.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } });
    return row;
  }
  function drawFilters(box) {
    box.textContent = "";
    var n = op.levels.length + op.circuits.length + (trim(op.court) ? 1 : 0);
    var tg = button("btn sm ojv-ftog", "Filters" + (n ? " (" + n + ")" : ""), function () { op.fopen = !op.fopen; drawFilters(box); });
    tg.setAttribute("aria-expanded", String(op.fopen));
    var pick = el("span", "ojv-pick");
    var top = el("div", "ojv-ctl");
    top.appendChild(pick); top.appendChild(tg); box.appendChild(top);
    drawPicker(pick, "opinion", op, function () { if (op.fopen) drawFilters(box); });
    if (!op.fopen) return;
    var f = el("div", "ojv-filters");
    var checks = function (label, key, items) {
      f.appendChild(el("div", "ojv-flab", label));
      var g = el("div", "ojv-checks");
      items.forEach(function (it) {
        var w = el("label", "ojv-ck"), cb = doc.createElement("input");
        cb.type = "checkbox"; cb.checked = op[key].indexOf(it[0]) >= 0; cb.setAttribute("data-v", it[0]);
        cb.addEventListener("change", function () {
          var i = op[key].indexOf(it[0]);
          if (cb.checked && i < 0) op[key].push(it[0]); else if (!cb.checked && i >= 0) op[key].splice(i, 1);
          var m = op.levels.length + op.circuits.length + (trim(op.court) ? 1 : 0);
          tg.textContent = "Filters" + (m ? " (" + m + ")" : "");
        });
        w.appendChild(cb); w.appendChild(doc.createTextNode(" " + it[1])); g.appendChild(w);
      });
      f.appendChild(g);
    };
    checks("Level of court", "levels", LEVELS);
    if (!op.jsel || op.jsel === "federal") checks("Federal circuit", "circuits", CIRCUITS.map(function (c) { return [c, c]; }));
    f.appendChild(el("div", "ojv-flab", "Court"));
    var court = el("input", "input ojv-court");
    court.type = "text"; court.placeholder = "Any part of the court's name"; court.setAttribute("aria-label", "Court"); court.maxLength = 200; court.value = op.court;
    court.addEventListener("input", function () { op.court = court.value; });
    court.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); opSearch(); } });
    f.appendChild(court);
    box.appendChild(f);
  }

  function wireOp() {
    var root = doc.getElementById("ojv-opinions");
    arrived(op, OP);
    if (!root) return;
    if (!XT()) { root.textContent = "This panel could not start: a file it needs did not load."; return; }
    op.root = root;
    root.textContent = "";
    root.appendChild(searchRow(op, "Case name or citation", opSearch));
    root.appendChild(el("div", "ojv-fbox"));
    root.appendChild(el("div", "ojv-msg"));
    root.appendChild(el("div", "ojv-view"));
    drawFilters(root.querySelector(".ojv-fbox"));
    applySize();
    loadPrefs().then(function () { if (op.root === root && alive(root)) drawFilters(root.querySelector(".ojv-fbox")); });
    drawOp();
  }
  function drawOpTop() {
    var root = op.root;
    if (!root || !alive(root)) return false;
    var go = root.querySelector(".ojv-go");
    if (go) go.disabled = !!op.busy;
    drawMsg(root.querySelector(".ojv-msg"), op.msg);
    return true;
  }
  // An opinion that is open has the room to itself: the search box and its filters fold away, and a switch
  // in its bar brings them back (the owner, 2026-12-30). Each opinion opens folded; the results never are.
  // The same in both viewers (S: op or st). reading: something is open to read; key: what.
  function foldOf(S, reading, key) {
    if (!reading) { S.foldFor = ""; S.unfolded = false; }
    else if (S.foldFor !== key) { S.foldFor = key; S.unfolded = false; }
    S.root.classList.toggle("ojv-reading", !!reading);
    S.root.classList.toggle("ojv-folded", !!reading && !S.unfolded);
  }
  function opFold() { foldOf(op, op.view.v === "opinion" && !!op.docs[op.view.key], op.view.key); }
  function foldSwitch(S) {
    S = S || op;
    var b = button("btn sm ojv-fold", "", function () {
      S.unfolded = !S.unfolded;
      if (S.root) S.root.classList.toggle("ojv-folded", !S.unfolded);
      say();
      if (S.unfolded && S.root) { var q = S.root.querySelector(".ojv-q"); if (q) { try { q.focus(); } catch (_) {} } }
    });
    function say() {
      b.classList.toggle("on", !!S.unfolded);
      b.title = S.unfolded ? "Hide the search box" : "Show the search box";
      b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", S.unfolded ? "true" : "false");
    }
    b.innerHTML = ICON.search + "<span>Search</span>";
    say();
    return b;
  }
  function drawOp() {
    if (!drawOpTop()) return;
    opFold();
    var box = op.root.querySelector(".ojv-view");
    if (op.io) { try { op.io.disconnect(); } catch (_) {} op.io = null; }
    dropMenus();
    box.textContent = "";
    if (op.view.v === "opinion" && op.docs[op.view.key]) drawOpinion(box, op.docs[op.view.key]);
    else if (op.view.v === "citing" && op.docs[op.view.key]) drawCiting(box, op.docs[op.view.key]);
    else { op.view = { v: "results" }; drawResults(box); }
  }
  function drawResults(box) {
    if (op.hist.length) { var bar = el("div", "ojv-bar"); bar.appendChild(backButton(op, opBack)); box.appendChild(bar); }
    if (!op.res) {
      if (!op.msg) box.appendChild(el("div", "muted ojv-hint", "Search by a case name or a citation, then press Enter or Search. A search is charged. Opening a decision is free."));
      return;
    }
    var n = op.res.rows.length, c = op.res.count;
    box.appendChild(el("div", "ojv-count", n ? plural(c, "decision") + (c > n ? ", first " + n + " shown." : ".") : "No decision matches."));
    if (op.res.words) box.appendChild(el("div", "muted ojv-where", op.res.words));
    drawNotes(box, op.res);
    var list = el("div", "ojv-list");
    op.res.rows.forEach(function (x) { list.appendChild(opRow(x)); });
    box.appendChild(list);
  }

  function loadOpinion(d) {
    d.loading = true; d.error = null; d.notFound = null;
    return call("read-opinion", d.ask).then(function (r) {
      var sc = resultOf(r);
      d.loading = false;
      if (sc.found === false || !("text" in sc)) { d.notFound = sc; return; }
      d.parts = [String(sc.text || "")];
      d.next = sc.more && Number(sc.to) > 0 ? Number(sc.to) : 0;
      d.sc = Object.assign({}, sc); delete d.sc.text;
      if (trim(sc.case_name)) d.label = trim(sc.case_name);
      if (trim(sc.id)) { op.alias["id:" + trim(sc.id)] = d.key; d.ask = { id: trim(sc.id) }; }
      [sc.citation].concat(Array.isArray(sc.citations) ? sc.citations : []).forEach(function (c) { if (trim(c)) op.alias["case:" + low(c)] = d.key; });
    }, function (e) { d.loading = false; d.error = e || new Error("Could not read that decision."); }).then(function () {
      if (op.view.v === "opinion" && op.view.key === d.key) drawOp();
    });
  }
  // the next part of a long decision, under the part shown
  function moreOpinion(d) {
    if (!d.next || d.moreP) return d.moreP || Promise.resolve();
    var shown = function () { return op.view.v === "opinion" && op.view.key === d.key && d.bodyEl && alive(d.bodyEl); };
    if (d.moreEl) { d.moreEl.disabled = true; d.moreEl.textContent = "Reading..."; }
    d.moreP = call("read-opinion", Object.assign({}, d.ask, { offset: d.next })).then(function (r) {
      var sc = resultOf(r), text = String(sc.text || "");
      d.moreP = null;
      d.parts.push(text);
      d.next = sc.more && Number(sc.to) > d.next ? Number(sc.to) : 0;
      if (shown()) { paragraphs(d.bodyEl, text, true); moreState(d); if (d.finder) d.finder.again(); }
    }, function (e) {
      d.moreP = null;
      if (shown()) { moreState(d); if (d.noteEl) d.noteEl.innerHTML = refusal(e); }
      throw e;
    });
    return d.moreP;
  }
  function moreState(d) {
    if (!d.moreEl) return;
    d.moreEl.disabled = false; d.moreEl.textContent = "More of the opinion";
    d.moreEl.hidden = !d.next;
  }
  // the reporter's page asked for: its mark in the text, further parts read until it is there
  function seekPage(d, tries) {
    var want = Number((String(d.page || "").match(/\d+/) || [])[0]);
    if (!want || !d.sc || !d.sc.paged || !d.bodyEl || !alive(d.bodyEl)) { if (d.sc) d.page = ""; return; }
    var marks = d.bodyEl.querySelectorAll(".pg"), target = null, past = false;
    for (var i = 0; i < marks.length; i++) {
      var n = Number(trim(marks[i].textContent).replace(/^\*/, ""));
      if (n === want) { target = marks[i]; break; }
      if (n > want) { past = true; break; }
      target = marks[i];
    }
    var exact = !!target && Number(trim(target.textContent).replace(/^\*/, "")) === want;
    if (!exact && !past && d.next && (tries || 0) < SEEK_PARTS) {
      moreOpinion(d).then(function () { seekPage(d, (tries || 0) + 1); }, function () { d.page = ""; });
      return;
    }
    d.page = "";
    if (!target) return;   // the first page: the top
    var old = d.bodyEl.querySelector(".pg.ojv-at");
    if (old) old.classList.remove("ojv-at");
    target.classList.add("ojv-at");
    into(target, "start");
  }
  function drawOpinion(box, d) {
    var bar = el("div", "ojv-bar");
    if (op.hist.length) bar.appendChild(backButton(op, opBack));
    bar.appendChild(foldSwitch());
    box.appendChild(bar);
    d.bodyEl = null; d.moreEl = null; d.noteEl = null; d.finder = null;
    if (d.error) { var bad = el("div", "ojv-refused"); bad.innerHTML = refusal(d.error); box.appendChild(bad); return; }
    if (d.notFound) { drawNotFound(box, d); return; }
    if (!d.sc) {
      box.appendChild(el("div", "muted ojv-wait", "Opening " + d.label + "..."));
      if (!d.loading) loadOpinion(d);
      return;
    }
    var sc = d.sc, X = XT();
    d.finder = makeFinder(function () { return d.bodyEl; });
    bar.appendChild(d.finder.bar); bar.appendChild(sizeSeg());
    var year = trim(sc.year) || trim(sc.date_filed).slice(0, 4), cite = trim(sc.citation), name = trim(sc.case_name) || cite;
    var ttl = el("div", "ojv-ttl");
    ttl.appendChild(el("span", "ojv-tn", name));
    if (cite && cite !== name) ttl.appendChild(el("span", "ojv-tc", ", " + cite + (year ? " (" + year + ")" : "")));
    // first in the title, so it floats at its top right corner whatever the length of the name
    if (cite || trim(sc.id)) ttl.insertBefore(markButton({ kind: "case", title: name, citation: cite ? cite + (year ? " (" + year + ")" : "") : "", ref: trim(sc.id) }), ttl.firstChild);
    box.appendChild(ttl);
    var links = el("div", "ojv-links"), det = el("div", "ojv-det");
    det.hidden = !d.detOpen;
    var cited = button("ojv-lk ojv-cited", Number(sc.times_cited) > 0 ? "Cited by " + Number(sc.times_cited).toLocaleString("en-US") : "Citing decisions", function () { openCiting(d); });
    cited.title = "The decisions citing this one";
    var dt = button("ojv-lk ojv-dtg", "Details", function () { d.detOpen = !d.detOpen; det.hidden = !d.detOpen; dt.setAttribute("aria-expanded", String(!!d.detOpen)); });
    dt.setAttribute("aria-expanded", String(!!d.detOpen));
    var cp = button("ojv-lk ojv-copycite", "Copy citation", function () {
      var t = X.citeText(X.caseCite(Object.assign({}, sc, { paged: false })));
      if (pane().copy) pane().copy(t, cp);
    });
    links.appendChild(cited); links.appendChild(dt); links.appendChild(cp);
    box.appendChild(links);
    d.citingEl = el("div", "ojv-citingmsg muted");
    box.appendChild(d.citingEl);
    opinionFacts(det, sc);
    box.appendChild(det);
    box.appendChild(el("div", "ojv-label", sc.paged && trim(sc.pages_of) ? "Opinion, with the pages of " + trim(sc.pages_of) : "Opinion"));
    var body = el("div", "ojv-text ojv-optext");
    d.bodyEl = body;
    d.parts.forEach(function (t) { paragraphs(body, t, true); });
    wireLinks(body);
    box.appendChild(body);
    d.moreEl = button("btn sm ojv-more", "", function () { moreOpinion(d).catch(function () {}); });
    d.noteEl = el("div", "ojv-note muted");
    box.appendChild(d.moreEl); box.appendChild(d.noteEl);
    moreState(d);
    if (!trim(d.parts.join(""))) d.noteEl.textContent = "No text for this decision.";
    // the rest is read as the person comes to the end of what is shown
    if (typeof win.IntersectionObserver === "function") {
      op.io = new win.IntersectionObserver(function (es) { if (d.next && es.some(function (e) { return e.isIntersecting; })) moreOpinion(d).catch(function () {}); });
      op.io.observe(d.moreEl);
    }
    attachMenu(op, body, { law: false, cite: function (range) { return opinionCite(d, range); } });
    if (d.page) seekPage(d, 0);
    else if (d.scroll) { try { scrollerOf(op.root).scrollTop = d.scroll; } catch (_) {} }
  }
  // the Opinion Viewer's facts (reader.js opinionHead)
  function opinionFacts(head, sc) {
    var meta = [trim(sc.court), trim(sc.date_filed)].filter(Boolean).join("  \u2022  ");
    if (meta) head.appendChild(el("div", "ojv-meta", meta));
    var more = [];
    if (Array.isArray(sc.citations) && sc.citations.length > 1) more.push(["Also", sc.citations.slice(1).join(", ")]);
    if (trim(sc.docket)) more.push(["Docket", sc.docket]);
    if (trim(sc.precedential_status)) more.push(["Status", sc.precedential_status]);
    if (trim(sc.author)) more.push(["Opinion by", sc.author]);
    if (trim(sc.judges)) more.push(["Judges", sc.judges]);
    if (Number(sc.times_cited) > 0) more.push(["Cited by", Number(sc.times_cited).toLocaleString("en-US")]);
    more.forEach(function (x) { var s = el("div", "ojv-fact"); s.appendChild(el("span", "ojv-lb", x[0] + " ")); s.appendChild(doc.createTextNode(trim(x[1]))); head.appendChild(s); });
    if (trim(sc.disposition)) head.appendChild(el("div", "ojv-fact", "Disposition: " + trim(sc.disposition)));
    if (!head.childNodes.length) head.appendChild(el("div", "muted", "Nothing more is recorded for this decision."));
  }
  function drawNotFound(box, d) {
    var nf = d.notFound || {};
    box.appendChild(el("div", "ojv-nheld", "This case is not in the library."));
    var url = String(nf.justia_url || "");
    if (/^https:\/\/(?:supreme|law)\.justia\.com\//.test(url)) {
      var a = el("a", "ojv-lk", "Look for it on Justia");
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
      box.appendChild(a);
    }
    var near = Array.isArray(nf.candidates) ? nf.candidates.filter(function (x) { return x && typeof x === "object"; }) : [];
    if (!near.length) return;
    box.appendChild(el("div", "ojv-label", "Decisions with a name like it"));
    var list = el("div", "ojv-list");
    near.forEach(function (x) { list.appendChild(opRow(x)); });
    box.appendChild(list);
  }

  // ── the decisions citing the one shown: the server's citing list (free), drawn by citing.js ──
  var KIT = {   // the two things citing.js asks of the portal's kit
    seg: function (g, onPick) { g.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b && !b.disabled) onPick(b.getAttribute("data-v")); }); },
    pressed: function (g, v) { var bs = g.querySelectorAll("button"); for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", String(bs[i].getAttribute("data-v") === String(v))); },
  };
  var NO_CITING = "The citing decisions could not be listed. Try again.";
  function openCiting(d) {
    if (d.citing) { opGo({ v: "citing", key: d.key }); return; }
    if (d.citingBusy) return;
    var say = function (t) { if (d.citingEl && alive(d.citingEl)) d.citingEl.textContent = t; };
    d.citingBusy = true; say("Listing the citing decisions...");
    var sc = d.sc || {};
    call("citing", trim(sc.id) ? { id: trim(sc.id) } : { citation: trim(sc.citation) || d.ask.citation || "" }).then(function (r) {
      var got = resultOf(r);
      d.citingBusy = false;
      if (got.found === false) { say("This case is not in the library."); return; }
      if (!win.OJCiting || !Array.isArray(got.results)) { say(NO_CITING); return; }
      d.citing = got; say("");
      if (op.view.v === "opinion" && op.view.key === d.key) opGo({ v: "citing", key: d.key });
    }, function (e) {   // refused or not reached: the server's own words under the links, and the decision stays as it is
      d.citingBusy = false;
      say((e && e.message) || NO_CITING);
    });
  }
  function drawCiting(box, d) {
    var bar = el("div", "ojv-bar");
    bar.appendChild(backButton(op, opBack));
    box.appendChild(bar);
    var list = el("div", "ojv-citing");
    box.appendChild(list);
    try {
      win.OJCiting.draw(doc, KIT, list, d.citing, {
        open: function (row) { if (trim(row.id) || trim(row.citation)) api.openOpinion({ id: row.id, citation: row.citation, case_name: row.case_name }); },
        isOpen: function (row) { return !!op.docs[op.alias[opKey(row)] || opKey(row)]; },
        keyOf: function (row) { return opKey(row); },
        fit: function () {},
      });
    } catch (_) { list.textContent = NO_CITING; }
  }

  // ══ the Statute viewer ══════════════════════════════════════════════════
  var st = { root: null, q: "", type: "", jsel: null, jopen: false, jfind: "", res: null, resOpen: true, busy: false, msg: null,
             view: { v: "none" }, hist: [], docs: {}, alias: {}, order: [], menu: null,
             kids: {}, open: {}, reg: {}, gen: 0, rootsP: null, libOpen: lsGet("ojv.lib") !== "0" };

  function stKey(x) { var k = trim(x && x.key); return k ? "key:" + k : "law:" + low(x && x.citation); }
  function stDoc(x) {
    var key = stKey(x);
    key = st.alias[key] || key;
    var d = st.docs[key];
    if (!d) d = { key: key, ask: trim(x.key) ? { key: trim(x.key) } : { citation: sq(x.citation) }, label: trim(x.label) || sq(x.citation) || "Section", parts: [], next: 0 };
    keepDoc(st, d);
    return d;
  }
  function stSearch() {
    runSearch(st, "statute", "search-statutes", function (q, j) {
      var a = { query: q };
      if (j) a.jurisdiction = j;
      if (st.type) a.type = st.type;
      return a;
    }, function (x) { return trim(x.key) || low(x.citation); }, function (res, failed) {
      if (res) { st.res = res; st.resOpen = true; }
      else if (failed) st.res = null;   // the refusal stands where the results would be; the section open below still reads
      drawStTop();
    });
  }
  function stGo(view) {
    if (st.view.v === view.v && st.view.key === view.key) { drawSt(); reveal(); return; }
    if (st.view.v === "section") remember(st, st.view);
    st.view = view;
    drawSt();
    reveal();
  }
  function stBack() {
    var h = st.hist.pop();
    if (!h) return false;
    if (h.v === "screen") { st.view = h.prev || { v: "none" }; enter(h.name); return true; }
    st.view = h;
    drawSt();
    reveal();
    return true;
  }

  // ── the library tree (reader.js treeRow / kidsOf / branch / follow2): one level a call, each kept once read ──
  function capWord(t) { return t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : ""; }
  function nodeLabel(node) {
    var x = node || {}, type = String(x.node_type || ""), num = x.num == null ? "" : String(x.num), heading = trim(x.heading);
    if (type === "root" || type === "law" || type === "courttype" || type === "state" || type === "court") return { num: "", heading: heading || num };
    if (type === "set") return { num: "", heading: heading || num.toUpperCase() };
    var lead;
    if (type === "section") lead = "\u00a7 " + num;
    else if (type === "rule") { if (!num) return { num: "", heading: heading }; lead = "Rule " + num; }
    else lead = capWord(type) + (num ? " " + num : "");
    var rx = num ? new RegExp("^\\s*" + type.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+" + num.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[:\\-\\u2013\\u2014]?\\s*", "i") : null;
    if (rx) heading = heading.replace(rx, "");
    return { num: lead, heading: heading.replace(/\s*[\u2013\u2014]\s*/g, " - ") };
  }
  function labelText(node) { var p = nodeLabel(node); return [p.num, p.heading].filter(Boolean).join(" "); }
  function isLeaf(n) { return !!n.is_leaf || !!n.section_citation_key; }
  function treeKids(parent) {
    var k = parent || "";
    if (!st.kids[k]) {
      st.kids[k] = call("tree", parent ? { parent_key: parent } : {}).then(function (r) {
        var got = resultOf(r);
        return (Array.isArray(got.nodes) ? got.nodes : []).filter(function (n) { return n && n.node_key; });
      });
      st.kids[k].catch(function () { delete st.kids[k]; });
    }
    return st.kids[k];
  }
  // the favorite jurisdictions' collections first, in the order they were starred
  function favFirst(nodes) {
    var f = favs.statute, rank = function (n) { var i = f.indexOf(jurOfKind(n.node_key)); return i < 0 ? f.length : i; };
    return nodes.map(function (n, i) { return [rank(n), i, n]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  function branch(holder, parent) {
    var gen = st.gen;
    holder.textContent = "";
    holder.appendChild(el("div", "ojv-tload", "Loading"));
    return treeKids(parent).then(function (nodes) {
      if (gen !== st.gen) return;
      holder.textContent = "";
      if (!nodes.length) { holder.appendChild(el("div", "ojv-tload", "Nothing here.")); return; }
      (parent ? nodes : favFirst(nodes)).forEach(function (n) { treeRow(holder, n); });
    }, function (e) {
      if (gen !== st.gen) return;
      holder.textContent = "";
      holder.appendChild(el("div", "ojv-tload", (e && e.message) || "Could not be read."));
    });
  }
  function kidsOf(reg, key) {
    if (!reg.load) reg.load = branch(reg.kids, key);
    reg.kids.hidden = false; reg.caret.classList.add("ojv-open"); reg.row.setAttribute("aria-expanded", "true");
    st.open[key] = true;
    return reg.load;
  }
  function treeRow(holder, node) {
    var wrap = el("div", "ojv-tnode"), row = el("div", "ojv-trow"), leaf = isLeaf(node);
    row.setAttribute("tabindex", "0"); row.setAttribute("role", "treeitem"); row.setAttribute("data-node", node.node_key);
    if (!leaf) row.setAttribute("aria-expanded", "false");
    var caret = el("span", "ojv-tcaret" + (leaf ? " ojv-leaf" : "")); caret.innerHTML = ICON.caret;
    var lab = el("span", "ojv-tlabel"), parts = nodeLabel(node);
    if (parts.num) lab.appendChild(el("span", "ojv-tn", parts.num));
    lab.appendChild(el("span", "ojv-th", parts.heading));
    if (node.status != null && Number(node.status) === 0) lab.appendChild(el("span", "ojv-nf", "Not in force"));
    row.appendChild(caret); row.appendChild(lab);
    var kids = el("div", "ojv-tkids"); kids.hidden = true;
    wrap.appendChild(row); wrap.appendChild(kids);
    var reg = { row: row, kids: kids, caret: caret, leaf: leaf, load: null };
    st.reg[node.node_key] = reg;
    var flip = function () {
      if (leaf) {
        if (node.section_citation_key) api.openSection({ key: node.section_citation_key, label: labelText(node) });
        return;
      }
      if (kids.hidden) kidsOf(reg, node.node_key);
      else { kids.hidden = true; caret.classList.remove("ojv-open"); row.setAttribute("aria-expanded", "false"); st.open[node.node_key] = false; }
    };
    row.addEventListener("click", flip);
    row.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); flip(); } });
    holder.appendChild(wrap);
    if (!leaf && st.open[node.node_key]) kidsOf(reg, node.node_key);   // open as the person left it
  }
  function buildTree() {
    var box = st.root && st.root.querySelector(".ojv-tree");
    st.gen++; st.reg = {}; st.rootsP = null;
    if (!box || !st.libOpen) return;
    st.rootsP = branch(box, "");
    reveal();
  }
  function keysDown(nodeKey) {
    var keys = [], acc = "";
    trim(nodeKey).split("/").forEach(function (p) { acc = acc ? acc + "/" + p : p; keys.push(acc); });
    return keys;
  }
  // the section shown: its branch opened down to it, its row marked and brought into the tree's box
  function reveal() {
    var d = st.view.v === "section" ? st.docs[st.view.key] : null, key = d && d.sc && trim(d.sc.node_key);
    if (!key || !st.rootsP) return Promise.resolve();
    var gen = st.gen, keys = keysDown(key), i = 0;
    var down = function () {
      if (gen !== st.gen || st.view.key !== d.key) return null;
      if (i < keys.length - 1) {
        var reg = st.reg[keys[i]];
        if (!reg || reg.leaf) return null;
        return kidsOf(reg, keys[i++]).then(down);
      }
      var leaf = st.reg[key], box = st.root && st.root.querySelector(".ojv-tree");
      if (!leaf || !box) return null;
      var on = box.querySelectorAll(".ojv-trow.ojv-active");
      for (var j = 0; j < on.length; j++) on[j].classList.remove("ojv-active");
      leaf.row.classList.add("ojv-active");
      try {
        var b = box.getBoundingClientRect(), r = leaf.row.getBoundingClientRect();
        box.scrollTop += (r.top - b.top) - (box.clientHeight - r.height) / 2;
      } catch (_) {}
      return null;
    };
    return st.rootsP.then(down);
  }
  // the sections beside this one in the tree: the one before and the one after
  function siblings(d) {
    var keys = keysDown(d.sc && d.sc.node_key);
    if (keys.length < 2) return Promise.resolve();
    return treeKids(keys[keys.length - 2]).then(function (nodes) {
      var leaves = nodes.filter(function (n) { return !!n.section_citation_key; }), at = -1;
      leaves.forEach(function (n, i) { if (n.node_key === keys[keys.length - 1]) at = i; });
      d.prev = at > 0 ? leaves[at - 1] : null;
      d.next2 = at >= 0 && at < leaves.length - 1 ? leaves[at + 1] : null;
      d.sibs = true;
      if (st.view.v === "section" && st.view.key === d.key) stepState(d);
    }, function () {});
  }
  function stepState(d) {
    [["prevEl", d.prev, "Previous section"], ["nextEl", d.next2, "Next section"]].forEach(function (x) {
      var b = d[x[0]];
      if (!b) return;
      b.disabled = !x[1];
      b.title = x[1] ? x[2] + ": " + labelText(x[1]) : x[2];
    });
  }

  function loadSection(d) {
    d.loading = true; d.error = null; d.notFound = false;
    return call("read-section", d.ask).then(function (r) {
      var sc = resultOf(r);
      d.loading = false;
      if (sc.found === false || !("text" in sc)) { d.notFound = true; return; }
      d.parts = [String(sc.text || "")];
      d.next = sc.more && Number(sc.to) > 0 ? Number(sc.to) : 0;
      d.sc = Object.assign({}, sc); delete d.sc.text;
      d.label = trim(sc.short_citation) || trim(sc.citation) || d.label;
      if (trim(sc.key)) st.alias["key:" + trim(sc.key)] = d.key;
      if (trim(sc.citation) && !trim(sc.subsection_text)) st.alias["law:" + low(sc.citation)] = d.key;
    }, function (e) { d.loading = false; d.error = e || new Error("Could not read that section."); }).then(function () {
      if (st.view.v === "section" && st.view.key === d.key) { drawSt(); reveal(); }
    });
  }
  function moreSection(d) {
    if (!d.next || d.moreBusy) return;
    d.moreBusy = true;
    var by = d.sc && trim(d.sc.key) ? { key: trim(d.sc.key) } : d.ask;
    call("read-section", Object.assign({}, by, { offset: d.next })).then(function (r) {
      var sc = resultOf(r);
      d.moreBusy = false;
      d.parts.push(String(sc.text || ""));
      d.next = sc.more && Number(sc.to) > d.next ? Number(sc.to) : 0;
      if (st.view.v === "section" && st.view.key === d.key) drawSt();
    }, function (e) {
      d.moreBusy = false;
      if (st.view.v === "section" && st.view.key === d.key && d.noteEl && alive(d.noteEl)) d.noteEl.innerHTML = refusal(e);
    });
  }

  function wireSt() {
    var root = doc.getElementById("ojv-statutes");
    arrived(st, ST);
    if (!root) return;
    if (!XT()) { root.textContent = "This panel could not start: a file it needs did not load."; return; }
    st.root = root;
    root.textContent = "";
    root.appendChild(searchRow(st, "Citation or words of the heading", stSearch));
    root.appendChild(el("div", "ojv-ctl"));
    root.appendChild(el("div", "ojv-msg"));
    root.appendChild(el("div", "ojv-results"));
    var grid = el("div", "ojv-lawgrid"), rail = el("div", "ojv-rail"), tree = el("div", "ojv-tree");
    rail.appendChild(el("div", "ojv-railhd", "Library"));
    tree.setAttribute("role", "tree"); tree.setAttribute("aria-label", "Library");
    rail.appendChild(tree);
    grid.appendChild(rail); grid.appendChild(el("div", "ojv-sec"));
    root.appendChild(grid);
    applySize();
    drawStTop();
    drawSt();
    // the tree waits for the favorites, which it lists first
    loadPrefs().then(function () {
      if (st.root !== root || !alive(root)) return;
      drawStTop();
      buildTree();
    });
  }
  // An icon, not the word Library: it folds the library tree away and brings it out (the owner, 2026-12-30).
  // It stands with the search controls, and in an open section's bar while those are folded away.
  function libSay(lib) {
    lib.innerHTML = st.libOpen ? ICON.railIn : ICON.railOut;
    lib.setAttribute("aria-pressed", String(st.libOpen));
    lib.title = st.libOpen ? "Hide the library tree" : "Show the library tree";
    lib.setAttribute("aria-label", lib.title);
  }
  function libToggle() {
    var lib = button("btn sm ojv-libtog", "", function () {
      st.libOpen = !st.libOpen; lsSet("ojv.lib", st.libOpen ? "1" : "0");
      drawStTop(); buildTree();
      var all = st.root ? st.root.querySelectorAll(".ojv-libtog") : [];
      for (var i = 0; i < all.length; i++) libSay(all[i]);
    });
    libSay(lib);
    return lib;
  }
  function drawStTop() {
    var root = st.root;
    if (!root || !alive(root)) return;
    var go = root.querySelector(".ojv-go");
    if (go) go.disabled = !!st.busy;
    var ctl = root.querySelector(".ojv-ctl");
    ctl.textContent = "";
    var pick = el("span", "ojv-pick"), seg = el("span", "ojv-seg ojv-type");
    seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Kind of law");
    TYPES.forEach(function (t) {
      var b = button("", t[1], function () { st.type = t[0]; KIT.pressed(seg, st.type); });
      b.setAttribute("data-v", t[0]); b.setAttribute("aria-pressed", String(st.type === t[0]));
      seg.appendChild(b);
    });
    var lib = libToggle();
    ctl.appendChild(pick); ctl.appendChild(seg); ctl.appendChild(lib);
    // a favorite starred or dropped puts the tree in its new order
    drawPicker(pick, "statute", st, function (starred) { if (starred) buildTree(); });
    root.querySelector(".ojv-lawgrid").classList.toggle("ojv-libopen", st.libOpen);
    drawMsg(root.querySelector(".ojv-msg"), st.msg);
    var box = root.querySelector(".ojv-results");
    box.textContent = "";
    if (!st.res) {
      if (!st.msg && st.view.v !== "section") box.appendChild(el("div", "muted ojv-hint", "Search by a citation or words of a heading, then press Enter or Search. A search is charged. Opening a section and the library are free."));
      return;
    }
    var n = st.res.rows.length, c = st.res.count;
    var head = button("ojv-lk ojv-restog", (n ? plural(c, "result") + (c > n ? ", first " + n + " shown" : "") : "Nothing in the library matches") + (n ? (st.resOpen ? " (hide)" : " (show)") : ""), function () { if (n) { st.resOpen = !st.resOpen; drawStTop(); } });
    head.setAttribute("aria-expanded", String(st.resOpen));
    box.appendChild(head);
    if (st.res.words) box.appendChild(el("div", "muted ojv-where", st.res.words));
    drawNotes(box, st.res);
    if (!st.resOpen) return;
    var list = el("div", "ojv-list");
    st.res.rows.forEach(function (x) {
      var row = el("div", "ojv-row");
      row.setAttribute("role", "link"); row.setAttribute("tabindex", "0");
      var top = el("div", "ojv-row-name", trim(x.citation));
      if (x.in_force === false) top.appendChild(el("span", "ojv-nf", "Not in force"));
      row.appendChild(top);
      if (trim(x.heading)) row.appendChild(el("div", "ojv-row-cite", trim(x.heading)));
      // found by one search over several jurisdictions: the row says which one it is of
      row.appendChild(el("div", "ojv-row-meta", [LAW_KIND[x.type] || LAW_KIND.other, st.res.several ? placeName(x.jurisdiction) : ""].filter(Boolean).join(" \u00b7 ")));
      var go2 = function () { st.resOpen = false; api.openSection({ key: x.key, citation: x.citation }); drawStTop(); };
      row.addEventListener("click", go2);
      row.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go2(); } });
      list.appendChild(row);
    });
    box.appendChild(list);
  }
  function drawSt() {
    var root = st.root;
    if (!root || !alive(root)) return;
    var box = root.querySelector(".ojv-sec"), d = st.view.v === "section" ? st.docs[st.view.key] : null;
    dropMenus();
    box.textContent = "";
    // an open section has the room, as an open opinion does: the search box, its controls and the results fold
    // away, and the Search switch in the section's bar brings them back (the owner, 2026-12-30)
    foldOf(st, !!d, d ? d.key : "");
    var bar = el("div", "ojv-bar");
    if (st.hist.length) bar.appendChild(backButton(st, stBack));
    if (d) { bar.appendChild(foldSwitch(st)); bar.appendChild(libToggle()); }
    box.appendChild(bar);
    if (!d) {
      st.view = { v: "none" };
      box.appendChild(el("div", "muted ojv-hint", "Open a section from the library or from a search."));
      return;
    }
    d.bodyEl = null; d.noteEl = null; d.prevEl = null; d.nextEl = null;
    if (d.error) { var bad = el("div", "ojv-refused"); bad.innerHTML = refusal(d.error); box.appendChild(bad); return; }
    if (d.notFound) { box.appendChild(el("div", "ojv-nheld", "This is not in the library. Check the citation, or look for it with a search.")); return; }
    if (!d.sc) {
      box.appendChild(el("div", "muted ojv-wait", "Opening " + d.label + "..."));
      if (!d.loading) loadSection(d);
      return;
    }
    var sc = d.sc;
    d.prevEl = button("btn sm ojv-prev", "Previous", function () { if (d.prev) api.openSection({ key: d.prev.section_citation_key, label: labelText(d.prev) }); });
    d.nextEl = button("btn sm ojv-next", "Next", function () { if (d.next2) api.openSection({ key: d.next2.section_citation_key, label: labelText(d.next2) }); });
    d.prevEl.disabled = true; d.nextEl.disabled = true;
    var wrap = el("div", "ojv-lawwrap"), finder = makeFinder(function () { return wrap; });
    bar.appendChild(d.prevEl); bar.appendChild(d.nextEl); bar.appendChild(finder.bar); bar.appendChild(sizeSeg());
    stepState(d);
    if (!d.sibs) siblings(d);
    // where it sits in the library
    var path = [trim(sc.collection)].concat(Array.isArray(sc.path) ? sc.path.map(trim) : []).filter(Boolean);
    if (path.length) {
      var crumbs = el("div", "ojv-crumbs");
      path.forEach(function (p, i) { if (i) crumbs.appendChild(el("span", "ojv-sep", " \u203a ")); crumbs.appendChild(el("span", "", p)); });
      box.appendChild(crumbs);
    }
    var ttl = el("div", "ojv-ttl ojv-lawttl");
    ttl.appendChild(el("span", "ojv-tn", trim(sc.short_citation) || trim(sc.citation)));
    if (trim(sc.heading)) ttl.appendChild(el("span", "ojv-tc", "  " + trim(sc.heading)));
    if (sc.in_force === false) ttl.appendChild(el("span", "ojv-nf", "Not in force"));
    if (trim(sc.citation) || trim(sc.key)) ttl.insertBefore(markButton({ kind: sc.type === "court_rule" ? "rule" : "statute",
      title: [trim(sc.short_citation) || trim(sc.citation), trim(sc.heading)].filter(Boolean).join(" "), citation: trim(sc.citation), ref: trim(sc.key) }), ttl.firstChild);
    box.appendChild(ttl);
    var links = el("div", "ojv-links");
    var kind = [LAW_KIND[sc.type] || "", trim(sc.edition)].filter(Boolean).join("  \u2022  ");
    if (kind) links.appendChild(el("span", "muted", kind));
    var cp = button("ojv-lk ojv-copycite", "Copy citation", function () { if (pane().copy) pane().copy(lawBase(sc), cp); });
    links.appendChild(cp);
    if (/^https:\/\//.test(trim(sc.source_url))) {
      var src = el("a", "ojv-lk", "Official source");
      src.href = trim(sc.source_url); src.target = "_blank"; src.rel = "noopener noreferrer";
      links.appendChild(src);
    }
    box.appendChild(links);
    if (trim(sc.subsection_text)) {
      var cited = el("div", "ojv-citedprov");
      cited.appendChild(el("div", "ojv-lb", "Cited provision: " + trim(sc.subsection)));
      cited.appendChild(el("div", "ojv-tx", trim(sc.subsection_text)));
      box.appendChild(cited);
    }
    var text = d.parts.join(""), body = el("div", "ojv-text ojv-lawtext");
    d.bodyEl = body;
    d.rows = lawText(body, text, isNj(sc.citation));
    wrap.appendChild(body);
    d.noteEl = el("div", "ojv-note muted");
    if (!trim(text)) d.noteEl.textContent = "The library holds its heading but no text.";
    if (d.next) wrap.appendChild(button("btn sm ojv-more", "More of the section", function () { moreSection(d); }));
    wrap.appendChild(d.noteEl);
    if (trim(sc.notes)) {
      wrap.appendChild(el("div", "ojv-label", "Notes"));
      var notes = el("div", "ojv-notes"), nt = String(sc.notes);
      stretch(notes, nt, 0, nt.length, spansOf(nt), false);
      wrap.appendChild(notes);
    }
    wireLinks(wrap);
    box.appendChild(wrap);
    attachMenu(st, wrap, { law: true, cite: function (range) { var c = sectionCite(d, range); return c ? { plain: c, html: esc(c) } : null; } });
  }

  // ══ what other code calls ═══════════════════════════════════════════════
  var api = {
    // A decision opened in the Opinions panel, at a reporter's page when one is given. From another screen, Back returns there.
    openOpinion: function (x) {
      x = x || {};
      if (!trim(x.id) && !trim(x.citation)) { toast("There is no citation to open.", true); return; }
      var d = opDoc(x), from = current(), shown = from === OP && alive(op.root);
      d.page = trim(x.page);
      if (!d.page) d.scroll = 0;
      d.error = null;   // one that could not be read is asked for again
      var view = { v: "opinion", key: d.key };
      if (shown) { opGo(view); return; }
      if (from && from !== OP) remember(op, { v: "screen", name: from, prev: op.view });
      op.view = view; op.msg = null;
      enter(OP);
    },
    // A section opened in the Statute viewer and shown in its tree.
    openSection: function (x) {
      x = x || {};
      if (!trim(x.key) && !trim(x.citation)) { toast("There is no citation to open.", true); return; }
      var d = stDoc(x), from = current(), shown = from === ST && alive(st.root);
      var view = { v: "section", key: d.key };
      d.error = null;   // one that could not be read is asked for again
      if (shown) { stGo(view); return; }
      if (from && from !== ST) remember(st, { v: "screen", name: from, prev: st.view });
      st.view = view;
      enter(ST);
    },
    showOpinions: function () { try { pane().showScreen(OP); } catch (_) {} },
    showStatutes: function () { try { pane().showScreen(ST); } catch (_) {} },
  };
  win.OJViewers = api;

  // The screens. back is there only while there is somewhere to go back to, so the header's Back goes home otherwise;
  // called with nowhere to go it answers false and does nothing.
  // ══ bookmarks ════════════════════════════════════════════════════════════
  // A bookmark button at the right of an opinion's or a section's title, and a list of them reached from the
  // bar, set out as a table of authorities is: cases, statutes, rules, each in alphabetical order (the owner,
  // 2026-12-30). Kept with the account (OJ.marks); a bookmark names the authority, it holds none of its text.
  var MK = "bookmarks";
  var MARK_GROUPS = [["case", "Cases"], ["statute", "Statutes"], ["rule", "Rules"]];
  function markSay(b, on) {
    b.innerHTML = on ? ICON.markOn : ICON.mark;
    b.classList.toggle("on", !!on);
    b.title = on ? "Remove the bookmark" : "Bookmark this";
    b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function markButton(mark) {
    var M = win.OJ && win.OJ.marks;
    var b = button("ojv-mark", "", function () {
      if (!M || b.disabled) return;
      var on = !M.has(mark);
      b.disabled = true; markSay(b, on);
      M.set(mark, on).then(function () { markSay(b, M.has(mark)); }, function (e) { markSay(b, M.has(mark)); toast((e && e.message) || "The bookmark could not be kept.", true); })
        .then(function () { b.disabled = false; });
    });
    markSay(b, !!(M && M.has(mark)));
    // the list is asked for once; a button drawn before it came is put right when it does
    if (M && !M.known().length) M.get().then(function () { if (alive(b)) markSay(b, M.has(mark)); }, function () {});
    return b;
  }
  function markSorted(list, kind) {
    return list.filter(function (m) { return m.kind === kind; }).sort(function (a, b) {
      return String(a.title || a.citation).localeCompare(String(b.title || b.citation), undefined, { sensitivity: "base", numeric: true });
    });
  }
  function markOpen(m) {
    if (m.kind === "case") api.openOpinion({ id: m.ref, citation: m.citation, case_name: m.title });
    else api.openSection({ key: m.ref, citation: m.citation, label: m.title });
  }
  function drawMarks(root, list) {
    root.textContent = "";
    if (!list.length) {
      root.appendChild(el("div", "muted ojv-hint", "No bookmarks yet. Open an opinion, a statute or a rule and press the bookmark at the right of its title."));
      return;
    }
    MARK_GROUPS.forEach(function (g) {
      var rows = markSorted(list, g[0]);
      if (!rows.length) return;
      var sec = el("div", "ojv-mkgroup");
      sec.appendChild(el("div", "ojv-mkhd", g[1] + " (" + rows.length + ")"));
      rows.forEach(function (m) {
        var row = el("div", "ojv-mkrow"), open = button("ojv-mkopen", "", function () { markOpen(m); });
        open.appendChild(el("span", "ojv-mkt", m.title || m.citation));
        if (m.kind === "case" && m.citation && m.citation !== m.title) open.appendChild(el("span", "ojv-mkc", ", " + m.citation));
        open.title = "Open";
        var rm = button("ojv-mkrm", "", function () {
          rm.disabled = true;
          win.OJ.marks.set(m, false).then(function (now) { if (alive(root)) drawMarks(root, now); }, function (e) { rm.disabled = false; toast((e && e.message) || "The bookmark could not be removed.", true); });
        });
        rm.innerHTML = ICON.x; rm.title = "Remove the bookmark"; rm.setAttribute("aria-label", rm.title);
        row.appendChild(open); row.appendChild(rm);
        sec.appendChild(row);
      });
      root.appendChild(sec);
    });
  }
  function wireMarks() {
    var root = doc.getElementById("ojv-marks");
    if (!root) return;
    // coming back from an authority opened here, the viewers' own way back no longer points at this screen
    op.hist = op.hist.filter(function (h) { return !(h.v === "screen" && h.name === MK); });
    st.hist = st.hist.filter(function (h) { return !(h.v === "screen" && h.name === MK); });
    var M = win.OJ && win.OJ.marks;
    if (!M) { root.textContent = "Bookmarks could not start."; return; }
    root.appendChild(el("div", "muted ojv-wait", "Opening your bookmarks..."));
    M.get().then(function (list) { if (alive(root)) drawMarks(root, list); },
      function (e) { if (alive(root)) { root.textContent = ""; var bad = el("div", "ojv-refused"); bad.innerHTML = refusal(e); root.appendChild(bad); } });
  }

  function screen(title, id, wire, S, back) {
    var s = { title: title, render: function () { return '<div class="ojv" id="' + id + '"></div>'; }, wire: wire };
    Object.defineProperty(s, "back", { enumerable: true, configurable: true, get: function () { return S.hist.length ? back : undefined; } });
    return s;
  }
  function register() {
    var P = win.OJPane;
    if (!P) return false;
    if (!P.screens) P.screens = {};
    P.screens[OP] = screen("Opinions", "ojv-opinions", wireOp, op, opBack);
    P.screens[ST] = screen("Statutes & Rules", "ojv-statutes", wireSt, st, stBack);
    P.screens[MK] = { title: "Bookmarks", render: function () { return '<div class="ojv" id="ojv-marks"></div>'; }, wire: wireMarks };
    return true;
  }
  if (!register()) doc.addEventListener("DOMContentLoaded", register);
})();
