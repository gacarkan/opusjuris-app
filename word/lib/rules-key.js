/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/rules-key.js. Do not edit. */


(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RulesKey = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SETS = {
    frcp:  { num: 1, key: "frcp",  cite: "Fed. R. Civ. P.",   name: "Federal Rules of Civil Procedure" },
    fre:   { num: 2, key: "fre",   cite: "Fed. R. Evid.",     name: "Federal Rules of Evidence" },
    frap:  { num: 3, key: "frap",  cite: "Fed. R. App. P.",   name: "Federal Rules of Appellate Procedure" },
    frcrp: { num: 4, key: "frcrp", cite: "Fed. R. Crim. P.",  name: "Federal Rules of Criminal Procedure" },
    frbp:  { num: 5, key: "frbp",  cite: "Fed. R. Bankr. P.", name: "Federal Rules of Bankruptcy Procedure" },
  };
  var SET_BY_NUM = { 1: SETS.frcp, 2: SETS.fre, 3: SETS.frap, 4: SETS.frcrp, 5: SETS.frbp };

  var SEGCODE = { civil: "frcp", evid: "fre", app: "frap", crim: "frcrp", bankr: "frbp" };

  function setMeta(setKey) { return SETS[setKey] || null; }
  function setByNum(n) { return SET_BY_NUM[n] || null; }

  function normNum(s) {
    s = String(s == null ? "" : s).trim().replace(/^Rule\s+/i, "").replace(/\.+$/, "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      out += (code >= 0x2010 && code <= 0x2015) ? "-" : s.charAt(i);
    }
    return out.toLowerCase();
  }

  function ruleSort(num) {
    var s = normNum(num);
    var m = /^(\d+)(.*)$/.exec(s);
    return m ? (m[1].padStart(10, "0") + m[2]) : ("9999999999" + s);
  }

  function canonical(setKey, num, suppLabel) {
    var meta = SETS[setKey];
    var base = meta ? meta.cite : "";
    if (suppLabel) return base + " Supp. R. " + String(num) + " (" + suppLabel + ")";
    return base + " " + String(num);
  }

  function key(setKey, num, subns) {
    if (!SETS[setKey]) return null;
    return setKey + (subns ? "/" + subns : "") + "/" + normNum(num);
  }

  function keyFromIdentifier(id, setHint) {
    if (!id) return null;
    var m = /\/courtRules\/([A-Za-z]+)\/rule([0-9][0-9A-Za-z.\-]*)/.exec(String(id));
    if (m) {
      var sk = SEGCODE[m[1].toLowerCase()];
      return sk ? key(sk, m[2]) : null;
    }

    var f = /\/rule([0-9][0-9A-Za-z.\-]*)\b/.exec(String(id));
    if (f && setHint && SETS[setHint]) return key(setHint, f[1]);
    return null;
  }

  var ABBR = [
    ["frcp",  "Fed\\.?\\s*R\\.?\\s*Civ\\.?\\s*P\\.?|F\\.?\\s*R\\.?\\s*C\\.?\\s*P\\.?|FRCP|Federal\\s+Rules?\\s+of\\s+Civil\\s+Procedure"],
    ["frcrp", "Fed\\.?\\s*R\\.?\\s*Crim\\.?\\s*P\\.?|F\\.?\\s*R\\.?\\s*Cr(?:im)?\\.?\\s*P\\.?|FRCrP|FRCRP|Federal\\s+Rules?\\s+of\\s+Criminal\\s+Procedure"],
    ["frap",  "Fed\\.?\\s*R\\.?\\s*App\\.?\\s*P\\.?|F\\.?\\s*R\\.?\\s*A\\.?\\s*P\\.?|FRAP|Federal\\s+Rules?\\s+of\\s+Appellate\\s+Procedure"],
    ["frbp",  "Fed\\.?\\s*R\\.?\\s*Bankr\\.?\\s*P\\.?|F\\.?\\s*R\\.?\\s*B\\.?\\s*P\\.?|FRBP|Federal\\s+Rules?\\s+of\\s+Bankruptcy\\s+Procedure"],
    ["fre",   "Fed\\.?\\s*R\\.?\\s*Evid\\.?|F\\.?\\s*R\\.?\\s*E\\.?|FRE|Federal\\s+Rules?\\s+of\\s+Evidence"],
  ];

  var TAIL = "(?:\\s+|\\s*(?:Rules?|R\\.?)\\s+)(\\d+(?:\\.\\d+)?[A-Za-z]?|[A-G])((?:\\s*\\([0-9A-Za-z]+\\))*)";

  function _setRegex(reSrc, flags) { return new RegExp("\\b(?:" + reSrc + ")" + TAIL, flags || ""); }

  function parseCitation(str) {
    if (!str) return null;
    str = String(str);
    var best = null;
    for (var i = 0; i < ABBR.length; i++) {
      var re = _setRegex(ABBR[i][1], "i");
      var m = re.exec(str);
      if (m && (best === null || m.index < best.index)) {
        var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
        while ((sm = subRe.exec(m[2] || ""))) subs.push(sm[1]);
        best = { index: m.index, setKey: ABBR[i][0], num: normNum(m[1]), subs: subs };
      }
    }
    if (!best) return null;
    return {
      setKey: best.setKey,
      num: best.num,
      subs: best.subs,
      key: key(best.setKey, best.num),
      canonical: canonical(best.setKey, best.num),
    };
  }

  function ruleKey(str) { var p = parseCitation(str); return p ? p.key : null; }

  function scan(text) {
    if (!text) return [];
    var out = [];
    for (var i = 0; i < ABBR.length; i++) {
      var re = _setRegex(ABBR[i][1], "gi"), m;
      while ((m = re.exec(text))) {
        var subs = [], sm, subRe = /\(([0-9A-Za-z]+)\)/g;
        while ((sm = subRe.exec(m[2] || ""))) subs.push(sm[1]);
        out.push({ setKey: ABBR[i][0], num: normNum(m[1]), subs: subs, key: key(ABBR[i][0], m[1]), canonical: canonical(ABBR[i][0], normNum(m[1])) });
      }
    }
    return out;
  }

  function scanSpans(text) {
    if (!text) return [];
    var out = [];
    for (var i = 0; i < ABBR.length; i++) {
      var re = _setRegex(ABBR[i][1], "gi"), m;
      while ((m = re.exec(text))) {
        out.push({
          start: m.index,
          end: m.index + m[0].length,
          cite: String(m[0]).trim(),
          key: key(ABBR[i][0], m[1]),
          canonical: canonical(ABBR[i][0], normNum(m[1])),
          setKey: ABBR[i][0],
          num: normNum(m[1]),
        });
      }
    }

    out.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var kept = [], lastEnd = -1;
    for (var j = 0; j < out.length; j++) { if (out[j].start >= lastEnd) { kept.push(out[j]); lastEnd = out[j].end; } }
    return kept;
  }

  return {
    SETS: SETS,
    setMeta: setMeta,
    setByNum: setByNum,
    segcodeToSet: function (seg) { return SEGCODE[String(seg || "").toLowerCase()] || null; },
    normNum: normNum,
    ruleSort: ruleSort,
    canonical: canonical,
    key: key,
    keyFromIdentifier: keyFromIdentifier,
    parseCitation: parseCitation,
    ruleKey: ruleKey,
    scan: scan,
    scanSpans: scanSpans,
  };
});
