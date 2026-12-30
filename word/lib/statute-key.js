/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/statute-key.js. Do not edit. */


(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.StatuteKey = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function normalizeSection(s) {
    s = String(s == null ? "" : s);
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      out += (code >= 0x2010 && code <= 0x2015) ? "-" : s.charAt(i);
    }
    return out;
  }

  function keyFromIdentifier(id) {
    if (!id) return null;
    var m = /^\/us\/usc\/t([0-9A-Za-z]+)\/s([^/]+)/.exec(String(id));
    return m ? "us/" + m[1].toLowerCase() + "/" + normalizeSection(m[2]).toLowerCase() : null;
  }

  function sectionSort(section) {
    var s = String(section || "").trim();
    var m = /^(\d+)(.*)$/.exec(s);
    return m ? (m[1].padStart(10, "0") + m[2].toLowerCase()) : s.toLowerCase().padStart(12, " ");
  }

  function canonical(titleNum, section) {
    return String(titleNum) + " U.S.C. § " + String(section);
  }

  var CITE_RE = /\b(\d+)\s*U\.?\s*S\.?\s*C\.?(?:\s*A\.?)?\s*(?:§+|sec(?:tion|s)?\.?|art\.?)?\s*([0-9]+[0-9A-Za-z.\-\u2010-\u2015]*?)((?:\s*\([0-9A-Za-z]+\))*)(?=\s|$|[,;.)])/i;

  function rangeOf(section) {
    var s = String(section == null ? "" : section).replace(/[\u2010-\u2015]/g, "-");
    var i = s.indexOf("-");
    if (i <= 0 || i === s.length - 1) return null;
    var L = s.slice(0, i), R = s.slice(i + 1);
    var lm = /^(\d+)(.*)$/.exec(L), rm = /^(\d+)(.*)$/.exec(R);
    if (!lm || !rm || R === L) return null;
    var li = Number(lm[1]), ri = Number(rm[1]);
    if (L.indexOf(".") >= 0) { if (R.indexOf(".") < 0 || ri < li) return null; }
    else if (!(ri > li || (ri === li && /^[A-Za-z]/.test(rm[2])))) return null;
    return { from: L, to: R };
  }

  function plural(matchText) { return /§\s*§|\bsec(?:tion)?s\b/i.test(String(matchText || "")); }

  function sectionOf(m) {
    var section = normalizeSection(m[2]).replace(/\.+$/, "");
    var r = plural(m[0]) ? rangeOf(section) : null;
    return r ? { section: r.from, to: r.to } : { section: section, to: "" };
  }
  function parseCitation(str) {
    if (!str) return null;
    var m = CITE_RE.exec(String(str));
    if (!m) return null;
    var titleNum = m[1];
    var section = sectionOf(m).section;
    var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
    while ((sm = subRe.exec(m[3] || ""))) subs.push(sm[1]);
    return {
      titleNum: titleNum,
      section: section,
      subs: subs,
      key: "us/" + titleNum.toLowerCase() + "/" + section.toLowerCase(),
      canonical: canonical(titleNum, section),
    };
  }

  function statuteKey(str) {
    var p = parseCitation(str);
    return p ? p.key : null;
  }

  function scan(str) {
    if (!str) return [];
    var re = new RegExp(CITE_RE.source, "gi"), out = [], m;
    while ((m = re.exec(String(str)))) {
      var of = sectionOf(m), section = of.section;
      var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
      while ((sm = subRe.exec(m[3] || ""))) subs.push(sm[1]);
      out.push({ titleNum: m[1], section: section, subs: of.to ? [] : subs, key: "us/" + m[1].toLowerCase() + "/" + section.toLowerCase(), canonical: canonical(m[1], section) });

      if (of.to) out.push({ titleNum: m[1], section: of.to, subs: subs, key: "us/" + m[1].toLowerCase() + "/" + of.to.toLowerCase(), canonical: canonical(m[1], of.to) });
    }
    return out;
  }

  function scanSpans(str) {
    if (!str) return [];
    var re = new RegExp(CITE_RE.source, "gi"), out = [], m;
    while ((m = re.exec(String(str)))) {
      var end = m.index + m[0].length;

      if (sectionOf(m).to) {
        var dash = /[-\u2010-\u2015]/.exec(m[2]);
        end = m.index + m[0].indexOf(m[2]) + dash.index;
      }
      out.push({ start: m.index, end: end, cite: String(str).slice(m.index, end).trim() });
    }
    return out;
  }

  return {
    rangeOf: rangeOf,
    keyFromIdentifier: keyFromIdentifier,
    normalizeSection: normalizeSection,
    sectionSort: sectionSort,
    canonical: canonical,
    parseCitation: parseCitation,
    statuteKey: statuteKey,
    scan: scan,
    scanSpans: scanSpans,
  };
});
