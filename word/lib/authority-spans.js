/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/authority-spans.js. Do not edit. */
"use strict";

(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./citations"), require("./statutes"));
  else root.AuthoritySpans = factory(root.Citations, root.Statutes);
})(typeof self !== "undefined" ? self : this, function (C, S) {
  var MAX_TEXT = 300000;
  var MAX_SPANS = 2000;

  var SPACED = /\b\d{1,4}\s+((?:[A-Z]\.\s+)+(?:[A-Z]\.|\d{1,2}(?:st|nd|rd|d|th)\b))/g;
  function spacedInitials(text) {
    var drop = null, m;
    SPACED.lastIndex = 0;
    while ((m = SPACED.exec(text)) !== null) {
      var at0 = m.index + m[0].length - m[1].length, gap = /\.(\s+)/g, g;
      while ((g = gap.exec(m[1])) !== null) {
        if (g.index + g[0].length >= m[1].length) break;
        for (var k = 0; k < g[1].length; k++) (drop || (drop = {}))[at0 + g.index + 1 + k] = true;
      }
    }
    return drop;
  }
  function flatOf(text) {
    var drop = spacedInitials(text);
    if (!drop && C.sanitizeCiteDashes(text) === text) return { flat: text, at: null };
    var out = [], at = [];
    for (var i = 0; i < text.length; i++) {
      if (drop && drop[i]) continue;
      var c = text.charAt(i), d = C.sanitizeCiteDashes(c);
      if (!d) continue;
      for (var k = 0; k < d.length; k++) { out.push(d.charAt(k)); at.push(i); }
    }
    at.push(text.length);
    return { flat: out.join(""), at: at };
  }

  function caseSpans(flat) {
    var re = C.buildCitationRegex(), again = C.buildCitationRegex(), out = [], m;
    while ((m = re.exec(flat)) !== null) {
      if (m.index === re.lastIndex) re.lastIndex++;
      var whole = m[0];
      var end = m.index + whole.replace(/[,\s]+$/, "").length;
      var start = m.index + (whole.length - whole.replace(/^\s+/, "").length);
      var body = flat.slice(start, end);
      if (!C.hasTrailingYearDelim(body)) {
        var ext = C.matchCiteExtension(flat.slice(m.index + whole.length));
        if (ext) {
          var stop = m.index + whole.length + ext.raw.length;
          end = stop - (ext.raw.length - ext.raw.replace(/[,\s]+$/, "").length);

          var tab = flat.slice(m.index + whole.length, end).indexOf("\t");
          if (tab !== -1) end = m.index + whole.length + flat.slice(m.index + whole.length, m.index + whole.length + tab).replace(/[,\s]+$/, "").length;
        }
      }
      var lead = flat.slice(start, end);

      var gaps = [], gre = /\n[ \t]*\n|\t|\n/g, gm;
      var vs = /\sv\.?\s/i.test(nameOf(lead.replace(/\s+/g, " ")));
      while ((gm = gre.exec(lead)) !== null) gaps.push(gm.index + gm[0].length);
      for (var k = gaps.length - 1; k >= 0; k--) {
        var rest = lead.slice(gaps[k]);
        again.lastIndex = 0;
        var hit = again.exec(rest);
        if (hit && !rest.slice(0, hit.index).trim() && (!vs || /\sv\.?\s/i.test(nameOf(rest.replace(/\s+/g, " "))))) {
          start += gaps[k] + (rest.length - rest.replace(/^\s+/, "").length);
          lead = flat.slice(start, end);
          break;
        }
      }
      var cut = sentenceCut(lead);
      cut = cut.replace(C.SIGNAL_WORDS_RE, "");
      start = end - cut.length;
      if (end - start < 5) continue;
      out.push({ start: start, end: end, kind: "case" });
      if (out.length >= MAX_SPANS) break;
    }
    return out;
  }

  var LONG_ABBR = /^(?:Advert|Assocs|Comput|Consol|Constr|Distrib|Enters|Petrol|Pharms|Reprod|Subcomm|Telecomms?|Transp)$/;
  function sentenceCut(lead) {
    var at = -1, m, re = /([A-Za-z']+)\.["\u201d\u2019)\]]?\s+(?=[A-Z])/g;
    while ((m = re.exec(lead)) !== null) {
      var after = lead.slice(m.index + m[0].length);
      if (/^(?:See|Cf\.|Accord|Compare|But|E\.g\.)[\s,]/.test(after) || (/[a-z]{5,}$/.test(m[1]) && !LONG_ABBR.test(m[1]))) at = m.index + m[0].length;
    }
    return at < 0 ? lead : lead.slice(at);
  }

  function reporterOf(cite) {
    var rest = cite;
    try { rest = String(C.splitCaseName(cite).rest || "") || cite; } catch (_) { rest = cite; }

    var m = rest.match(/(\d{1,4})\s+([A-Z][A-Za-z0-9.'’ ]*?)\s+(\d{1,5})(?![\dA-Za-z])/);
    if (!m) return "";

    var rep = m[2].replace(/\s+/g, " ").trim().replace(/\b([A-Z])\.\s+(?=[A-Z]\.|\d{1,2}(?:st|nd|rd|d|th)\b)/g, "$1.");
    return m[1] + " " + rep + " " + m[3];
  }
  function nameOf(cite) {
    var name = "";
    try { name = String(C.writtenCaseName(cite) || ""); } catch (_) { name = ""; }

    name = name.replace(/\s+/g, " ").replace(/[,(\s]+$/, "").replace(/^In\s+(?=Matter\s+of\b)/, "").trim();
    return /[A-Za-z]/.test(name) ? name : "";
  }

  function authoritySpans(text) {
    var src = String(text == null ? "" : text);
    var truncated = src.length > MAX_TEXT;
    if (truncated) src = src.slice(0, MAX_TEXT);
    if (!src.trim()) return { spans: [], truncated: truncated };
    var f = flatOf(src), flat = f.flat;
    var all = caseSpans(flat);
    var laws = [];
    try { laws = S.scanSpans(flat) || []; } catch (_) { laws = []; }
    laws.forEach(function (x) { if (x && x.end > x.start) all.push({ start: x.start, end: x.end, kind: x.kind === "rule" ? "rule" : "statute", cite: x.cite }); });

    all.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var spans = [], last = -1;
    for (var i = 0; i < all.length && spans.length < MAX_SPANS; i++) {
      var x = all[i];
      if (x.start < last) continue;
      var written = flat.slice(x.start, x.end).replace(/\s+/g, " ").trim();
      var span = { start: f.at ? f.at[x.start] : x.start, end: f.at ? f.at[x.end - 1] + 1 : x.end, kind: x.kind };
      if (x.kind === "case") {
        var cite = C.normalizeVDot(written);
        span.citation = reporterOf(cite) || cite;
        var name = nameOf(cite);
        if (name) span.case_name = name;
      } else {
        span.citation = S.canonOf(String(x.cite || written).replace(/\s+/g, " ").trim());
      }
      if (!span.citation) continue;
      spans.push(span);
      last = x.end;
    }
    return { spans: spans, truncated: truncated || all.length > MAX_SPANS };
  }

  return { authoritySpans: authoritySpans, MAX_TEXT: MAX_TEXT };
});
