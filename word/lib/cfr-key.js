/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/cfr-key.js. Do not edit. */


(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CfrKey = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function keyFrom(titleNum, section) {
    if (titleNum == null || !section) return null;
    return "cfr/" + String(titleNum).toLowerCase() + "/" + String(section).trim().toLowerCase();
  }

  function padNum(s) { var m = /^(\d+)(.*)$/.exec(String(s || "")); return m ? (m[1].padStart(10, "0") + m[2].toLowerCase()) : String(s || "").toLowerCase(); }
  function sectionSort(section) {
    var s = String(section || "").trim();
    var dot = s.indexOf(".");
    if (dot < 0) return padNum(s);
    return padNum(s.slice(0, dot)) + "." + padNum(s.slice(dot + 1));
  }

  function canonical(titleNum, section) {
    return String(titleNum) + " C.F.R. § " + String(section);
  }

  function partOf(section) { var s = String(section || ""); var d = s.indexOf("."); return d < 0 ? s : s.slice(0, d); }

  var CITE_RE = /\b(\d+)\s*C\.?\s*F\.?\s*R\.?(?:\s*(?:§+|sec(?:tion)?s?\.?|part))?\s*(\d+\.\d+(?:[0-9A-Za-z.]|-(?!\d+\.\d))*?)((?:\s*\([0-9A-Za-z]+\))*)(?=\s|$|[,;.)\]]|-\d+\.\d)/i;
  function parseCitation(str) {
    if (!str) return null;
    var m = CITE_RE.exec(String(str));
    if (!m) return null;
    var titleNum = m[1];
    var section = m[2].replace(/\.+$/, "");
    var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
    while ((sm = subRe.exec(m[3] || ""))) subs.push(sm[1]);
    return {
      titleNum: titleNum,
      section: section,
      part: partOf(section),
      subs: subs,
      key: keyFrom(titleNum, section),
      canonical: canonical(titleNum, section),
    };
  }

  function cfrKey(str) { var p = parseCitation(str); return p ? p.key : null; }

  function scan(str) {
    if (!str) return [];
    var re = new RegExp(CITE_RE.source, "gi"), out = [], m;
    while ((m = re.exec(String(str)))) {
      var titleNum = m[1], section = m[2].replace(/\.+$/, "");
      var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
      while ((sm = subRe.exec(m[3] || ""))) subs.push(sm[1]);
      out.push({ titleNum: titleNum, section: section, part: partOf(section), subs: subs, key: keyFrom(titleNum, section), canonical: canonical(titleNum, section) });
    }
    return out;
  }

  function scanSpans(str) {
    if (!str) return [];
    var re = new RegExp(CITE_RE.source, "gi"), out = [], m;
    while ((m = re.exec(String(str)))) out.push({ start: m.index, end: m.index + m[0].length, cite: String(m[0]).trim() });
    return out;
  }

  return { keyFrom: keyFrom, sectionSort: sectionSort, canonical: canonical, partOf: partOf, parseCitation: parseCitation, cfrKey: cfrKey, scan: scan, scanSpans: scanSpans };
});
