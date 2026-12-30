/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/analysis-edits.js. Do not edit. */
"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.AnalysisEdits = api;
})(typeof window !== "undefined" ? window : null, function () {

  const EDIT_RE = /(?:\bEDIT\s*:\s*)?<<\s*old\s*>>([\s\S]*?)<<\s*new\s*>>([\s\S]*?)<<\s*end\s*>>/gi;

  const EDIT_INNER_RE = /\bEDIT\s*:\s*<<(?!\s*(?:old|new|end)\s*>>)((?:[^>]|>(?!>))*)>>([\s\S]*?)<<\s*end\s*>>/gi;

  const PARTIAL_RE = /(?:\bEDIT\s*:\s*)?<<[\s\S]*$/i;
  const LONE_EDIT = /\bEDIT\s*:\s*$/i;

  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }

  function splitLine(line) {
    const edits = [];
    const take = (_, a, b) => {

      if (MARKER_IN.test(a) || MARKER_IN.test(b)) return " ";
      const find = unwrap(bare(a)), replace = unwrap(bare(b));
      if (find && find !== replace) edits.push({ find, replace });
      return " ";
    };
    let text = String(line == null ? "" : line).replace(EDIT_RE, take).replace(EDIT_INNER_RE, take);
    text = text.replace(PARTIAL_RE, "").replace(LONE_EDIT, "");
    return { text: text.replace(/\s+$/, ""), edits };
  }

  const MARKER_IN = /<<\s*(?:old|new|end)\s*>>/i;
  function bare(s) {
    return clean(String(s == null ? "" : s).replace(/<<[ \t]*/g, "").replace(/[ \t]*>>/g, ""));
  }

  function unwrap(s) {
    const m = /^["\u201c]([\s\S]*)["\u201d]$/.exec(s);
    return m && !/["\u201c\u201d]/.test(m[1]) ? m[1].trim() : s;
  }

  function norm(s, opts) {
    const marks = !!(opts && opts.marks);
    const str = String(s == null ? "" : s);
    let n = "";
    const pos = [];
    let i = 0;
    while (i < str.length) {
      const c = str[i];
      if (marks) {
        const h = /^\[\[H[1-6]\]\]\s*/.exec(str.slice(i, i + 12));
        if (h) { i += h[0].length; continue; }
        if (c === "*" || (c === "_" && str[i + 1] === "_")) { i += (str[i + 1] === c) ? 2 : 1; continue; }
      }
      if (/\s/.test(c)) {
        const at = i;
        while (i < str.length && /\s/.test(str[i])) i++;
        if (n && n[n.length - 1] !== " ") { n += " "; pos.push(at); }
        continue;
      }
      if (c === "\u2018" || c === "\u2019" || c === "`") { n += "'"; pos.push(i); i++; continue; }
      if (c === "\u201c" || c === "\u201d") { n += '"'; pos.push(i); i++; continue; }
      if (/[\u2010-\u2015\u2212]/.test(c)) { n += "-"; pos.push(i); i++; continue; }

      if (c === "v" && str[i + 1] === "." && /\s/.test(str[i - 1] || "") && /\s/.test(str[i + 2] || "")) { n += "v"; pos.push(i); i += 2; continue; }
      n += c; pos.push(i); i++;
    }
    return { n, pos };
  }

  function locate(raw, find, opts) {
    const s = String(raw == null ? "" : raw);
    const f = String(find == null ? "" : find);
    if (!f.trim()) return null;
    const exact = s.indexOf(f);
    if (exact >= 0) return { start: exact, end: exact + f.length };
    const h = norm(s, opts);
    const t = norm(f, opts).n.trim();
    if (!t) return null;
    const at = h.n.indexOf(t);
    if (at < 0) return null;

    let start = at > 0 ? h.pos[at - 1] + 1 : 0;
    while (start < h.pos[at] && /\s/.test(s[start])) start++;
    const last = at + t.length - 1;

    let end = last + 1 < h.pos.length ? h.pos[last + 1] : s.length;
    while (end > start + 1 && /\s/.test(s[end - 1])) end--;
    return { start, end };
  }
  function contains(raw, text, opts) { return !!locate(raw, text, opts); }

  function replaceIn(raw, find, replace, opts) {
    const s = String(raw == null ? "" : raw);
    const at = locate(s, find, opts);
    if (!at) return null;
    let rep = String(replace == null ? "" : replace);
    if (opts && typeof opts.style === "function") { try { rep = String(opts.style(rep)); } catch (_) {} }
    let before = s.slice(0, at.start), after = s.slice(at.end);

    if (!rep && / $/.test(before) && /^ /.test(after)) after = after.slice(1);
    return before + rep + after;
  }

  const PLACE_CTX = 40;
  function placeFrom(before, after, at) {
    const a = String(before == null ? "" : before), b = String(after == null ? "" : after);
    if (a === b) return null;
    const maxP = at ? Math.max(0, Math.min(at.start, a.length)) : a.length;
    let p = 0;
    while (p < maxP && p < b.length && a[p] === b[p]) p++;
    const maxS = Math.min(at ? Math.max(0, a.length - Math.max(at.end, p)) : a.length - p, a.length - p, b.length - p);
    let n = 0;
    while (n < maxS && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    const start = p, end = b.length - n;
    const put = b.slice(start, end), old = a.slice(p, a.length - n);
    let nth = 0, total = 0;
    if (put) { let i = -1; while ((i = b.indexOf(put, i + 1)) >= 0) { if (i < start) nth++; total++; } }
    return { put, old, before: b.slice(Math.max(0, start - PLACE_CTX), start), after: b.slice(end, end + PLACE_CTX), nth, total };
  }

  function locatePlace(raw, place) {
    if (!place) return null;
    const s = String(raw == null ? "" : raw);
    const put = String(place.put || ""), b = String(place.before || ""), a = String(place.after || "");
    if (!put) {

      const j = b + a;
      if (!j) return s ? null : { start: 0, end: 0 };
      const i = s.indexOf(j);
      if (i < 0 || s.indexOf(j, i + 1) >= 0) return null;
      return { start: i + b.length, end: i + b.length };
    }
    const all = [];
    let i = -1;
    while ((i = s.indexOf(put, i + 1)) >= 0) all.push(i);
    if (!all.length) return null;
    const fits = all.filter((x) => s.slice(Math.max(0, x - b.length), x) === b && s.slice(x + put.length, x + put.length + a.length) === a);
    let x = -1;
    if (fits.length === 1) x = fits[0];
    else if (all.length === 1) x = all[0];
    else if (all.length === Number(place.total) && place.nth >= 0 && place.nth < all.length) x = all[place.nth];
    return x < 0 ? null : { start: x, end: x + put.length };
  }

  function undoIn(raw, place) {
    const s = String(raw == null ? "" : raw);
    const at = locatePlace(s, place);
    return at ? s.slice(0, at.start) + String(place.old || "") + s.slice(at.end) : null;
  }

  const BLOCK = /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|TD|TR|TABLE|UL|OL|SECTION|ARTICLE)$/;
  function blockOf(node, root) {
    let p = node.parentNode;
    while (p && p !== root) { if (p.nodeType === 1 && BLOCK.test(p.tagName)) return p; p = p.parentNode; }
    return root;
  }

  function domText(root) {
    const doc = root.ownerDocument;
    const walker = doc.createTreeWalker(root, 4 );
    let text = "";
    const map = [];
    let lastBlock = null, n;
    while ((n = walker.nextNode())) {
      const b = blockOf(n, root);
      if (lastBlock && b !== lastBlock) { text += "\n"; map.push(null); }
      lastBlock = b;
      const v = n.nodeValue || "";
      for (let i = 0; i < v.length; i++) map.push([n, i]);
      text += v;
    }
    return { text, map };
  }
  function domContains(root, find) { return !!(root && locate(domText(root).text, find)); }

  function applyInElement(root, find, replace, note) {
    if (!root) return false;
    const { text, map } = domText(root);
    const at = locate(text, find);
    if (!at) return false;
    let s = at.start, e = at.end - 1;
    while (s <= e && !map[s]) s++;
    while (e >= s && !map[e]) e--;
    if (s > e) return false;
    const doc = root.ownerDocument;
    const range = doc.createRange();
    try {
      range.setStart(map[s][0], map[s][1]);
      range.setEnd(map[e][0], map[e][1] + 1);
    } catch (_) { return false; }
    range.deleteContents();
    const rep = String(replace == null ? "" : replace);
    if (rep) range.insertNode(doc.createTextNode(rep));
    try { root.normalize(); } catch (_) {}
    if (!rep) {

      const w = doc.createTreeWalker(root, 4);
      let t;
      while ((t = w.nextNode())) if (/ {2,}/.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/ {2,}/g, " ");
    }
    if (note && typeof note === "object") {
      let place = null;
      try { place = placeFrom(text, domText(root).text, at); } catch (_) { place = null; }
      note.place = place && place.old.indexOf("\n") < 0 ? place : null;
    }
    return true;
  }

  function undoInElement(root, place) {
    if (!root || !place) return false;
    const { text, map } = domText(root);
    const at = locatePlace(text, place);
    if (!at) return false;
    const doc = root.ownerDocument;
    const range = doc.createRange();
    const old = String(place.old || "");
    try {
      if (at.end > at.start) {
        let s = at.start, e = at.end - 1;
        while (s <= e && !map[s]) s++;
        while (e >= s && !map[e]) e--;
        if (s > e) return false;
        range.setStart(map[s][0], map[s][1]);
        range.setEnd(map[e][0], map[e][1] + 1);
        range.deleteContents();
      } else {

        let k = at.start;
        if (map[k]) range.setStart(map[k][0], map[k][1]);
        else if (k > 0 && map[k - 1]) range.setStart(map[k - 1][0], map[k - 1][1] + 1);
        else if (!map.length) range.setStart(root, 0);
        else return false;
        range.collapse(true);
      }
    } catch (_) { return false; }
    if (old) range.insertNode(doc.createTextNode(old));
    try { root.normalize(); } catch (_) {}
    return true;
  }

  return { splitLine, norm, locate, contains, replaceIn, placeFrom, locatePlace, undoIn, domText, domContains, applyInElement, undoInElement };
});
