/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/redline.js. Do not edit. */
"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.Redline = api;
})(typeof window !== "undefined" ? window : null, function () {

  function myers(a, b) {
    const n = a.length, m = b.length, max = n + m;
    if (!max) return [];
    if (!n) return b.map((t) => ["+", t]);
    if (!m) return a.map((t) => ["-", t]);
    const off = max + 1;
    let v = new Int32Array(2 * max + 3);
    const trace = [];
    let done = false;
    for (let d = 0; d <= max && !done; d++) {
      trace.push(v.slice(off - d - 1, off + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[x] === b[y]) { x++; y++; }
        v[off + k] = x;
        if (x >= n && y >= m) { done = true; break; }
      }
    }
    const ops = [];
    let x = n, y = m;
    for (let d = trace.length - 1; d >= 0; d--) {
      const band = trace[d], at = (k) => band[k + d + 1];
      const k = x - y;
      const prevK = (k === -d || (k !== d && at(k - 1) < at(k + 1))) ? k + 1 : k - 1;
      const prevX = at(prevK), prevY = prevX - prevK;
      while (x > prevX && y > prevY) { ops.push(["=", a[x - 1]]); x--; y--; }
      if (d > 0) { if (x === prevX) { ops.push(["+", b[y - 1]]); y--; } else { ops.push(["-", a[x - 1]]); x--; } }
    }
    return ops.reverse();
  }

  function words(s) { return String(s || "").split(/(\s+)/).filter(Boolean); }

  function plain(s) {
    return String(s || "")
      .replace(/\[\[[^\]]*\]\] ?/g, "")
      .replace(/\*\*|__/g, "")
      .replace(/(^|[\s(])\*(?=\S)/g, "$1").replace(/(?<=\S)\*(?=[\s).,;:]|$)/g, "");
  }

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function opsHtml(ops) {
    let html = "", cur = "", type = null;
    const flush = () => {
      if (!cur) return;
      html += type === "-" ? "<del>" + esc(cur) + "</del>" : type === "+" ? "<ins>" + esc(cur) + "</ins>" : esc(cur);
      cur = "";
    };
    for (const [t, tok] of ops) { if (t !== type) { flush(); type = t; } cur += tok; }
    flush();
    return html;
  }

  function coalesce(ops) {
    const out = [];
    let i = 0;
    while (i < ops.length) {
      if (ops[i][0] === "=") { out.push(ops[i]); i++; continue; }
      let j = i, end = i;
      while (j < ops.length) {
        if (ops[j][0] !== "=") { end = j; j++; continue; }
        if (/^\s+$/.test(ops[j][1]) && j + 1 < ops.length && ops[j + 1][0] !== "=") { j++; continue; }
        break;
      }
      let del = "", ins = "";
      for (let k = i; k <= end; k++) {
        const t = ops[k][0], tok = ops[k][1];
        if (t === "-") del += tok; else if (t === "+") ins += tok; else { if (del) del += tok; if (ins) ins += tok; }
      }

      const d2 = del.replace(/\s+$/, ""), i2 = ins.replace(/\s+$/, "");
      const tail = del.length - d2.length && ins.length - i2.length ? del.slice(d2.length) : "";
      if (tail) { del = d2; ins = i2; }

      let head = "", foot = "";
      if (del && ins) {
        const edge = (s, k) => k <= 0 || k >= s.length || /\w/.test(s[k - 1]) !== /\w/.test(s[k]);
        let p = 0;
        while (p < del.length && p < ins.length && del[p] === ins[p]) p++;
        while (p > 0 && !(edge(del, p) && edge(ins, p))) p--;
        head = del.slice(0, p); del = del.slice(p); ins = ins.slice(p);
        let q = 0;
        while (q < del.length && q < ins.length && del[del.length - 1 - q] === ins[ins.length - 1 - q]) q++;
        while (q > 0 && !(edge(del, del.length - q) && edge(ins, ins.length - q))) q--;
        if (q) { foot = del.slice(del.length - q); del = del.slice(0, del.length - q); ins = ins.slice(0, ins.length - q); }
      }
      if (head) out.push(["=", head]);
      if (del) out.push(["-", del]);
      if (ins) out.push(["+", ins]);
      if (foot) out.push(["=", foot]);
      if (tail) out.push(["=", tail]);
      i = end + 1;
    }
    return out;
  }

  function redline(oldText, newText, opts) {
    const phrases = !!(opts && opts.phrases);
    const A = plain(oldText).replace(/\r\n?/g, "\n").split("\n");
    const B = plain(newText).replace(/\r\n?/g, "\n").split("\n");
    const pops = myers(A, B);
    const out = [];
    let deleted = 0, inserted = 0;
    const countWords = (s) => words(s).filter((w) => /\S/.test(w)).length;
    let i = 0;
    while (i < pops.length) {
      if (pops[i][0] === "=") { out.push({ html: esc(pops[i][1]), changed: false, kind: "same" }); i++; continue; }

      const gone = [], added = [];
      while (i < pops.length && pops[i][0] !== "=") { (pops[i][0] === "-" ? gone : added).push(pops[i][1]); i++; }
      const pairs = Math.min(gone.length, added.length);
      for (let p = 0; p < pairs; p++) {
        const ops = myers(words(gone[p]), words(added[p]));

        const kept = ops.filter(([t, tok]) => t === "=" && /\S/.test(tok)).length;
        const span = Math.max(countWords(gone[p]), countWords(added[p]), 1);
        if (kept === 0 || (span >= 6 && kept / span < 0.34)) {
          deleted += countWords(gone[p]); inserted += countWords(added[p]);
          out.push({ html: "<del>" + esc(gone[p]) + "</del>", changed: true, kind: "del" });
          out.push({ html: "<ins>" + esc(added[p]) + "</ins>", changed: true, kind: "ins" });
          continue;
        }
        for (const [t, tok] of ops) { if (/\S/.test(tok)) { if (t === "-") deleted++; else if (t === "+") inserted++; } }
        out.push({ html: opsHtml(phrases ? coalesce(ops) : ops), changed: true, kind: "edit" });
      }
      for (let p = pairs; p < gone.length; p++) { deleted += countWords(gone[p]); out.push({ html: "<del>" + esc(gone[p]) + "</del>", changed: true, kind: "del" }); }
      for (let p = pairs; p < added.length; p++) { inserted += countWords(added[p]); out.push({ html: "<ins>" + esc(added[p]) + "</ins>", changed: true, kind: "ins" }); }
    }
    return { paragraphs: out, deleted, inserted, same: deleted === 0 && inserted === 0 };
  }

  function inline(oldText, newText) {
    const norm = (s) => String(s == null ? "" : s).replace(/\r\n?/g, "\n");
    return opsHtml(myers(fineWords(norm(oldText)), fineWords(norm(newText)))).replace(/\n/g, "<br>");
  }

  const LEAD = /^[("'“‘[]+/;
  const TRAIL = /[.,;:!?)\]"'”’]+$/;
  function fineWords(s) {
    const out = [];
    for (const chunk of words(s)) {
      if (/^\s/.test(chunk)) { out.push(chunk); continue; }
      let core = chunk;
      const lead = (core.match(LEAD) || [""])[0];
      core = core.slice(lead.length);
      const trail = (core.match(TRAIL) || [""])[0];
      core = core.slice(0, core.length - trail.length);
      if (lead) out.push(lead);
      if (core) out.push(core);
      if (trail) out.push(trail);
    }
    return out;
  }

  function hunks(paragraphs, context) {
    const list = Array.isArray(paragraphs) ? paragraphs : [];
    const ctx = context == null ? 5 : Math.max(0, context | 0);
    const keep = new Array(list.length).fill(false);
    let any = false;
    for (let i = 0; i < list.length; i++) {
      if (!list[i] || !list[i].changed) continue;
      any = true;
      for (let k = Math.max(0, i - ctx); k <= Math.min(list.length - 1, i + ctx); k++) keep[k] = true;
    }
    if (!any) return [];
    const out = [];
    let no = 0, cur = null, skipped = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i] || {};
      const kind = p.kind || (p.changed ? "edit" : "same");
      const n = kind === "del" ? 0 : ++no;
      if (!keep[i]) { if (cur) { out.push(cur); cur = null; } skipped++; continue; }
      if (!cur) { cur = { skipped, rows: [], after: 0 }; skipped = 0; }
      cur.rows.push({ no: n, html: p.html || "", kind });
    }
    if (cur) out.push(cur);
    if (out.length) out[out.length - 1].after = skipped;
    return out;
  }

  return { myers, words, fineWords, plain, redline, inline, hunks };
});
