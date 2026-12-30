/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/analysis-panels.js. Do not edit. */
"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.AnalysisPanels = api;
})(typeof window !== "undefined" ? window : null, function () {
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

  const KINDS = {

    accuracy:  { fg: "#1d4ed8", bg: "#eff6ff", rule: "#93c5fd" },
    gaps:      { fg: "#b45309", bg: "#fffbeb", rule: "#fcd34d" },
    authority: { fg: "#4338ca", bg: "#eef2ff", rule: "#a5b4fc" },
    suggested: { fg: "#0f766e", bg: "#f0fdfa", rule: "#5eead4" },
    other:     { fg: "#334155", bg: "#f8fafc", rule: "#cbd5e1" },
  };
  function kindOf(label) {
    const l = String(label || "").toLowerCase();
    if (/suggest/.test(l)) return "suggested";
    if (/authorit|citation/.test(l)) return "authority";
    if (/gap|risk|counter/.test(l)) return "gaps";
    if (/accura|misstat|law/.test(l)) return "accuracy";
    return "other";
  }

  function toneOf(text) {
    const t = String(text || "").toLowerCase();
    if (/\b(not ready|not yet ready|needs? (work|revision|substantial|significant|attention)|not file|do not file|weak|unsupported|unsound|fails?|major (problems?|issues?|gaps?)|serious (problems?|issues?|gaps?)|significant (problems?|issues?|gaps?)|mostly sound with gaps|with gaps)\b/.test(t)) return "amber";
    if (/\b(ready to file|ready|sound|solid|strong|well supported|well-supported)\b/.test(t)) return "green";
    return "blue";
  }

  const PURPLE = { bg: "#f5f3ff", border: "#c4b5fd", fg: "#6d28d9" };
  const TONES = {
    green: { bg: "#f0fdf4", border: "#86efac", fg: "#15803d" },
    amber: { bg: "#fffbeb", border: "#fcd34d", fg: "#b45309" },
    blue:  { bg: "#eff6ff", border: "#93c5fd", fg: "#1d4ed8" },
  };

  const NEEDS = /\b(does not support|doesn't support|do not support|not support|no support|misstat\w*|misquot\w*|misparaphras\w*|misdescri\w*|misrepresent\w*|miscit\w*|overstat\w*|mischaracteri\w*|misread\w*|misappl\w*|incorrect\w*|inaccura\w*|wrong\w*|could not (be )?(verif|confirm)\w*|cannot (be )?(verif|confirm)\w*|not (found|located) in|unverified|cannot carry|can't carry|does not hold|doesn't hold|off point|inapposite|nothing to do with|not on point|reversed|overruled|abrogated|superseded|problem\w*|fails? to)\b/i;
  const OK = /\b(checks out|supports|supported|confirmed|correctly|accurately|squarely|holds that|is on point|verified)\b/i;
  const VERIFY = /\[general knowledge, verify\]|\bVERIFY\b/;
  function markFor(kind, text) {
    if (kind !== "authority" && kind !== "suggested") return "";
    if (kind === "suggested") return VERIFY.test(text) ? mark("Verify", "#6d28d9") : "";
    if (NEEDS.test(text)) return mark("Needs attention", "#b45309");
    if (VERIFY.test(text)) return mark("Verify", "#6d28d9");
    if (OK.test(text)) return mark("Checks out", "#15803d");
    return "";
  }
  function mark(label, color) {
    return '<span style="flex:0 0 auto;font-size:12px;font-weight:700;color:' + color + ';white-space:nowrap;">' + label + "</span>";
  }

  function panel(kind, inner, markHtml) {
    const k = KINDS[kind] || KINDS.other;
    const head = markHtml
      ? '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;"><div style="flex:1 1 auto;min-width:0;">' + inner + "</div>" + markHtml + "</div>"
      : inner;
    return '<div class="an-panel" style="margin:0 0 8px;padding:8px 11px;border:1px solid #e2e8f0;border-left:3px solid ' + k.rule +
      ';border-radius:8px;background:#fff;line-height:1.55;color:#1e293b;">' + head + "</div>";
  }

  function bulletInner(text) {
    const m = String(text).match(/^\*\*([^*]+)\*\*\s*[:.]?\s*([\s\S]*)$/);

    if (m && m[2]) return '<div style="color:#0f172a;margin-bottom:2px;"><strong>' + inline(m[1]) + "</strong></div><div>" + inline(m[2]) + "</div>";
    return inline(text);
  }
  function sectionHead(kind, label) {
    const k = KINDS[kind] || KINDS.other;
    return '<div class="an-h" style="display:flex;align-items:center;gap:8px;margin:14px 0 7px;">' +
      '<span style="display:inline-block;padding:1px 7px;border-radius:3px;border:1px solid ' + k.rule + ";background:" + k.bg + ";color:" + k.fg +
      ';font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;">' + inline(label) + "</span>" +
      '<span style="flex:1 1 auto;height:1px;background:#e2e8f0;"></span></div>';
  }
  function topHead(label) {
    return '<div class="an-top" style="font-size:12px;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:.04em;margin:18px 0 8px;padding-bottom:4px;border-bottom:1px solid #0f172a;">' + esc(label) + "</div>";
  }
  function pointHead(label) {
    return '<div class="an-point" style="margin:16px 0 8px;padding:7px 11px;border-radius:8px;background:#f1f5f9;border:1px solid #e2e8f0;font-weight:700;color:#0f172a;">' + inline(label) + "</div>";
  }
  function bottomLine(rest) {
    const tone = PURPLE;
    return '<div class="an-bottomline" style="margin:0 0 12px;padding:10px 13px;border:1px solid ' + tone.border + ";background:" + tone.bg +
      ';border-radius:8px;line-height:1.55;color:#1e293b;"><span style="font-weight:700;color:' + tone.fg + ';">Bottom line:</span> ' + inline(rest) + "</div>";
  }

  const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
  function lib(name, file) {
    if (typeof window !== "undefined" && window[name]) return window[name];
    try { return typeof require === "function" ? require(file) : null; } catch (_) { return null; }
  }

  function editHtml(e, fix) {
    const R = lib("Redline", "./redline.js");
    let diff = R && R.inline ? R.inline(e.find, e.replace) : "<del>" + esc(e.find) + "</del> <ins>" + esc(e.replace) + "</ins>";
    diff = diff.replace(/<del>/g, '<del style="color:#b91c1c;text-decoration:line-through;">')
      .replace(/<ins>/g, '<ins style="color:#0f766e;background:#ccfbf1;text-decoration:none;">');
    return '<div class="an-edit"' + (fix ? ' data-label="Fix"' : "") + ' data-find="' + escAttr(e.find) + '" data-replace="' + escAttr(e.replace) + '" style="margin-top:8px;padding:7px 9px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;display:flex;gap:10px;align-items:flex-start;">' +
      '<div class="an-edit-diff" style="flex:1 1 auto;min-width:0;line-height:1.5;font-size:13px;">' + diff + "</div>" +
      '<button type="button" class="an-apply" style="flex:0 0 auto;font:600 12px inherit;font-family:inherit;padding:4px 10px;border:1px solid #0f766e;border-radius:8px;background:#fff;color:#0f766e;cursor:pointer;"' + (fix ? ' data-tooltip="Make this correction in the text"' : "") + ">" + (fix ? "Fix" : "Apply") + "</button></div>";
  }

  const CASE_CORE = /(\d{1,4})\s+([A-Z][A-Za-z0-9.' ]{0,28}?[A-Za-z0-9.])\s+(\d{1,8})(?![0-9])/;
  const plainOf = (s) => String(s == null ? "" : s).replace(/\*\*/g, "").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2").replace(/\s+/g, " ").trim();

  function caseLead(firstText) {
    const m = /^\*\*([^*]+)\*\*/.exec(String(firstText || ""));
    return m ? plainOf(m[1]).replace(/[.:;,]+$/, "") : "";
  }

  function caseNeedle(cite) {
    const m = CASE_CORE.exec(String(cite || ""));
    return m ? m[1] + " " + m[2] + " " + m[3] : String(cite || "");
  }

  function caseNeedles(cite) {
    const own = caseNeedle(cite), m = /(\d{1,4})\s+([A-Z][A-Za-z0-9.' ]{0,28}?[A-Za-z0-9.])\s+(\d{1,8})(?![0-9A-Za-z])/.exec(String(cite || ""));
    if (!m) return [own];
    const plain = m[2].replace(/\./g, " ").replace(/\s+/g, " ").trim();
    const joined = plain.replace(/\b([A-Z]) (?=[A-Z]\b|\d)/g, "$1").replace(/\b([A-Z]) (?=[A-Z]\d)/g, "$1");
    const dotted = joined.replace(/([A-Z]+)(?=\d|\b)(?![a-z])|([A-Z][a-z]+)/g, (w, caps) => (caps ? caps.split("").join(".") + "." : w + "."));
    return [m[2], plain, joined, dotted, dotted.replace(/\.(?=\d)/g, ". ")].filter((r, i, all) => r && all.indexOf(r) === i).map((r) => m[1] + " " + r + " " + m[3]);
  }

  function sameCaseNeedles(cite) {
    const s = String(cite || ""), ad = /\bApp\.?\s?Div\.?(?=\s?(?:[23]d\s)?\s?\d)/;
    return caseNeedles(s).concat(ad.test(s) ? caseNeedles(s.replace(ad, "AD").replace(/\bAD (?=[23]d)/, "AD")) : []);
  }

  const DIGITS = "0123456789".split("");
  const hasCite = (has, n) => !!has(n) && (!/^\d.*\d$/.test(n) || !DIGITS.some((d) => has(n + d) || has(d + n)));

  function caseIn(has, box) {
    const edits = box.__anMade || [];
    if (edits.some((e) => e && e.replace && has(e.replace))) return true;
    return box.getAttribute("data-fix") !== "1" && caseNeedles(box.getAttribute("data-cite") || "").some((n) => hasCite(has, n));
  }
  const BTN_STYLE = "flex:0 0 auto;font:600 12px inherit;font-family:inherit;padding:4px 10px;border:1px solid #0f766e;border-radius:8px;background:#fff;color:#0f766e;cursor:pointer;";
  function caseHtml(cite, why) {
    return '<div class="an-case" data-cite="' + escAttr(cite) + '" data-why="' + escAttr(why) + '" style="margin-top:8px;display:flex;gap:10px;align-items:center;justify-content:flex-end;">' +
      '<button type="button" class="an-case-apply" data-tooltip="Have the assistant work this authority into the text where it belongs" style="' + BTN_STYLE + '">Apply</button></div>';
  }

  function fixHtml(cite, why) {
    return '<div class="an-case an-fix" data-fix="1" data-cite="' + escAttr(cite) + '" data-why="' + escAttr(why) + '" style="margin-top:8px;display:flex;gap:10px;align-items:center;justify-content:flex-end;">' +
      '<button type="button" class="an-case-apply" data-tooltip="Have the assistant read the authority and correct the text by it" style="' + BTN_STYLE + '">Fix</button></div>';
  }

  const JUDGMENT = /\b(for the attorney|for counsel|attorney'?s (own )?(call|choice|decision|judgment)|counsel'?s (call|choice|decision|judgment)|judgment call|(attorney|counsel) (should|must|needs to|has to) decide|a strategic (call|choice|decision))\b/i;

  const EDIT_MARK = "\u0000edit:";

  const SECTION_LABEL = /^(legal accuracy( and gaps)?|gaps and risks|authority( support)?|relevance( to the matter)?|clarity( and structure)?|suggested (authorities|cases)|holistic read.*)$/i;
  const TOP_LABEL = /^(OVERALL|POINT[\s-]?BY[\s-]?POINT|SUGGESTED (CASES|AUTHORITIES))\s*:?$/i;

  function render(text, opts) {
    const o = opts || {};

    const E = lib("AnalysisEdits", "./analysis-edits.js");
    const edits = [];
    const lines = [];
    for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
      if (!E || !/<<|\bEDIT\s*:/i.test(raw)) { lines.push(raw); continue; }
      const sp = E.splitLine(raw);
      const rest = sp.text.replace(/^\s*[-*\u2022]\s*$/, "");
      if (rest.trim()) lines.push(rest);
      if (o.edits) for (const e of sp.edits) { lines.push(EDIT_MARK + edits.length); edits.push(e); }
    }
    let html = "";
    let kind = "other";
    let inPoints = false;
    const isBullet = (s) => /^[-*\u2022]\s+/.test(s);

    let pending = null;
    const flush = () => {
      if (!pending) return;
      const p = pending; pending = null;
      let inner = p.inner;
      if (p.items.length) inner += '<ul style="margin:6px 0 0;padding-left:20px;">' + p.items.map((b) => '<li style="margin:0 0 4px;">' + inline(b) + "</li>").join("") + "</ul>";
      for (const x of (p.extra || [])) inner += '<div style="margin-top:6px;">' + inline(x) + "</div>";

      const fix = p.kind === "authority" && NEEDS.test(p.markText);
      for (const e of (p.edits || [])) inner += editHtml(e, fix);

      if (fix && o.cases && !(p.edits || []).length && !JUDGMENT.test(p.markText)) inner += fixHtml(caseLead(p.firstText), plainOf(p.markText).slice(0, 2000));

      if (o.cases && p.kind === "suggested") { const cite = caseLead(p.firstText); if (cite) inner += caseHtml(cite, plainOf(p.markText).slice(0, 2000)); }
      html += panel(p.kind, inner, markFor(p.kind, p.markText));
    };
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].indexOf(EDIT_MARK) === 0) {

        const e = edits[Number(lines[i].slice(EDIT_MARK.length))];
        if (!pending) pending = { kind, inner: "", items: [], extra: [], edits: [], firstText: "", markText: "", para: true, bullet: false, cont: true, lastText: "" };
        (pending.edits || (pending.edits = [])).push(e);
        continue;
      }
      let line = lines[i].trim();
      if (!line) continue;

      if (/^([-*_]\s*){3,}$/.test(line)) continue;
      const hm = line.match(/^#{1,6}\s+(.+)$/);
      if (hm) line = "**" + hm[1].replace(/\*\*/g, "").trim() + "**";
      if (/^bottom line\s*:/i.test(line)) { flush(); html += bottomLine(line.replace(/^bottom line\s*:\s*/i, "")); continue; }
      if (TOP_LABEL.test(line)) {
        const label = line.replace(/:$/, "");
        flush();
        inPoints = /POINT/i.test(label);
        kind = /SUGGEST/i.test(label) ? "suggested" : "other";
        html += topHead(label);
        continue;
      }

      const sub = line.match(/^\*([^*]{1,60}):?\*:?$/);
      if (sub && /:\*?:?$/.test(line)) {
        flush();
        html += '<div class="an-sub" style="margin:8px 0 6px 2px;font-size:12.5px;font-style:italic;color:#64748b;">' + esc(sub[1].replace(/:$/, "")) + "</div>";
        continue;
      }
      const boldOnly = line.match(/^\*\*([^*]+)\*\*:?\s*$/);

      const shortLabel = !boldOnly && line.length <= 46 && /:$/.test(line) && !/\s\*\*/.test(line) && SECTION_LABEL.test(line.replace(/:$/, "").trim()) ? line.replace(/:$/, "") : null;
      const label = boldOnly ? boldOnly[1].replace(/:$/, "").trim() : shortLabel;
      if (label) {
        flush();
        if (SECTION_LABEL.test(label) || !(o.points || inPoints)) {
          kind = kindOf(label);
          html += sectionHead(kind, label);
        } else {
          kind = "other";
          html += pointHead(label);
        }
        continue;
      }

      const separate = kind === "authority" || kind === "suggested";
      const indented = /^(\s{2,}|\t)/.test(lines[i]) && !!pending;
      if (isBullet(line)) {
        const body = line.replace(/^[-*\u2022]\s+/, "");
        const boldLead = /^\*\*[^*]+\*\*/.test(body);
        const joins = pending && pending.para && !pending.cont &&
          (!separate || (/:$/.test(pending.lastText) && !boldLead));
        if (joins) { pending.items.push(body); pending.markText += " " + body; continue; }
        flush();
        pending = { kind, inner: bulletInner(body), items: [], extra: [], firstText: body, markText: body, para: false, bullet: true, cont: false, lastText: body };
        continue;
      }

      const continues = separate && pending && !/^\*\*/.test(line) && (pending.bullet || /^\*\*/.test(pending.firstText || ""));
      if (pending && (indented || continues)) {
        pending.extra.push(line);
        pending.markText += " " + line;
        pending.cont = true;
        pending.lastText = line;
        continue;
      }
      flush();
      pending = { kind, inner: inline(line), items: [], extra: [], firstText: line, markText: line, para: true, bullet: false, cont: false, lastText: line };
    }
    flush();
    return html;
  }

  const RED_STYLE = "flex:0 0 auto;font:600 12px inherit;font-family:inherit;padding:4px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#334155;cursor:pointer;white-space:nowrap;";
  const COL_STYLE = "flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:6px;";

  const ROW_STYLE = "flex:0 0 auto;display:flex;align-items:center;gap:6px;";
  const UNDO_STYLE = "flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#334155;cursor:pointer;";
  const UNDO_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
  const UNDO_TIP = "Undo this change";
  const UNDO_GONE = "The text has changed since. It cannot be undone here";
  const NOTE_UNDER = "flex:0 0 auto;max-width:200px;text-align:right;font-size:12px;line-height:1.4;color:#b45309;white-space:normal;overflow-wrap:anywhere;";
  const undoKey = (box) => box.classList.contains("an-case")
    ? "case\u0001" + (box.getAttribute("data-fix") === "1" ? "fix" : "apply") + "\u0001" + (box.getAttribute("data-cite") || "") + "\u0001" + (box.getAttribute("data-why") || "")
    : "edit\u0001" + (box.getAttribute("data-find") || "") + "\u0001" + (box.getAttribute("data-replace") || "");
  const undoMem = (container) => container.__anUndoMem || (container.__anUndoMem = new Map());
  function dropUndoButton(box) {
    if (!box) return;
    const u = box.querySelector(".an-undo"); if (u) u.remove();
    const row = box.querySelector(".an-btnrow");
    if (row) { while (row.firstChild) row.parentNode.insertBefore(row.firstChild, row); row.remove(); }
  }
  function addUndoButton(box, icon) {
    if (!box) return null;
    const main = box.querySelector(".an-apply, .an-case-apply");
    if (!main) return null;
    dropUndoButton(box);
    const doc = box.ownerDocument;
    const b = doc.createElement("button");
    b.type = "button"; b.className = "an-undo";
    b.innerHTML = icon || UNDO_ICON;
    b.setAttribute("data-tooltip", UNDO_TIP);
    b.setAttribute("aria-label", UNDO_TIP);
    b.style.cssText = UNDO_STYLE;
    const row = doc.createElement("div");
    row.className = "an-btnrow"; row.style.cssText = ROW_STYLE;
    const red = box.querySelector(".an-redbtn");
    if (red) { red.parentNode.insertBefore(row, red); row.appendChild(red); }
    else {
      let col = box.querySelector(".an-btncol");
      if (!col) {
        col = doc.createElement("div");
        col.className = "an-btncol"; col.style.cssText = COL_STYLE;
        main.parentNode.insertBefore(col, main);
        col.appendChild(main);
      }
      col.appendChild(row);
    }
    row.appendChild(b);
    return b;
  }

  function undoRefused(box, words) {
    const b = box.querySelector(".an-undo");
    if (b) { b.disabled = true; b.style.cssText = UNDO_STYLE + "opacity:.5;cursor:default;"; }
    const isCase = box.classList.contains("an-case");
    const cls = isCase ? "an-case-note" : "an-edit-note";
    let note = box.querySelector("." + cls);
    if (note) note.remove();
    note = box.ownerDocument.createElement("span");
    note.className = cls;
    note.setAttribute("role", "status");
    note.style.cssText = NOTE_UNDER;
    note.textContent = String(words || UNDO_GONE);
    (box.querySelector(".an-btncol") || box).appendChild(note);
    box.setAttribute("data-undo", "refused");
  }

  function doneButtons(container, box) {
    if (!container || !box || box.getAttribute("data-state") !== "done") return;
    const kept = container.__anUndoMem ? container.__anUndoMem.get(undoKey(box)) : null;
    if (!kept) return;
    const isCase = box.classList.contains("an-case");
    if (isCase && kept.edits && !box.__anMade) box.__anMade = kept.edits;
    if (!box.querySelector(".an-redbtn")) {
      const edits = isCase ? kept.edits : [{ find: box.getAttribute("data-find") || "", replace: box.getAttribute("data-replace") || "" }];
      const show = typeof kept.show === "function" ? kept.show : (edits && edits.length ? () => openEditsRedline(box.ownerDocument, edits) : null);
      if (show) addRedlineButton(box, box.querySelector(".an-apply, .an-case-apply"), show);
    }
    if (kept.undo && typeof (isCase ? container.__anCaseUndo : container.__anUndo) === "function" && !box.querySelector(".an-undo")) addUndoButton(box, container.__anUndoIcon);
  }
  function wireUndo(container) {
    if (container.__anUndoWired) return;
    container.__anUndoWired = true;
    container.addEventListener("click", async (ev) => {
      const b = ev.target && ev.target.closest ? ev.target.closest(".an-undo") : null;
      if (!b || !container.contains(b)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (b.disabled) return;
      const box = b.closest(".an-edit, .an-case");
      if (!box) return;
      const isCase = box.classList.contains("an-case");
      const fn = isCase ? container.__anCaseUndo : container.__anUndo;
      const mem = undoMem(container), key = undoKey(box), kept = mem.get(key);
      if (typeof fn !== "function" || !kept || !kept.undo) return;

      if (container.__anUndoing || container.querySelector('.an-case[data-state="busy"]')) return;
      container.__anUndoing = true;
      b.disabled = true;
      let r = null;
      try {
        r = await fn(isCase
          ? { cite: box.getAttribute("data-cite") || "", why: box.getAttribute("data-why") || "", fix: box.getAttribute("data-fix") === "1", edits: kept.edits || [], undo: kept.undo }
          : { find: box.getAttribute("data-find") || "", replace: box.getAttribute("data-replace") || "", undo: kept.undo });
      } catch (_) { r = null; }
      finally { container.__anUndoing = false; }
      const ok = r === true || !!(r && r.ok === true);
      if (ok) mem.delete(key);

      if (!box.isConnected) return;
      if (ok) {
        if (isCase) { box.__anMade = null; setCaseState(box, "ready"); }
        else setEditState(box, "ready");
      } else undoRefused(box, r && r.error);
    });
  }

  function dropRedlineButton(box) {
    if (!box) return;
    dropUndoButton(box);
    box.removeAttribute("data-undo");
    const b = box.querySelector(".an-redbtn"); if (b) b.remove();
    const col = box.querySelector(".an-btncol");
    if (col) { while (col.firstChild) box.insertBefore(col.firstChild, col); col.remove(); }
  }
  function addRedlineButton(box, before, show) {
    if (!box || typeof show !== "function") return null;

    const undo = box.querySelector(".an-undo"), wasOff = !!(undo && undo.disabled);
    const icon = undo ? undo.innerHTML : "";
    if (wasOff) return box.querySelector(".an-redbtn");
    dropRedlineButton(box);
    const made = addRedlineButtonOnly(box, before, show);
    if (undo) addUndoButton(box, icon);
    return made;
  }
  function addRedlineButtonOnly(box, before, show) {
    const b = box.ownerDocument.createElement("button");
    b.type = "button"; b.className = "an-redbtn"; b.textContent = "See Redlined";
    b.setAttribute("data-tooltip", "The change, redlined");
    b.style.cssText = RED_STYLE;
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); try { show(); } catch (_) {} });
    if (before && before.parentNode === box) {
      const col = box.ownerDocument.createElement("div");
      col.className = "an-btncol"; col.style.cssText = COL_STYLE;
      box.insertBefore(col, before);
      col.appendChild(before);
      col.appendChild(b);
    } else box.appendChild(b);
    return b;
  }

  function openEditsRedline(doc, edits, title) {
    const list = (Array.isArray(edits) ? edits : []).filter((e) => e && (e.find || e.replace));
    if (!doc || !doc.body || !list.length) return null;
    const old = doc.querySelector(".an-redline-back"); if (old && old.__close) old.__close();
    const R = lib("Redline", "./redline.js");
    const diff = (e) => (R && R.inline ? R.inline(e.find || "", e.replace || "") : "<del>" + esc(e.find) + "</del> <ins>" + esc(e.replace) + "</ins>")
      .replace(/<del>/g, '<del style="color:#b91c1c;text-decoration:line-through;">')
      .replace(/<ins>/g, '<ins style="color:#0f766e;background:#ccfbf1;text-decoration:none;">');
    const back = doc.createElement("div");
    back.className = "an-redline-back";
    back.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;padding:16px;";
    back.innerHTML = '<div class="an-redline" role="dialog" aria-modal="true" aria-label="Redlined changes" style="width:min(720px,100%);max-height:85vh;display:flex;flex-direction:column;background:#fff;border-radius:10px;box-shadow:0 12px 40px rgba(15,23,42,.25);font-family:inherit;color:#1e293b;">' +
      '<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #e2e8f0;"><span style="font-weight:700;">' + esc(title || "Redlined changes") + '</span><span style="flex:1 1 auto;"></span>' +
      '<button type="button" class="an-redline-x" aria-label="Close" data-tooltip="Close (Esc)" style="width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:#64748b;cursor:pointer;font-size:18px;line-height:1;">&times;</button></div>' +
      '<div class="an-redline-body" style="overflow:auto;padding:12px 14px;">' +
      list.map((e, i) => '<div class="an-redline-change" style="' + (i ? "margin-top:12px;padding-top:12px;border-top:1px solid #f1f5f9;" : "") + 'line-height:1.6;font-size:13.5px;">' + diff(e) + "</div>").join("") +
      "</div></div>";
    const onKey = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); } };
    const close = () => { doc.removeEventListener("keydown", onKey, true); back.remove(); };
    back.__close = close;
    back.addEventListener("mousedown", (ev) => { if (ev.target === back) close(); });
    back.querySelector(".an-redline-x").addEventListener("click", close);
    doc.addEventListener("keydown", onKey, true);
    doc.body.appendChild(back);
    try { back.querySelector(".an-redline-x").focus(); } catch (_) {}
    return back;
  }
  function setEditState(box, state) {
    const btn = box && box.querySelector(".an-apply");
    if (!btn) return;
    if (state !== "done") dropRedlineButton(box);
    if (!btn.hasAttribute("data-style0")) btn.setAttribute("data-style0", btn.style.cssText);
    let note = box.querySelector(".an-edit-note");
    if (note) note.remove();
    if (state === "ready") {

      btn.disabled = false;
      btn.textContent = box.getAttribute("data-label") || "Apply";
      btn.style.cssText = btn.getAttribute("data-style0") || "";
      box.removeAttribute("data-state");
    } else if (state === "done") {
      btn.disabled = true;
      btn.textContent = box.getAttribute("data-label") === "Fix" ? "Fixed" : "Applied";
      btn.style.cssText += ";border-color:#86efac;color:#15803d;background:#f0fdf4;cursor:default;";
      box.setAttribute("data-state", "done");
    } else if (state === "missing") {
      btn.disabled = false;
      note = box.ownerDocument.createElement("span");
      note.className = "an-edit-note";
      note.style.cssText = "flex:0 0 auto;align-self:center;font-size:12px;color:#b45309;white-space:nowrap;";
      note.textContent = "Text not found.";
      btn.parentNode.insertBefore(note, btn);
      box.setAttribute("data-state", "missing");
    }
  }
  function isApplied(has, find, replace) {
    if (!replace) return !has(find);
    return has(replace) && (replace.indexOf(find) >= 0 || !has(find));
  }

  function refresh(container, has) {
    if (!container || typeof has !== "function") return;
    container.__anCaseHas = has;
    for (const box of container.querySelectorAll(".an-edit")) {
      let done = false;
      try { done = isApplied(has, box.getAttribute("data-find") || "", box.getAttribute("data-replace") || ""); } catch (_) { continue; }
      const st = box.getAttribute("data-state");
      if (done && st !== "done") { setEditState(box, "done"); doneButtons(container, box); }
      else if (!done && st === "done") setEditState(box, "ready");
    }

    for (const box of container.querySelectorAll(".an-case:not([data-fix])")) {
      const st = box.getAttribute("data-state");
      if (st === "busy" || st === "sent") continue;
      let inText = false;
      try { inText = caseIn(has, box); } catch (_) { continue; }
      if (inText && st !== "done") { showCaseDone(box); doneButtons(container, box); }
      else if (!inText && st === "done") setCaseState(box, "ready");
    }

    for (const box of container.querySelectorAll('.an-case[data-fix="1"]')) {
      const kept = container.__anUndoMem ? container.__anUndoMem.get(undoKey(box)) : null;
      if (!kept || !kept.edits || !kept.edits.length) continue;
      const st = box.getAttribute("data-state");
      if (st === "busy" || st === "sent") continue;
      let inText = false;
      try { inText = kept.edits.some((e) => e && e.replace && has(e.replace)); } catch (_) { continue; }
      if (inText && st !== "done") { box.__anMade = kept.edits; showCaseDone(box); doneButtons(container, box); }
      else if (!inText && st === "done") setCaseState(box, "ready");
    }
  }

  function setCaseState(box, state, words) {
    const btn = box && box.querySelector(".an-case-apply");
    if (!btn) return;
    let note = box.querySelector(".an-case-note");
    if (note) note.remove();
    if (state !== "done") dropRedlineButton(box);
    btn.style.cssText = BTN_STYLE;
    btn.disabled = state === "busy" || state === "done" || state === "sent";
    const isFix = box.getAttribute("data-fix") === "1";
    btn.textContent = state === "busy" ? (isFix ? "Fixing" : "Applying") : state === "done" ? (isFix ? "Fixed" : "Applied") : state === "sent" ? "Sent" : (isFix ? "Fix" : "Apply");
    if (state === "busy" || state === "sent") btn.style.cssText += ";opacity:.6;cursor:default;";
    if (state === "done") btn.style.cssText += ";border-color:#86efac;color:#15803d;background:#f0fdf4;cursor:default;";
    if (state === "failed") {
      note = box.ownerDocument.createElement("span");
      note.className = "an-case-note";

      note.style.cssText = "flex:1 0 100%;min-width:0;text-align:left;font-size:12px;line-height:1.5;color:#b45309;overflow-wrap:anywhere;";
      box.style.flexWrap = "wrap";
      note.textContent = String(words || (isFix ? "It could not be fixed." : "It could not be applied."));
      box.appendChild(note);
    }
    if (state === "ready") box.removeAttribute("data-state"); else box.setAttribute("data-state", state);
  }

  function showCaseDone(box) {
    setCaseState(box, "done");
    const edits = box.__anMade;
    if (edits && edits.length) addRedlineButton(box, box.querySelector(".an-case-apply"), () => openEditsRedline(box.ownerDocument, edits));
  }

  function wireCases(container, apply, has, undo, opts) {
    if (!container) return;
    container.__anCaseApply = apply;
    container.__anCaseUndo = typeof undo === "function" ? undo : null;
    if (opts && opts.memory) container.__anUndoMem = opts.memory;
    if (opts && opts.icon) container.__anUndoIcon = opts.icon;
    if (typeof has === "function") container.__anCaseHas = has;
    for (const box of container.querySelectorAll(".an-case")) {
      if (typeof has !== "function" || box.getAttribute("data-state") === "busy") continue;

      const kept = container.__anUndoMem ? container.__anUndoMem.get(undoKey(box)) : null;
      if (kept && kept.edits && !box.__anMade) box.__anMade = kept.edits;
      try { if (caseIn(has, box)) { showCaseDone(box); doneButtons(container, box); } } catch (_) {}
    }
    wireUndo(container);
    if (container.__anCaseWired) return;
    container.__anCaseWired = true;
    container.addEventListener("click", async (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest(".an-case-apply") : null;
      if (!btn || btn.disabled || !container.contains(btn)) return;
      ev.preventDefault();
      ev.stopPropagation();
      const box = btn.closest(".an-case");

      if (container.querySelector('.an-case[data-state="busy"]')) return;

      if (box.getAttribute("data-fix") !== "1" && typeof container.__anCaseHas === "function") {
        let there = false;
        try { there = sameCaseNeedles(box.getAttribute("data-cite") || "").some((n) => hasCite(container.__anCaseHas, n)); } catch (_) {}
        if (there) { setCaseState(box, "failed", "Already cited in the draft."); return; }
      }
      setCaseState(box, "busy");
      let r = null;
      const ask = { cite: box.getAttribute("data-cite") || "", why: box.getAttribute("data-why") || "" };
      if (box.getAttribute("data-fix") === "1") ask.fix = true;
      try { r = await container.__anCaseApply(ask); }
      catch (e) { r = { error: (e && e.message) || "" }; }

      if (!box.isConnected) return;
      if (r === true || (r && r.ok && r.sent)) setCaseState(box, r === true ? "done" : "sent");
      else if (r && r.ok) {
        setCaseState(box, "done");
        if (Array.isArray(r.edits) && r.edits.length) box.__anMade = r.edits;

        const show = typeof r.show === "function" ? r.show : Array.isArray(r.edits) && r.edits.length ? () => openEditsRedline(box.ownerDocument, r.edits) : null;
        if (show) addRedlineButton(box, btn, show);

        if (r.undo && Array.isArray(r.edits) && r.edits.length) {
          undoMem(container).set(undoKey(box), { undo: r.undo, edits: r.edits, show: typeof r.show === "function" ? r.show : null });
          if (typeof container.__anCaseUndo === "function") addUndoButton(box, container.__anUndoIcon);
        } else if (container.__anUndoMem) container.__anUndoMem.delete(undoKey(box));
      }
      else setCaseState(box, "failed", r && r.error);
    });
  }

  function wire(container, apply, has, undo, opts) {
    if (!container) return;
    container.__anApply = apply;
    container.__anUndo = typeof undo === "function" ? undo : null;
    if (opts && opts.memory) container.__anUndoMem = opts.memory;
    if (opts && opts.icon) container.__anUndoIcon = opts.icon;
    if (typeof has === "function") {
      for (const box of container.querySelectorAll(".an-edit")) {
        try { if (isApplied(has, box.getAttribute("data-find") || "", box.getAttribute("data-replace") || "")) { setEditState(box, "done"); doneButtons(container, box); } } catch (_) {}
      }
    }
    wireUndo(container);
    if (container.__anApplyWired) return;
    container.__anApplyWired = true;
    container.addEventListener("click", async (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest(".an-apply") : null;
      if (!btn || btn.disabled || !container.contains(btn)) return;
      ev.preventDefault();
      ev.stopPropagation();
      const box = btn.closest(".an-edit");
      btn.disabled = true;
      const change = { find: box.getAttribute("data-find") || "", replace: box.getAttribute("data-replace") || "" };
      let r = null;
      try { r = await container.__anApply(change); }
      catch (_) { r = null; }
      const ok = !!(r && (r === true || r.ok !== false));
      setEditState(box, ok ? "done" : "missing");

      if (ok) addRedlineButton(box, btn, r && typeof r.show === "function" ? r.show : () => openEditsRedline(box.ownerDocument, [change]));

      if (ok && r && r.undo) {
        undoMem(container).set(undoKey(box), { undo: r.undo, show: typeof r.show === "function" ? r.show : null });
        if (typeof container.__anUndo === "function") addUndoButton(box, container.__anUndoIcon);
      } else if (ok && container.__anUndoMem) container.__anUndoMem.delete(undoKey(box));
    });
  }

  return { render, toneOf, kindOf, markFor, wire, refresh, setEditState, wireCases, setCaseState, caseNeedle, caseNeedles, openEditsRedline, addRedlineButton, addUndoButton, UNDO_GONE, editKey: (find, replace) => "edit\u0001" + String(find || "") + "\u0001" + String(replace || "") };
});
