/* Opus Juris Word: the pane. BUILT by scripts/build-word.js from the desktop add-in's taskpane.js.
 * Do not edit: change scripts/word/patches.js or overrides.js and run the build. */

(function () {
  "use strict";

  (function installTooltip() {
    if (window.__OPUS_TOOLTIP_INSTALLED) return;
    window.__OPUS_TOOLTIP_INSTALLED = true;
    var css = ".opus-tooltip{position:fixed;background:#fff;color:#1e293b;border:1px solid #e2e8f0;border-radius:6px;padding:6px 10px;font-size:11px;font-weight:500;font-family:inherit;box-shadow:0 4px 12px rgba(15,23,42,0.10);max-width:260px;white-space:normal;overflow-wrap:break-word;z-index:100001;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .08s linear}.opus-tooltip.visible{opacity:1;visibility:visible}";
    var st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st);
    var tip = null, active = null, timer = null;
    function ensure() { if (tip && document.body.contains(tip)) return tip; tip = document.createElement("div"); tip.className = "opus-tooltip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); return tip; }
    function read(el) { return el.getAttribute("data-tooltip") || el.getAttribute("data-tooltip-stash") || el.getAttribute("title") || ""; }
    function find(node) {
      while (node && node !== document.body && node !== document) {
        if (node.nodeType === 1) {
          if (node.hasAttribute("data-tooltip") || node.hasAttribute("data-tooltip-stash")) return node;
          if (node.hasAttribute("title")) { var t = node.tagName; if (t !== "INPUT" && t !== "TEXTAREA" && t !== "SELECT" && t !== "IFRAME") return node; }
        }
        node = node.parentNode;
      }
      return null;
    }
    function adopt(el) { if (!el.hasAttribute("title") || el.hasAttribute("data-tooltip-stash")) return; var t = el.getAttribute("title"); if (!t) return; el.setAttribute("data-tooltip-stash", t); if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", t); el.removeAttribute("title"); }
    function show(target) {
      var text = read(target); if (!text) return;
      var tp = ensure(); tp.textContent = text; tp.classList.add("visible");
      var tr = target.getBoundingClientRect(), rc = tp.getBoundingClientRect(), GAP = 6;
      var vw = document.documentElement.clientWidth || window.innerWidth, vh = document.documentElement.clientHeight || window.innerHeight;
      var left = tr.left + tr.width / 2 - rc.width / 2, top = tr.bottom + GAP;
      left = Math.max(4, Math.min(vw - rc.width - 4, left));
      if (rc.height + GAP > vh - tr.bottom && tr.top > vh - tr.bottom) top = tr.top - rc.height - GAP;
      if (top < 4) top = 4;
      tp.style.left = left + "px"; tp.style.top = top + "px"; active = target;
    }
    function hide() { if (timer) { clearTimeout(timer); timer = null; } if (tip) tip.classList.remove("visible"); active = null; }
    function delayFor(el) { if (el.getAttribute("data-tooltip-instant") === "true") return 0; var c = el.getAttribute("data-tooltip-delay"); if (c != null) { var n = parseInt(c, 10); if (!isNaN(n) && n >= 0) return n; } return 500; }
    document.addEventListener("mouseover", function (e) { var t = find(e.target); if (!t || t === active) return; adopt(t); if (timer) { clearTimeout(timer); timer = null; } var d = delayFor(t); if (d === 0) show(t); else timer = setTimeout(function () { timer = null; show(t); }, d); });
    document.addEventListener("mouseout", function (e) { if (timer) { clearTimeout(timer); timer = null; } if (!active) return; var to = e.relatedTarget; if (to && active.contains && active.contains(to)) return; hide(); });
    window.addEventListener("scroll", hide, true); window.addEventListener("resize", hide); window.addEventListener("blur", hide);
    document.addEventListener("click", function () { if (active) hide(); }, true);
  })();

  var sfText = "";
  var pendingTab = null;

  var convo = [];
  var _chatAnchorSel = null;

  var curSelection = "";
  var selTimer = null;

  var lastCiteResult = null;
  var lastCiteValidatedText = null;
  var _citeStaleTimer = null;
  var citeItems = [];
  var citeFixes = {};
  var editMode = "confirm";
  var EDIT_MODES = {
    suggest: { label: "Suggestions",  desc: "Replies in the chat only" },
    redline: { label: "Redline",      desc: "Edits go in as tracked changes" },
    auto:    { label: "Auto apply",   desc: "Edits go in at once, untracked" },
    confirm: { label: "Confirm first", desc: "You apply each edit yourself" }
  };
  function loadEditMode() { try { var m = window.localStorage && localStorage.getItem("opusEditMode"); if (m && EDIT_MODES[m]) editMode = m; } catch (_) {} }
  function saveEditMode() { try { if (window.localStorage) localStorage.setItem("opusEditMode", editMode); } catch (_) {} }
  var citeStyle = "bluebook";
  var CITE_STYLE_LABEL = { bluebook: "Bluebook", ny: "NY", nj: "NJ" };
  function loadCiteStyle() { try { var s = window.localStorage && localStorage.getItem("opusCiteStyle"); if (s && CITE_STYLE_LABEL[s]) citeStyle = s; } catch (_) {} }
  var lastRedactItems = null;

  var docState = { loaded: false, state: {}, by: "", at: "", me: "" };

  async function loadDocState() {
  try {
    var r = await window.OJBridge.doc.load();
    docState.state = (r.state && typeof r.state === "object") ? r.state : {};
    docState.by = ""; docState.at = String(r.at || ""); docState.me = String(r.me || "");
  } catch (_) {}
  docState.loaded = true;
  applyDocState();
}

  function applyDocState() {
    var s = docState.state || {};
    if (s.citeStyle && CITE_STYLE_LABEL[s.citeStyle]) citeStyle = s.citeStyle;
    if (s.citeSort === "az" || s.citeSort === "za" || s.citeSort === "pos") _citeSortMode = s.citeSort;
    var a = s.analysis;
    if (a && typeof a === "object" && String(a.text || "").trim() && !_an.running && !_an.done) {
      _an.acc = String(a.text); _an.scope = (a.scope && typeof a.scope === "object") ? a.scope : null;
      _an.sig = String(a.sig || ""); _an.at = Number(a.at) || 0; _an.by = String(a.by || "");
      _an.done = true; _an.failed = ""; _an.note = ""; _an.changed = false; _an.top = 0;
    }
    try { setCiteStyleActive(citeStyle); } catch (_) {}
    if (curScreen === "analysis") { anPaint(true); anCheckChanged(); }
  }

  async function detectDocCiteStyle() {
    if ((docState.state || {}).citeStyle) return;
    try {
      var ctx = await captureContext();
      var found = window.Citations && window.Citations.detectCiteStyle ? window.Citations.detectCiteStyle(ctx && ctx.fullText) : "bluebook";
      if ((found === "ny" || found === "nj") && !(docState.state || {}).citeStyle) { citeStyle = found; try { setCiteStyleActive(found); } catch (_) {} }
    } catch (_) {}
  }

  function saveDocState(patch) {
  if (!patch || typeof patch !== "object") return;
  for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) docState.state[k] = patch[k];
  window.OJBridge.doc.save(docState.state);
}

  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var SK_CONTROL = "button,input,select,textarea,[role=button],.sk-box";
  var SK_ICON = "svg,img,canvas";

  function paneGhost(root, keep) {
    if (!root) return root;
    root.classList.add("sk-ghost");
    root.setAttribute("aria-busy", "true");
    var els = root.querySelectorAll("*");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (keep && e.closest(keep)) continue;
      if (e.matches(SK_ICON)) { if (!e.closest(SK_CONTROL)) e.classList.add("sk-i"); continue; }
      if (e.matches(SK_CONTROL)) {
        e.classList.add("sk-b"); e.setAttribute("tabindex", "-1");
        if ("disabled" in e && !e.matches("input[type=checkbox],input[type=radio]")) e.readOnly = true;
      }
    }
    var walker = document.createTreeWalker(root, 4, null);
    var texts = [], n;
    while ((n = walker.nextNode())) texts.push(n);
    for (var k = 0; k < texts.length; k++) {
      var t = texts[k], p = t.parentElement;
      if (!p || !t.nodeValue || !t.nodeValue.trim()) continue;
      if (p.closest(".sk-b,.sk-i,script,style") || (keep && p.closest(keep))) continue;
      var w = document.createElement("span");
      w.className = "sk-w";
      w.setAttribute("aria-hidden", "true");
      p.replaceChild(w, t);
      w.appendChild(t);
    }
    return root;
  }

  function paneUnghost(root) {
    if (!root) return;
    root.classList.remove("sk-ghost");
    root.removeAttribute("aria-busy");
  }

  var SK_SENTENCE = "The sample argument states the standard and applies it to the sample facts, and the authority cited for it says what the sample passage says it does.";
  var SK_SAMPLE_CITES = {
    verified: true,
    cases: ["Sample Party v. Another Sample Party", "Sample v. Sample Company", "Sample Party v. Sample", "In re Sample Matter", "Sample Company v. Sample Party", "Sample v. Sample"].map(function (name, i) {
      return { kind: "case", caseName: name, citation: (100 + i) + " N.J. " + (200 + i) + " (2000)", validated: true, found: true };
    }),
    statutes: [{ kind: "statute", citation: "N.J.S.A. 0:0-0", authorityFound: true }, { kind: "statute", citation: "N.J.S.A. 0:00-00.0", authorityFound: true }],
    rules: [{ kind: "rule", citation: "R. 0:0-0", authorityFound: true }]
  };
  var SK_SAMPLE_AUTH = ["Sample Party v. Another Sample Party", "Sample v. Sample Company", "In re Sample Matter", "Sample Company v. Sample Party", "Sample v. Sample"].map(function (name, i) {
    return { caseName: name, citation: (100 + i) + " N.J. Super. " + (200 + i), court: "Sample Court, Sample Division", dateFiled: "2000-01-01" };
  });
  var SK_SAMPLE_TOA = [
    { cat: 1, label: "Cases", items: ["Sample Party v. Another Sample Party, 100 N.J. 200 (2000)", "Sample v. Sample Company, 101 N.J. Super. 201 (App. Div. 2000)", "In re Sample Matter, 102 N.J. 202 (2000)", "Sample v. Sample, 103 N.J. 203 (2000)"].map(function (s) { return { long: s }; }) },
    { cat: 2, label: "Statutes", items: [{ long: "N.J.S.A. 0:0-0" }, { long: "N.J.S.A. 0:00-00.0" }] },
    { cat: 4, label: "Court Rules", items: [{ long: "R. 0:0-0" }] }
  ];
  var SK_SAMPLE_ANALYSIS = [
    "OVERALL", "Bottom line: " + SK_SENTENCE,
    "**Legal accuracy**", SK_SENTENCE, SK_SENTENCE + " " + SK_SENTENCE,
    "**Gaps and risks**", SK_SENTENCE,
    "**Authority support**", "- **Sample v. Sample, 100 N.J. 200 (2000).** " + SK_SENTENCE, "- **Sample Party v. Sample, 101 N.J. 201 (2000).** " + SK_SENTENCE
  ].join(String.fromCharCode(10));

  function anSkeletonHtml() { return '<div class="an-skel" style="margin-top:10px;">' + analysisToHtml(SK_SAMPLE_ANALYSIS) + "</div>"; }
  function anGhostSkeleton(out) { var s = out && out.querySelector ? out.querySelector(".an-skel") : null; if (s) paneGhost(s); }

  function unesc(s) {
    return String(s == null ? "" : s)
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  }

  function paneIcon(inner, size, width, cls) {
    return '<svg' + (cls ? ' class="' + cls + '"' : "") + ' viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="' + (width || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }
  var ICON_X = paneIcon('<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>', 12, 2.2);
  var ICON_PREV = paneIcon('<polyline points="15 18 9 12 15 6"/>', 13, 2.2);
  var ICON_NEXT = paneIcon('<polyline points="9 18 15 12 9 6"/>', 13, 2.2);
  var ICON_ARROW = paneIcon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>', 12, 2, "arr-ic");
  var ICON_UNDO = paneIcon('<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>', 13);

  var ICON_STAT_OK = paneIcon('<polyline points="20 6 9 17 4 12"/>', 13, 2.6);
  var ICON_STAT_BAD = paneIcon('<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>', 13, 2.6);
  var ICON_STAT_UNK = '<svg viewBox="5 5 14 14" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
  var ICON_FLAG = paneIcon('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>', 13);

  var PS_CARET = paneIcon('<polyline points="6 9 12 15 18 9"/>', 13, 2.2, "ps-caret");
  var _psClose = null;
  function paneSelect(sel) {
    if (!sel || sel._ps || !sel.parentNode) return;
    sel._ps = true;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "ps-trigger";
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    var al = sel.getAttribute("aria-label"); if (al) btn.setAttribute("aria-label", al);
    btn.innerHTML = '<span class="ps-label"></span>' + PS_CARET;
    var lab = btn.firstChild, menu = null;
    function sync() {
      var o = sel.options[sel.selectedIndex];
      lab.textContent = o ? o.textContent : "";
      lab.classList.toggle("ps-placeholder", !!o && o.value === "");
    }
    function close() {
      if (!menu) return;
      if (menu.parentNode) menu.parentNode.removeChild(menu);
      menu = null; _psClose = null;
      btn.classList.remove("ps-open"); btn.setAttribute("aria-expanded", "false");
    }
    function pick(i) {
      close();
      if (isNaN(i) || i === sel.selectedIndex) return;
      sel.selectedIndex = i; sync();
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function open() {
      if (_psClose) _psClose();
      menu = document.createElement("div"); menu.className = "ps-menu"; menu.setAttribute("role", "listbox");
      for (var i = 0; i < sel.options.length; i++) {
        var row = document.createElement("div");
        row.className = "ps-opt" + (i === sel.selectedIndex ? " ps-selected ps-active" : "");
        row.setAttribute("role", "option"); row.setAttribute("data-i", String(i));
        row.textContent = sel.options[i].textContent;
        menu.appendChild(row);
      }

      menu.addEventListener("mousedown", function (e) { e.preventDefault(); });
      menu.addEventListener("click", function (e) { var r = e.target && e.target.closest ? e.target.closest(".ps-opt") : null; if (r) pick(parseInt(r.getAttribute("data-i"), 10)); });
      document.body.appendChild(menu);
      var tr = btn.getBoundingClientRect();
      var vw = document.documentElement.clientWidth || window.innerWidth, vh = document.documentElement.clientHeight || window.innerHeight;
      menu.style.minWidth = Math.round(tr.width) + "px"; menu.style.maxWidth = (vw - 8) + "px";
      var mr = menu.getBoundingClientRect();
      var top = tr.bottom + 4; if (top + mr.height > vh - 4 && tr.top - 4 - mr.height >= 4) top = tr.top - 4 - mr.height;
      menu.style.left = Math.max(4, Math.min(vw - mr.width - 4, tr.left)) + "px"; menu.style.top = Math.max(4, top) + "px";
      btn.classList.add("ps-open"); btn.setAttribute("aria-expanded", "true");
      _psClose = close;
    }
    function move(d) {
      var rows = menu.querySelectorAll(".ps-opt"), at = -1;
      for (var i = 0; i < rows.length; i++) if (rows[i].classList.contains("ps-active")) at = i;
      var to = Math.max(0, Math.min(rows.length - 1, at + d));
      if (at >= 0) rows[at].classList.remove("ps-active");
      if (rows[to]) { rows[to].classList.add("ps-active"); if (rows[to].scrollIntoView) rows[to].scrollIntoView({ block: "nearest" }); }
    }
    btn.addEventListener("click", function () { if (menu) close(); else open(); });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu) { e.preventDefault(); close(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!menu) open(); else move(e.key === "ArrowDown" ? 1 : -1); }
      else if (e.key === "Enter" && menu) { e.preventDefault(); var a = menu.querySelector(".ps-active"); if (a) pick(parseInt(a.getAttribute("data-i"), 10)); else close(); }
    });
    btn.addEventListener("blur", close);
    sel.addEventListener("change", sync);
    sel.classList.add("ps-native"); sel.setAttribute("tabindex", "-1"); sel.setAttribute("aria-hidden", "true");
    sel.parentNode.insertBefore(btn, sel.nextSibling);
    sync();
  }
  function paneSelects(root) { var s = root ? root.querySelectorAll("select") : []; for (var i = 0; i < s.length; i++) paneSelect(s[i]); }

  document.addEventListener("mousedown", function (e) { if (_psClose && !(e.target && e.target.closest && e.target.closest(".ps-trigger,.ps-menu"))) _psClose(); }, true);
  window.addEventListener("scroll", function (e) { if (_psClose && !(e.target && e.target.classList && e.target.classList.contains("ps-menu"))) _psClose(); }, true);
  window.addEventListener("resize", function () { if (_psClose) _psClose(); });

  function setConn(state, msg) {
    var dot = el("connDot");

    if (dot) { dot.className = "conn-dot " + state; dot.setAttribute("data-tooltip", String(msg || state).replace(/\.$/, "")); dot.removeAttribute("title"); }
    var box = el("status");
    if (box) {
      if (state === "err") { box.hidden = false; box.className = "status err"; box.textContent = msg || "Disconnected"; }
      else { box.hidden = true; box.textContent = ""; }
    }
  }

  function flashEl(f, msg, isErr, persist) {
    if (!f) return;
    f.textContent = msg;
    f.className = "flash " + (isErr ? "err" : "ok");
    if (persist) return;
    setTimeout(function () { if (f.textContent === msg) { f.textContent = ""; f.className = "flash"; } }, 3000);
  }

  async function api(path, opts) {
  return window.OJBridge.api(path, opts);
}

  function textToParagraphsHtml(text) {
    var blocks = String(text == null ? "" : text).replace(/\r\n/g, "\n").split(/\n{2,}/);
    return blocks
      .map(function (b) { b = b.replace(/\s+$/, ""); return b.trim() ? "<p>" + esc(b).replace(/\n/g, "<br>") + "</p>" : ""; })
      .filter(Boolean)
      .join("");
  }

  async function captureContext() {
    return await Word.run(async function (context) {
      var body = context.document.body;
      var sel = context.document.getSelection();
      body.load("text");
      sel.load("text");
      await context.sync();
      return { fullText: body.text || "", selection: sel.text || "" };
    });
  }

  function getCaseContext() {
    var input = el("caseCtx");
    if (input) return input.value.trim();
    try { return localStorage.getItem("od-case-context") || ""; } catch (_) { return ""; }
  }

  function _citeCaseRe() {
    var wc = "a-zA-Z‘’'.\\-";
    var word = "[A-Z][" + wc + "0-9]+";
    var conn = "(?:of|the|and|for|in|at|by|on|to|de|del|la|el|ex|rel|et|al)";
    var glue = "(?:\\s+(?:" + conn + "\\s+)?|\\s*&\\s*|,\\s*(?!(?:(?:Civ|Crim|Ind|A)\\.\\s*|(?:Civil|Criminal|Docket|Index|Case|Cause|Action)\\s+){0,2}Nos?\\.))";
    var party = word + "(?:" + glue + word + "){0,8}";
    return new RegExp("(" + party + "\\s+v\\.?\\s+" + party + ")", "g");
  }

  function activeCiteMode() { return (citeStyle === "ny" || citeStyle === "nj") ? citeStyle : "bluebook"; }

  function styleLineForDoc(line, mode) {
    var text = String(line == null ? "" : line);
    if (!text) return "";
    var tag = mode === "nj" ? "u" : "i";
    var ranges = [];
    try {
      var re = _citeCaseRe(), m;
      while ((m = re.exec(text)) !== null) {
        var s0 = m.index, e0 = m.index + m[1].length;

        var head = text.slice(s0, e0);
        var vAt = head.search(/\sv\.?\s/);
        if (vAt > 0) {
          var lead = head.slice(0, vAt), lm, cut = 0;
          var leadRe = /\b(?:in|of|by|for|the|and|see|under|per|from|with|before|against|citing|quoting|accord|court|courts)\s+(?=[A-Z])/gi;
          while ((lm = leadRe.exec(lead)) !== null) cut = lm.index + lm[0].length;
          s0 += cut;
        }
        if (e0 > s0) ranges.push({ start: s0, end: e0 });
      }
    } catch (_) {}
    try {
      if (window.CiteHighlight && window.CiteHighlight.shortFormStyleRanges) {
        var shorts = window.CiteHighlight.shortFormStyleRanges(text);
        for (var i = 0; i < shorts.length; i++) ranges.push(shorts[i]);
      }
    } catch (_) {}
    if (!ranges.length) return esc(text);
    ranges.sort(function (a, b) { return a.start - b.start; });
    var out = "", at = 0;
    for (var r = 0; r < ranges.length; r++) {
      if (ranges[r].start < at) continue;
      out += esc(text.slice(at, ranges[r].start));
      out += "<" + tag + ' spellcheck="false">' + esc(text.slice(ranges[r].start, ranges[r].end)) + "</" + tag + ">";
      at = ranges[r].end;
    }
    return out + esc(text.slice(at));
  }

  function plainBlocks(text) {
    var norm = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(/\s+$/, "");
    var blocks = norm.split(/\n{2,}/).map(function (b) { return b.trim(); }).filter(Boolean);
    return blocks.length ? blocks : [""];
  }

  function htmlToPlain(html) {
    var s = String(html == null ? "" : html);
    var marks = [];
    var re = /<(i|em|u|b|strong)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, m;
    while ((m = re.exec(s)) !== null) {
      var ph = unesc(m[2].replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/g, " ")).replace(/\s+/g, " ").trim();
      if (!ph) continue;
      var tag = m[1].toLowerCase();
      marks.push({ text: ph, kind: tag === "em" ? "i" : tag === "strong" ? "b" : tag });
    }
    var text = s
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)\s*>/gi, "\n\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;|&#160;/g, " ");
    return { text: unesc(text), marks: marks };
  }

  async function insertPlain(context, range, text, location) {
    var loc = location || Word.InsertLocation.replace;
    var blocks = plainBlocks(text);
    var out = [];
    var prev = null;
    if (loc === Word.InsertLocation.after) {

      prev = range.paragraphs.getLast();
      for (var i = 0; i < blocks.length; i++) {
        prev = prev.insertParagraph(blocks[i], Word.InsertLocation.after);
        out.push(prev);
      }
    } else {

      var first = range.insertText(blocks[0], loc);
      out.push(first);
      if (blocks.length > 1) {
        first.load("paragraphs/items");
        await context.sync();
        var fps = first.paragraphs.items || [];
        prev = fps.length ? fps[fps.length - 1] : null;
        for (var j = 1; j < blocks.length; j++) {
          prev = prev ? prev.insertParagraph(blocks[j], Word.InsertLocation.after)
                      : range.insertParagraph(blocks[j], Word.InsertLocation.after);
          out.push(prev);
        }
      }
    }
    await context.sync();
    return out;
  }

  async function reapplyEmphasis(context, scopes, marks) {
    scopes = (scopes || []).filter(Boolean);
    if (!scopes.length || !marks || !marks.length) return;
    var seen = {};
    var jobs = [];
    for (var i = 0; i < marks.length; i++) {
      var mk = marks[i] || {};
      var phrase = String(mk.text || "").trim();
      var kind = mk.kind === "u" || mk.kind === "b" ? mk.kind : "i";
      var key = kind + "\n" + phrase;
      if (!phrase || phrase.length > 250 || seen[key]) continue;
      seen[key] = true;
      for (var s = 0; s < scopes.length; s++) {
        try {
          var res = scopes[s].search(phrase, { matchCase: true, ignorePunct: false });
          res.load("items");
          jobs.push({ res: res, kind: kind });
        } catch (_) {}
      }
    }
    if (!jobs.length) return;
    await context.sync();
    for (var j = 0; j < jobs.length; j++) {
      var items = (jobs[j].res && jobs[j].res.items) || [];
      for (var k = 0; k < items.length; k++) {
        try {
          if (jobs[j].kind === "u") items[k].font.underline = Word.UnderlineType.single;
          else if (jobs[j].kind === "b") items[k].font.bold = true;
          else items[k].font.italic = true;
        } catch (_) {}
      }
    }
    await context.sync();
  }

  function citeStatusBadge(c) {
    if (c.kind !== "case") {

      return (c.authorityFound || c.courtlistenerMatch)
        ? '<span class="cstat ok" title="Found in the statute library">' + ICON_STAT_OK + "</span>"
        : '<span class="cstat none" title="Not in the statute library">&middot;</span>';
    }
    if (!c.validated) return '<span class="cstat unk" title="Could not be checked">' + ICON_STAT_UNK + "</span>";

    if (c.found) return '<span class="cstat ok" title="Found in the citation database">' + ICON_STAT_OK + "</span>";
    if (c.nameMismatch) return '<span class="cstat bad" title="Wrong case name: in the citation database this cite is ' + esc(c.matchedCaseName || "another case") + '">' + ICON_STAT_BAD + "</span>";
    return '<span class="cstat bad" title="Not found in the citation database">' + ICON_STAT_BAD + "</span>";
  }

  function citeSourceLine(c) {
    var name = (c.caseName || "").trim();
    var cite = (c.citation || "").trim();
    var s;

    if (name && cite && cite.toLowerCase().indexOf(name.toLowerCase()) === 0) {
      s = cite;
    } else {
      var bits = [];
      if (name) bits.push(name);
      if (cite && cite !== name) bits.push(cite);
      s = bits.join(", ");
    }
    var cy = [c.court, c.dateFiled].filter(Boolean).join(" ");
    if (cy) s += (s ? " " : "") + "(" + cy + ")";
    return s.trim();
  }

  function citeRowHtml(c, idx) {
    var isCase = c.kind === "case";
    var headline = esc((isCase && c.caseName) ? c.caseName : c.citation);
    var sub = (isCase && c.caseName && c.citation && c.caseName !== c.citation)
      ? '<span class="ck-sub">' + esc(c.citation) + "</span>" : "";
    var statusTxt, statusCls;
    if (!isCase) {
      if (c.authorityFound || c.courtlistenerMatch) { statusTxt = "Found in the statute library"; statusCls = "ok"; }
      else { statusTxt = "Not in the statute library"; statusCls = "unk"; }
    }
    else if (!c.validated) { statusTxt = "Could not be checked (database unreachable)"; statusCls = "unk"; }

    else if (c.found) { statusTxt = "Verified in the citation database"; statusCls = "ok"; }
    else if (c.nameMismatch) { statusTxt = "Wrong case name: in the citation database this cite is " + (c.matchedCaseName || "another case"); statusCls = "bad"; }
    else { statusTxt = "Not found, verify this authority before relying on it"; statusCls = "bad"; }
    var src = citeSourceLine(c);

    var fixes = citeFixes[citeSig(c.citation)] || [];
    var fix = fixes.length ? fixes[0].suggested : null;
    var actions = "";
    if (fixes.length) actions += '<button class="btn sm ck-apply" type="button" data-idx="' + idx + '">Apply fix' + (fixes.length > 1 ? " (" + fixes.length + ")" : "") + "</button>";

    actions += '<button class="btn sm ck-goto" type="button" data-idx="' + idx + '">Go to in document</button>' +
      '<span class="ck-nav" data-idx="' + idx + '" hidden>' +
        '<button class="ck-nav-btn ck-nav-prev" type="button" title="Previous occurrence">' + ICON_PREV + "</button>" +
        '<span class="ck-nav-pos"></span>' +
        '<button class="ck-nav-btn ck-nav-next" type="button" title="Next occurrence">' + ICON_NEXT + "</button>" +
      "</span>";

    var srcText = src || c.citation || "";
    var srcHtml = srcText
      ? '<div class="ck-srclabel">View source</div>' +
        '<a class="ck-fullcite" data-idx="' + idx + '" role="button" tabindex="0" title="Open the source">' + esc(srcText) + "</a>"
      : "";
    return '<div class="ck-item" data-idx="' + idx + '">' +
      '<button class="ck-head" type="button" data-idx="' + idx + '" aria-expanded="false">' +
        citeStatusBadge(c) +
        '<span class="ck-headline">' + headline + sub + "</span>" +
        (fix ? '<span class="ck-flag" title="Citation format issue, a correction is available">' + ICON_FLAG + "</span>" : "") +
        '<svg class="ck-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' +
      "</button>" +
      '<div class="ck-body" hidden>' +
        (fixes.length ? '<div class="ck-fixlabel">Suggested ' + esc(CITE_STYLE_LABEL[citeStyle] || "Bluebook") + ' format</div>' +
          fixes.map(function (f) {
            return '<div class="ck-fix">' + citeFixHtml(f.original, f.suggested) + "</div>";
          }).join("") : "") +
        srcHtml +
        (actions ? '<div class="ck-actions">' + actions + "</div>" : "") +

      "</div>" +
    "</div>";
  }

  function citeFixHtml(original, suggested) {
    var a = String(original || "").trim().split(/\s+/), b = String(suggested || "").trim().split(/\s+/);
    var whole = '<span class="ck-fix-old">' + esc(original) + '</span><span class="ck-fix-arrow">' + ICON_ARROW + '</span><span class="ck-fix-new">' + esc(suggested) + "</span>";
    if (a.join(" ") === b.join(" ")) return whole;
    var L = [], i, j;
    for (i = a.length; i >= 0; i--) {
      L[i] = [];
      for (j = b.length; j >= 0; j--) L[i][j] = (i === a.length || j === b.length) ? 0 : a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
    var out = [], del = [], ins = [];
    function flush() {
      if (del.length) out.push('<span class="ck-fix-old">' + esc(del.join(" ")) + "</span>");
      if (ins.length) out.push('<span class="ck-fix-new">' + esc(ins.join(" ")) + "</span>");
      del = []; ins = [];
    }
    i = 0; j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { flush(); out.push(esc(a[i])); i++; j++; }
      else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) del.push(a[i++]);
      else ins.push(b[j++]);
    }
    flush();
    return out.join(" ");
  }

  var _citeSortMode = "az";
  try { var _cs = localStorage.getItem("citeSortMode"); if (_cs === "az" || _cs === "za" || _cs === "pos") _citeSortMode = _cs; } catch (_) {}
  function citeSortKey(c) {
    var n = (c && (c.caseName || c.citation)) || "";

    return String(n).replace(/^\s*(?:see also|see|cf\.?|accord|e\.g\.,?|but see|contra)\s+/i, "").replace(/^[^A-Za-z0-9]+/, "").trim().toLowerCase();
  }

  function sortCiteView(view) {
    if (_citeSortMode === "pos") { view.sort(function (a, b) { return a.idx - b.idx; }); return; }
    view.sort(function (a, b) { return citeSortKey(a.c).localeCompare(citeSortKey(b.c), undefined, { sensitivity: "base", numeric: true }); });
    if (_citeSortMode === "za") view.reverse();
  }
  function citeSortToolbar() {
    var o = function (v, label) { return '<option value="' + v + '"' + (_citeSortMode === v ? " selected" : "") + ">" + label + "</option>"; };

    return '<div class="cite-toolbar"><span class="cite-sort-lbl">Sort</span><select class="cite-sort" id="citeSortSel" aria-label="Sort citations">' +
      o("az", "A to Z") + o("za", "Z to A") + o("pos", "Position") + "</select></div>";
  }

  function citeListHtml(r) {
    var cases = r.cases || [], statutes = r.statutes || [], rules = r.rules || [];
    var total = cases.length + statutes.length + rules.length;
    var summary;
    if (r.verified && cases.length) {
      var good = cases.filter(function (c) { return c.found; }).length;
      var bad = cases.length - good;
      summary = good + " of " + cases.length + " case" + (cases.length === 1 ? "" : "s") + " verified" + (bad ? ", " + bad + " to review" : "");
    } else {
      summary = total + " citation" + (total === 1 ? "" : "s") + " found";
    }
    var note = r.note ? '<div class="cite-note">' + esc(r.note) + "</div>" : "";
    function group(title, arr, start) {
      if (!arr.length) return "";

      var view = arr.map(function (c, i) { return { c: c, idx: start + i }; });
      sortCiteView(view);
      return '<div class="cite-group"><div class="cite-group-title">' + esc(title) + " (" + arr.length + ")</div>" +
        view.map(function (o) { return citeRowHtml(o.c, o.idx); }).join("") + "</div>";
    }

    return '<div class="cite-summary">' + summary + "</div>" +
      group("Cases", cases, 0) + group("Statutes", statutes, cases.length) + group("Court rules", rules, cases.length + statutes.length);
  }
  function citeSkeleton(out) {
    if (!out) return;
    out.innerHTML = citeListHtml(SK_SAMPLE_CITES);
    paneSelects(out);
    paneGhost(out, ".cite-sort-lbl");
  }
  function renderCitations(out, r) {
    var cases = r.cases || [], statutes = r.statutes || [], rules = r.rules || [];
    citeItems = cases.concat(statutes, rules);

    paneUnghost(out);
    if (!citeItems.length) { out.innerHTML = '<div class="muted">No citations found in the document.</div>'; return; }
    out.innerHTML = citeListHtml(r);
    paneSelects(out);

    var _sortSel = out.querySelector("#citeSortSel");
    if (_sortSel) _sortSel.addEventListener("change", function () {
      _citeSortMode = (this.value === "za" || this.value === "pos") ? this.value : "az";
      saveDocState({ citeSort: _citeSortMode });
      renderCitations(out, r);
    });

    var heads = out.querySelectorAll(".ck-head");
    for (var i = 0; i < heads.length; i++) {
      heads[i].addEventListener("click", function () {
        var item = this.parentNode;
        var body = item.querySelector(".ck-body");
        var open = item.classList.toggle("open");
        if (body) body.hidden = !open;
        this.setAttribute("aria-expanded", open ? "true" : "false");
        if (open) {
          var c = citeItems[parseInt(this.getAttribute("data-idx"), 10)];
          if (c) {

            var fx = citeFixes[citeSig(c.citation)];
            jumpToCitation((fx && fx.length) ? { caseName: c.caseName, originalCitation: fx[0].original } : c);
          }
        }
      });
    }
    var links = out.querySelectorAll(".ck-fullcite");
    for (var k = 0; k < links.length; k++) {
      links[k].addEventListener("click", function (e) { e.stopPropagation(); var c = citeItems[parseInt(this.getAttribute("data-idx"), 10)]; if (c) openCitationExternal(c.citation || c.caseName, "citeFlash", c.kind); });
    }
    var applies = out.querySelectorAll(".ck-apply");
    for (var a = 0; a < applies.length; a++) {
      applies[a].addEventListener("click", function (e) { e.stopPropagation(); var c = citeItems[parseInt(this.getAttribute("data-idx"), 10)]; if (c) applyCiteFixes(c, this); });
    }
    var gotos = out.querySelectorAll(".ck-goto");
    for (var g = 0; g < gotos.length; g++) {
      gotos[g].addEventListener("click", function (e) { e.stopPropagation(); var it = this.closest(".ck-item"); var c = citeItems[parseInt(this.getAttribute("data-idx"), 10)]; if (c) gotoCitationOcc(c, it, 0); });
    }
    var navPrev = out.querySelectorAll(".ck-nav-prev");
    for (var np = 0; np < navPrev.length; np++) navPrev[np].addEventListener("click", function (e) { e.stopPropagation(); navCite(this.closest(".ck-item"), -1); });
    var navNext = out.querySelectorAll(".ck-nav-next");
    for (var nn = 0; nn < navNext.length; nn++) navNext[nn].addEventListener("click", function (e) { e.stopPropagation(); navCite(this.closest(".ck-item"), 1); });
  }

  async function gotoCitationOcc(c, itemEl, pos) {
    var nav = itemEl ? itemEl.querySelector(".ck-nav") : null;

    var fx = citeFixes[citeSig(c.citation)];
    var target = (fx && fx.length) ? { caseName: c.caseName, originalCitation: fx[0].original } : c;
    var res = await selectCitationOccurrence(target, pos || 0, true);
    if (!res || !res.count) { flashEl(el("citeFlash"), "Couldn't find that citation in the document.", true); return; }
    if (nav) {
      if (res.count > 1) {
        nav.hidden = false;
        nav.setAttribute("data-pos", res.pos);
        nav.setAttribute("data-count", res.count);
        var posEl = nav.querySelector(".ck-nav-pos"); if (posEl) posEl.textContent = (res.pos + 1) + " of " + res.count;
      } else { nav.hidden = true; }
    }
  }
  function navCite(itemEl, delta) {
    if (!itemEl) return;
    var nav = itemEl.querySelector(".ck-nav"); if (!nav) return;
    var count = parseInt(nav.getAttribute("data-count"), 10) || 0;
    var pos = parseInt(nav.getAttribute("data-pos"), 10) || 0;
    if (!count) return;
    var c = citeItems[parseInt(itemEl.getAttribute("data-idx"), 10)];
    if (c) gotoCitationOcc(c, itemEl, (pos + delta + count) % count);
  }

  function normCite(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }

  function caseNameFromCite(s) {
    var str = String(s || "").trim();
    var m = str.match(/^(.*?),\s*\d/);
    return m ? m[1].trim() : str;
  }

  function citeSig(s) {
    var str = String(s || "");
    var m = str.match(/(\d+)\s+([A-Za-z][A-Za-z0-9.\s]*?)\s+(\d+)(?:[,\s(]|$)/);
    if (m) return "R|" + m[1] + "|" + m[2].replace(/[.\s]+/g, "").toLowerCase() + "|" + m[3];

    var rn = str.match(/\d+[A-Za-z]?:\d+[\dA-Za-z:.\-]*/);
    if (rn) return "N|" + rn[0].replace(/[\s.]+/g, "").toLowerCase();
    return "F|" + normCite(str);
  }

  async function fetchCiteFixes(text) {
    try {

      var r = await api("/api/check-citation-format", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text, mode: citeStyle }) });
      if (!(r && r.ok && Array.isArray(r.items))) return;
      citeFixes = {};
      r.items.forEach(function (it) {
        if (!(it && it.original && it.suggested)) return;
        var k = citeSig(it.original);
        if (!citeFixes[k]) citeFixes[k] = [];

        if (!citeFixes[k].some(function (f) { return f.original === it.original; })) citeFixes[k].push({ original: it.original, suggested: it.suggested });
      });
      var out = el("citeResults");
      if (out && lastCiteResult) renderCitations(out, lastCiteResult);
    } catch (_) {  }
  }

  var _FIX_DASH = "\\-\\u2010-\\u2015", _FIX_INVIS = "[\\u00ad\\u200b-\\u200f\\u2060\\ufeff]*";

  function citeFindRe(original) {
    var out = "", t = String(original || "").trim().replace(/\s+/g, " ");
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === " ") { out += "\\s+"; continue; }
      if (/['\u2018\u2019]/.test(ch)) out += "['\\u2018\\u2019]";
      else if (/["\u201c\u201d]/.test(ch)) out += "[\"\\u201c\\u201d]";
      else if (/[\-\u2010-\u2015]/.test(ch)) out += "[" + _FIX_DASH + "]";
      else if (ch === ",") out += "\\s*,";
      else out += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out += _FIX_INVIS;
    }
    return new RegExp("(?<![A-Za-z0-9])" + out + "(?![A-Za-z0-9])", "g");
  }
  function _fixNorm(s) {
    return /^\s+$/.test(s) ? " " : s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-");
  }

  function citeEdits(actual, suggested) {
    var re = /[A-Za-z0-9]+|\s+|[^A-Za-z0-9\s]/g, a = String(actual).match(re) || [], b = String(suggested).match(re) || [], L = [], i, j;
    for (i = a.length; i >= 0; i--) {
      L[i] = [];
      for (j = b.length; j >= 0; j--) L[i][j] = (i === a.length || j === b.length) ? 0 : _fixNorm(a[i]) === _fixNorm(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
    var at = [], off = 0;
    for (i = 0; i < a.length; i++) { at.push(off); off += a[i].length; }
    var flat = _fixNormAll(actual), edits = [], bad = false;
    function edit(k, to, mode) {
      if (k < 0 || /^\s+$/.test(a[k])) { bad = true; return; }
      var tok = _fixNorm(a[k]), nth = -1, of = 0, p = flat.indexOf(tok);
      while (p >= 0) { if (p === at[k]) nth = of; of++; p = flat.indexOf(tok, p + tok.length); }
      if (nth < 0) { bad = true; return; }
      edits.push({ tok: a[k], nth: nth, of: of, to: to, mode: mode });
    }
    i = 0; j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && _fixNorm(a[i]) === _fixNorm(b[j])) { i++; j++; continue; }
      var d0 = i, ins = "";
      while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && _fixNorm(a[i]) === _fixNorm(b[j]))) {
        if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) i++; else ins += b[j++];
      }
      if (i === d0) edit(d0 - 1, ins, "after");
      else { edit(d0, ins, "replace"); for (var k = d0 + 1; k < i; k++) edit(k, "", "replace"); }
    }
    return bad ? null : edits;
  }
  function _fixNormAll(s) { return String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-"); }

  function _fixEnds(actual) {
    var parts = String(actual).split(/[\u0000-\u001f\u2028\u2029]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length === 1 && parts[0].length <= 200) return [parts[0]];
    return [parts[0].slice(0, 200), parts[parts.length - 1].slice(-60)];
  }
  function _fixFind(range, text) {
    var s = range.search(String(text).replace(/\^/g, "^^"), { matchCase: true, matchWildcards: false });
    s.load("items"); return s;
  }

  async function applyFixesInDoc(fixes) {
    return Word.run(async function (context) {
      var paras = context.document.body.paragraphs;
      paras.load("items/text");
      await context.sync();
      var jobs = [];
      (paras.items || []).forEach(function (p) {
        var taken = [];
        fixes.slice().sort(function (x, y) { return y.original.length - x.original.length; }).forEach(function (f) {
          var re = citeFindRe(f.original), t = p.text || "", m, seen = {};
          while ((m = re.exec(t)) !== null) {
            var s0 = m.index, e0 = s0 + m[0].length;
            if (taken.some(function (x) { return s0 < x[1] && x[0] < e0; })) continue;
            taken.push([s0, e0]);
            if (seen[m[0]]) continue;
            seen[m[0]] = true;
            var ends = _fixEnds(m[0]);
            jobs.push({ actual: m[0], to: f.suggested, head: _fixFind(p, ends[0]), tail: ends[1] ? _fixFind(p, ends[1]) : null });
          }
        });
      });
      if (!jobs.length) return 0;
      await context.sync();
      var spots = [];
      jobs.forEach(function (jb) {
        var hs = jb.head.items || [], ts = jb.tail ? (jb.tail.items || []) : null;
        if (hs.length > 20 || (ts && ts.length !== hs.length)) return;
        hs.forEach(function (h, n) {
          var r = ts ? h.expandTo(ts[n]) : h, ed = citeEdits(jb.actual, jb.to);
          spots.push({ range: r, to: jb.to, edits: ed, found: (ed || []).map(function (e) { return _fixFind(r, e.tok); }) });
        });
      });
      if (!spots.length) return 0;
      await context.sync();
      spots.forEach(function (sp) {
        var sure = sp.edits && sp.edits.every(function (e, n) { return (sp.found[n].items || []).length === e.of; });
        if (!sure) { sp.range.insertText(sp.to, Word.InsertLocation.replace); return; }
        for (var n = sp.edits.length - 1; n >= 0; n--) {
          var e = sp.edits[n], tr = sp.found[n].items[e.nth];
          if (e.mode === "after") tr.insertText(e.to, Word.InsertLocation.end);
          else if (e.to) tr.insertText(e.to, Word.InsertLocation.replace);
          else tr.delete();
        }
      });
      await context.sync();
      return spots.length;
    });
  }

  async function applyCiteFixes(c, btn) {
    var sig = c ? citeSig(c.citation) : null;
    var fixes = ((sig && citeFixes[sig]) || []).filter(function (f) { return f && f.original && f.suggested && String(f.original).trim().length >= 4; });
    if (!fixes.length) { flashEl(el("citeFlash"), "Nothing to fix.", true); return; }
    var prev = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Applying..."; }
    try {
      var applied = await applyFixesInDoc(fixes);
      if (applied) {
        flashEl(el("citeFlash"), "Applied the corrected format.", false);

        var corrected = fixes[0] && fixes[0].suggested;
        if (corrected && c) {
          c.citation = corrected;
          if (c.kind === "case") { var nm = caseNameFromCite(corrected); if (nm) c.caseName = nm; }
        }
        if (sig) delete citeFixes[sig];
        var outNow = el("citeResults");
        if (outNow && lastCiteResult) renderCitations(outNow, lastCiteResult);

        try { var fc = await captureContext(); var ft = (fc && fc.fullText) || ""; lastCiteValidatedText = ft; setCiteStale(false); fetchCiteFixes(ft); } catch (_) {}
      } else {
        if (btn) { btn.disabled = false; btn.textContent = prev; }

        if (btn) { btn.textContent = "Not found"; setTimeout(function () { btn.textContent = prev; }, 2500); }
        flashEl(el("citeFlash"), "Couldn't find that citation to replace.", true);
      }
    } catch (e) { if (btn) { btn.disabled = false; btn.textContent = prev; } flashEl(el("citeFlash"), "Apply failed: " + (e && e.message ? e.message : e), true); }
  }

  async function openCitationExternal(cite, flashId, kind, page) {
  cite = String(cite || "").trim();
  if (!cite) return;
  var V = window.OJViewers;
  if (!V) { flashEl(el(flashId || "citeFlash"), "The viewer did not load. Close this pane and open it again.", true); return; }
  if (kind === "statute" || kind === "rule") { V.openSection({ citation: cite }); return; }
  if (!page) { var pin = /\d\s+[A-Z][A-Za-z0-9.' ]*?\s+\d+,\s*(\d{1,5})\b/.exec(cite); page = pin ? pin[1] : ""; }
  V.openOpinion({ citation: cite, page: page ? parseInt(page, 10) : undefined });
}

  function deriveCitationQueries(text) {
    var raw = String(text || "").trim();
    if (!raw) return { raw: "", fullQ: "", afterName: "", anchorStr: "", nameStr: "", parenStr: "" };

    var fullQ = raw.slice(0, 255);
    var afterName = raw.replace(/^.*?\sv\.?\s.+?,\s*/i, "");
    afterName = (afterName && afterName !== raw && /\d/.test(afterName)) ? afterName.slice(0, 255) : "";
    var anchorStr = ((raw.match(/\d+\s+[A-Za-z][A-Za-z0-9.'&\s]*?\s+\d+(?=[,\s(]|$)/) || [])[0] || "").trim();
    var nameStr = ((raw.match(/^(.*?\sv\.?\s.+?),\s/i) || [])[1] || "").trim();
    if (!(nameStr.length >= 4 && nameStr.length <= 150)) nameStr = "";

    var parenAll = raw.match(/\([^()]*\)/g) || [];
    var parenStr = "";
    for (var p = parenAll.length - 1; p >= 0; p--) { if (/(?:1[789]|20)\d{2}/.test(parenAll[p])) { parenStr = parenAll[p]; break; } }
    if (!parenStr && parenAll.length) parenStr = parenAll[parenAll.length - 1];
    return { raw: raw, fullQ: fullQ, afterName: afterName, anchorStr: anchorStr, nameStr: nameStr, parenStr: parenStr };
  }

  async function selectCitationOccurrence(cite, pos, broad) {
    var result = { count: 0, pos: 0 };
    pos = pos || 0;
    var citeObj = (cite && typeof cite === "object") ? cite : null;
    var rawStr = citeObj ? (citeObj.originalCitation || citeObj.citation || citeObj.caseName || "") : cite;
    var q = deriveCitationQueries(rawStr);
    if (!q.raw && !(citeObj && (citeObj.caseName || citeObj.originalCitation))) return;
    var CH = (typeof window !== "undefined" && window.CiteHighlight) || null;
    var opt = { matchCase: false, ignorePunct: true };
    try {
      await Word.run(async function (context) {
        var body = context.document.body;

        var fields = body.fields;
        fields.load("items/type");
        var exact = "";
        if (CH && citeObj) body.load("text");
        await context.sync();
        if (CH && citeObj) {
          var fullText = String(body.text || "").replace(/\r/g, "\n");
          var span = CH.findCitationSpan(fullText, citeObj);
          if (span) exact = fullText.slice(span.start, span.end).trim();
        }
        var toaUnion = null;
        (fields.items || []).forEach(function (f) {
          var t = String(f.type || "").toLowerCase();
          if (t === "toa" || t.indexOf("tableofauth") !== -1) {
            try { toaUnion = toaUnion ? toaUnion.expandTo(f.result) : f.result; } catch (_) {}
          }
        });
        var searchRoot = body;
        if (toaUnion) {
          try { searchRoot = toaUnion.getRange(Word.RangeLocation.after).expandTo(body.getRange(Word.RangeLocation.end)); }
          catch (_) { searchRoot = body; }
        }

        function cleanQ(s) {
          s = String(s == null ? "" : s);
          var out = "";
          for (var i = 0; i < s.length; i++) {
            var c = s.charCodeAt(i);
            if (c === 0x2013 || c === 0x2014) { out += "-"; }
            else if (c < 0x20 || c === 0x7F || c === 0x2028 || c === 0x2029) { out += " "; }
            else { out += s.charAt(i); }
          }
          return out.replace(/  +/g, " ").trim().slice(0, 255);
        }
        var queries = [];
        function pushQ(s) { var c = cleanQ(s); if (c && queries.indexOf(c) === -1) queries.push(c); }

        var reporterAnchor = String(q.anchorStr || "").replace(/\s+\d+$/, "").trim();
        var useReporter = reporterAnchor.length >= 5;
        if (broad && useReporter) pushQ(reporterAnchor);
        pushQ(exact);
        pushQ(q.fullQ);
        pushQ(q.afterName);
        pushQ(q.anchorStr);
        pushQ(q.nameStr);
        if (!broad && useReporter) pushQ(reporterAnchor);
        if (!queries.length) return;

        var roots = (searchRoot === body) ? [body] : [searchRoot, body];
        for (var ri = 0; ri < roots.length; ri++) {
          var root = roots[ri];
          var ss = queries.map(function (query) { var s = root.search(query, opt); s.load("items"); return s; });
          await context.sync();
          for (var i = 0; i < ss.length; i++) {
            var items = ss[i].items || [];
            if (items.length) {
              var p = ((pos % items.length) + items.length) % items.length;
              items[p].select(); await context.sync();
              result.count = items.length; result.pos = p;
              return;
            }
          }
        }
      });
    } catch (_) {  }
    return result;
  }
  async function jumpToCitation(cite) { return selectCitationOccurrence(cite, 0, false); }

  function setCiteStale(stale) {
    var s = el("citeStale"); if (s) s.hidden = true;
    headNote("citations", stale, "Document changed since last validation", "Press Validate again to check the current text");
  }
  async function checkCiteStale() {
    if (!lastCiteResult || lastCiteValidatedText == null) return;
    try {
      var ctx = await captureContext();
      var txt = (ctx && ctx.fullText) || "";
      setCiteStale(txt.trim() !== String(lastCiteValidatedText).trim());
    } catch (_) {}
  }
  function scheduleCiteStaleCheck() {
    if (!lastCiteResult || lastCiteValidatedText == null) return;
    clearTimeout(_citeStaleTimer);
    _citeStaleTimer = setTimeout(function () { checkCiteStale(); }, 1000);
  }

  async function scanCitations() {
    var btn = el("citeScan");

    if (btn && btn.disabled) return;
    var prev = btn ? btn.textContent : "Validate";
    if (btn) { btn.disabled = true; btn.textContent = "Validating..."; }
    var out = el("citeResults");
    var hadResults = !!lastCiteResult;
    setCiteContent(true);

    if (out && !hadResults) citeSkeleton(out);
    try {
      var ctx = await captureContext();
      var text = ctx.fullText || "";
      if (!text.trim()) { if (out && !hadResults) { out.innerHTML = '<div class="muted">The document is empty.</div>'; setCiteContent(true); } return; }
      var r = await api("/api/validate-citations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text }),
      });
      if (!r.ok) throw new Error(r.error || "try again");
      lastCiteResult = r;
      lastCiteValidatedText = text; setCiteStale(false);
      citeFixes = {};
      if (out) { renderCitations(out, r); setCiteContent(true); }
      fetchCiteFixes(text);
    } catch (e) {

      if (hadResults) flashEl(el("citeFlash"), "Could not refresh: " + (e && e.message ? e.message : e), true);
      else if (out) { out.innerHTML = '<div class="err-line">Validation failed: ' + esc(e && e.message ? e.message : e) + "</div>"; setCiteContent(true); }
    } finally {

      if (out && !hadResults && out.querySelector(".sk-w")) out.innerHTML = "";
      paneUnghost(out);
      if (btn) { btn.disabled = false; btn.textContent = prev; }
    }
  }

  function authorityHtml(r) {
    var name = esc((r.caseName || "").trim());
    var cite = esc((r.citation || "").trim());
    var year = (r.dateFiled || "").slice(0, 4);
    var html = "";
    if (name) html += "<i>" + name + "</i>";
    if (cite) html += (html ? ", " : "") + cite;
    if (/^\d{4}$/.test(year)) html += " (" + year + ")";
    return html || cite || name;
  }

  function authEmptyHtml(msg) {

    return msg ? '<div class="auth-empty">' + esc(msg) + "</div>" : "";
  }

  function authPreviewHtml(r) {
    var name = esc((r.caseName || "").trim());
    var cite = esc((r.citation || "").trim());
    var year = (r.dateFiled || "").slice(0, 4);
    var s = "";
    if (name) s += "<i>" + name + "</i>";
    if (cite) s += (s ? ", " : "") + cite;
    if (/^\d{4}$/.test(year)) s += " (" + year + ")";
    return s;
  }

  function authResultsHtml(results) {
    return '<div class="auth-count">' + results.length + " result" + (results.length === 1 ? "" : "s") + "</div>" +
      results.map(function (r, i) {
        var meta = [r.court, (r.dateFiled || "").slice(0, 4)].filter(Boolean).join(" · ");
        return '<div class="auth-row" data-idx="' + i + '">' +
          '<div class="auth-info">' +
            '<div class="auth-name">' + esc(r.caseName || r.citation || "(untitled)") + "</div>" +
            (r.citation ? '<div class="auth-cite">' + esc(r.citation) + "</div>" : "") +
            (meta ? '<div class="auth-meta">' + esc(meta) + "</div>" : "") +
          "</div>" +
          '<div class="auth-actions">' +
            '<button class="btn sm auth-open" type="button" data-idx="' + i + '" title="Open the opinion">Open</button>' +
            '<button class="btn sm auth-insert" type="button" data-idx="' + i + '" title="Insert at the cursor">Insert</button>' +
          "</div>" +
        "</div>";
      }).join("");
  }
  function renderAuthResults(out, results) {
    paneUnghost(out);
    if (!results || !results.length) { out.innerHTML = authEmptyHtml("No matches."); return; }
    out.innerHTML = authResultsHtml(results);
    var btns = out.querySelectorAll(".auth-insert");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () { var r = results[parseInt(this.getAttribute("data-idx"), 10)]; if (r) insertAuthority(r, this); });
    }
    var opens = out.querySelectorAll(".auth-open");
    for (var o = 0; o < opens.length; o++) {
      opens[o].addEventListener("click", function () { var r = results[parseInt(this.getAttribute("data-idx"), 10)]; if (r) openCitationExternal(r.citation || r.caseName, "authFlash"); });
    }
  }

  async function insertAuthority(r, btn) {
    var html = authPreviewHtml(r);
    if (!html) { flashEl(el("authFlash"), "Nothing to insert.", true); return; }
    if (btn) { btn.disabled = true; btn.textContent = "Inserting…"; }
    try {

      var plain = htmlToPlain(html);
      await Word.run(async function (context) {
        var sel = context.document.getSelection();
        var pieces = await insertPlain(context, sel, plain.text, Word.InsertLocation.replace);
        await reapplyEmphasis(context, pieces, plain.marks);
      });
      if (btn) btn.textContent = "Inserted";
      flashEl(el("authFlash"), "Citation inserted at your cursor.", false);
    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = "Insert"; }
      flashEl(el("authFlash"), "Insert failed: " + (e && e.message ? e.message : e), true);
    }
  }

  async function searchAuthority() {
    var inp = el("authQuery");
    var q = inp ? inp.value.trim() : "";
    var out = el("authResults");
    if (q.length < 2) { if (out) out.innerHTML = authEmptyHtml(); return; }
    var box = el("authBox"); if (box) box.classList.add("loading");
    var go = el("authSearch"); if (go) go.disabled = true;
    if (out) { out.innerHTML = authResultsHtml(SK_SAMPLE_AUTH); paneGhost(out); }
    try {
      var r = await api("/api/search-authority", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
      if (!r.ok) throw new Error(r.error || "try again");
      if (out) renderAuthResults(out, r.results || []);
    } catch (e) {
      if (out) out.innerHTML = '<div class="auth-empty err">Search failed: ' + esc(e && e.message ? e.message : e) + "</div>";
    } finally {
      paneUnghost(out);
      if (box) box.classList.remove("loading"); if (go) go.disabled = false;
    }
  }

  var _CITE_WORD = "[A-Z][a-zA-Z‘’'.\\-0-9]+";
  var _CITE_CONNECTOR = "(?:of|the|and|for|in|at|by|on|to|de|del|la|el|ex|rel|et|al)";
  var _CITE_GLUE = "(?:\\s+(?:" + _CITE_CONNECTOR + "\\s+)?|\\s*&\\s*|,\\s*(?!(?:(?:Civ|Crim|Ind|A)\\.\\s*|(?:Civil|Criminal|Docket|Index|Case|Cause|Action)\\s+){0,2}Nos?\\.))";
  var _CITE_PARTY = _CITE_WORD + "(?:" + _CITE_GLUE + _CITE_WORD + "){0,8}";
  function citeCaseRe() { return new RegExp("(" + _CITE_PARTY + "\\s+v\\.?\\s+" + _CITE_PARTY + ")", "g"); }
  var _YEAR_PAREN_RE = /\(([^()]{1,60})\)/g;
  var _YEAR_BRACKET_RE = /\[([^\[\]]{1,60})\]/g;
  var _CONTAINS_YEAR_RE = /^(?![a-z])(?:[^]*\s)?(?:1[789]|20)\d{2}[a-z]?(?:\s*[-\u2013]\s*(?:(?:1[789]|20)\d{2}|\d{2}))?(?:,\s*[A-Z][A-Za-z.'\u2019 \-]*,\s*JJ?\.)?(?:,\s*[Ii]ndex No\.\s*\d+\/\d+)?$/;
  var _CITE_SHORT_SIGNAL_RE = /\b(?:Id|Ibid)\./g;

  function _citeShortCaseRe() { return /\b([A-Z][A-Za-z‘’'.\-]+(?:\s+(?:[A-Z][A-Za-z‘’'.\-]+|of|the|and|for|by|&)){0,6})((?:,\s+\d{1,4}\s+[A-Z][A-Za-z]*\.[A-Za-z0-9.]*)|(?:,?\s+supra\b)|(?:\s+at\s+\d+\b))/g; }
  var _CITE_SHORT_COMMON_RE = /^(?:See|Id|Ibid|E\.?g|State|People|Commonwealth|United|U\.S|City|County|Board|Commissioner|Comm'?r|Department|Dep't|Estate|Matter|Director|Secretary|Trustees?|Court|Plaintiff|Defendant|Section|Exhibit|Appendix|Table|Figure|Article|Rule|Chapter|Title|Page|Note|Paragraph|Para|Point|Part|Super|App|Div|Ct|Cir|Supp|Ann)\.?$/i;
  var _CITE_LEAD_DM_RE = /^(?:See\s+also\s+|See\s+e\.g\.,?\s+|See\s+|Cf\.\s+|Accord\s+|Compare\s+|But\s+see\s+|But\s+|E\.g\.,?\s+|e\.g\.,?\s+|In\s+(?!re\s))/;

  var _COMMON_PARTY_RE = /^(?:state|people|commonwealth|united\s+states|u\.s\.|city|county|board|commissioner|comm'?r|department|dep't|estate|matter|director|secretary|trustees?)\b/i;
  function _reEsc(s) { return String(s == null ? "" : s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function _shortPartyName(full) {
    var parts = String(full || "").split(/\s+v\.?\s+/i);
    if (parts.length < 2) return "";
    var a = parts[0].trim(), b = parts[1].trim();
    var pick = (_COMMON_PARTY_RE.test(a) && !_COMMON_PARTY_RE.test(b)) ? b : a;
    pick = pick.split(",")[0].trim();
    var w = (pick.split(/\s+/)[0] || "").trim();
    if (!w || w.length < 3 || _COMMON_PARTY_RE.test(w)) return "";
    return w;
  }

  async function collapseDuplicateParens() {
    var totalFixed = 0;
    try {
      for (var pass = 0; pass < 8; pass++) {
        var fixed = await Word.run(async function (context) {
          var paras = context.document.body.paragraphs;
          paras.load("items/text");
          await context.sync();
          var jobs = [];
          var re = /(\([^()]{1,80}\)|\[[^\[\]]{1,80}\])\1+/;
          (paras.items || []).forEach(function (p) {
            var t = p.text || ""; if (!t) return;
            var m = re.exec(t);
            if (m && m[0].length <= 255 && m[0] !== m[1]) jobs.push({ para: p, from: m[0], to: m[1] });
          });
          if (!jobs.length) return 0;
          var searches = jobs.map(function (j) { var s = j.para.search(j.from, { matchCase: true, matchWildcards: false }); s.load("items"); return s; });
          await context.sync();
          var f = 0;
          for (var i = 0; i < jobs.length; i++) {
            var items = searches[i].items || [];
            if (items.length) { items[0].insertText(jobs[i].to, Word.InsertLocation.replace); f++; }
          }
          await context.sync();
          return f;
        });
        totalFixed += fixed;
        if (!fixed) break;
      }
    } catch (_) {}
    return totalFixed;
  }

  function setCiteStyleActive(s) {
    var seg = el("styleSeg");
    if (!seg) return;
    var b = seg.querySelectorAll(".seg-btn");
    for (var i = 0; i < b.length; i++) b[i].classList.toggle("active", b[i].getAttribute("data-style") === s);
  }

  async function applyCitationStyle(style) {
    if (!CITE_STYLE_LABEL[style]) return;
    citeStyle = style;

    saveDocState({ citeStyle: style });
    setCiteStyleActive(style);
    var seg = el("styleSeg");
    var btns = seg ? seg.querySelectorAll(".seg-btn") : [];
    for (var d = 0; d < btns.length; d++) btns[d].disabled = true;
    flashEl(el("styleFlash"), "Applying " + CITE_STYLE_LABEL[style] + " style...", false);
    var italic = (style !== "nj");
    var toBracket = (style === "ny");
    try {

      try { await collapseDuplicateParens(); } catch (_) {}
      var changed = 0;
      await Word.run(async function (context) {
        var paras = context.document.body.paragraphs;
        paras.load("items");
        await context.sync();
        var items = paras.items;
        for (var p = 0; p < items.length; p++) items[p].load("text");
        await context.sync();

        var shortNames = [];
        (function () {
          var seen = {};
          for (var pi = 0; pi < items.length; pi++) {
            var txt = items[pi].text || ""; if (!txt.trim()) continue;
            var rr = citeCaseRe(), mm;
            while ((mm = rr.exec(txt)) !== null) {
              var full = mm[1]; if (!full || seen[full]) continue; seen[full] = 1;
              var sn = _shortPartyName(full);

              if (sn && /^(?:N[.]J|N[.]Y|U[.]S|N[.]C|N[.]D|N[.]H|N[.]M|S[.]C|S[.]D|R[.]I|D[.]C|P[.]R|V[.]I|W[.] ?Va)[.]?$/i.test(sn)) sn = "";

              if (sn) shortNames.push({ name: sn, sig: new RegExp("(?<!\\d[\\s\\u00a0])\\b" + _reEsc(sn) + "\\b[^]{0,40}?(?:,\\s*supra\\b|\\bat\\s+\\d)") });
            }
          }
        })();
        var ops = [];
        for (var p2 = 0; p2 < items.length; p2++) {
          var para = items[p2];
          var text = para.text || "";
          if (!text.trim()) continue;
          var swaps = [];
          if (toBracket) text.replace(_YEAR_PAREN_RE, function (full, inner) { if (_CONTAINS_YEAR_RE.test(inner)) swaps.push({ from: full, to: "[" + inner + "]" }); return full; });
          else text.replace(_YEAR_BRACKET_RE, function (full, inner) { if (_CONTAINS_YEAR_RE.test(inner)) swaps.push({ from: full, to: "(" + inner + ")" }); return full; });
          var names = {}, re = citeCaseRe(), m;
          while ((m = re.exec(text)) !== null) { if (m[1]) names[m[1]] = true; }
          _CITE_SHORT_SIGNAL_RE.lastIndex = 0;
          while ((m = _CITE_SHORT_SIGNAL_RE.exec(text)) !== null) { names[m[0]] = true; }

          for (var sni = 0; sni < shortNames.length; sni++) {
            if (shortNames[sni].sig.test(text)) names[shortNames[sni].name] = true;
          }

          var scRe = _citeShortCaseRe(), scm;
          while ((scm = scRe.exec(text)) !== null) {
            var nm = scm[1]; var dm = nm.match(_CITE_LEAD_DM_RE); if (dm) nm = nm.slice(dm[0].length);
            var fw = nm.replace(/^(?:The|A|An)\s+/i, "").split(/[\s,]+/)[0] || "";

            var statuteRef = /^,\s+\d{1,4}\s+(?:U\.S\.C\.|C\.F\.R\.)/.test(scm[2]) &&
              (/(?:^|[^A-Za-z])[Tt]he\s+$/.test(text.slice(0, scm.index)) ||
               /^(?:The|A|An)\s+/i.test(nm) ||
               /^[A-Z]{3,}$/.test(fw));
            if (nm && !_CITE_SHORT_COMMON_RE.test(fw) && !statuteRef) names[nm] = true;
          }

          for (var s = 0; s < swaps.length; s++) {
            try { var rc = para.search(swaps[s].from, { matchCase: true, matchWildcards: false }); rc.load("items"); ops.push({ search: rc, kind: "text", to: swaps[s].to }); } catch (_) {}
          }
          for (var nm in names) {
            if (!names.hasOwnProperty(nm)) continue;
            try { var rn = para.search(nm, { matchCase: true, matchWildcards: false }); rn.load("items"); ops.push({ search: rn, kind: "emph" }); } catch (_) {}
          }
        }
        await context.sync();
        for (var o = 0; o < ops.length; o++) {
          var found = ops[o].search.items || [];

          if (ops[o].kind === "text" && found.length > 6) continue;
          for (var f = 0; f < found.length; f++) {
            if (ops[o].kind === "text") { found[f].insertText(ops[o].to, Word.InsertLocation.replace); changed++; }
            else { try { found[f].font.italic = italic; found[f].font.underline = italic ? Word.UnderlineType.none : Word.UnderlineType.single; } catch (_) {} }
          }
        }
        await context.sync();
      });
      flashEl(el("styleFlash"), CITE_STYLE_LABEL[style] + " style applied. Ctrl+Z undoes it.", false);

      var cc = el("citeCard");
      if (cc && cc.classList.contains("has-content") && lastCiteResult) {
        try { var fc = await captureContext(); fetchCiteFixes((fc && fc.fullText) || ""); } catch (_) {}
      }
    } catch (e) {
      flashEl(el("styleFlash"), "Could not apply style: " + (e && e.message ? e.message : e), true);
    } finally {
      for (var d2 = 0; d2 < btns.length; d2++) btns[d2].disabled = false;
    }
  }

  async function bodyAfterToaRange(context, body) {
    var fields = body.fields;
    fields.load("items/type");
    await context.sync();
    var toaUnion = null;
    (fields.items || []).forEach(function (f) {
      var t = String(f.type || "").toLowerCase();
      if (t === "toa" || t.indexOf("tableofauth") !== -1) {
        try { toaUnion = toaUnion ? toaUnion.expandTo(f.result) : f.result; } catch (_) {}
      }
    });
    if (toaUnion) {
      try { return toaUnion.getRange(Word.RangeLocation.after).expandTo(body.getRange(Word.RangeLocation.end)); }
      catch (_) { return body; }
    }

    try {
      var paras = body.paragraphs;
      paras.load("items/text");
      await context.sync();
      var items = paras.items || [];
      var start = -1, end = -1;
      for (var i = 0; i < items.length; i++) {
        var txt = String(items[i].text || "");
        if (start < 0) { if (isToaHeadingLine(txt)) start = i; continue; }
        if (isToaEndHeading(txt)) { end = i; break; }
      }
      if (start >= 0) {
        var from = (end >= 0) ? items[end] : null;
        if (from) return from.getRange(Word.RangeLocation.start).expandTo(body.getRange(Word.RangeLocation.end));

        return items[start].getRange(Word.RangeLocation.end).expandTo(body.getRange(Word.RangeLocation.end));
      }
    } catch (_) {  }
    return body;
  }

  async function shortformFromAssistant() {
    flashEl(el("asstFlash"), "Scanning the document for repeat citations...", false, true);
    try {
      var docText = await Word.run(async function (context) {
        var b = context.document.body;
        var root = await bodyAfterToaRange(context, b);
        root.load("text"); await context.sync(); return root.text || "";
      });
      if (!docText.trim()) { flashEl(el("asstFlash"), "The document is empty.", true); return; }
      var r = await api("/api/shortform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: docText, useAI: false }),
      });
      if (!r.ok) throw new Error(r.error || "try again");
      var reps = r.replacements || [];
      if (!reps.length) { flashEl(el("asstFlash"), "No repeat citations to shorten.", false); return; }
      flashEl(el("asstFlash"), "", false);
      openShortformReview(docText, reps);
    } catch (e) {
      flashEl(el("asstFlash"), "Short form failed: " + (e && e.message ? e.message : e), true);
    }
  }

  async function shortformDocument() {
    var btn = el("sfConvert");
    if (btn) btn.disabled = true;
    flashEl(el("sfFlash"), "Scanning the document for repeat citations...", false);
    try {
      var docText = await Word.run(async function (context) {
        var b = context.document.body;
        var root = await bodyAfterToaRange(context, b);
        root.load("text"); await context.sync(); return root.text || "";
      });
      if (!docText.trim()) { flashEl(el("sfFlash"), "The document is empty.", true); return; }
      var r = await api("/api/shortform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: docText, useAI: false }),
      });
      if (!r.ok) throw new Error(r.error || "try again");
      var reps = r.replacements || [];
      if (!reps.length) { flashEl(el("sfFlash"), "No repeat citations to shorten.", false); return; }
      flashEl(el("sfFlash"), "", false);
      openShortformReview(docText, reps);
    } catch (e) {
      flashEl(el("sfFlash"), "Short form failed: " + (e && e.message ? e.message : e), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function openShortformReview(docText, reps) {
    var changes = [];
    for (var i = 0; i < reps.length; i++) {
      var rp = reps[i];
      var from = (rp.start != null && rp.end != null) ? docText.slice(rp.start, rp.end) : rp.from;
      if (!from || !from.trim() || from.length > 255) continue;
      changes.push({ key: changes.length, from: from, to: rp.text, uncertain: !!rp.uncertain, included: true });
    }
    if (!changes.length) { flashEl(el("sfFlash"), "No repeat citations to shorten.", false); return; }
    var byKey = {}; changes.forEach(function (c) { byKey[c.key] = c; });

    var modal = document.createElement("div");
    modal.className = "sf-overlay";
    modal.innerHTML =
      '<div class="sf-modal" role="dialog" aria-label="Short form citations">' +
        '<div class="sf-modal-head">' +
          '<div class="sf-modal-title">Short form citations</div>' +
          '<div class="sf-modal-sub">' + changes.length + " change" + (changes.length === 1 ? "" : "s") + "</div>" +
        "</div>" +
        '<div class="sf-modal-body">' +
          changes.map(function (c) {
            return '<label class="sf-change" data-key="' + c.key + '">' +
              '<input type="checkbox" class="sf-cb" checked />' +
              '<span class="sf-change-text">' +
                (c.uncertain ? '<span class="sf-check" title="The short name was uncertain, verify it">Check</span> ' : "") +
                '<span class="sf-from">' + esc(c.from) + "</span>" +
                '<span class="sf-arrow"> ' + ICON_ARROW + " </span>" +
                '<span class="sf-to">' + esc(c.to) + "</span>" +
              "</span>" +
            "</label>";
          }).join("") +
        "</div>" +
        '<div class="sf-modal-foot">' +
          '<button class="btn sm secondary sf-cancel" type="button">Cancel</button>' +
          '<button class="btn sm primary sf-apply" type="button">Apply selected (' + changes.length + ")</button>" +
        "</div>" +
      "</div>";
    document.body.appendChild(modal);

    function close() { if (modal.parentNode) modal.parentNode.removeChild(modal); }
    function refreshCount() {
      var n = modal.querySelectorAll(".sf-cb:checked").length;
      var ap = modal.querySelector(".sf-apply");
      ap.textContent = "Apply selected (" + n + ")";
      ap.disabled = n === 0;
    }
    modal.addEventListener("click", function (e) { if (e.target === modal) close(); });
    modal.querySelector(".sf-cancel").addEventListener("click", close);
    var cbs = modal.querySelectorAll(".sf-cb");
    for (var b = 0; b < cbs.length; b++) cbs[b].addEventListener("change", refreshCount);
    modal.querySelector(".sf-apply").addEventListener("click", async function () {
      var rows = modal.querySelectorAll(".sf-change");
      for (var r = 0; r < rows.length; r++) {
        var ch = byKey[parseInt(rows[r].getAttribute("data-key"), 10)];
        var cb = rows[r].querySelector(".sf-cb");
        if (ch) ch.included = !!(cb && cb.checked);
      }
      close();
      await applyShortformChanges(changes);
    });
  }

  async function applyShortformChanges(changes) {
    var groups = {}, order = [];
    for (var i = 0; i < changes.length; i++) {
      var c = changes[i];
      if (!groups[c.from]) { groups[c.from] = []; order.push(c.from); }
      groups[c.from].push(c);
    }
    var applied = 0;
    try {
      await Word.run(async function (context) {
        var body = context.document.body;

        var root = await bodyAfterToaRange(context, body);
        var searches = [];
        for (var g = 0; g < order.length; g++) {
          try { var sc = root.search(order[g], { matchCase: true, matchWildcards: false }); sc.load("items"); searches.push({ sc: sc, list: groups[order[g]] }); } catch (_) {}
        }
        await context.sync();
        for (var s = 0; s < searches.length; s++) {
          var ranges = searches[s].sc.items || [];
          var list = searches[s].list;
          var extra = ranges.length - list.length; if (extra < 0) extra = 0;
          for (var k = 0; k < list.length; k++) {
            if (!list[k].included) continue;
            var idx = extra + k;
            if (idx >= 0 && idx < ranges.length) { ranges[idx].insertText(list[k].to, Word.InsertLocation.replace); applied++; }
          }
        }
        await context.sync();
      });
      flashEl(el("sfFlash"), applied
        ? (applied + " citation" + (applied === 1 ? "" : "s") + " shortened. Ctrl+Z undoes it.")
        : "Nothing was applied.", !applied);
    } catch (e) {
      flashEl(el("sfFlash"), "Short form failed: " + (e && e.message ? e.message : e), true);
    }
  }

  async function convertSelectionShort() {
    var sel = curSelection;
    if (!sel || !sel.trim()) { flashEl(el("sfFlash"), "Highlight some text first.", true); return; }
    var btn = el("ctConvert"); if (btn) btn.disabled = true;
    flashEl(el("sfFlash"), "Shortening the selection...", false);
    try {
      var r = await api("/api/shortform", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: sel, useAI: false }) });
      if (!r.ok) throw new Error(r.error || "try again");
      var reps = r.replacements || [];
      if (!reps.length) { flashEl(el("sfFlash"), "No repeat citations to shorten in the selection.", false); return; }
      var groups = {}, order = [];
      for (var i = 0; i < reps.length; i++) {
        var rp = reps[i];
        var from = (rp.start != null && rp.end != null) ? sel.slice(rp.start, rp.end) : rp.from;
        if (!from || !from.trim() || from.length > 255) continue;
        if (!groups[from]) { groups[from] = []; order.push(from); }
        groups[from].push(rp.text);
      }
      var applied = 0;
      await Word.run(async function (context) {
        var root = context.document.getSelection();
        var searches = [];
        for (var g = 0; g < order.length; g++) {
          try { var sc = root.search(order[g], { matchCase: true, matchWildcards: false }); sc.load("items"); searches.push({ sc: sc, tos: groups[order[g]] }); } catch (_) {}
        }
        await context.sync();
        for (var s = 0; s < searches.length; s++) {
          var ranges = searches[s].sc.items || [];
          var tos = searches[s].tos;
          var extra = ranges.length - tos.length; if (extra < 0) extra = 0;
          for (var k = 0; k < tos.length; k++) { var idx = extra + k; if (idx >= 0 && idx < ranges.length) { ranges[idx].insertText(tos[k], Word.InsertLocation.replace); applied++; } }
        }
        await context.sync();
      });
      flashEl(el("sfFlash"), applied
        ? (applied + " citation" + (applied === 1 ? "" : "s") + " shortened in the selection. Press Undo (Ctrl+Z) to revert.")
        : "Could not match the citations in place.", !applied);
    } catch (e) {
      flashEl(el("sfFlash"), "Short form failed: " + (e && e.message ? e.message : e), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setCiteContent(open) {
    var card = el("citeCard"), body = el("citeBody"), head = el("citeHead");
    if (card) { card.classList.add("has-content"); card.classList.toggle("open", !!open); }
    if (body) body.hidden = !open;
    if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function setCiteOpen(open) {
    var card = el("citeCard"), body = el("citeBody"), head = el("citeHead");
    if (!card || !card.classList.contains("has-content")) return;
    card.classList.toggle("open", !!open);
    if (body) body.hidden = !open;
    if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
  }

  async function streamSSE(path, body, onDelta) {
  return window.OJBridge.stream(path, body, onDelta);
}

  function analysisToHtml(text) {

    if (window.AnalysisPanels && window.AnalysisPanels.render) return window.AnalysisPanels.render(text, { edits: true, cases: true });
    return plainAnalysisToHtml(text);
  }
  function plainAnalysisToHtml(text) {
    var lines = String(text == null ? "" : text).replace(/\r\n/g, "\n").split("\n");
    var html = "", inList = false;
    lines.forEach(function (ln) {
      var t = ln.trim();
      var b = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      if (/^[-•]\s+/.test(t)) {
        if (!inList) { html += "<ul>"; inList = true; }
        html += "<li>" + b.replace(/^[-•]\s+/, "") + "</li>";
      } else {
        if (inList) { html += "</ul>"; inList = false; }
        if (!t) return;
        if (/^[A-Z][A-Z \-]{2,}$/.test(t)) html += '<div class="an-head">' + b + "</div>";
        else html += "<p>" + b + "</p>";
      }
    });
    if (inList) html += "</ul>";
    return html;
  }

  var AN_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:5px">' +
    '<path d="M16.9 9.4A6.5 6.5 0 1 1 11.6 4.1"/>' +
    '<path d="M15.3 15.3L20.5 20.5" stroke-width="2.6"/>' +
    '<path d="M18 1.9c.4 1.7 1.4 2.7 3.1 3.1c-1.7.4-2.7 1.4-3.1 3.1c-.4-1.7-1.4-2.7-3.1-3.1c1.7-.4 2.7-1.4 3.1-3.1z" stroke-width="1.6"/></svg>';
  function anBtnLabel(btn, text) { if (btn) btn.innerHTML = AN_ICON + text; }
  function analysisScreenHtml() {
    return '<div class="analysis-screen">' +
      '<p id="anIntro" class="muted" style="margin:0 0 10px;font-size:12px;line-height:1.5;">A review of the whole document. Confirm anything marked VERIFY.</p>' +
      '<div class="btn-row" style="margin-bottom:4px;"><button id="anRunBtn" class="btn sm primary" type="button">' + AN_ICON + 'Analyze</button><span id="anWhen" class="an-when"></span></div>' +
      '<div id="anChanged" class="an-changed" hidden>Document changed since this analysis.</div>' +
      '<div id="anFlash" class="flash"></div>' +
      '<div id="anOut" class="analysis an-fill" hidden></div>' +
      "</div>";
  }

  var _an = { acc: "", scope: null, note: "", running: false, done: false, failed: "", sig: "", at: 0, by: "", changed: false, top: 0, seq: 0 };
  function _anSig(text) {
    var s = String(text || "").replace(/\s+/g, " ").trim(), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return s.length + ":" + (h >>> 0).toString(36);
  }
  var _anAskAiHandle = null, _anWatch = 0;
  function wireAnalysis() {
    var btn = el("anRunBtn"), out = el("anOut");
    if (btn) btn.addEventListener("click", runDocAnalysis);
    wireAnalysisAskAi();
    if (out) out.addEventListener("scroll", function () { if (!_an.running) _an.top = out.scrollTop; }, { passive: true });

    if (!_anWatch) {
      _anWatch = setInterval(function () { if (curScreen === "analysis" && el("anOut")) anCheckChanged(); }, 4000);
      try { window.addEventListener("focus", function () { if (curScreen === "analysis" && el("anOut")) anCheckChanged(); }); } catch (_) {}
    }

    if (_an.running || _an.done || _an.failed || _an.note) { anPaint(true); anCheckChanged(); }
  }

  function anPaint(restoring) {
    var btn = el("anRunBtn"), out = el("anOut"), intro = el("anIntro"), note = el("anChanged"), when = el("anWhen");
    if (!out) return;
    var any = _an.running || _an.done || !!_an.failed || !!_an.note;
    if (intro) intro.style.display = any ? "none" : "";
    if (btn) { btn.disabled = _an.running; anBtnLabel(btn, _an.running ? "Analyzing..." : (_an.done || _an.failed) ? "Reanalyze" : "Analyze"); }
    if (note) note.hidden = !(_an.done && _an.changed && !_an.running);
    if (when) when.textContent = (_an.done && !_an.running && _an.at) ? anWhenText() : "";
    if (!any) { out.hidden = true; out.innerHTML = ""; return; }
    out.hidden = false;
    out.classList.toggle("streaming", _an.running);
    var head = _an.scope ? _anScopeHtml(_an.scope) : "";
    if (_an.acc.trim()) out.innerHTML = head + analysisToHtml(_an.acc);

    else out.innerHTML = head + ((!_an.running && _an.failed) ? '<div class="err-line">Analysis failed.</div>' : _an.note + (_an.running ? anSkeletonHtml() : ""));
    if (_an.running) { anGhostSkeleton(out); out.setAttribute("aria-busy", "true"); } else out.removeAttribute("aria-busy");
    if (_an.running) { out.scrollTop = _an.acc.trim() ? out.scrollHeight : 0; return; }
    if (_an.acc.trim()) { try { wireAnalysisCaseLinks(out); } catch (_) {} try { wireAnalysisCaseCites(out); } catch (_) {} try { wireAnalysisPincites(out); } catch (_) {} try { wireAnalysisStatuteCites(out); } catch (_) {} anWireEdits(out); }
    if (restoring) out.scrollTop = _an.top || 0;
  }
  function anStream() {
    var out = el("anOut");
    if (!out) return;
    out.innerHTML = (_an.scope ? _anScopeHtml(_an.scope) : "") + analysisToHtml(_an.acc);
    out.scrollTop = out.scrollHeight;
  }

  var _anDocNow = null;

  function _anLocate(doc, find) {
    var AE = window.AnalysisEdits;
    if (!AE || !doc) return null;
    var at = AE.locate(doc, find);
    if (at) return at;
    var re = /\s*[\u2013\u2014]\s*/g, alt = "", map = [], last = 0, m, i;
    while ((m = re.exec(doc)) !== null) {
      for (i = last; i < m.index; i++) { alt += doc[i]; map.push(i); }
      alt += ", "; map.push(m.index, m.index);
      last = re.lastIndex;
    }
    if (!map.length) return null;
    for (i = last; i < doc.length; i++) { alt += doc[i]; map.push(i); }
    var a2 = AE.locate(alt, find);
    if (!a2) return null;
    return { start: map[a2.start], end: a2.end > 0 ? map[a2.end - 1] + 1 : 0 };
  }
  function _anHas(text) { return _anDocNow != null && !!_anLocate(_anDocNow, text); }

  function _anSearchText(s) { return String(s).replace(/\^/g, "^^").replace(/\t/g, "^t").replace(/\v/g, "^l"); }

  async function _anPutAt(context, body, doc, at, text) {
        if (!at || at.end <= at.start) return false;
        var sub = doc.slice(at.start, at.end);

        var n1 = sub.indexOf("\n"), n2 = sub.lastIndexOf("\n");
        var head = (n1 < 0 ? sub : sub.slice(0, n1)).slice(0, 255);
        var tail = n2 < 0 ? sub : sub.slice(n2 + 1);
        if (tail.length > 255) tail = tail.slice(tail.length - 255);
        if (!head.trim() || !tail.trim()) return false;
        var nth = 0, p = -1;
        while ((p = doc.indexOf(head, p + 1)) >= 0 && p < at.start) nth++;
        var heads = body.search(_anSearchText(head), { matchCase: true });
        heads.load("items");
        await context.sync();
        var h = heads.items[nth];
        if (!h) return false;
        var range = h;
        if (head !== sub) {
          var tails = body.search(_anSearchText(tail), { matchCase: true });
          tails.load("items");
          await context.sync();
          var rel = tails.items.map(function (t) { return h.compareLocationWith(t); });
          await context.sync();
          var t = null;
          for (var k = 0; k < rel.length; k++) {
            var v = rel[k].value;
            if (v === "Before" || v === "AdjacentBefore" || v === "OverlapsBefore" || v === "ContainsStart") { t = tails.items[k]; break; }
          }
          if (!t) return false;
          range = h.expandTo(t);
        }

        var wasU = "", wasI = false;
        try { range.load("font/underline,font/italic"); await context.sync(); wasU = range.font.underline; wasI = range.font.italic; } catch (_) {}
        var allU = !!wasU && wasU !== "None" && wasU !== "Mixed", allI = wasI === true;
        var pieces = await insertPlain(context, range, text, Word.InsertLocation.replace);
        try {
          for (var q = 0; q < pieces.length; q++) {
            if (!allU) pieces[q].font.underline = Word.UnderlineType.none;
            if (!allI) pieces[q].font.italic = false;
          }
          await context.sync();
          var mode = activeCiteMode(), marks = [];
          String(text == null ? "" : text).replace(/\r/g, "").split("\n").forEach(function (ln) {
            var hh = styleLineForDoc(ln, mode);
            if (hh && hh !== esc(ln)) marks = marks.concat(htmlToPlain(hh).marks);
          });
          marks = marks.filter(function (mk) { return mk.kind === "u" ? !allU : mk.kind === "i" ? !allI : false; });
          await reapplyEmphasis(context, pieces, marks);
        } catch (_) {}
        return true;
  }

  async function anApplyEdit(e) {
    if (!window.AnalysisEdits) return false;
    var ok = false, place = null;
    try {
      ok = await Word.run(async function (context) {
        var body = context.document.body;
        body.load("text");
        await context.sync();
        var doc = String(body.text || "").replace(/\r/g, "\n");
        var at = _anLocate(doc, e.find);
        if (!(await _anPutAt(context, body, doc, at, e.replace))) return false;
        try {
          body.load("text");
          await context.sync();
          place = window.AnalysisEdits.placeFrom(doc, String(body.text || "").replace(/\r/g, "\n"), at);

          if (place && (!place.put.trim() || !place.old.trim())) place = null;
        } catch (_) { place = null; }
        return true;
      });
    } catch (_) { ok = false; }
    try { anRefreshEdits(await analysisDocText()); } catch (_) {}
    return ok ? (place ? { ok: true, undo: place } : true) : false;
  }

  async function anUndoEdit(u) {
    var AE = window.AnalysisEdits, place = u && u.undo;
    if (!AE || !AE.locatePlace || !place || !place.put) return false;
    var ok = false;
    try {
      ok = await Word.run(async function (context) {
        var body = context.document.body;
        body.load("text");
        await context.sync();
        var doc = String(body.text || "").replace(/\r/g, "\n");
        return await _anPutAt(context, body, doc, AE.locatePlace(doc, place), place.old);
      });
    } catch (_) { ok = false; }
    try { anRefreshEdits(await analysisDocText()); } catch (_) {}
    return ok;
  }

  async function anUndoCase(u) {
    var AE = window.AnalysisEdits, places = (u && Array.isArray(u.undo)) ? u.undo : [];
    if (!AE || !AE.locatePlace || !places.length) return false;
    var text = "";
    try { text = String(await analysisDocText() || ""); } catch (_) { return false; }
    for (var i = 0; i < places.length; i++) { if (!places[i] || !AE.locatePlace(text, places[i])) return false; }
    for (var j = places.length - 1; j >= 0; j--) {
      if (!(await anUndoEdit({ undo: places[j] }))) return { ok: false, error: "The text has changed since. Only part of it could be undone" };
    }
    return true;
  }

  async function anApplyCase(c) {
    var text = "";
    try { text = String(await analysisDocText() || ""); } catch (_) { text = ""; }
    if (!text.trim()) return { error: "The document has no text to change." };
    var r = null;
    try {
      r = await api("/api/apply-case", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text, cite: c.cite, why: c.why, caseContext: getCaseContext(), fix: c.fix === true }) });
    } catch (e) { r = { error: (e && e.message) ? e.message : "AI is unavailable." }; }
    if (!r || r.error || !r.edits || !r.edits.length) return { error: (r && r.error) || (c.fix ? "It could not be fixed." : "The authority could not be applied.") };

    var made = [], places = [];
    for (var i = 0; i < r.edits.length; i++) {
      var did = await anApplyEdit(r.edits[i]);
      if (did) { made.push({ find: r.edits[i].find, replace: r.edits[i].replace }); places.push(did.undo || null); }
    }
    var canUndo = places.length && places.every(Boolean);
    return made.length ? { ok: true, edits: made, undo: canUndo ? places : null } : { error: (c.fix ? "The words to correct" : "Its place") + " were not found in the document. The document may have changed." };
  }
  function anWireEdits(out) {
    if (!out || !window.AnalysisPanels || !window.AnalysisPanels.wire || !out.querySelector(".an-edit, .an-case")) return;
    window.AnalysisPanels.wire(out, anApplyEdit, _anDocNow != null ? _anHas : undefined, anUndoEdit, { icon: ICON_UNDO });
    if (window.AnalysisPanels.wireCases) window.AnalysisPanels.wireCases(out, anApplyCase, _anDocNow != null ? _anHas : undefined, anUndoCase, { icon: ICON_UNDO });
    if (_anDocNow == null) analysisDocText().then(anRefreshEdits, function () {});
  }

  function anRefreshEdits(text) {
    _anDocNow = String(text == null ? "" : text);
    if (!window.AnalysisPanels || !window.AnalysisPanels.refresh) return;
    [el("anOut"), el("analyzeOut")].forEach(function (o) { if (o && o.querySelector(".an-edit, .an-case")) window.AnalysisPanels.refresh(o, _anHas); });
  }

  function anWhenText() {
    var d = new Date(Number(_an.at) || 0), s = "";
    try { s = d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (_) { s = ""; }
    var by = String(_an.by || ""), me = String(docState.me || "");
    return s + (by && by !== me ? ", " + by : "");
  }

  async function anCheckChanged() {
    if (!_an.done || _an.running || !_an.sig) return;
    var text = "";
    try { text = await analysisDocText(); } catch (_) { return; }
    anRefreshEdits(text);
    var changed = _anSig(text) !== _an.sig;
    if (changed === _an.changed) return;
    _an.changed = changed;
    var note = el("anChanged");
    if (note) note.hidden = !(changed && _an.done && !_an.running);
  }

  function wireAnalysisAskAi() {
  var out = el("anOut");
  if (!out || !window.AnalysisAskAi) return;
  try { if (_anAskAiHandle) _anAskAiHandle.destroy(); } catch (_) {}
  _anAskAiHandle = AnalysisAskAi.attach({
    root: out,
    scroller: out,
    aiCall: function (d) {
      var ready = d && d.revisePrompt === OJ_READY_MARK;
      var body = ready ? { selection: String(d.text || "") } : { selection: String(d.text || ""), instruction: String((d && d.revisePrompt) || "") };
      return window.OJ.ai(ready ? "brief-ready" : "ai-revise", body)
        .then(function (r) { return { text: String((r.result && r.result.text) || "") }; })
        .catch(function (e) { return { error: (e && e.message) ? e.message : "The assistant is not available." }; });
    },
    citeStyle: function () { return activeCiteMode(); },
    ask: { buildPrompt: function (_sel, q) { return String(q == null ? "" : q); } },
    ready: {
      label: "Brief ready",
      tooltip: "Rewrite the selection into motion-ready text for the brief",
      buildPrompt: function () { return { revisePrompt: OJ_READY_MARK, busyLabel: "Making it brief ready…" }; }
    }
  });
}
  async function analysisDocText() {
    return await Word.run(async function (context) {
      var b = context.document.body; b.load("text"); await context.sync();
      return String(b.text || "").replace(/\r/g, "\n");
    });
  }

  var AN_MIN_SELECTION = 60;
  async function analysisSelectionText() {
    try {
      var s = await Word.run(async function (context) {
        var sel = context.document.getSelection(); sel.load("text"); await context.sync();
        return String(sel.text || "").replace(/\r/g, "\n").trim();
      });
      return s.replace(/\s+/g, "").length >= AN_MIN_SELECTION ? s : "";
    } catch (_) { return ""; }
  }
  function _anScopeOf(selected) {
    var words = selected.split(/\s+/).filter(Boolean);
    return { words: words.length, lead: words.slice(0, 9).join(" ") + (words.length > 9 ? "..." : "") };
  }
  function _anScopeHtml(scope) {
    return '<div class="an-scope" style="font-weight:600;margin:0 0 8px;">Selected text, ' + (Number(scope.words) || 0) + ' words: "' + esc(String(scope.lead || "")) + '"</div>';
  }

  async function runDocAnalysis() {
    if (_an.running) return;
    var seq = ++_an.seq;
    var flash = el("anFlash");
    if (flash) flash.textContent = "";
    _an.running = true; _an.done = false; _an.failed = ""; _an.changed = false; _an.acc = ""; _an.scope = null; _an.top = 0;
    _an.note = '<div class="muted">Reviewing the whole document...</div>';
    anPaint();
    var selected = await analysisSelectionText();
    var text = "";
    try { text = await analysisDocText(); } catch (_) {}
    if (!text.trim()) {
      _an.running = false; _an.note = '<div class="muted">The document is empty.</div>';
      anPaint();
      return;
    }

    if (selected && selected.length >= text.trim().length * 0.9) selected = "";
    _an.sig = _anSig(text);
    _an.scope = selected ? _anScopeOf(selected) : null;
    _an.note = '<div class="muted">' + (selected ? "Reviewing the selected text..." : "Reviewing the whole document...") + '</div>';
    anPaint();
    try {

      var payload = selected ? { text: selected, background: text, caseContext: getCaseContext() } : { text: text, caseContext: getCaseContext() };
      await streamSSE("/api/memo-analyze", payload, function (delta) {
        if (seq !== _an.seq) return;
        _an.acc += delta;
        anStream();
      });
      if (!_an.acc.trim()) throw new Error("no analysis returned");
      _an.done = true;
    } catch (e) {
      _an.failed = "Analysis failed: " + (e && e.message ? e.message : e);
      if (el("anFlash")) flashEl(el("anFlash"), _an.failed, true);

      if (_an.acc.trim()) _an.done = true;
    } finally {
      _an.running = false;
      if (_an.done) {
        _an.at = Date.now(); _an.by = String(docState.me || "");

        saveDocState({ analysis: { text: _an.acc, scope: _an.scope, sig: _an.sig, at: _an.at } });
      }
      anPaint();

      anCheckChanged();
    }
  }

  var _AN_CAPTION_RE = (window.Citations && window.Citations.CAPTION_LEAD_RE) || /^(?:In re\b|In the Matter of\b|Matter of\b|Estate of\b|Ex parte\b)/i;
  var _AN_CAPTION_ANY_RE = (window.Citations && window.Citations.CAPTION_LEAD_SRC)
    ? new RegExp("\\b" + window.Citations.CAPTION_LEAD_SRC, "i")
    : /\b(?:In re|Matter of|Estate of|Ex parte)\b/i;

  function wireAnalysisCaseLinks(container) {
    if (!container) return;
    var bolds = container.querySelectorAll("b, strong");
    for (var i = 0; i < bolds.length; i++) {
      var s = bolds[i];
      if (s.getAttribute("data-anlink")) continue;
      var raw = (s.textContent || "").replace(/\s+/g, " ").trim();
      var hasReporter = /\b\d{1,4}\s+[A-Z]/.test(raw);

      if (!(/\sv\.?\s/i.test(raw) || _AN_CAPTION_RE.test(raw))) continue;
      var citeStr = raw.replace(/\s*\((?:19|20)\d\d\)[.:]?\s*$/, "").trim();

      if (!hasReporter) {
        var after = "", sib = s.nextSibling, guard = 0;
        while (sib && after.length < 70 && guard++ < 6) { after += (sib.textContent || ""); sib = sib.nextSibling; }
        var rm = after.match(/^[\s,]*(\d{1,4}\s+[A-Z][A-Za-z0-9.]*(?:\s+[A-Z][A-Za-z0-9.]*){0,2}\s+\d{1,4}(?:,\s*[\d–-]+)?)/);
        if (!rm) continue;
        citeStr += ", " + rm[1].replace(/\s+/g, " ").trim();
      }
      s.classList.add("an-caselink");
      s.setAttribute("data-anlink", "1");
      s.setAttribute("data-tooltip", "Open");
      (function (cite) {
        s.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          openCitationExternal(cite, "anFlash", "case");
        });
      })(citeStr);
    }
  }

  function wireAnalysisCaseCites(container) {
    if (!container || !(window.Citations && window.Citations.buildCitationRegex)) return;
    var re = window.Citations.buildCitationRegex();
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return (n.parentElement && n.parentElement.closest(".an-caselink, a, .an-edit")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
    });
    var nodes = [], tn;
    while ((tn = walker.nextNode())) nodes.push(tn);
    nodes.forEach(function (node) {
      var text = node.nodeValue || "";

      if (text.length < 8 || !(/\sv\.?\s/i.test(text) || _AN_CAPTION_ANY_RE.test(text))) return;
      re.lastIndex = 0;
      var matches = [], m;
      while ((m = re.exec(text)) !== null) {
        if (m[0]) {
          var noTrail = m[0].replace(/,\s*$/, "");
          var clean = noTrail
            .replace(/^.*[a-z]{6,}\.\s+(?=[A-Z])/, "")
            .replace(/^(?:See also|See|Cf\.|Accord|Compare|But see|But|E\.g\.,?)\s+/i, "");
          var off = noTrail.length - clean.length;
          if (clean) matches.push({ start: m.index + off, end: m.index + noTrail.length, cite: clean.trim() });
        }
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      if (!matches.length) return;
      var frag = document.createDocumentFragment(), pos = 0;
      matches.forEach(function (mm) {
        if (mm.start < pos) return;
        if (mm.start > pos) frag.appendChild(document.createTextNode(text.slice(pos, mm.start)));
        var span = document.createElement("span");
        span.className = "an-caselink";
        span.textContent = text.slice(mm.start, mm.end);
        span.setAttribute("data-tooltip", "Open");
        (function (cite) {
          span.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            openCitationExternal(cite, "anFlash", "case");
          });
        })(mm.cite);
        frag.appendChild(span);
        pos = mm.end;
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function wireAnalysisPincites(container) {
    if (!container || !(window.Citations && window.Citations.buildCitationRegex)) return;
    var map = {}, full = container.textContent || "";
    var cre = window.Citations.buildCitationRegex(), cm; cre.lastIndex = 0;
    while ((cm = cre.exec(full)) !== null) {
      var vr = cm[0].match(/(\d{1,4})\s+([A-Z][A-Za-z0-9.]*(?:\s+[A-Z][A-Za-z0-9.]*){0,2})\s+\d/);
      if (vr) { var k = (vr[1] + " " + vr[2]).replace(/\s+/g, " ").toLowerCase(); if (!map[k]) map[k] = cm[0].replace(/\s+/g, " ").trim(); }
      if (cm.index === cre.lastIndex) cre.lastIndex++;
    }
    if (!Object.keys(map).length) return;
    var re = /\b(\d{1,4}\s+[A-Z][A-Za-z0-9.]*(?:\s+[A-Z][A-Za-z0-9.]*){0,2})\s+at\s+\d{1,4}\b/g;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return (n.parentElement && n.parentElement.closest(".an-caselink, a, .an-edit")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
    });
    var nodes = [], tn; while ((tn = walker.nextNode())) nodes.push(tn);
    nodes.forEach(function (node) {
      var text = node.nodeValue || "";
      if (text.indexOf(" at ") < 0) return;
      re.lastIndex = 0; var matches = [], m;
      while ((m = re.exec(text)) !== null) {
        var k = m[1].replace(/\s+/g, " ").toLowerCase();
        if (map[k]) matches.push({ start: m.index, end: m.index + m[0].length, cite: map[k] });
      }
      if (!matches.length) return;
      var frag = document.createDocumentFragment(), pos = 0;
      matches.forEach(function (mm) {
        if (mm.start < pos) return;
        if (mm.start > pos) frag.appendChild(document.createTextNode(text.slice(pos, mm.start)));
        var span = document.createElement("span");
        span.className = "an-caselink";
        span.textContent = text.slice(mm.start, mm.end);
        span.setAttribute("data-tooltip", "Open");
        (function (cite) {
          span.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            openCitationExternal(cite, "anFlash", "case", (/\sat\s+(\d{1,5})/.exec(span.textContent || "") || [])[1]);
          });
        })(mm.cite);
        frag.appendChild(span);
        pos = mm.end;
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function wireAnalysisStatuteCites(container) {
    if (!container || (!window.StatuteKey && !window.CfrKey && !window.RulesKey && !window.Statutes)) return;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return (n.parentElement && n.parentElement.closest(".an-caselink, a, .an-edit")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
    });
    var nodes = [], tn;
    while ((tn = walker.nextNode())) nodes.push(tn);
    nodes.forEach(function (node) {
      var text = node.nodeValue || "";
      var matches = [];
      try { if (window.StatuteKey && window.StatuteKey.scanSpans) window.StatuteKey.scanSpans(text).forEach(function (m) { matches.push(m); }); } catch (_) {}
      try { if (window.CfrKey && window.CfrKey.scanSpans) window.CfrKey.scanSpans(text).forEach(function (m) { matches.push(m); }); } catch (_) {}
      try { if (window.RulesKey && window.RulesKey.scanSpans) window.RulesKey.scanSpans(text).forEach(function (m) { matches.push(m); }); } catch (_) {}

      try { if (window.Statutes && window.Statutes.scanSpans) window.Statutes.scanSpans(text).forEach(function (m) { matches.push(m); }); } catch (_) {}
      if (!matches.length) return;

      matches.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
      var clean = [], last = -1;
      matches.forEach(function (m) { if (m.start >= last && m.end > m.start) { clean.push(m); last = m.end; } });
      var frag = document.createDocumentFragment(), pos = 0;
      clean.forEach(function (m) {
        if (m.start > pos) frag.appendChild(document.createTextNode(text.slice(pos, m.start)));
        var span = document.createElement("span");
        span.className = "an-caselink";
        span.textContent = text.slice(m.start, m.end);
        span.setAttribute("data-tooltip", "Open");
        (function (cite) {
          span.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            openCitationExternal(cite, "anFlash", "statute");
          });
        })(m.cite);
        frag.appendChild(span);
        pos = m.end;
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function setToaStatus(msg, isErr) {
    var s = el("toaStatus"); if (!s) return;
    s.textContent = msg || "";
    s.className = "flash" + (isErr ? " err" : "");
  }
  function toaSupported() {
    try {
      return !!(window.Office && Office.context && Office.context.requirements &&
        Office.context.requirements.isSetSupported &&
        Office.context.requirements.isSetSupported("WordApiDesktop", "1.4"));
    } catch (_) { return false; }
  }
  function renderToaPreview(groups) {
    var out = el("toaPreview"); if (!out) return;
    var html = "";
    groups.forEach(function (g) {
      if (!g.items.length) return;
      html += '<div class="toa-grp"><div class="toa-grp-t">' + esc(g.label) + " (" + g.items.length + ")</div>" +
        g.items.map(function (it) { return '<div class="toa-grp-row">' + esc(it.long || it.short) + "</div>"; }).join("") +
        "</div>";
    });
    out.innerHTML = html;
  }

  var TOA_HEADING = "TABLE OF AUTHORITIES";

  var TOA_END_HEADINGS = { "PRELIMINARY STATEMENT": 1, "STATEMENT OF FACTS": 1, "PROCEDURAL HISTORY": 1, "LEGAL STANDARD": 1, "ARGUMENT": 1, "CONCLUSION": 1, "INTRODUCTION": 1, "QUESTIONS PRESENTED": 1, "STANDARD OF REVIEW": 1, "LEGAL ARGUMENT": 1 };
  function toaNorm(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }

  function isToaHeadingLine(s) { return toaNorm(s).toUpperCase() === TOA_HEADING; }

  function isToaEndHeading(s) {
    var t = toaNorm(s);
    if (!t) return false;
    var up = t.toUpperCase();
    if (up === TOA_HEADING || up === "TABLE OF CONTENTS") return false;
    if (TOA_END_HEADINGS[up]) return true;
    if (t.length > 60) return false;
    if (/[0-9§]/.test(t)) return false;
    if (!/[A-Za-z]/.test(t)) return false;
    if (t !== up) return false;
    return /\s/.test(t);
  }

  function stripToaRegion(fullText) {
    if (!fullText) return fullText;
    var lines = String(fullText).split(/\r\n|\r|\n/);
    var start = -1;
    for (var i = 0; i < lines.length; i++) { if (isToaHeadingLine(lines[i])) { start = i; break; } }
    if (start < 0) return fullText;
    var end = lines.length;
    for (var j = start + 1; j < lines.length; j++) { if (isToaEndHeading(lines[j])) { end = j; break; } }
    return lines.slice(0, start).concat(lines.slice(end)).join("\n");
  }

  async function toaTableExists() {
    try {
      return await Word.run(async function (context) {
        var fields = context.document.body.fields;
        fields.load("items/type");
        await context.sync();
        return (fields.items || []).some(function (f) { return String(f.type || "").toUpperCase() === "TOA"; });
      });
    } catch (_) { return false; }
  }
  function setToaButtonLabel(exists) {
    var b = el("toaGenerateBtn");
    if (b && !b.disabled) b.textContent = exists ? "Regenerate Table of Authorities" : "Generate Table of Authorities";
  }

  async function markEntries(entries) {
    var marked = 0;
    for (var i = 0; i < entries.length; i++) {
      var ok = false;
      for (var j = 0; j < entries[i].shorts.length; j++) {
        var sh = entries[i].shorts[j], lng = entries[i].long, ct = entries[i].cat;
        try {
          await Word.run(async function (context) {
            context.document.tablesOfAuthorities.markAllCitations(sh, { longCitation: lng, category: ct });
            await context.sync();
          });
          ok = true;
        } catch (_) {  }
      }
      if (ok) marked++;
    }
    return marked;
  }

  async function clearToaFields(onlyMarks) {
    await Word.run(async function (context) {
      var fields = context.document.body.fields;
      fields.load("items/type");
      await context.sync();
      var any = false;
      (fields.items || []).forEach(function (f) {
        var t = String(f.type || "").toUpperCase();
        if (t === "TA" || (!onlyMarks && t === "TOA")) { f.delete(); any = true; }
      });
      if (any) await context.sync();
    });
  }

  async function collapseToaSelection() {

    try {
      await Word.run(async function (context) {
        context.document.body.getRange("Start").select();
        await context.sync();
      });
    } catch (_) {  }
  }

  var TOA_CAT_LABELS = ["Cases", "Statutes", "Other Authorities", "Court Rules", "Treatises", "Regulations", "Constitutional Provisions"];
  function toaGapLines(texts) {
    var out = [], seen = false;
    for (var i = 0; i < texts.length; i++) {
      var isLabel = TOA_CAT_LABELS.indexOf(texts[i]) >= 0;
      out.push(!texts[i] && seen && i + 1 < texts.length && TOA_CAT_LABELS.indexOf(texts[i + 1]) >= 0);
      if (isLabel) seen = true;
    }
    return out;
  }

  var TOA_ENTRY_GAP_PT = 6;

  function toaGapLine(p, next) {
    try { p.style = "Table of Authorities"; } catch (_) {}
    try { var size = next && next.font && next.font.size; if (size > 4) p.font.size = size; } catch (_) {}
    try { p.paragraphFormat.spaceBefore = 0; p.paragraphFormat.spaceAfter = 0; } catch (_) {}
    try { p.lineSpacing = 12; } catch (_) {}
  }

  async function spaceToaCategoryGaps() {
    try {
      await Word.run(async function (context) {
        var scan = context.document.body.paragraphs;
        scan.load("items/text,items/font/size");
        await context.sync();
        var sp = scan.items || [];
        var norm = function (p) { return String(p.text || "").replace(/\s+/g, " ").trim(); };
        var startIx = -1, endIx = sp.length;
        for (var i = 0; i < sp.length; i++) { if (norm(sp[i]).toUpperCase() === "TABLE OF AUTHORITIES") { startIx = i; break; } }
        if (startIx < 0) return;
        for (var j = startIx + 1; j < sp.length; j++) { if (isToaEndHeading(norm(sp[j]))) { endIx = j; break; } }
        var gaps = toaGapLines(sp.slice(startIx + 1, endIx).map(norm));
        for (var k = 0; k < gaps.length; k++) if (gaps[k]) toaGapLine(sp[startIx + 1 + k], sp[startIx + 2 + k]);
        await context.sync();
      });
    } catch (_) {}
  }

  async function rebuildNativeTOA(entries) {
    await clearToaFields(true);
    var marked = await markEntries(entries);
    if (!marked) throw new Error("Word could not match any of the authorities in the text");
    var tables = 0, refreshed = false;
    try {
      tables = await Word.run(async function (context) {
        var fields = context.document.body.fields;
        fields.load("items/type");
        await context.sync();
        var c = 0;
        (fields.items || []).forEach(function (f) {
          if (String(f.type || "").toUpperCase() === "TOA") { try { f.updateResult(); c++; } catch (_) {} }
        });
        await context.sync();
        return c;
      });
      refreshed = true;
    } catch (_) {  }

    try { await clearToaFields(true); } catch (_) {}
    await spaceToaCategoryGaps();
    _ccCleanStreak = 0;
    await stripContentControls();
    await collapseToaSelection();
    return { marked: marked, tables: tables, refreshed: refreshed };
  }

  async function buildNativeTOA(groups) {

    var entries = groupsToEntries(groups);

    if (await toaTableExists()) return await rebuildNativeTOA(entries);

    await clearToaFields(false);
    var marked = await markEntries(entries);
    if (!marked) throw new Error("Word could not match any of the authorities in the text");

    var placement = await Word.run(async function (context) {
      var doc = context.document;
      var body = doc.body;
      var toas = doc.tablesOfAuthorities;

      var anchorPara = null, addHeading = false, hadPlaceholder = false;
      var phs = body.search("TABLE_OF_AUTHORITIES", { matchCase: false });
      phs.load("items");
      await context.sync();
      var toaLook = null;
      if (phs.items && phs.items.length) {
        anchorPara = phs.items[0].paragraphs.getFirst();
        hadPlaceholder = true;

        try {
          var phFont = phs.items[0].font;
          phFont.load("name,size");
          await context.sync();
          toaLook = { name: phFont.name || "", size: phFont.size > 4 ? phFont.size : 0 };

          var toaStyle = doc.getStyles().getByNameOrNullObject("Table of Authorities");
          toaStyle.load("isNullObject");
          await context.sync();
          if (!toaStyle.isNullObject) {
            if (toaLook.name) toaStyle.font.name = toaLook.name;
            if (toaLook.size) toaStyle.font.size = toaLook.size;
            try { toaStyle.paragraphFormat.lineSpacing = 12; } catch (_) {}
            try { toaStyle.paragraphFormat.spaceAfter = TOA_ENTRY_GAP_PT; } catch (_) {}
            await context.sync();
          }
        } catch (_) { toaLook = toaLook || null; }
      } else {

        var allP = body.paragraphs;
        allP.load("items/text");
        await context.sync();
        var headingP = null;
        (allP.items || []).forEach(function (p) { if (!headingP && isToaHeadingLine(p.text)) headingP = p; });
        if (headingP) {
          anchorPara = headingP.insertParagraph("", Word.InsertLocation.after);
        } else {
          anchorPara = doc.getSelection().paragraphs.getFirst();
          addHeading = true;
        }
        await context.sync();
      }

      var anchorRange = anchorPara.getRange(Word.RangeLocation.start);
      if (addHeading) {
        var h = anchorRange.insertParagraph("TABLE OF AUTHORITIES", Word.InsertLocation.before);
        h.alignment = Word.Alignment.centered;
        h.font.bold = true;
      }
      var CAT_LABEL = { 1: "Cases", 2: "Statutes", 3: "Other Authorities", 4: "Court Rules", 5: "Treatises", 6: "Regulations", 7: "Constitutional Provisions" };
      var count = 0;
      groups.forEach(function (g) {
        if (!g.items.length) return;

        var hh = anchorRange.insertParagraph(CAT_LABEL[g.cat] || "Authorities", Word.InsertLocation.before);

        try { hh.style = "Table of Authorities"; } catch (_) {}
        hh.font.bold = true;
        if (toaLook && toaLook.name) { try { hh.font.name = toaLook.name; } catch (_) {} }
        if (toaLook && toaLook.size) { try { hh.font.size = toaLook.size; } catch (_) {} }
        try { hh.font.underline = Word.UnderlineType.none; hh.font.italic = false; } catch (_) {}
        try { hh.paragraphFormat.spaceBefore = 0; hh.paragraphFormat.spaceAfter = 0; } catch (_) {}
        try { hh.lineSpacing = 12; } catch (_) {}

        toas.add(hh.getRange(Word.RangeLocation.after), { category: g.cat, includeCategoryHeader: false, usePassim: true });
        count++;
      });
      await context.sync();

      try {
        var scan = body.paragraphs;
        scan.load("items/text,items/font/size");
        await context.sync();
        var sp = scan.items || [];
        var norm = function (p) { return String(p.text || "").replace(/\s+/g, " ").trim(); };
        var startIx = -1;
        for (var pi = 0; pi < sp.length; pi++) {
          if (norm(sp[pi]).toUpperCase() === "TABLE OF AUTHORITIES") { startIx = pi; break; }
        }
        if (startIx >= 0) {

          var endIx = -1, endHeadingP = null;
          for (var pe = startIx + 1; pe < sp.length; pe++) {
            if (isToaEndHeading(norm(sp[pe]))) { endHeadingP = sp[pe]; endIx = pe; break; }
          }
          var limit = endIx >= 0 ? endIx : sp.length;

          var gaps = toaGapLines(sp.slice(startIx + 1, limit).map(norm));
          for (var pk = startIx + 1; pk < limit; pk++) {
            if (norm(sp[pk]) !== "") continue;
            if (gaps[pk - startIx - 1]) { toaGapLine(sp[pk], sp[pk + 1]); continue; }
            try {
              sp[pk].font.size = 1;
              sp[pk].paragraphFormat.spaceBefore = 0;
              sp[pk].paragraphFormat.spaceAfter = 0;
            } catch (_) {}
          }

          if (endHeadingP) {
            var needBreak = true;
            try {
              for (var bk = endIx - 1; bk > startIx && bk >= endIx - 4; bk--) {
                var ox = sp[bk].getOoxml();
                var secs = sp[bk].getRange(Word.RangeLocation.whole).expandTo(endHeadingP.getRange(Word.RangeLocation.whole)).sections;
                secs.load("items");
                await context.sync();
                if ((secs.items || []).length > 1) { needBreak = false; break; }
                var ov = String(ox.value || "");
                var bodyAt = ov.indexOf("<w:body>");
                var pm = (bodyAt >= 0 ? ov.slice(bodyAt) : ov).match(/<w:p\b[\s\S]*?<\/w:p>/);
                if (pm && /<w:br\b[^>]*w:type="page"/.test(pm[0])) { needBreak = false; break; }
                if (norm(sp[bk]) !== "") break;
              }
            } catch (_) {}
            if (needBreak) { try { endHeadingP.insertBreak(Word.BreakType.page, Word.InsertLocation.before); } catch (_) {} }
          }
          await context.sync();
        }
      } catch (_) {  }

      return { count: count, hadPlaceholder: hadPlaceholder };
    });

    if (placement.hadPlaceholder) {
      try {
        await Word.run(async function (context) {
          var body = context.document.body;

          var queries = [
            { q: "\\$\\{[!}]@\\}", wild: true },
            { q: "${TABLE_OF_AUTHORITIES}", wild: false },
            { q: "TABLE_OF_AUTHORITIES", wild: false }
          ];
          var isToaToken = function (t) { return /TABLE[\s_]+OF[\s_]+AUTHORITIES/i.test(String(t || "")); };
          for (var qi = 0; qi < queries.length; qi++) {
            var s = body.search(queries[qi].q, queries[qi].wild ? { matchWildcards: true } : { matchCase: false });
            s.load("items/text");
            await context.sync();
            var items = (s.items || []).filter(function (it) { return !queries[qi].wild || isToaToken(it.text); });
            for (var ii = 0; ii < items.length; ii++) {
              try { items[ii].insertText("", Word.InsertLocation.replace); } catch (_) {}
            }
            if (items.length) { await context.sync(); break; }
          }
        });
      } catch (_) {  }
    }
    var tables = placement.count;

    try {
      await Word.run(async function (context) {
        var styles = context.document.getStyles();
        styles.load("items/nameLocal");
        await context.sync();
        (styles.items || []).forEach(function (st) {
          var n = String(st.nameLocal || "").toLowerCase();
          try {

            if (n === "toa heading" || n === "table of authorities") {

              st.paragraphFormat.spaceBefore = 0; st.paragraphFormat.spaceAfter = TOA_ENTRY_GAP_PT;

              try { st.paragraphFormat.lineSpacing = 12; } catch (_) {}
            }

            if (n === "toa heading") { try { st.font.bold = true; } catch (_) {} }
          } catch (_) {}
        });
        await context.sync();
      });
    } catch (_) {  }

    var refreshed = false;
    try {
      await Word.run(async function (context) {
        var fields = context.document.body.fields;
        fields.load("items/type");
        await context.sync();
        (fields.items || []).forEach(function (f) {
          if (String(f.type || "").toUpperCase() === "TOA") { f.updateResult(); }
        });
        await context.sync();
      });
      refreshed = true;
    } catch (_) {  }

    try { await clearToaFields(true); } catch (_) {}
    _ccCleanStreak = 0;
    await stripContentControls();
    await collapseToaSelection();

    return { marked: marked, tables: tables, refreshed: refreshed };
  }

  async function scanToaGroups() {
    try { await collapseDuplicateParens(); } catch (_) {}
    var ctx = await captureContext();
    var text = (ctx && ctx.fullText) || "";
    if (!text.trim()) return null;
    var r = await api("/api/toa-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: stripToaRegion(text) }) });
    if (!r || !r.ok) return null;
    return [
      { cat: 1, label: "Cases", items: r.cases || [] },
      { cat: 2, label: "Statutes", items: r.statutes || [] },
      { cat: 4, label: "Court Rules", items: r.rules || [] },
    ];
  }

  function groupsToEntries(groups) {
    var entries = [];
    (groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (!it) return;
        var shorts = (it.shorts || (it.short ? [it.short] : [])).slice();

        if (g.cat === 1) {
          var m = String(it.long || "").match(/\d+\s+[A-Za-z][A-Za-z.'’\d ]*?\s+\d+(?![a-z])/);
          if (m && m[0] && m[0].trim().length >= 4 && shorts.indexOf(m[0].trim()) === -1) shorts.push(m[0].trim());
        }
        if (shorts.length) entries.push({ shorts: shorts, long: it.long || shorts[0], cat: g.cat });
      });
    });
    return entries;
  }

  var _toaText = null, _toaStaleTimer = null;
  async function toaMade() {
    try { _toaText = String(await analysisDocText() || "").trim(); } catch (_) { _toaText = null; }
    headNote("toa", false);
  }
  async function checkToaStale() {
    if (_toaText == null || curScreen !== "toa") return;
    try {
      var now = String(await analysisDocText() || "").trim();
      headNote("toa", now !== _toaText, "Document changed since the table was made", "Press Regenerate, or Refresh page numbers");
    } catch (_) {}
  }
  function scheduleToaStale() {
    if (_toaText == null || curScreen !== "toa") return;
    clearTimeout(_toaStaleTimer);
    _toaStaleTimer = setTimeout(checkToaStale, 1000);
  }

  var _quotes = null, _quotesText = null, _quotesStaleTimer = null;
  var QUOTE_MARK = { confirmed: ["ok", "Confirmed"], pincite: ["warn", "Found at another page"], corrected: ["warn", "Worded differently"],
                     not_found: ["bad", "Not found in the decision"], not_in_library: ["unk", "Decision not found"], unchecked: ["unk", "Not checked"] };
  function quotesScreenHtml() {
    return '<div class="card">' +
        '<div class="card-title-row"><span class="card-title">Quotations in this document</span></div>' +
        '<p class="muted oj-q-intro">Each quotation is looked up in the decision cited after it.</p>' +
        '<div class="priv-actions"><button id="quotesRun" class="btn sm primary" type="button">Check quotations</button></div>' +
      "</div>" +
      '<div id="quotesOut"></div>';
  }
  function quoteRowHtml(q, i) {
    var m = QUOTE_MARK[q.result] || QUOTE_MARK.unchecked;
    var words = String(q.quotation || ""), shown = words.length > 280 ? words.slice(0, 280) + "..." : words;
    var to = [q.case_name, q.citation].filter(Boolean).join(", ") + (q.cited_page ? " at " + q.cited_page : "");
    return '<div class="card oj-q" data-i="' + i + '">' +
      '<div class="oj-q-top"><span class="oj-q-mark ' + m[0] + '">' + esc(m[1]) + "</span></div>" +
      '<div class="oj-q-words">' + esc(shown) + "</div>" +
      (to ? '<div class="oj-q-to muted">Cited to ' + esc(to) + "</div>" : "") +
      (q.detail ? '<div class="oj-q-to muted">' + esc(q.detail) + "</div>" : "") +
      '<div class="ck-actions"><button class="btn sm oj-q-goto" type="button" data-i="' + i + '">Go to in document</button>' +
      (q.citation && q.result !== "not_in_library" ? '<button class="btn sm oj-q-open" type="button" data-i="' + i + '">Open the decision</button>' : "") + "</div>" +
      "</div>";
  }
  function drawQuotes(r) {
    var out = el("quotesOut");
    if (!out) return;
    var rows = (r && r.quotations) || [];
    if (!rows.length) { out.innerHTML = '<div class="card"><div class="muted">' + esc((r && r.note) || "No quotation followed by a case citation was found.") + "</div></div>"; return; }
    var s = r.summary || {};
    out.innerHTML = '<div class="oj-q-sum">' + esc(rows.length + (rows.length === 1 ? " quotation" : " quotations") + ": " + (s.confirmed || 0) + " confirmed, " +
        ((s.pincite || 0) + (s.corrected || 0)) + " to look at, " + ((s.not_found || 0) + (s.not_in_library || 0)) + " not found.") + "</div>" +
      rows.map(quoteRowHtml).join("") +
      (r.note ? '<p class="muted oj-q-note">' + esc(r.note) + "</p>" : "");
    var go = out.querySelectorAll(".oj-q-goto");
    for (var i = 0; i < go.length; i++) go[i].addEventListener("click", function () {
      var q = rows[parseInt(this.getAttribute("data-i"), 10)];
      if (q) jumpToCitation(String(q.quotation || "").slice(0, 200));
    });
    var op = out.querySelectorAll(".oj-q-open");
    for (var k = 0; k < op.length; k++) op[k].addEventListener("click", function () {
      var q = rows[parseInt(this.getAttribute("data-i"), 10)];
      if (q) openCitationExternal([q.case_name, q.citation].filter(Boolean).join(", "), "", "case", q.page || q.cited_page || undefined);
    });
  }
  async function runQuotes() {
    var btn = el("quotesRun"), out = el("quotesOut");
    if (btn && btn.disabled) return;
    if (btn) { btn.disabled = true; btn.textContent = "Checking..."; }
    try {
      var text = String(await analysisDocText() || "");
      if (!text.trim()) { if (out) out.innerHTML = '<div class="card"><div class="muted">The document is empty.</div></div>'; return; }
      var r = await api("/api/quotes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text }) });
      if (!r || r.ok === false) throw new Error((r && r.error) || "The quotations could not be checked.");
      _quotes = r; _quotesText = text.trim();
      headNote("quotes", false);
      drawQuotes(r);
    } catch (e) {
      if (el("quotesOut")) el("quotesOut").innerHTML = '<div class="card"><div class="err-line">' + esc((e && e.message) || "The quotations could not be checked.") + "</div></div>";
    } finally {
      btn = el("quotesRun");
      if (btn) { btn.disabled = false; btn.textContent = "Check quotations"; }
    }
  }
  async function checkQuotesStale() {
    if (!_quotes || _quotesText == null || curScreen !== "quotes") return;
    try {
      var now = String(await analysisDocText() || "").trim();
      headNote("quotes", now !== _quotesText, "Document changed since this check", "Press Check quotations again to check the current text");
    } catch (_) {}
  }
  function scheduleQuotesStale() {
    if (!_quotes || _quotesText == null || curScreen !== "quotes") return;
    clearTimeout(_quotesStaleTimer);
    _quotesStaleTimer = setTimeout(checkQuotesStale, 1000);
  }
  function wireQuotes() {
    var btn = el("quotesRun");
    if (btn) btn.addEventListener("click", runQuotes);
    if (_quotes) drawQuotes(_quotes);
    checkQuotesStale();
  }

  async function generateNativeTOA() {
    var btn = el("toaGenerateBtn"); var prev = btn ? btn.textContent : "";

    var finalLabel = prev;
    if (btn) { btn.disabled = true; btn.textContent = "Generating..."; }
    setToaStatus("Scanning the document for authorities...");
    try {

      try { await collapseDuplicateParens(); } catch (_) {}
      var ctx = await captureContext();
      var text = (ctx && ctx.fullText) || "";
      if (!text.trim()) { setToaStatus("The document looks empty.", true); return; }

      var scanText = stripToaRegion(text);
      var r = await api("/api/toa-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: scanText }) });
      if (!r || !r.ok) throw new Error((r && r.error) || "could not read the document");
      var groups = [
        { cat: 1, label: "Cases", items: r.cases || [] },
        { cat: 2, label: "Statutes", items: r.statutes || [] },
        { cat: 4, label: "Court Rules", items: r.rules || [] },
      ];
      var total = groups.reduce(function (n, g) { return n + g.items.length; }, 0);
      renderToaPreview(groups);
      if (!total) { setToaStatus("No cases, statutes, or court rules were found in the document."); return; }
      if (!toaSupported()) {
        setToaStatus("This version of Word cannot build the table. Use Export below.", true);
        return;
      }
      var res = await buildNativeTOA(groups);
      finalLabel = "Regenerate Table of Authorities";
      var row = el("toaRefreshRow"); if (row) row.style.display = "";
      var msg = "Table inserted, " + res.marked + " " + (res.marked === 1 ? "authority" : "authorities");
      if (res.marked < total) msg += ", " + (total - res.marked) + " not matched";
      msg += res.refreshed ? "." : ". Refresh page numbers to fill in the pages.";
      setToaStatus(msg);
      await toaMade();
    } catch (e) {
      var detail = (e && e.message) ? e.message : String(e);
      if (e && e.debugInfo) { detail += " [" + (e.debugInfo.errorLocation || e.debugInfo.code || "") + "]"; }
      setToaStatus("Couldn't generate the table: " + detail, true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = finalLabel; }
    }
  }

  async function refreshNativeTOA() {
    var btn = el("toaRefreshBtn"); var prev = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Refreshing..."; }
    try {

      if (!(await toaTableExists())) { setToaStatus("No table to refresh yet.", true); return; }
      var groups = await scanToaGroups();
      var entries = groupsToEntries(groups);
      if (!entries.length) { setToaStatus("No cases, statutes, or court rules were found in the document."); return; }
      var res = await rebuildNativeTOA(entries);
      renderToaPreview(groups);
      setToaStatus(res.refreshed ? "Page numbers refreshed." : "Table rebuilt. Refresh again if the pages look off.", !res.refreshed);
      await toaMade();
    } catch (e) {
      setToaStatus("Couldn't refresh: " + (e && e.message ? e.message : e), true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prev; }
    }
  }

  function paintSelection(t) {
    curSelection = t || "";

    var clean = curSelection.replace(/[\u0000-\u001F\u007F-\u009F\u200B\uFEFF]/g, " ").replace(/\s+/g, " ").trim();

    var preview = clean.length > 160 ? clean.slice(0, 160) + "…" : clean;
    var tip = clean.length > 400 ? clean.slice(0, 400) + "…" : clean;

    paintPill("selStrip", "selBody", clean, preview, tip);
    paintPill("ctSel", "ctSelBody", clean, preview, tip);
  }

  function paintPill(stripId, bodyId, clean, preview, tip) {
    var b = el(bodyId);
    if (!b) return;
    var strip = el(stripId);
    if (strip) strip.hidden = !clean;
    if (!clean) { b.removeAttribute("data-shown"); b.classList.remove("has-text"); b.textContent = ""; return; }
    if (preview === b.getAttribute("data-shown")) return;
    b.setAttribute("data-shown", preview);
    b.textContent = preview;
    b.setAttribute("data-tooltip", tip);
    b.classList.remove("has-text"); void b.offsetWidth; b.classList.add("has-text");
  }

  var selBusy = false, selPending = false;
  function refreshSelection() {
    if (selBusy) { selPending = true; return; }
    selBusy = true;
    var done = function (t) { selBusy = false; paintSelection(t); if (selPending) { selPending = false; refreshSelection(); } };
    try {
      Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (r) {
        done(r && r.status === Office.AsyncResultStatus.Succeeded ? String(r.value || "") : "");
      });
    } catch (_) {
      Word.run(async function (context) {
        var s = context.document.getSelection(); s.load("text"); await context.sync(); return s.text || "";
      }).then(done).catch(function () { selBusy = false; });
    }
  }
  function onSelectionChanged() { refreshSelection(); scheduleCiteStaleCheck(); scheduleToaStale(); scheduleQuotesStale(); }

  function addBubble(role, html) {
    var thread = el("thread");
    if (!thread) return null;
    var d = document.createElement("div");
    d.className = "bubble " + role;
    d.innerHTML = html;
    thread.appendChild(d);
    thread.scrollTop = thread.scrollHeight;
    return d;
  }

  var ICON_RETRY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"></path><path d="M21 3v6h-6"></path></svg>';
  var ICON_COPY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

  function replyActionsHtml(mode, hadSel, applied) {
    var b = [];

    if (mode === "confirm" && hadSel && !applied) {
      b.push('<button class="mini primary" type="button" data-a="apply-confirm">Apply</button>');
      b.push('<button class="mini icon" type="button" data-a="retry-confirm" data-tooltip="Try again" aria-label="Try again">' + ICON_RETRY + '</button>');
    } else {
      if (mode !== "suggest" && hadSel && !applied) b.push('<button class="mini" type="button" data-a="replace">Replace selection</button>');
      if (mode !== "suggest" && !hadSel) b.push('<button class="mini" type="button" data-a="insert">Insert below</button>');
    }
    b.push('<button class="mini icon" type="button" data-a="copy" data-tooltip="Copy" aria-label="Copy">' + ICON_COPY + '</button>');
    return '<div class="reply-actions">' + b.join("") + "</div>";
  }
  function wireReplyActions(bubble, text) {
    var btns = bubble.querySelectorAll(".reply-actions .mini");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () {
        var a = this.getAttribute("data-a");
        if (a === "replace") applyEditToSelection(text, editMode).then(refreshSelection, function () {});
        else if (a === "insert") insertBelowSelection(text, editMode);
        else if (a === "apply-confirm") {

          applyEditToSelection(text, "auto").then(function () {
            refreshSelection();
            var acts = bubble.querySelector(".reply-actions");
            if (acts) acts.innerHTML = '<span class="reply-note">Applied to your document.</span>';
          }, function () {});
        }
        else if (a === "retry-confirm") {

          var ci = el("chatInput"); if (ci) { try { ci.focus(); } catch (_) {} }
        }
        else copyToClipboard(text, this);
      });
    }
  }

  async function setTrackingFor(context, mode) {
    var doc = context.document;
    doc.load("changeTrackingMode");
    await context.sync();
    var prior = doc.changeTrackingMode;
    var want = mode === "redline" ? Word.ChangeTrackingMode.trackAll : Word.ChangeTrackingMode.off;
    if (prior !== want) { doc.changeTrackingMode = want; await context.sync(); }
    return prior;
  }
  async function restoreTracking(context, prior) {
    try { if (context.document.changeTrackingMode !== prior) { context.document.changeTrackingMode = prior; await context.sync(); } } catch (_) {}
  }
  async function applyEditToSelection(text, mode) {
    await Word.run(async function (context) {
      var prior = await setTrackingFor(context, mode);
      var s = context.document.getSelection();

      try { await insertPlain(context, s, text, Word.InsertLocation.replace); }
      catch (_) { s.insertText(text, Word.InsertLocation.replace); await context.sync(); }
      await restoreTracking(context, prior);
    });
  }
  async function insertBelowSelection(text, mode) {
    try {
      await Word.run(async function (context) {
        var prior = await setTrackingFor(context, mode || "auto");
        var s = context.document.getSelection();

        try { await insertPlain(context, s, text, Word.InsertLocation.after); }
        catch (_) { s.insertText("\n" + text, Word.InsertLocation.after); await context.sync(); }
        await restoreTracking(context, prior);
      });
    } catch (_) {}
  }
  function copyToClipboard(text, btn) {
    var done = function () {
      if (!btn) return;

      var prev = btn.innerHTML;
      btn.innerHTML = ICON_CHECK; btn.classList.add("copied");
      setTimeout(function () { btn.innerHTML = prev; btn.classList.remove("copied"); }, 1200);
    };
    try { navigator.clipboard.writeText(text).then(done, done); } catch (_) { done(); }
  }

  async function sendChat(instruction) {
  var inp = el("chatInput");
  var text = String(instruction == null ? "" : instruction).trim();
  if (!text && inp) text = inp.value.trim();
  if (!text) return;
  if (inp && !instruction) { inp.value = ""; inp.style.height = "auto"; }
  var ctx;
  try { ctx = await captureContext(); } catch (_) { ctx = { selection: "", fullText: "" }; }
  var curSel = String(ctx.selection || "").trim();
  if (curSel && _chatAnchorSel !== null && curSel !== _chatAnchorSel) {
    convo = [];
    var _th = el("thread"); if (_th) _th.innerHTML = "";
  }
  if (curSel) _chatAnchorSel = curSel;
  var userTurn = { role: "user", content: text };
  addBubble("user", esc(text));
  var send = el("chatSend");
  if (send) send.disabled = true;
  var bubble = addBubble("assistant", '<span class="thinking"><span></span><span></span><span></span></span>');
  var modeNow = editMode;
  try {
    var hadSel = !!curSel;
    var got = await window.OJBridge.editChat({ history: convo.slice(), instruction: text, selection: ctx.selection, fullText: ctx.fullText });
    var acc = String(got.reply || "");
    var edits = (got.edits || []).filter(function (e) { return e && typeof e.find === "string" && e.find && typeof e.replace === "string"; });
    if (!acc.trim() && !edits.length) throw new Error("No reply was returned.");
    convo.push(userTurn);
    convo.push({ role: "assistant", content: acc });
    if (!bubble) return;
    var revision = hadSel && edits.length === 1 && String(edits[0].find).trim() === curSel;
    if (revision) acc = String(edits[0].replace);
    if (edits.length && !revision) {
      var note = "", many = edits.length + (edits.length === 1 ? " change" : " changes");
      if (modeNow === "redline" || modeNow === "auto") {
        var made = await ojApplyChatEdits(edits, modeNow);
        note = made ? (made + " of " + many + " made" + (modeNow === "redline" ? " as tracked changes. Review them in Word." : " in your document."))
                    : "The words to change were not found in the document.";
        refreshSelection();
      }
      bubble.innerHTML = textToParagraphsHtml(acc) + ojEditsHtml(edits) +
        (note ? '<div class="reply-note">' + esc(note) + "</div>" : "") +
        '<div class="reply-actions">' +
          (modeNow === "confirm" ? '<button class="mini primary" type="button" data-a="apply-edits">Apply ' + esc(many) + "</button>" : "") +
          '<button class="mini icon" type="button" data-a="copy" data-tooltip="Copy" aria-label="Copy">' + ICON_COPY + "</button></div>";
      var ap = bubble.querySelector('[data-a="apply-edits"]');
      if (ap) ap.addEventListener("click", function () {
        ap.disabled = true;
        ojApplyChatEdits(edits, "auto").then(function (n) {
          var acts = bubble.querySelector(".reply-actions");
          if (acts) acts.innerHTML = '<span class="reply-note">' + (n ? esc(n + " of " + many + " made in your document.") : "The words to change were not found in the document.") + "</span>";
          refreshSelection();
        });
      });
      var cp = bubble.querySelector('[data-a="copy"]');
      if (cp) cp.addEventListener("click", function () { copyToClipboard(acc, cp); });
      return;
    }
    var applied = false, said = "";

    if (hadSel && !revision) modeNow = "suggest";
    if (modeNow !== "suggest" && modeNow !== "confirm" && hadSel) {
      try { await applyEditToSelection(acc, modeNow); applied = true; said = modeNow === "redline" ? "Applied as a tracked change. Review it in Word." : "Applied to your document."; refreshSelection(); }
      catch (e) { said = "Could not apply (" + (e && e.message ? e.message : e) + "). Use Replace selection."; }
    }
    bubble.innerHTML = textToParagraphsHtml(acc) +
      (said ? '<div class="reply-note">' + esc(said) + "</div>" : "") +
      replyActionsHtml(modeNow, hadSel, applied);
    wireReplyActions(bubble, acc);
  } catch (e) {
    if (bubble) bubble.innerHTML = '<span class="err-line">' + esc(e && e.message ? e.message : e) + "</span>" + ((e && e.code) ? window.OJShell.buyHtml(e) : "");
    if (bubble) window.OJShell.wireBuy(bubble);
  } finally {
    if (send) send.disabled = false;
  }
}

  function toast(msg, isErr) {
    var t = el("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = "toast " + (isErr ? "err" : "ok") + " show";
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = "toast"; }, 2600);
  }

  function clearConversation() {
    convo = [];
    _chatAnchorSel = null;

    var t = el("thread");
    if (t) t.innerHTML = "";
  }

  async function runSpellCheck() {
    var btn = el("spellBtn");
    if (btn) btn.disabled = true;
    try {
      var ctx = await captureContext();
      var text = ctx.fullText || "";
      if (!text.trim()) { toast("The document is empty.", true); return; }
      toast("Checking spelling...");
      var r = await api("/api/proofread", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text }) });
      if (!r.ok) throw new Error(r.error || "try again");
      renderSpellBubble(r.issues || []);
    } catch (e) {
      toast("Check failed: " + (e && e.message ? e.message : e), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderSpellBubble(issues) {
    if (!issues.length) { addBubble("assistant", "No spelling issues found."); return; }
    var html = '<div class="spell-head">' + issues.length + " possible spelling issue" + (issues.length === 1 ? "" : "s") + "</div>" +
      issues.map(function (it) {
        return '<div class="spell-row"><div class="spell-words">' +
          '<span class="spell-wrong">' + esc(it.wrong) + "</span> <span class=\"spell-arrow\">" + ICON_ARROW + "</span> " +
          '<span class="spell-correct">' + esc(it.correct) + "</span></div>" +
          '<button class="btn sm spell-fix" type="button" data-wrong="' + esc(it.wrong) + '" data-correct="' + esc(it.correct) + '">Fix</button></div>';
      }).join("");
    var bubble = addBubble("assistant", html);
    if (!bubble) return;
    var btns = bubble.querySelectorAll(".spell-fix");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () { fixSpell(this.getAttribute("data-wrong"), this.getAttribute("data-correct"), this); });
    }
  }
  async function fixSpell(wrong, correct, btn) {
    if (!wrong) return;
    if (btn) btn.disabled = true;
    try {
      var replaced = await Word.run(async function (context) {
        var results = context.document.body.search(wrong, { matchCase: true, matchWildcards: false });
        results.load("items");
        await context.sync();
        if (results.items.length) { results.items[0].insertText(correct, Word.InsertLocation.replace); await context.sync(); return true; }
        return false;
      });
      if (replaced) {
        var row = btn && btn.closest ? btn.closest(".spell-row") : null;
        if (row) { row.classList.add("fixed"); if (btn) { btn.textContent = "Fixed"; } }
        toast('Fixed to "' + correct + '"');
      } else { toast('Could not find "' + wrong + '" in the document', true); if (btn) btn.disabled = false; }
    } catch (e) { toast("Fix failed: " + (e && e.message ? e.message : e), true); if (btn) btn.disabled = false; }
  }

  var curScreen = "assistant";
  var ICON_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
  var ICON_CHEV = '<svg class="menu-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

  var ICON_INFO = '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="8" cy="4.6" r="0.95" fill="currentColor"/><path d="M8 7v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var ICON_CARET = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  function modeIcon(m) {
    var p = {

      suggest: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',

      redline: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',

      auto: '<path d="M13 2L3 14h7l-1 8 10-12h-7z"/>',

      confirm: '<path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/>'
    };
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (p[m] || "") + "</svg>";
  }

  function menuIcon(name) {
    var p = {
      assistant: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
      citations: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
      toa: '<path d="M4 6h16M4 12h16M4 18h10"/>',
      analysis: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
      privacy: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
      quotes: '<path d="M7 7h4v4c0 2.5-1.5 4-4 4"/><path d="M14 7h4v4c0 2.5-1.5 4-4 4"/>',
      statuteLibrary: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'
    };
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (p[name] || "") + "</svg>";
  }

  var SCREENS = {
    assistant: { title: "Assistant", isHome: true,    render: assistantScreenHtml, wire: wireAssistant },
    citations: { title: "Citation Review",            render: citationsScreenHtml, wire: wireCitations },
    analysis:  { title: "Legal Analysis",             render: analysisScreenHtml,  wire: wireAnalysis },
    toa:       { title: "Table of Authorities",       render: toaScreenHtml,       wire: wireToa },
    quotes:    { title: "Quotation Check",            render: quotesScreenHtml,    wire: wireQuotes },
    privacy:   { title: "Document Sharing & Privacy", render: privacyScreenHtml,   wire: wirePrivacy }
  };

  function showScreen(name) {
    var s = SCREENS[name] ? name : "assistant";
    curScreen = s;
    var def = SCREENS[s];
    var head = el("screenHead");
    if (head) {
      head.innerHTML = def.isHome
        ? ""
        : '<button id="backBtn" class="back-btn" type="button">' + ICON_BACK + " Back</button>" +
          '<span class="screen-title">' + esc(def.title) + "</span>" +
          '<span id="headNote" class="head-note" hidden></span>';
    }
    var c = el("screen");
    if (c) { c.className = "screen screen-" + s; c.innerHTML = def.render(); }
    try { if (def.wire) def.wire(); } catch (_) {}
    var bb = el("backBtn"); if (bb) bb.addEventListener("click", function () { var back = SCREENS[curScreen] && SCREENS[curScreen].back; if (typeof back === "function" && back() !== false) return; showScreen("assistant"); });

  }

  function headNote(screen, on, words, tip) {
    if (curScreen !== screen) return;
    var n = el("headNote");
    if (!n) return;
    n.textContent = on ? String(words || "") : "";
    if (tip) n.title = tip; else n.removeAttribute("title");
    n.hidden = !on;
  }

  function requestTab(tab) {
    var map = { assistant: "assistant", citations: "citations" };
    showScreen(map[tab] || (SCREENS[tab] ? tab : "assistant"));
  }

  function toolTileHtml(key, title, full) {
    return '<button class="tool-tile" type="button" data-screen="' + key + '"' + (full ? ' title="' + esc(full) + '"' : "") + ">" +
      '<span class="tool-tile-ic">' + menuIcon(key) + "</span>" +
      '<span class="tool-tile-label">' + esc(title) + "</span></button>";
  }
  function toolTilesHtml() {

  var tile = function (key, title, icon, full) {
    return '<button class="tool-tile" type="button" data-screen="' + key + '"' + (full ? ' title="' + esc(full) + '"' : "") + ">" +
      '<span class="tool-tile-ic">' + (icon || menuIcon(key)) + "</span>" +
      '<span class="tool-tile-label">' + esc(title) + "</span></button>";
  };
  var scales = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 21h14"/><path d="M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0z"/><path d="M19 7l-3 7a3 3 0 0 0 6 0z"/></svg>';
  return '<div class="tool-tiles">' +
    tile("analysis", "Analysis") +
    tile("citations", "Citations") +
    '<button class="tool-tile" type="button" data-action="shortform" data-tooltip="Short form repeat citations in the document">' +
      '<span class="tool-tile-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="13" y2="12"/><line x1="4" y1="17" x2="9" y2="17"/></svg></span>' +
      '<span class="tool-tile-label">Short Form</span></button>' +
    tile("toa", "ToA", null, "Table of Authorities") +
    tile("opinions", "Opinions", scales) +
    tile("statutes", "Statutes", menuIcon("statuteLibrary"), "Statutes & Rules") +
    tile("quotes", "Quotations", '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h4v4c0 2-1 4-4 5"/><path d="M14 7h4v4c0 2-1 4-4 5"/></svg>', "Quotation Check") +
    tile("privacy", "Privacy", null, "Sharing & Privacy") +
    "</div>";
}

  function assistantScreenHtml() {
    return '<div class="assistant-panel">' +
        toolTilesHtml() +
        '<div id="thread" class="thread"></div>' +
        '<div class="composer" id="composer">' +
          '<div id="selStrip" class="sel-strip" hidden>' +
            '<div class="sel-chip">' +
              '<svg class="sel-chip-ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h11M4 17h7"/></svg>' +
              '<span id="selBody" class="sel-snip"></span>' +
              "</div>" + "</div>" +
          '<div id="asstFlash" class="flash"></div>' +
          '<textarea id="chatInput" class="chat-input" rows="2" placeholder="Ask about the selection or describe an edit"></textarea>' +

          '<div class="composer-bar">' +
            '<div class="composer-bar-left">' + modeSelectHtml() + "</div>" +
            '<div class="composer-bar-right">' +
              '<button id="spellBtn" class="composer-icon" type="button" data-tooltip="Proofread the document" aria-label="Proofread the document">' +
                '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16l3.5-9 3.5 9"/><path d="M4.3 13h4.4"/><polyline points="13.5 14.5 16 17 21 11.5"/></svg>' +
              "</button>" +
              '<button id="chatClear" class="composer-icon" type="button" data-tooltip="Clear conversation" aria-label="Clear conversation">' +
                '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>' +
              "</button>" +
              '<button id="chatSend" class="composer-send" type="button" data-tooltip="Send" aria-label="Send">' +
                '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>' +
              "</button>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
  }

  function modeSelectHtml() {
    var opts = "";
    for (var k in EDIT_MODES) {
      if (!EDIT_MODES.hasOwnProperty(k)) continue;
      opts += '<button class="mode-opt" type="button" role="option" data-mode="' + k + '">' +
        '<span class="mode-opt-ic">' + modeIcon(k) + "</span>" +
        '<span class="mode-opt-text"><span class="mode-opt-title">' + esc(EDIT_MODES[k].label) + "</span>" +
        '<span class="mode-opt-desc">' + esc(EDIT_MODES[k].desc) + "</span></span></button>";
    }
    return '<div class="mode-select" id="modeSelect">' +
      '<button id="modeBtn" class="mode-btn" type="button" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="mode-btn-ic" id="modeBtnIc">' + modeIcon(editMode) + "</span>" +
        '<span id="modeLabel">' + esc(EDIT_MODES[editMode].label) + "</span>" + ICON_CARET +
      "</button>" +
      '<div id="modeMenu" class="mode-menu" role="listbox" hidden>' + opts + "</div>" +
    "</div>";
  }
  function setEditMode(m) {
    if (!EDIT_MODES[m]) return;
    editMode = m;
    saveEditMode();
    var btn = el("modeBtn"); if (btn) btn.className = "mode-btn mode-" + m;
    var lab = el("modeLabel"); if (lab) lab.textContent = EDIT_MODES[m].label;
    var ic = el("modeBtnIc"); if (ic) ic.innerHTML = modeIcon(m);
    var opts = document.querySelectorAll(".mode-opt");
    for (var i = 0; i < opts.length; i++) opts[i].classList.toggle("active", opts[i].getAttribute("data-mode") === m);
  }
  function closeModeMenu() {
    var menu = el("modeMenu"), btn = el("modeBtn");
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function wireAssistant() {
    var tiles = document.querySelectorAll(".tool-tile");
    for (var t = 0; t < tiles.length; t++) {
      tiles[t].addEventListener("click", function () { var act = this.getAttribute("data-action"); if (act === "shortform") { shortformFromAssistant(); return; } showScreen(this.getAttribute("data-screen")); });
    }
    el("chatSend").addEventListener("click", function () { sendChat(); });
    el("chatClear").addEventListener("click", clearConversation);
    var ci = el("chatInput"), comp = el("composer");
    ci.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } });
    ci.addEventListener("focus", function () { if (comp) comp.classList.add("focus"); });
    ci.addEventListener("blur", function () { if (comp) comp.classList.remove("focus"); });
    ci.addEventListener("input", function () { this.style.height = "auto"; this.style.height = Math.min(this.scrollHeight, 160) + "px"; });
    el("spellBtn").addEventListener("click", runSpellCheck);

    var modeBtn = el("modeBtn"), modeMenu = el("modeMenu");
    if (modeBtn) modeBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = modeMenu && modeMenu.hidden;
      if (modeMenu) modeMenu.hidden = !open;
      modeBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    var mopts = document.querySelectorAll(".mode-opt");
    for (var mi = 0; mi < mopts.length; mi++) mopts[mi].addEventListener("click", function (e) { e.stopPropagation(); setEditMode(this.getAttribute("data-mode")); closeModeMenu(); });
    setEditMode(editMode);
    if (!wireAssistant._docClose) { wireAssistant._docClose = true; document.addEventListener("click", closeModeMenu); }

    var thread = el("thread");
    if (thread) {
      thread.innerHTML = "";
      for (var i = 0; i < convo.length; i++) {
        var m = convo[i];
        if (m.role === "user") addBubble("user", esc(m.content));
        else { var b = addBubble("assistant", textToParagraphsHtml(m.content) + replyActionsHtml(editMode, true)); if (b) wireReplyActions(b, m.content); }
      }
    }

    refreshSelection();
  }

  function citationsScreenHtml() {
    return '<div class="card collapse" id="citeCard">' +
        '<div class="collapse-head" id="citeHead" role="button" aria-expanded="false">' +
          '<span class="collapse-chev">' + ICON_CHEV + "</span>" +
          '<span class="card-title">Citations in this document</span>' +
          '<button id="citeScan" class="btn sm" type="button">Validate</button>' +
          '<span id="citeStale" class="cite-stale" hidden title="Re-run Validate to check the current text">Document changed since last validation</span>' +
        "</div>" +
        '<div class="collapse-body" id="citeBody" hidden>' +
          '<div id="citeFlash" class="flash"></div>' +
          '<div id="citeResults" class="cite-results"></div>' +

        "</div>" +
      "</div>" +

      '<div class="card" id="insertCiteCard" hidden>' +
        '<div class="card-title-row">' +
          '<span class="card-title">Insert a citation</span>' +
          '<span class="info-icon" data-tooltip-instant="true" data-tooltip="Search for a case, then insert its citation at the cursor" aria-label="About inserting a citation">' + ICON_INFO + "</span>" +
        "</div>" +
        '<div class="auth-search-row">' +
          '<div class="search-box" id="authBox">' +
            '<input id="authQuery" class="search-input" type="text" placeholder="Search cases by name or topic" autocomplete="off" />' +
            '<button id="authClear" class="search-clear" type="button" hidden aria-label="Clear search">' + ICON_X + "</button>" +
          "</div>" +
          '<button id="authSearch" class="auth-go" type="button" aria-label="Search" data-tooltip="Search">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
          "</button>" +
        "</div>" +
        '<div id="authFlash" class="flash"></div>' +
        '<div id="authResults" class="auth-results"></div>' +
      "</div>" +
      '<div class="card">' +
        '<div class="card-title-row">' +
          '<span class="card-title">Citation format</span>' +
          '<span class="info-icon" data-tooltip-instant="true" data-tooltip="Reformats every citation in the document to the chosen style" aria-label="About citation format">' + ICON_INFO + "</span>" +
        "</div>" +
        '<div class="seg" id="styleSeg">' +
          '<button class="seg-btn" type="button" data-style="bluebook">Bluebook</button>' +
          '<button class="seg-btn" type="button" data-style="ny">NY</button>' +
          '<button class="seg-btn" type="button" data-style="nj">NJ</button>' +
          '<button class="seg-btn" type="button" id="sfConvert">Short form</button>' +
        "</div>" +

        '<div id="ctSel" class="sel-strip" style="margin-top:10px" hidden>' +
          '<div class="sel-chip">' +
            '<svg class="sel-chip-ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h11M4 17h7"/></svg>' +
            '<span id="ctSelBody" class="sel-snip"></span>' +
            '<button id="ctConvert" class="linkbtn sel-save-link" type="button">Short form</button>' +
          "</div>" +
        "</div>" +
        '<div id="styleFlash" class="flash"></div>' +
        '<div class="oj-fmt"><button id="ojFmtBtn" class="btn sm" type="button" data-tooltip="Lists the citations that are not in the chosen style. Free">Check format</button></div><div id="ojFmtOut"></div>' +
        '<div id="sfFlash" class="flash"></div>' +
      "</div>";
  }
  function wireCitations() {
    el("citeScan").addEventListener("click", function (e) { e.stopPropagation(); scanCitations(); });

    el("sfConvert").addEventListener("click", shortformDocument);
    var ojFmt = el("ojFmtBtn"); if (ojFmt) ojFmt.addEventListener("click", ojFormatCheck);

    var fmtCard = el("styleSeg") && el("styleSeg").closest(".card"), listCard = el("citeCard");
    if (fmtCard && listCard && listCard.parentNode) listCard.parentNode.insertBefore(fmtCard, listCard);
    checkCiteStale();

    var head = el("citeHead");
    if (head) head.addEventListener("click", function () { setCiteOpen(el("citeCard") && !el("citeCard").classList.contains("open")); });

    var ctc = el("ctConvert"); if (ctc) ctc.addEventListener("click", convertSelectionShort);

    var seg = el("styleSeg");
    if (seg) {
      var sb = seg.querySelectorAll(".seg-btn[data-style]");
      for (var si = 0; si < sb.length; si++) sb[si].addEventListener("click", function () { applyCitationStyle(this.getAttribute("data-style")); });
    }
    setCiteStyleActive(citeStyle);
    refreshSelection();

    var go = el("authSearch"); if (go) go.addEventListener("click", searchAuthority);
    var aq = el("authQuery"), aclear = el("authClear"), abox = el("authBox");
    if (aq) {
      aq.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); searchAuthority(); } });

      aq.addEventListener("input", function () {
        if (aclear) aclear.hidden = !this.value;
        if (!this.value.trim()) { var o = el("authResults"); if (o) o.innerHTML = authEmptyHtml(); }
      });
      aq.addEventListener("focus", function () { if (abox) abox.classList.add("focus"); });
      aq.addEventListener("blur", function () { if (abox) abox.classList.remove("focus"); });
    }
    if (aclear) aclear.addEventListener("click", function () { if (aq) { aq.value = ""; aq.focus(); } this.hidden = true; var o = el("authResults"); if (o) o.innerHTML = authEmptyHtml(); });
    var ao = el("authResults"); if (ao && !ao.innerHTML.trim()) ao.innerHTML = authEmptyHtml();
    if (lastCiteResult) { var out = el("citeResults"); if (out) renderCitations(out, lastCiteResult); setCiteContent(true); }
  }

  function toaScreenHtml() {
    return '<div class="card">' +
        '<div id="toaPreview" class="toa-preview"></div>' +
        '<button id="toaGenerateBtn" class="btn primary block toa-gen" type="button">Generate Table of Authorities</button>' +
        '<div id="toaStatus" class="flash"></div>' +
        '<div id="toaRefreshRow" class="toa-refresh" style="display:none">' +
          '<button id="toaRefreshBtn" class="btn sm" type="button">Refresh page numbers</button>' +
        "</div>" +
      "</div>" +
      "";
  }
  function wireToa() {
    var g = el("toaGenerateBtn"); if (g) g.addEventListener("click", generateNativeTOA);
    var rf = el("toaRefreshBtn"); if (rf) rf.addEventListener("click", refreshNativeTOA);
    checkToaStale();

    previewToaAuthorities();
  }

  async function previewToaAuthorities() {
    var out = el("toaPreview"); if (!out) return;
    renderToaPreview(SK_SAMPLE_TOA); paneGhost(out);
    try {
      var ctx = await captureContext();
      var text = (ctx && ctx.fullText) || "";
      if (el("toaPreview") !== out) return;
      var exists = await toaTableExists();
      if (el("toaPreview") !== out) return;
      setToaButtonLabel(exists);
      if (exists) { var row = el("toaRefreshRow"); if (row) row.style.display = ""; }
      if (!text.trim()) { out.innerHTML = '<div class="toa-note">This document is empty.</div>'; return; }

      var r = await api("/api/toa-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: stripToaRegion(text) }) });
      if (el("toaPreview") !== out) return;
      if (!r || !r.ok) { out.innerHTML = ""; return; }
      var groups = [
        { cat: 1, label: "Cases", items: r.cases || [] },
        { cat: 2, label: "Statutes", items: r.statutes || [] },
        { cat: 4, label: "Court Rules", items: r.rules || [] },
      ];
      var total = groups.reduce(function (n, g) { return n + g.items.length; }, 0);
      if (!total) { out.innerHTML = '<div class="toa-note">No cases, statutes, or court rules found in this document yet.</div>'; return; }
      renderToaPreview(groups);
    } catch (_) { if (el("toaPreview") === out) out.innerHTML = ""; }
    finally { paneUnghost(out); }
  }

  var REDACT_INFO = "Deletes the text itself, hides its length, and leaves no tracked change to recover it from";
  function privacyScreenHtml() {
    return '<div class="card">' +
        '<div class="card-title-row">' +
          '<span class="card-title sec-title">Redact sensitive information</span>' +
          '<span class="info-icon" data-tooltip-instant="true" data-tooltip="' + esc(REDACT_INFO) + '" aria-label="About redaction">' + ICON_INFO + "</span>" +
        "</div>" +
        '<div class="priv-actions">' +
          '<button id="redactScan" class="btn sm primary" type="button">Scan document</button>' +
          '<button id="manualRedactBtn" class="btn sm secondary" type="button">Manual</button>' +
        "</div>" +
        '<div id="redactFlash" class="flash"></div>' +
      "</div>" +
      '<div id="redactPanel"></div>' +
      '<div class="card">' +
        '<div class="card-title-row"><span class="card-title sec-title">Remove metadata</span></div>' +
        '<div class="priv-actions">' +
          '<button id="removeMetaBtn" class="btn sm secondary" type="button" data-tooltip="Clears the author, document properties and custom fields">Remove</button>' +
        "</div>" +
        '<div id="metaFlash" class="flash"></div>' +
      "</div>" +
      '<div class="card">' +
        '<div class="card-title-row"><span class="card-title sec-title">Remove tracked changes</span></div>' +
        '<div class="priv-actions">' +
          '<button id="removeTrackBtn" class="btn sm secondary" type="button" data-tooltip="Accepts every change, then turns tracking off">Remove</button>' +
        "</div>" +
        '<div id="trackFlash" class="flash"></div>' +
      "</div>";
  }
  function wirePrivacy() {
    el("redactScan").addEventListener("click", scanRedactions);
    el("manualRedactBtn").addEventListener("click", manualRedact);
    el("removeMetaBtn").addEventListener("click", removeMetadata);
    el("removeTrackBtn").addEventListener("click", removeTrackedChanges);
    if (lastRedactItems) renderRedactions(lastRedactItems);
  }

  async function removeMetadata() {
    var btn = el("removeMetaBtn"); var prev = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Removing..."; }
    try {
      await Word.run(async function (context) {
        var props = context.document.properties;
        try {
          props.author = ""; props.manager = ""; props.company = ""; props.category = "";
          props.title = ""; props.subject = ""; props.keywords = ""; props.comments = "";
        } catch (_) {}
        var customs = props.customProperties;
        customs.load("items");
        await context.sync();
        try { for (var i = customs.items.length - 1; i >= 0; i--) customs.items[i].delete(); } catch (_) {}
        await context.sync();
      });
      try { await window.OJBridge.doc.keep(); } catch (_) {}
      flashEl(el("metaFlash"), "Properties cleared. Word's Inspect Document removes the rest.", false);
    } catch (e) {
      flashEl(el("metaFlash"), "Could not remove metadata: " + (e && e.message ? e.message : e), true);
    } finally { if (btn) { btn.disabled = false; btn.textContent = prev; } }
  }

  async function removeTrackedChanges() {
    if (!supportsWordApi("1.6")) { flashEl(el("trackFlash"), "Needs a newer Word. Accept the changes in Word instead.", true); return; }
    var btn = el("removeTrackBtn"); var prev = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Removing..."; }
    try {
      await Word.run(async function (context) {
        context.document.body.getTrackedChanges().acceptAll();
        await context.sync();
        var doc = context.document;
        doc.load("changeTrackingMode");
        await context.sync();
        if (doc.changeTrackingMode !== Word.ChangeTrackingMode.off) { doc.changeTrackingMode = Word.ChangeTrackingMode.off; await context.sync(); }
      });
      flashEl(el("trackFlash"), "Tracked changes accepted and tracking turned off.", false);
    } catch (e) {
      flashEl(el("trackFlash"), "Could not remove tracked changes: " + (e && e.message ? e.message : e), true);
    } finally { if (btn) { btn.disabled = false; btn.textContent = prev; } }
  }
  function supportsWordApi(v) {
    try { return !!(Office.context && Office.context.requirements && Office.context.requirements.isSetSupported("WordApi", v)); } catch (_) { return false; }
  }

  function redactionBar(original) {
    var visible = String(original || "").replace(/\s+/g, "").length;
    var n = Math.max(4, Math.min(22, Math.round(visible * (0.7 + Math.random() * 0.7))));
    var s = ""; for (var i = 0; i < n; i++) s += "█";
    return s;
  }

  function blackOut(range, original) {
    range.insertText(redactionBar(original), Word.InsertLocation.replace);
    try { range.font.highlightColor = "#000000"; range.font.color = "#000000"; } catch (_) {}
  }

  async function redactTrackingOff(context) {
    try {
      var doc = context.document;
      doc.load("changeTrackingMode");
      await context.sync();
      var prior = doc.changeTrackingMode;
      if (prior && prior !== Word.ChangeTrackingMode.off) { doc.changeTrackingMode = Word.ChangeTrackingMode.off; await context.sync(); }
      return prior || null;
    } catch (_) { return null; }
  }
  async function redactTrackingRestore(context, prior) {
    try { if (prior && prior !== Word.ChangeTrackingMode.off) { context.document.changeTrackingMode = prior; await context.sync(); } } catch (_) {}
  }

  async function manualRedact() {
    var flash = el("redactFlash");
    try {
      var done = await Word.run(async function (context) {
        var prior = await redactTrackingOff(context);
        var sel = context.document.getSelection();
        sel.load("text");
        await context.sync();
        var orig = sel.text || "";
        if (!orig.trim()) { await redactTrackingRestore(context, prior); return false; }
        blackOut(sel, orig);
        await context.sync();
        await redactTrackingRestore(context, prior);
        return true;
      });
      if (done) flashEl(flash, "Redacted the highlighted text.", false);
      else flashEl(flash, "Highlight the text first.", true);
    } catch (e) { flashEl(flash, "Redact failed: " + (e && e.message ? e.message : e), true); }
  }

  async function scanRedactions() {
    var btn = el("redactScan");
    var prev = btn.textContent;
    btn.disabled = true; btn.textContent = "Scanning...";
    var panel = el("redactPanel");

    if (panel) { panel.innerHTML = '<div class="rd-list">' + SK_SAMPLE_REDACT.map(redactItemHtml).join("") + "</div>"; paneGhost(panel); }
    try {
      var ctx = await captureContext();
      var text = ctx.fullText || "";
      if (!text.trim()) { if (panel) panel.innerHTML = '<div class="card"><div class="muted">The document is empty.</div></div>'; return; }
      var r = await api("/api/detect-redactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text }) });
      if (!r.ok) throw new Error(r.error || "try again");
      var items = (r.items || []).map(function (it) { return { category: it.category, text: it.text, count: it.count, status: "todo" }; });
      renderRedactions(items);
    } catch (e) {
      if (panel) panel.innerHTML = '<div class="card"><div class="err-line">Scan failed: ' + esc(e && e.message ? e.message : e) + "</div></div>";
    } finally {
      paneUnghost(panel);
      btn.disabled = false; btn.textContent = prev;
    }
  }

  var SK_SAMPLE_REDACT = ["Sample Person Name", "000 Sample Street, Sample Town", "000-000-0000", "sample@sample.sample"].map(function (t) {
    return { category: "Sample", text: t, count: 1, status: "todo" };
  });

  function redactKindLabel(cat) { return (!cat || cat === "PII") ? "Identifier" : cat; }
  function redactItemHtml(it, idx) {
    var done = it.status !== "todo";
    var n = it.count || 1;
    return '<div class="rd-item' + (done ? " done" : "") + '" data-idx="' + idx + '">' +
      '<div class="rd-top"><span class="rd-cat">' + esc(redactKindLabel(it.category)) + "</span>" +
        '<span class="rd-count">' + n + " instance" + (n === 1 ? "" : "s") + "</span></div>" +
      '<div class="rd-text" title="Select in the document">' + esc(it.text) + "</div>" +
      (done
        ? '<div class="rd-doneline">' + (it.status === "ignored" ? "Ignored" : "Redacted") + "</div>"
        : '<div class="rd-actions"><button class="btn sm rd-redact" type="button" data-idx="' + idx + '">Redact</button>' +
          '<button class="btn sm rd-ignore" type="button" data-idx="' + idx + '">Ignore</button></div>') +
      "</div>";
  }
  function renderRedactions(items) {
    lastRedactItems = items;
    var panel = el("redactPanel");
    if (!panel) return;
    if (!items.length) { panel.innerHTML = '<div class="card"><div class="muted">No sensitive information detected.</div></div>'; return; }
    var todo = items.filter(function (it) { return it.status === "todo"; });
    var done = items.length - todo.length;
    var rows = items.map(function (it, i) { return it.status === "todo" ? redactItemHtml(it, i) : ""; }).join("");
    var doneRows = items.map(function (it, i) { return it.status !== "todo" ? redactItemHtml(it, i) : ""; }).join("");
    var headActions = (todo.length ? '<button id="rdAll" class="btn sm" type="button">Redact all</button>' : "") +
      '<button id="rdRefresh" class="btn sm" type="button">Re-scan</button>';
    panel.innerHTML =
      '<div class="rd-head"><div class="rd-head-l"><span class="rd-head-t">Items to redact</span>' +
        '<span class="rd-head-n">' + todo.length + " to do" + (done ? " · " + done + " done" : "") + "</span></div>" +
        '<div class="rd-head-actions">' + headActions + "</div></div>" +
      '<div class="rd-list">' + (rows || '<div class="muted" style="padding:6px 2px">Nothing left to review.</div>') + (doneRows ? '<div class="rd-done-sep">Done</div>' + doneRows : "") + "</div>";
    var allBtn = el("rdAll"); if (allBtn) allBtn.addEventListener("click", redactAll);
    var refBtn = el("rdRefresh"); if (refBtn) refBtn.addEventListener("click", scanRedactions);
    var reds = panel.querySelectorAll(".rd-redact");
    for (var a = 0; a < reds.length; a++) reds[a].addEventListener("click", function (e) { e.stopPropagation(); applyRedactItem(parseInt(this.getAttribute("data-idx"), 10)); });
    var igs = panel.querySelectorAll(".rd-ignore");
    for (var b = 0; b < igs.length; b++) igs[b].addEventListener("click", function (e) { e.stopPropagation(); items[parseInt(this.getAttribute("data-idx"), 10)].status = "ignored"; renderRedactions(items); });
    var texts = panel.querySelectorAll(".rd-text");
    for (var c = 0; c < texts.length; c++) texts[c].addEventListener("click", function () { var it = items[parseInt(this.parentNode.getAttribute("data-idx"), 10)]; if (it) jumpToCitation(it.text); });
  }
  async function applyRedactItem(idx) {
    var it = lastRedactItems && lastRedactItems[idx];
    if (!it) return;
    try {
      await Word.run(async function (context) {
        var prior = await redactTrackingOff(context);
        var results = context.document.body.search(it.text.slice(0, 240), { matchCase: false, ignorePunct: false });
        results.load("items");
        await context.sync();
        for (var i = 0; i < results.items.length; i++) blackOut(results.items[i], it.text);
        await context.sync();
        await redactTrackingRestore(context, prior);
      });
      it.status = "redacted";
      renderRedactions(lastRedactItems);
    } catch (e) { flashEl(el("redactFlash"), "Redact failed: " + (e && e.message ? e.message : e), true); }
  }

  async function redactAll() {
    if (!lastRedactItems) return;
    var todo = lastRedactItems.filter(function (it) { return it.status === "todo"; });
    if (!todo.length) return;
    var btn = el("rdAll");
    if (btn) { btn.disabled = true; btn.textContent = "Redacting..."; }
    try {
      await Word.run(async function (context) {
        var prior = await redactTrackingOff(context);
        for (var j = 0; j < todo.length; j++) {
          var results = context.document.body.search(todo[j].text.slice(0, 240), { matchCase: false, ignorePunct: false });
          results.load("items");
          await context.sync();
          for (var i = 0; i < results.items.length; i++) blackOut(results.items[i], todo[j].text);
          await context.sync();
        }
        await redactTrackingRestore(context, prior);
      });
      todo.forEach(function (it) { it.status = "redacted"; });
      renderRedactions(lastRedactItems);
      flashEl(el("redactFlash"), "Redacted all " + todo.length + " item" + (todo.length === 1 ? "" : "s") + ".", false);
    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = "Redact all"; }
      flashEl(el("redactFlash"), "Redact failed: " + (e && e.message ? e.message : e), true);
    }
  }

  var _ccCleanStreak = 0, _ccStripT = null;
  async function stripContentControls() {
    try {
      var n = await Word.run(async function (context) {
        var ccs = context.document.contentControls;
        ccs.load("items");
        await context.sync();
        var items = ccs.items || [];

        for (var i = items.length - 1; i >= 0; i--) {
          try { items[i].delete(true); } catch (_) {}
        }
        if (items.length) await context.sync();
        return items.length;
      });
      if (n === 0) _ccCleanStreak++; else _ccCleanStreak = 0;
    } catch (_) {  }
  }

  function renderToolbox() {
    var p = el("panel");
    if (!p) return;
    p.hidden = false;
    p.innerHTML = '<div class="screen-head" id="screenHead"></div><div id="screen" class="screen"></div>';

    try {
      if (Office.context && Office.context.document && Office.context.document.addHandlerAsync) {
        Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, onSelectionChanged);
      }
    } catch (_) {}
    _ccCleanStreak = 0;

    showScreen(pendingTab && SCREENS[pendingTab] ? pendingTab : "assistant");
    pendingTab = null;
  }

  function wireLogoFallback() {
    var lg = el("brandLogo");
    if (!lg) return;
    var fail = function () { lg.style.display = "none"; var w = el("brandWord"); if (w) w.style.display = "inline"; };
    lg.addEventListener("error", fail);
    if (lg.complete && lg.naturalWidth === 0) fail();
  }

  async function ctxConvertShortform() {

    var sel = await Word.run(async function (context) {
      var s = context.document.getSelection();
      s.load("text");
      await context.sync();
      return s.text || "";
    });
    if (!sel.trim()) return;
    var r = await api("/api/shortform", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sel, useAI: false }),
    });
    if (r && r.ok && r.text) {
      await Word.run(async function (context) {
        var s = context.document.getSelection();
        s.insertText(r.text, Word.InsertLocation.replace);
        await context.sync();
      });
    }
  }

  function showPane() { try { if (Office.addin && Office.addin.showAsTaskpane) Office.addin.showAsTaskpane(); } catch (_) {} }

  function registerCommands() {
    if (!(window.Office && Office.actions && typeof Office.actions.associate === "function")) return;
    Office.actions.associate("ctxShortform", function (event) {
      ctxConvertShortform().then(function () { event.completed(); }, function () { event.completed(); });
    });
    Office.actions.associate("ctxDraft", function (event) {
      showPane(); requestTab("assistant"); event.completed();
    });

  }

  async function boot() {
  loadEditMode();
  wireLogoFallback();
  setConn("connecting", "Connecting");
  window.OJShell.start({ enter: ojEnter, leave: ojLeave });
}

  function widenTaskpane() {
    try {
      var tp = window.Office && Office.extensionLifeCycle && Office.extensionLifeCycle.taskpane;
      if (tp && typeof tp.setWidth === "function") tp.setWidth(480);
    } catch (_) {  }
  }

  document.addEventListener("contextmenu", function (e) {
    var t = e.target;
    var field = t && t.closest ? t.closest("input, textarea, [contenteditable='true'], [contenteditable='']") : null;
    if (field) return;
    e.preventDefault();
  });

  var OJ_READY_MARK = "\u0001brief-ready";

  async function ojApplyChatEdits(edits, mode) {
  var prior = null, n = 0;
  var want = mode === "redline" ? "trackAll" : "off";
  try {
    await Word.run(async function (context) {
      var doc = context.document;
      doc.load("changeTrackingMode");
      await context.sync();
      prior = doc.changeTrackingMode;
      if (prior !== Word.ChangeTrackingMode[want]) { doc.changeTrackingMode = Word.ChangeTrackingMode[want]; await context.sync(); }
    });
  } catch (_) { prior = null; }
  for (var i = 0; i < edits.length; i++) {
    try { if (await anApplyEdit(edits[i])) n++; } catch (_) {}
  }
  if (prior != null) {
    try {
      await Word.run(async function (context) {
        var doc = context.document;
        doc.load("changeTrackingMode");
        await context.sync();
        if (doc.changeTrackingMode !== prior) { doc.changeTrackingMode = prior; await context.sync(); }
      });
    } catch (_) {}
  }
  return n;
}

  function ojEditsHtml(edits) {
  return '<div class="oj-edits">' + edits.map(function (e) {
    return '<div class="oj-edit"><span class="ck-fix-old">' + esc(e.find) + '</span><span class="ck-fix-arrow">' + ICON_ARROW + '</span><span class="ck-fix-new">' + esc(e.replace) + "</span></div>";
  }).join("") + "</div>";
}

  async function ojFormatCheck() {
  var btn = el("ojFmtBtn"), out = el("ojFmtOut");
  if (!out) return;
  if (btn) btn.disabled = true;
  var style = CITE_STYLE_LABEL[citeStyle] || "Bluebook";
  try {
    var ctx = await captureContext();
    var text = (ctx && ctx.fullText) || "";
    if (!text.trim()) { out.innerHTML = '<div class="muted">The document is empty.</div>'; return; }
    var r = window.OJLocal.formatCheck(text, citeStyle);
    if (!r || !r.ok) throw new Error((r && r.error) || "try again");
    var items = (r.items || []).filter(function (f) { return f && f.original && f.suggested && String(f.original).trim().length >= 4; });
    if (!items.length) { out.innerHTML = '<div class="muted">Every citation found is in ' + esc(style) + " form.</div>"; return; }
    out.innerHTML = '<div class="ck-fixlabel">' + items.length + (items.length === 1 ? " citation is" : " citations are") + " not in " + esc(style) + " form</div>" +
      items.map(function (f, i) {
        return '<div class="ck-fix oj-fmt-row">' + citeFixHtml(f.original, f.suggested) +
          '<div class="ck-actions"><button class="btn sm oj-fmt-apply" type="button" data-i="' + i + '">Apply fix</button>' +
          '<button class="btn sm oj-fmt-goto" type="button" data-i="' + i + '">Go to in document</button></div></div>';
      }).join("");
    var go = out.querySelectorAll(".oj-fmt-goto");
    for (var g = 0; g < go.length; g++) go[g].addEventListener("click", function () { jumpToCitation(items[parseInt(this.getAttribute("data-i"), 10)].original); });
    var ap = out.querySelectorAll(".oj-fmt-apply");
    for (var a = 0; a < ap.length; a++) ap[a].addEventListener("click", function () {
      var b = this, f = items[parseInt(b.getAttribute("data-i"), 10)];
      b.disabled = true; b.textContent = "Applying...";
      applyFixesInDoc([f]).then(function (n) {
        if (n) { b.textContent = "Applied"; var row = b.closest(".oj-fmt-row"); if (row) row.classList.add("done"); }
        else { b.disabled = false; b.textContent = "Not found"; setTimeout(function () { b.textContent = "Apply fix"; }, 2500); }
      }, function (e) { b.disabled = false; b.textContent = "Apply fix"; flashEl(el("styleFlash"), "Apply failed: " + (e && e.message ? e.message : e), true); });
    });
  } catch (e) {
    out.innerHTML = '<div class="err-line">The format check failed: ' + esc(e && e.message ? e.message : e) + "</div>";
  } finally {
    if (btn) btn.disabled = false;
  }
}

  var _ojUp = false;

  async function ojEnter() {
  setConn("ok", "Connected to Opus Juris");
  docState = { loaded: false, state: {}, by: "", at: "", me: "" };
  try { await loadDocState(); } catch (_) {}
  detectDocCiteStyle();
  if (!_ojUp) { _ojUp = true; renderToolbox(); return; }
  var p = el("panel");
  if (p) { p.hidden = false; p.innerHTML = '<div class="screen-head" id="screenHead"></div><div id="screen" class="screen"></div>'; }
  showScreen("assistant");
}

  function ojLeave() {
  convo = []; _chatAnchorSel = null;
  lastCiteResult = null; lastCiteValidatedText = null; citeItems = []; citeFixes = {}; lastRedactItems = null; _toaText = null; _quotes = null; _quotesText = null;
  _an.seq++;
  _an.acc = ""; _an.scope = null; _an.note = ""; _an.running = false; _an.done = false; _an.failed = ""; _an.sig = ""; _an.at = 0; _an.by = ""; _an.changed = false; _an.top = 0;
  docState = { loaded: false, state: {}, by: "", at: "", me: "" };
  setConn("connecting", "Signed out");
}

  window.OJPane = {
  el: el, esc: esc, toast: toast, flashEl: flashEl, icon: paneIcon, ghost: paneGhost, unghost: paneUnghost, selects: paneSelects,
  screens: SCREENS, showScreen: showScreen, current: function () { return curScreen; },
  copy: copyToClipboard, citeMode: function () { return activeCiteMode(); },
  refusalHtml: function (e) { return window.OJShell.refusalHtml(e); },
  docText: analysisDocText, context: captureContext, applyEdit: anApplyEdit, headNote: headNote,
  goTo: function (text) { return jumpToCitation(text); },
  openCitation: openCitationExternal,

  _: { removeMetadata: removeMetadata, scanCitations: scanCitations, shortformDocument: shortformDocument, fetchCiteFixes: fetchCiteFixes,
       runDocAnalysis: runDocAnalysis, sendChat: sendChat, runSpellCheck: runSpellCheck, scanRedactions: scanRedactions,
       previewToa: previewToaAuthorities, analysis: function () { return _an; }, docState: function () { return docState; },
       citeFixes: function () { return citeFixes; } }
};

  if (window.Office && typeof Office.onReady === "function") {
    Office.onReady(function () {
      widenTaskpane();
      setTimeout(widenTaskpane, 400);
      registerCommands();
      boot();
    });
  } else {
    boot();
  }
})();
