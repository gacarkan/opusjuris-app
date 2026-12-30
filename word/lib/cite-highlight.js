/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/cite-highlight.js. Do not edit. */

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.CiteHighlight = api;
})(typeof self !== "undefined" ? self : this, function () {

  const _CITE_CONN = new Set(["of", "the", "and", "for", "by", "ex", "rel", "re", "v", "vs", "de", "la", "von", "van", "der", "den", "du", "et", "al", "&"]);

  const _CITE_LEADERS = new Set(["the", "in", "as", "see", "here", "thus", "but", "and", "for", "where", "when", "under", "although", "while", "because", "this", "that", "on", "at", "by", "to", "of", "accordingly", "therefore", "however", "moreover", "indeed", "compare", "cf", "accord", "contra", "first", "second", "third", "pursuant", "citing", "quoting"]);

  let _capLeadRe = null;
  function _captionLeadRe() {
    if (_capLeadRe) return _capLeadRe;
    let C = null;
    if (typeof require === "function") { try { C = require("./citations"); } catch (_) {} }
    if (!C && typeof window !== "undefined") C = window.Citations;
    if (C && C.CAPTION_LEAD_RE) { _capLeadRe = C.CAPTION_LEAD_RE; return _capLeadRe; }
    return /^\s*(?:In\s+re|In\s+the\s+(?:Matter|Interest)\s+of|Matter\s+of|Estate\s+of|Ex\s+parte|Application\s+of|Adoption\s+of|Guardianship\s+of|Conservatorship\s+of|Custody\s+of|Will\s+of|Petition\s+of|Marriage\s+of|Accounting\s+of)\b/i;
  }

  const _NOM_CITE_RE = /^\s*,\s*\d{1,4}\s+[A-Z][A-Za-z0-9'’]*\.[A-Za-z0-9.'’]*(?:\s+[A-Z][A-Za-z0-9.'’]*){0,2}\s*\(\s*\d{1,3}\s+[A-Z][A-Za-z.'’]{0,15}(?:\s+[A-Z][A-Za-z.'’]{0,15})?\s*\)\s*\d{1,5}(?!\d)(?:\s*[-‐‑‒–—―−]\s*\d{1,5}(?!\d))?/;

  function _extendCiteForward(full, end) {
    let off = 0;

    const nm = full.slice(end).match(_NOM_CITE_RE);
    if (nm) off += nm[0].length;

    const pm = full.slice(end + off).match(/^\s*,?\s*\d{1,5}(?!\d)(?:\s*[-\u2010\u2011\u2012\u2013\u2014\u2015\u2212]\s*\d{1,5}(?!\d))?(?!\s+(?:[A-Za-z][A-Za-z.&']*(?![A-Za-z.&'])\s*){1,4}\d)/);
    if (pm && /\d/.test(pm[0])) off += pm[0].length;
    for (let i = 0; i < 12; i++) {
      const rest = full.slice(end + off);

      const dm = rest.match(/^\s*(?:\([A-Za-z]{1,3}\)|\[[A-Za-z]{1,3}\])/);
      if (dm) { off += dm[0].length; continue; }

      const nmx = rest.match(_NOM_CITE_RE);
      if (nmx) { off += nmx[0].length; continue; }

      const rm = rest.match(/^\s*,\s*\d+\s+(?!(?:N\.?\s*Y\.?\s*C\.?\s*R\.?\s*R|U\.?\s*S\.?\s*C(?:\.?\s*[AS])?|C\.?\s*F\.?\s*R|Stat)\.?\s)[A-Za-z][A-Za-z.'’\d ]*?\s+\d+(?![a-z])/);
      if (rm) { off += rm[0].length; continue; }
      const pmx = rest.match(/^\s*,\s*\d{1,5}(?!\d)(?:\s*[^\d\sA-Za-z,()\[\]]\s*\d{1,5}(?!\d))?(?![\s.]*[A-Za-z])/);
      if (pmx) { off += pmx[0].length; continue; }
      break;
    }

    const _courtParenTok = "(?:\\d{4}|Cir\\.|Ct\\.|App\\.|Div\\.|Dep'?t|Dept|Sup\\.|Super\\.|U\\.S\\.|[A-Z]\\.[A-Z]\\.)";
    const cm = full.slice(end + off).match(new RegExp(
      "^\\s*(?:\\((?=[^()]{0,70}" + _courtParenTok + ")[^()]{1,70}\\)|\\[(?=[^\\]]{0,70}" + _courtParenTok + ")[^\\]]{1,70}\\])", "i"
    ));
    if (cm) off += cm[0].length;
    return end + off;
  }

  function _extendCiteBackToCaseName(full, start) {
    let winStart = Math.max(0, start - 340);
    let pre = full.slice(winStart, start);

    const nl = pre.lastIndexOf("\n");
    if (nl !== -1) { winStart += nl + 1; pre = pre.slice(nl + 1); }
    const toks = [];
    const re = /\S+/g; let m;
    while ((m = re.exec(pre))) toks.push({ w: m[0], i: winStart + m.index });
    if (!toks.length) return start;
    let vIdx = -1;
    for (let t = 0; t < toks.length; t++) { const lw = toks[t].w.replace(/[^A-Za-z]/g, "").toLowerCase(); if (lw === "v" || lw === "vs") vIdx = t; }
    let firstTok = toks.length - 1, started = false;
    for (let t = toks.length - 1; t >= 0; t--) {
      const raw = toks[t].w;
      const lw = raw.replace(/[^A-Za-z']/g, "").toLowerCase();
      const isCapOrNum = /^["'(\[]*[A-Z0-9]/.test(raw);
      const inSecondParty = (vIdx !== -1 && t >= vIdx);

      if (!inSecondParty && /\d/.test(raw) && /[)\]][;,.]*$/.test(raw)) break;

      if (!inSecondParty && /;$/.test(raw)) break;

      if (!inSecondParty && /^\d+(?::\d+)?[.!?]["'’)\]]*$/.test(raw)) break;

      if (!inSecondParty && /:$/.test(raw) && !_CITE_CONN.has(lw)) break;
      if (inSecondParty) { firstTok = t; started = true; continue; }
      if (isCapOrNum || _CITE_CONN.has(lw)) { firstTok = t; started = true; continue; }

      if (lw === "") {
        if (/&/.test(raw) || /^["'(\[]/.test(raw)) { firstTok = t; started = true; continue; }
        break;
      }
      break;
    }
    if (!started) return start;
    const ftw = toks[firstTok].w.replace(/[^A-Za-z]/g, "").toLowerCase();
    const nextw = (firstTok + 1 < toks.length) ? toks[firstTok + 1].w.replace(/[^A-Za-z]/g, "").toLowerCase() : "";
    if (_CITE_LEADERS.has(ftw) && !((ftw === "in" && (nextw === "re" || nextw === "the")) || (ftw === "ex" && nextw === "parte"))) {
      if (firstTok + 1 < toks.length) firstTok++;
    }

    const headStr = toks.slice(firstTok, firstTok + 6).map(x => x.w).join(" ");
    const hasIntro = _captionLeadRe().test(headStr);
    if (vIdx === -1 && !hasIntro) return start;
    return toks[firstTok].i;
  }

  function _flexReporterRegex(core) {
    const s = String(core || "").trim().replace(/\s+/g, " ");
    if (!/\d/.test(s)) return null;
    let pat = "";
    for (const ch of s) {
      if (ch === " ") pat += "\\s+";
      else { pat += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); if (ch === ".") pat += "\\s*"; }
    }
    try { return new RegExp(pat); } catch (_) { return null; }
  }

  function trimLeadingProse(s) {
    s = String(s || "");
    const vm = s.match(/\svs?\.?\s/i);
    if (!vm) return s;
    const prefix = s.slice(0, vm.index);
    let lastEnd = -1, bm;

    const re = /(?<![A-Za-z'])([A-Za-z']*[a-z]{2})[.!?]["'’)\]]?\s+(?=[A-Z])/g;
    while ((bm = re.exec(prefix))) {

      const word = String(bm[1] || "").replace(/[^A-Za-z']/g, "").toLowerCase();
      if (word && _t6Abbrevs().has(word)) continue;
      lastEnd = bm.index + bm[0].length;
    }
    return lastEnd > 0 ? s.slice(lastEnd) : s;
  }

  let _t6Set = null;
  function _t6Abbrevs() {
    if (_t6Set) return _t6Set;
    let B = null;
    if (typeof require === "function") { try { B = require("./bluebook"); } catch (_) {} }
    if (!B && typeof window !== "undefined") B = window.OpusBluebook;
    try { if (B && typeof B.t6Abbreviations === "function") { _t6Set = B.t6Abbreviations(); return _t6Set; } } catch (_) {}
    return new Set();
  }

  const _AUTH_CORE_RE = /^\s*\d+\s+(?:N\.?\s*Y\.?\s*C\.?\s*R\.?\s*R|U\.?\s*S\.?\s*C(?:\.?\s*[AS])?|C\.?\s*F\.?\s*R|Stat)\.?\s/;
  function _isAuthorityRow(c, citeStr) {
    if (c.kind === "statute" || c.kind === "rule") return true;
    return !c.kind && _AUTH_CORE_RE.test(citeStr);
  }

  function _flexAuthorityRegex(s) {
    const esc = (ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const toks = s.split(/\s+/).filter(Boolean);
    if (!toks.length) return null;
    let pat = "";
    toks.forEach((tok, i) => {
      if (i > 0) pat += (/^§/.test(tok) || /§$/.test(toks[i - 1])) ? "\\s*" : "\\s+";
      for (const ch of tok) {
        if (ch === "(") pat += "\\s*";
        pat += esc(ch);
        if (ch === "." || ch === "§") pat += "\\s*";
      }
    });
    pat = pat.replace(/\\s\*$/, "");
    try { return new RegExp("(?<![A-Za-z0-9])" + pat + "(?![A-Za-z0-9]|[-.:][A-Za-z0-9])"); } catch (_) { return null; }
  }

  let _statutesLib = null;
  function _statutes() {
    if (_statutesLib) return _statutesLib;
    let S = null;
    if (typeof require === "function") { try { S = require("./statutes"); } catch (_) {} }
    if (!S && typeof window !== "undefined") S = window.Statutes;
    if (S && S.tailSpans) _statutesLib = S;
    return S && S.tailSpans ? S : null;
  }

  function _findTailSpan(full, c) {
    const S = _statutes();
    const flat = (t) => String(t || "").toLowerCase().replace(/\s+/g, "");
    const want = flat(c.citation), base = String(c.originalCitation || "").replace(/\s+/g, " ").trim().replace(/[,;]$/, "");
    if (!S || !want || base.length < 3 || flat(S.canonOf ? S.canonOf(base) : base) === want) return null;
    const re0 = _flexAuthorityRegex(base);
    if (!re0) return null;
    const re = new RegExp(re0.source, re0.flags.indexOf("g") >= 0 ? re0.flags : re0.flags + "g");
    let m, n = 0;
    while ((m = re.exec(full)) && n++ < 200) {
      if (!m[0]) { re.lastIndex++; continue; }
      for (const t of S.tailSpans(full, m.index + m[0].length, m[0])) if (flat(S.canonOf ? S.canonOf(t.cite) : t.cite) === want) return { start: t.start, end: t.end };
    }
    return null;
  }
  function _findAuthoritySpan(full, c) {
    try { const tail = _findTailSpan(full, c); if (tail) return tail; } catch (_) {}
    let best = null;
    const seen = new Set();
    for (const t of [c.originalCitation, c.citation, c.normalizedCitation]) {
      const s = String(t || "").replace(/\s+/g, " ").trim().replace(/[,;]$/, "");
      if (s.length < 3 || seen.has(s)) continue;
      seen.add(s);
      const re = _flexAuthorityRegex(s);
      const m = re && re.exec(full);
      if (!m) continue;
      const st = m.index, en = m.index + m[0].length;
      if (!best || st < best.start || (st === best.start && en > best.end)) best = { start: st, end: en };
    }
    if (!best) return null;

    const tm = full.slice(best.end).match(/^(?:\s?\((?:[A-Za-z]{1,5}|\d{1,3})\))+/);
    if (tm) best.end += tm[0].length;
    return best;
  }

  function findCitationSpan(full, c) {
    if (!full || !c) return null;
    const citeStr = (c.originalCitation || c.normalizedCitation || c.citation || "").trim();
    if (_isAuthorityRow(c, citeStr)) return _findAuthoritySpan(full, c);

    const coreM = citeStr.match(/\d+\s+[A-Za-z][A-Za-z.'’\d ]*?\s+\d+(?![a-z])/);
    const core = coreM ? coreM[0].trim() : "";

    const nameCands = [];
    if (core) {
      const idx = citeStr.indexOf(core);
      if (idx > 0) nameCands.push(citeStr.slice(0, idx).replace(/[,;\s]+$/, "").trim());
    }
    if (c.caseName) nameCands.push(String(c.caseName).trim());

    let start = -1, end = -1;

    for (const baseName of nameCands) {
      if (start !== -1) break;
      if (!baseName || baseName.length < 4) continue;
      const variants = [baseName];
      const noDot = baseName.replace(/\bv\.(\s)/g, "v$1");
      const withDot = baseName.replace(/\bv(\s)/g, "v.$1");
      if (noDot !== baseName) variants.push(noDot);
      if (withDot !== baseName) variants.push(withDot);
      for (const nameVar of variants) {
        if (start !== -1) break;
        let from = 0, ci;
        while ((ci = full.indexOf(nameVar, from)) !== -1) {
          if (!core) { start = ci; end = ci + nameVar.length; break; }
          const tail = full.slice(ci + nameVar.length, ci + nameVar.length + 30);
          const rgap = tail.indexOf(core);
          if (rgap !== -1) {

            const coreStart = ci + nameVar.length + rgap;
            const back = _extendCiteBackToCaseName(full, coreStart);

            start = (back < coreStart) ? Math.max(ci, back) : ci;
            end = coreStart + core.length;
            break;
          }
          from = ci + nameVar.length;
        }
      }
    }

    if (start === -1 && core && core.length >= 4) {
      const ri = full.indexOf(core);
      if (ri !== -1) { start = _extendCiteBackToCaseName(full, ri); end = ri + core.length; }
    }

    if (start === -1 && core && core.length >= 4) {
      const flex = _flexReporterRegex(core);
      if (flex) {
        const fm = flex.exec(full);
        if (fm) { start = _extendCiteBackToCaseName(full, fm.index); end = fm.index + fm[0].length; }
      }
    }

    if (start === -1) {
      for (const t of [citeStr, c.normalizedCitation, c.citation, c.caseName]) {
        const s = (t || "").trim(); if (s.length < 4) continue;
        const ri = full.indexOf(s); if (ri !== -1) { start = ri; end = ri + s.length; break; }
      }
    }
    if (start === -1) return null;

    end = _extendCiteForward(full, end);
    return { start: start, end: end };
  }

  function findCitationSpans(full, c) {
    if (!full || !c) return [];
    const out = [];
    let base = 0, guard = 0;
    while (base < full.length && guard++ < 64) {
      const s = findCitationSpan(full.slice(base), c);
      if (!s) break;
      out.push({ start: base + s.start, end: base + s.end });
      const next = base + Math.max(s.end, s.start + 1);
      if (next <= base) break;
      base = next;
    }
    return out;
  }

  function _shortLinkSrc() {
    return "\\b(?<![Vv]s?\\.?\\s{1,3})([A-Z][A-Za-z'’.\\-]+(?:\\s+(?:[A-Z][A-Za-z'’.\\-]+|of|the|and|for|by|&)){0,6}),\\s+(?:\\d{1,4}\\s+(?:" + _reporterAlt() + ")(?:\\s+(?:at\\s+)?\\d{1,4}(?:[-–]\\d+)?)?)";
  }

  const _REPORTER_CITE_SRC = "\\b\\d{1,4}\\s+(?!(?:U\\.?S\\.?C(?:\\.?[AS])?|U\\.?S\\.?C\\.?C\\.?A\\.?N|C\\.?F\\.?R)\\.?\\s)[A-Z][A-Za-z0-9.]*(?:\\s+[A-Z][A-Za-z0-9.]*){0,3}\\s+\\d{1,4}(?:[-–]\\d+)?(?:,\\s*\\d{1,4})?\\s*\\([^)]{0,45}?\\d{4}[a-z]?\\)";

  const _LEXIS_ARM_OLD = "(?:[A-Z][A-Za-z]*\\.?\\s*){0,4}LEXIS";
  const _LEXIS_ARM_NEW = "(?:[A-Z][A-Za-z]*(?![A-Za-z])\\.?\\s*){0,3}(?:[A-Z][A-Za-z]*(?![A-Za-z])\\.?\\s*|[A-Z][A-Za-z]*(?=LEXIS))?LEXIS";
  let _repAlt = null;
  function _reporterAlt() {
    if (_repAlt) return _repAlt;
    let C = null;
    if (typeof require === "function") { try { C = require("./citations"); } catch (_) {} }
    if (!C && typeof window !== "undefined") C = window.Citations;
    if (C && typeof C.reportersSource === "function") {
      const src = C.reportersSource();
      if (src) { _repAlt = src.split(_LEXIS_ARM_OLD).join(_LEXIS_ARM_NEW); return _repAlt; }
    }
    return "[A-Z][A-Za-z]*\\.[A-Za-z0-9.]*(?:\\s+[A-Z][A-Za-z]*\\.)*";
  }
  const LEADING_DISCOURSE_RE = /^(?:See\s+also\s+|See\s+e\.g\.,?\s+|See\s+|Cf\.\s+|Accord\s+|Compare\s+|But\s+see\s+|But\s+|Also\s+|E\.g\.,?\s+|e\.g\.,?\s+|In\s+(?!re\s))/;

  const SHORT_COMMON_RE = /^(?:See|Id|Ibid|E\.?g|State|People|Commonwealth|United|U\.S|City|County|Board|Commissioner|Comm'?r|Department|Dep't|Estate|Matter|Director|Secretary|Trustees?|Court|Plaintiff|Defendant|Section|Exhibit|Appendix|Table|Figure|Article|Rule|Chapter|Title|Page|Note|Paragraph|Para|Point|Part|Super|App|Div|Ct|Cir|Supp|Ann|Inc|Corp|Co|Ltd|LLC|LLP|L\.P|Ass'?n|Assocs?|Bros|Servs?|Grp)\.?$/i;

  function resolveShortFormIndex(rows, cite, name) {
    const cites = Array.isArray(rows) ? rows : [];
    const norm = (s) => String(s || "").replace(/\s+/g, " ");
    const hay = (c) => norm((c.originalCitation || "") + " | " + (c.citation || "") + " | " + (c.normalizedCitation || ""));
    const cn = norm(cite);
    const refs = [];
    let rm; const rre = /\d{1,4}\s+[A-Z][A-Za-z0-9.]*(?:\s+[A-Z][A-Za-z0-9.]*){0,3}(?:\s+(?:at\s+)?\d{1,4})?/g;
    while ((rm = rre.exec(cn)) !== null) {
      const full = rm[0].replace(/\s+at\s+/i, " ").trim();
      const volRep = full.replace(/\s+\d{1,4}$/, "").trim();
      refs.push(full);
      if (volRep && volRep !== full) refs.push(volRep);
    }
    const matches = (h, ref) => {
      const core = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      let re; try { re = new RegExp("(?<!\\d)" + core + "(?!\\d)"); } catch (_) { return false; }
      return re.test(h);
    };
    const surname = String(name || "").replace(/^(?:The|A|An)\s+/i, "").split(/[\s,]+/)[0] || "";
    let nameRe = null;
    if (surname.length > 2) { try { nameRe = new RegExp("\\b" + surname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"); } catch (_) { nameRe = null; } }
    let repOnly = -1;
    for (let i = 0; i < cites.length; i++) {
      const h = hay(cites[i]);
      if (refs.some(r => matches(h, r))) {
        if (!nameRe || nameRe.test(cites[i].caseName || "")) return i;
        if (repOnly < 0) repOnly = i;
      }
    }
    if (repOnly >= 0) return repOnly;
    if (nameRe) {
      let hit = -1;
      for (let i = 0; i < cites.length; i++) if (nameRe.test(cites[i].caseName || "")) { if (hit >= 0) { hit = -1; break; } hit = i; }
      if (hit >= 0) return hit;
    }
    return -1;
  }

  const _ID_CITE_SRC = "\\b(?:Id|Ibid)\\.(?:\\s+at\\s+\\d{1,4}(?:\\s*[-–]\\s*\\d{1,4})?)?";

  function findShortFormSpans(full, resolveIndex, fullSpans) {
    full = String(full || "");
    if (!full) return [];
    const resolve = typeof resolveIndex === "function" ? resolveIndex : function () { return -1; };
    const out = [];

    const repRe = new RegExp(_REPORTER_CITE_SRC, "g");
    let m;
    while ((m = repRe.exec(full)) !== null) {
      let start = m.index; const end = m.index + m[0].length;
      const cite = m[0].replace(/\s+/g, " ").trim();

      const before = full.slice(Math.max(0, start - 14), start);
      const idm = before.match(/(\bId\.(?:\s+at)?,?\s*)$/i);
      if (idm) start = start - idm[1].length;
      out.push({ start: start, end: end, cite: cite, name: "", ci: resolve(cite, "") });
    }
    const shortRe = new RegExp(_shortLinkSrc(), "g");
    while ((m = shortRe.exec(full)) !== null) {
      let name = m[1]; let off = 0;
      const dm = name.match(LEADING_DISCOURSE_RE);
      if (dm) { off = dm[0].length; name = name.slice(off); }
      const fw = name.replace(/^(?:The|A|An)\s+/i, "").split(/[\s,]+/)[0] || "";
      if (!name || SHORT_COMMON_RE.test(fw)) continue;
      const start = m.index + off, end = m.index + m[0].length;
      const cite = full.slice(start, end).replace(/\s+/g, " ").trim();
      out.push({ start: start, end: end, cite: cite, name: name, ci: resolve(cite, name) });
    }

    const idRe = new RegExp(_ID_CITE_SRC, "gi");
    while ((m = idRe.exec(full)) !== null) {
      const start = m.index, end = m.index + m[0].length;
      if (out.some(s => start < s.end && s.start < end)) continue;
      out.push({ start: start, end: end, cite: m[0].replace(/\s+/g, " ").trim(), name: "", ci: -1, idRef: true });
    }

    out.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    const merged = [];
    for (const s of out) {
      const last = merged[merged.length - 1];
      if (last && last.name && !s.name && s.start - last.end <= 3 && /^[\s,]*$/.test(full.slice(last.end, s.start))) {
        last.end = Math.max(last.end, s.end);
        last.cite = full.slice(last.start, last.end).replace(/\s+/g, " ").trim();
        if (last.ci < 0 && s.ci >= 0) last.ci = s.ci;
      } else {
        merged.push({ start: s.start, end: s.end, cite: s.cite, name: s.name, ci: s.ci, idRef: !!s.idRef });
      }
    }

    const anchors = [];
    for (const fs of (Array.isArray(fullSpans) ? fullSpans : [])) {
      if (fs && typeof fs.start === "number" && typeof fs.ci === "number" && fs.ci >= 0) anchors.push({ start: fs.start, ci: fs.ci });
    }
    for (const s of merged) if (!s.idRef && s.ci >= 0) anchors.push({ start: s.start, ci: s.ci });
    anchors.sort((a, b) => a.start - b.start);
    for (const s of merged) {
      if (!s.idRef || s.ci >= 0) continue;
      let ci = -1;
      for (const a of anchors) { if (a.start < s.start) ci = a.ci; else break; }
      s.ci = ci;
    }
    return merged;
  }

  function shortFormStyleRanges(full, fullSpans) {
    const text = String(full || "");
    if (!text) return [];
    const out = [];
    for (const s of findShortFormSpans(text, null, fullSpans)) {
      if (s.idRef) {

        const m = text.slice(s.start, s.end).match(/^(Id|Ibid)\.?/i);
        if (m) out.push({ start: s.start, end: s.start + m[0].length });
        continue;
      }
      if (s.name) {
        const at = text.indexOf(s.name, s.start);
        if (at >= 0 && at < s.end) out.push({ start: at, end: at + s.name.length });
      }
    }

    out.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const r of out) {
      const last = merged[merged.length - 1];
      if (last && r.start < last.end) continue;
      merged.push(r);
    }
    return merged;
  }

  return {
    findCitationSpan: findCitationSpan,
    shortFormStyleRanges: shortFormStyleRanges,
    findCitationSpans: findCitationSpans,
    findShortFormSpans: findShortFormSpans,
    resolveShortFormIndex: resolveShortFormIndex,
    trimLeadingProse: trimLeadingProse,
    LEADING_DISCOURSE_RE: LEADING_DISCOURSE_RE,
    SHORT_COMMON_RE: SHORT_COMMON_RE,
    _extendCiteForward: _extendCiteForward,
    _extendCiteBackToCaseName: _extendCiteBackToCaseName,
  };
});
