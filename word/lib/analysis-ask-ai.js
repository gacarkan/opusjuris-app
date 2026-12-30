/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/analysis-ask-ai.js. Do not edit. */


function analysisAskPrompt(q) {
  return String(q == null ? "" : q);
}
if (typeof module !== "undefined" && module.exports) module.exports = { analysisAskPrompt: analysisAskPrompt };

(function () {
  if (typeof window === "undefined" || !window || window.AnalysisAskAi) return;

  function injectCss() {
    if (document.getElementById("analysis-ask-ai-css")) return;
    var css =
      "::highlight(analysis-sel){background-color:#ddd6fe;color:inherit;}" +
      ".an-ai-pop{position:fixed;z-index:9000;width:344px;max-width:calc(100vw - 24px);background:#fff;border:1px solid #e2e8f0;border-radius:10px;box-shadow:0 10px 28px rgba(15,23,42,.16),0 2px 6px rgba(15,23,42,.08);padding:12px;display:none;flex-direction:column;gap:9px;font-family:inherit;}" +
      ".an-ai-pop.open{display:flex;}" +
      ".an-ai-pop *{box-sizing:border-box;}" +
      ".an-ai-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}" +
      ".an-ai-pop-title{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#6d28d9;}" +
      ".an-ai-pop-x{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:none;background:none;color:#64748b;font-size:18px;line-height:1;cursor:pointer;border-radius:6px;}" +
      ".an-ai-pop-x:hover{color:#1e293b;background:#f1f5f9;}" +
      ".an-ai-pop-ctx{font-size:12px;color:#475569;font-style:italic;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:5px 9px;max-height:48px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}" +
      ".an-ai-pop-ask{display:flex;align-items:center;gap:6px;}" +
      ".an-ai-pop-input{flex:1 1 auto;min-width:0;height:32px;padding:4px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:12.5px;font-family:inherit;outline:none;background:#fff;color:#1e293b;}" +
      ".an-ai-pop-input:focus{border-color:#7c3aed;box-shadow:0 0 0 3px rgba(124,58,237,.14);}" +
      ".an-ai-pop-input:disabled{opacity:.5;}" +
      ".an-ai-pop-send{flex:0 0 auto;width:32px;height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:8px;background:#7c3aed;color:#fff;cursor:pointer;}" +
      ".an-ai-pop-send:hover:not(:disabled){background:#6d28d9;}" +
      ".an-ai-pop-send:disabled{opacity:.5;cursor:default;}" +
      ".an-ai-pop-busy{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#64748b;padding:2px;}" +
      ".an-ai-pop-spin{width:14px;height:14px;border:2px solid #ddd6fe;border-top-color:#7c3aed;border-radius:50%;display:inline-block;animation:anaispin .8s linear infinite;}" +
      "@keyframes anaispin{to{transform:rotate(360deg);}}" +
      ".an-ai-pop-result{font-size:13px;color:#1e293b;line-height:1.55;white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:9px 11px;max-height:230px;overflow-y:auto;}" +
      ".an-ai-pop-result.err{color:#b91c1c;background:#fef2f2;border-color:#fecaca;}" +
      ".an-ai-pop-foot{display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:6px;}" +
      ".an-ai-pop-copies{display:flex;align-items:center;gap:6px;flex:0 0 auto;}" +

      ".an-ai-pop-copy,.an-ai-pop-copycite{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#334155;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:4px 12px;cursor:pointer;}" +
      ".an-ai-pop-copy:hover,.an-ai-pop-copycite:hover{background:#f1f5f9;}" +
      ".an-ai-pop-pagelink{color:#6d28d9;text-decoration:underline;text-decoration-color:#c4b5fd;text-underline-offset:2px;cursor:pointer;font-weight:600;}" +
      ".an-ai-pop-pagelink:hover{color:#4c1d95;text-decoration-color:#6d28d9;}" +
      ".an-ai-pop-ready{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#6d28d9;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:4px 12px;cursor:pointer;}" +
      ".an-ai-pop-ready:hover:not(:disabled){background:#ede9fe;border-color:#c4b5fd;}" +
      ".an-ai-pop-ready:disabled{opacity:.5;cursor:default;}" +
      ".an-ai-pop-replace{display:inline-flex;align-items:center;font-size:12px;font-weight:600;color:#fff;background:#7c3aed;border:1px solid #7c3aed;border-radius:8px;padding:4px 12px;cursor:pointer;white-space:nowrap;}" +
      ".an-ai-pop-replace:hover{background:#6d28d9;border-color:#6d28d9;}" +
      ".an-ai-pop-del{display:inline-flex;align-items:center;justify-content:center;color:#b91c1c;background:#fff;border:1px solid #fecaca;border-radius:8px;padding:4px 8px;cursor:pointer;}" +
      ".an-ai-pop-del:hover{background:#fef2f2;border-color:#fecaca;}" +
      ".an-ai-ctxmenu{position:fixed;z-index:9100;background:#fff;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.16),0 2px 6px rgba(15,23,42,.08);padding:4px;display:none;min-width:128px;}" +
      ".an-ai-ctxitem{display:flex;align-items:center;width:100%;gap:8px;font-size:13px;color:#1e293b;background:none;border:none;border-radius:6px;padding:7px 10px;cursor:pointer;text-align:left;font-family:inherit;}" +
      ".an-ai-ctxitem:hover{background:#eff6ff;}";
    var st = document.createElement("style");
    st.id = "analysis-ask-ai-css";
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  var ICON_TRASH = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  var ICON_COPY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var ICON_CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
  var ICON_REWRITE = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>';

  var wordChars = "a-zA-Z‘’'.\\-/";
  var wordPat = "[A-Z][" + wordChars + "0-9]+";
  var connectorWord = "(?:of|the|and|for|in|at|by|on|to|de|del|la|el|ex|rel|et|al)";
  var partyGlue = "(?:\\s+(?:" + connectorWord + "\\s+)?|\\s*&\\s*|,\\s*(?!(?:(?:Civ|Crim|Ind|A)\\.\\s*|(?:Civil|Criminal|Docket|Index|Case|Cause|Action)\\s+){0,2}Nos?\\.))";
  var partyPat = wordPat + "(?:" + partyGlue + wordPat + "){0,8}";
  var caseNameRe = new RegExp("(" + partyPat + "\\s+v\\.?\\s+" + partyPat + ")", "g");
  var leadingDiscourseMarkerRe = /^(?:See\s+also\s+|See\s+e\.g\.,?\s+|See\s+|Cf\.\s+|Accord\s+|Compare\s+|But\s+see\s+|But\s+|E\.g\.,?\s+|e\.g\.,?\s+|In\s+(?!re\s))/;
  var shortFormSignalRe = /\b(?:Id|Ibid)\./g;

  function wrapCaseNames(node, tagName) {
    if (node.nodeType === Node.TEXT_NODE) {
      var text = node.textContent, match, parts = [], lastIdx = 0;
      caseNameRe.lastIndex = 0;
      while ((match = caseNameRe.exec(text)) !== null) {
        var caseStartOffset = 0, captured = match[1];
        var dm = captured.match(leadingDiscourseMarkerRe);
        if (dm) { caseStartOffset = dm[0].length; captured = captured.slice(caseStartOffset); }
        var absoluteCaseStart = match.index + caseStartOffset;
        if (absoluteCaseStart > lastIdx) parts.push(document.createTextNode(text.substring(lastIdx, absoluteCaseStart)));
        var el = document.createElement(tagName);
        el.setAttribute("spellcheck", "false");
        el.textContent = captured;
        parts.push(el);
        lastIdx = match.index + match[0].length;
      }
      if (parts.length > 0) {
        if (lastIdx < text.length) parts.push(document.createTextNode(text.substring(lastIdx)));
        var frag = document.createDocumentFragment();
        parts.forEach(function (p) { frag.appendChild(p); });
        node.parentNode.replaceChild(frag, node);
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (["I", "EM", "U"].indexOf(node.tagName) === -1) {
        Array.prototype.slice.call(node.childNodes).forEach(function (c) { wrapCaseNames(c, tagName); });
      }
    }
  }
  function wrapSignals(node, tagName) {
    if (node.nodeType === Node.TEXT_NODE) {
      var text = node.textContent, match, parts = [], lastIdx = 0;
      shortFormSignalRe.lastIndex = 0;
      while ((match = shortFormSignalRe.exec(text)) !== null) {
        if (match.index > lastIdx) parts.push(document.createTextNode(text.substring(lastIdx, match.index)));
        var el = document.createElement(tagName);
        el.setAttribute("spellcheck", "false");
        el.textContent = match[0];
        parts.push(el);
        lastIdx = match.index + match[0].length;
      }
      if (parts.length > 0) {
        if (lastIdx < text.length) parts.push(document.createTextNode(text.substring(lastIdx)));
        var frag = document.createDocumentFragment();
        parts.forEach(function (p) { frag.appendChild(p); });
        node.parentNode.replaceChild(frag, node);
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (["I", "EM", "U"].indexOf(node.tagName) === -1) {
        Array.prototype.slice.call(node.childNodes).forEach(function (c) { wrapSignals(c, tagName); });
      }
    }
  }
  function formatCaseNames(el, style) {
    try {
      var tag = style === "nj" ? "u" : "i";
      wrapCaseNames(el, tag);
      wrapSignals(el, tag);
    } catch (_) {}
  }

  function attach(opts) {
    opts = opts || {};
    var root = opts.root;
    if (!root || typeof opts.aiCall !== "function") return { destroy: function () {} };
    injectCss();

    var _sel = null;
    var _answer = "";
    var _pop = null;
    var hlName = "analysis-sel";

    function hl() {
      try { if (!window.__anAiHl && typeof Highlight !== "undefined" && window.CSS && CSS.highlights) { window.__anAiHl = new Highlight(); CSS.highlights.set(hlName, window.__anAiHl); } } catch (_) {}
      return window.__anAiHl || null;
    }

    function setHl(range) {
      if (opts.highlight) { try { opts.highlight.set(range); } catch (_) {} return; }
      var h = hl(); if (h) { try { h.clear(); if (range) h.add(range); } catch (_) {} }
    }
    function clearHl() {
      if (opts.highlight) { try { opts.highlight.clear(); } catch (_) {} return; }
      var h = hl(); if (h) { try { h.clear(); } catch (_) {} }
    }

    function styleNow() { try { return opts.citeStyle ? opts.citeStyle() : null; } catch (_) { return null; } }

    function buildPop() {
      var p = document.createElement("div");
      p.className = "an-ai-pop";
      var readyBtn = opts.ready
        ? '<button type="button" class="an-ai-pop-ready" data-tooltip="' + esc(opts.ready.tooltip || "") + '">' + ICON_REWRITE + '<span>' + esc(opts.ready.label || "Ready") + '</span></button>'
        : '<span></span>';
      p.innerHTML =
        '<div class="an-ai-pop-head"><span class="an-ai-pop-title">Assistant</span>' +
        '<button type="button" class="an-ai-pop-x" data-tooltip="Close" aria-label="Close"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>' +
        '<div class="an-ai-pop-ctx"></div>' +
        '<div class="an-ai-pop-ask">' +
        '<input type="text" class="an-ai-pop-input" placeholder="Ask the assistant"data-tooltip="Ask about the selected text" />' +
        '<button type="button" class="an-ai-pop-send" data-tooltip="Send">' + ICON_SEND + '</button>' +
        '</div>' +
        '<div class="an-ai-pop-busy" style="display:none;"><span class="an-ai-pop-spin"></span> <span class="an-ai-pop-busy-text">Working&hellip;</span></div>' +
        '<div class="an-ai-pop-result" style="display:none;"></div>' +
        '<div class="an-ai-pop-foot">' + readyBtn +
        '<div class="an-ai-pop-copies">' +

        '<button type="button" class="an-ai-pop-copy" data-tooltip="Copy">' + ICON_COPY + '</button>' +

        (opts.remove ? '<button type="button" class="an-ai-pop-del" data-tooltip="' + esc(opts.remove.tooltip || "Delete the selected text") + '" aria-label="Delete the selected text">' + ICON_TRASH + '</button>' : '') +
        (opts.cite ? '<button type="button" class="an-ai-pop-copycite">' + ICON_COPY + '<span> + citation</span></button>' : '') +

        (opts.replace ? '<button type="button" class="an-ai-pop-replace" style="display:none;" data-tooltip="' + esc(opts.replace.tooltip || "Replace the selected text with this") + '">' + esc(opts.replace.label || "Replace") + '</button>' : '') +
        '</div></div>';
      document.body.appendChild(p);
      p.querySelector(".an-ai-pop-x").addEventListener("click", close);
      var inp = p.querySelector(".an-ai-pop-input"), send = p.querySelector(".an-ai-pop-send");
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); ask(); } });
      send.addEventListener("click", ask);
      if (opts.ready) { var rb = p.querySelector(".an-ai-pop-ready"); if (rb) rb.addEventListener("click", runReady); }
      p.querySelector(".an-ai-pop-copy").addEventListener("click", doCopy);
      var cc = p.querySelector(".an-ai-pop-copycite"); if (cc) cc.addEventListener("click", doCopyWithCite);
      var rp = p.querySelector(".an-ai-pop-replace"); if (rp) rp.addEventListener("click", doReplace);
      var dl = p.querySelector(".an-ai-pop-del"); if (dl) dl.addEventListener("click", doRemove);

      p.addEventListener("mousedown", function (e) {
        if (e.target && e.target.closest && e.target.closest(".an-ai-pop-input,.an-ai-pop-result,.an-ai-pop-ctx")) return;
        e.preventDefault();
      });
      p.addEventListener("contextmenu", onContextMenu);
      return p;
    }
    function pop() { if (!_pop) _pop = buildPop(); return _pop; }

    function positionPop(range, pointer) {
      var p = pop();
      p.classList.add("open");
      var GAP = 8, EDGE = 12;
      var rect = null, rects = [];
      try { rect = range && range.getBoundingClientRect(); } catch (_) {}
      try { rects = range ? Array.prototype.slice.call(range.getClientRects()) : []; } catch (_) {}
      if (!rect || (!rect.width && !rect.height)) rect = { left: 20, top: 60, bottom: 80 };
      var first = rects[0] || rect, last = rects[rects.length - 1] || rect;
      var resEl = p.querySelector(".an-ai-pop-result");
      if (resEl) resEl.style.maxHeight = "";
      var pw = p.offsetWidth || 344, ph = p.offsetHeight || 120;
      var pt = pointer || _pointer;
      var options = [
        { room: (first.top - GAP) - EDGE, above: true, edge: first.top, left: first.left },
        { room: window.innerHeight - EDGE - (last.bottom + GAP), above: false, edge: last.bottom, left: last.left },
      ];
      if (pt) {
        options.push({ room: (pt.y - GAP) - EDGE, above: true, edge: pt.y, left: pt.x });
        options.push({ room: window.innerHeight - EDGE - (pt.y + GAP), above: false, edge: pt.y, left: pt.x });
      }
      var pick = null;
      for (var i = 0; i < options.length; i++) { if (ph <= options[i].room) { pick = options[i]; break; } }
      if (!pick) {
        pick = options[0];
        for (var j = 1; j < options.length; j++) { if (options[j].room > pick.room) pick = options[j]; }
        if (resEl && resEl.offsetHeight) {
          resEl.style.maxHeight = Math.max(60, resEl.offsetHeight - (ph - pick.room)) + "px";
          ph = p.offsetHeight || ph;
        }
      }
      var top = pick.above ? Math.max(EDGE, pick.edge - GAP - ph) : (pick.edge + GAP);
      p.style.left = Math.max(EDGE, Math.min(pick.left, window.innerWidth - pw - EDGE)) + "px";
      p.style.top = top + "px";
    }

    function open(text, range) {
      _sel = { text: text, range: range };

      if (!opts.keepFocus) setHl(range);
      var p = pop();
      p.querySelector(".an-ai-pop-ctx").textContent = text.length > 200 ? text.slice(0, 200) + "…" : text;
      var inp = p.querySelector(".an-ai-pop-input");
      inp.value = ""; inp.disabled = false;
      p.querySelector(".an-ai-pop-send").disabled = false;
      p.querySelector(".an-ai-pop-busy").style.display = "none";
      var res = p.querySelector(".an-ai-pop-result"); res.style.display = "none"; res.textContent = ""; res.classList.remove("err");

      resetCopyLabels();
      var rb = p.querySelector(".an-ai-pop-ready"); if (rb) rb.disabled = false;
      positionPop(range);

      if (!opts.keepFocus) _focusTimer = setTimeout(function () { _focusTimer = 0; try { inp.focus({ preventScroll: true }); } catch (_) { try { inp.focus(); } catch (__) {} } }, 0);
    }

    var _focusTimer = 0;
    function close() {
      if (_focusTimer) { clearTimeout(_focusTimer); _focusTimer = 0; }
      if (_pop) _pop.classList.remove("open");

      try {
        var _s = window.getSelection();
        if (_s && _s.rangeCount && _s.anchorNode && root.contains(_s.anchorNode)) {

          if (!opts.keepFocus) _s.removeAllRanges();
          else if (!_s.isCollapsed) _s.collapseToEnd();
        }
      } catch (_) {}
      _answer = "";
      try { var _rb = _pop && _pop.querySelector(".an-ai-pop-replace"); if (_rb) _rb.style.display = "none"; } catch (_) {}
      clearHl();
      hideMenu();
      _sel = null;
    }

    var _menu = null;
    function buildMenu() {
      var m = document.createElement("div");
      m.className = "an-ai-ctxmenu";
      m.innerHTML = '<button type="button" class="an-ai-ctxitem" data-act="copy">Copy</button>';
      document.body.appendChild(m);
      m.addEventListener("mousedown", function (e) { e.preventDefault(); });
      m.querySelector('[data-act="copy"]').addEventListener("click", function () { copySelection(); hideMenu(); });
      return m;
    }
    function menuEl() { if (!_menu) _menu = buildMenu(); return _menu; }
    function menuOpen() { return !!(_menu && _menu.style.display === "block"); }
    function showMenu(x, y) {
      var m = menuEl(); m.style.display = "block";
      var mw = m.offsetWidth || 130, mh = m.offsetHeight || 40;
      m.style.left = Math.max(6, Math.min(x, window.innerWidth - mw - 6)) + "px";
      m.style.top = Math.max(6, Math.min(y, window.innerHeight - mh - 6)) + "px";
    }
    function hideMenu() { if (_menu) _menu.style.display = "none"; }
    function copySelection() {
      var t = ""; try { t = window.getSelection().toString(); } catch (_) {}
      if (!t) return;
      try { if (navigator.clipboard) navigator.clipboard.writeText(t).catch(function () {}); } catch (_) {}
    }
    function onContextMenu(e) {
      var s = window.getSelection();
      var t = s ? s.toString() : "";
      if (!t.trim()) return;
      if (!_pop || (!_pop.contains(s.anchorNode) && !_pop.contains(s.focusNode))) return;
      e.preventDefault();
      showMenu(e.clientX, e.clientY);
    }

    async function runDrafter(o) {
      if (!_sel || !_sel.text) return;
      var p = pop();
      var inp = p.querySelector(".an-ai-pop-input"), send = p.querySelector(".an-ai-pop-send"), rb = p.querySelector(".an-ai-pop-ready");
      var busy = p.querySelector(".an-ai-pop-busy"), resEl = p.querySelector(".an-ai-pop-result");
      inp.disabled = true; send.disabled = true; if (rb) rb.disabled = true;
      busy.querySelector(".an-ai-pop-busy-text").textContent = o.busyLabel || "Working…";
      busy.style.display = "flex";
      resEl.style.display = "none";
      resetCopyLabels();
      var answer = "", err = "";
      try {
        var r = await opts.aiCall({ text: _sel.text, revisePrompt: o.revisePrompt, temperature: (typeof o.temperature === "number" ? o.temperature : 0.3) });
        if (r && r.text) answer = String(r.text).trim();
        else if (r && r.error) err = String(r.error);
      } catch (e) { err = (e && e.message) ? e.message : "Something went wrong."; }

      if (answer && o.appendCite && o.appendCite.plain) {
        var _core = (String(o.appendCite.plain).match(/\d{1,4}\s+[A-Z][A-Za-z0-9.]*(?:\s+[A-Z0-9][A-Za-z0-9.]*){0,3}\s+\d{1,4}/) || [null])[0];
        if (!(_core && answer.indexOf(_core) !== -1)) {
          answer = answer.replace(/\s+$/, "");
          if (!/[.!?]["'’”]?$/.test(answer)) answer += ".";
          answer += " " + String(o.appendCite.plain).replace(/\.?\s*$/, "") + ".";
        }
      }
      busy.style.display = "none";
      inp.disabled = false; send.disabled = false; if (rb) rb.disabled = false;
      resEl.style.display = "block";
      var rpBtn = p.querySelector(".an-ai-pop-replace");
      if (answer) {
        resEl.classList.remove("err");
        resEl.textContent = answer;
        formatCaseNames(resEl, styleNow());
        linkifyPages(resEl);
        _answer = answer;
        if (rpBtn) rpBtn.style.display = "inline-flex";
      } else {
        resEl.classList.add("err");
        resEl.textContent = err || "No answer came back. Try again.";
        _answer = "";
        if (rpBtn) rpBtn.style.display = "none";
      }
      if (_sel && _sel.range) positionPop(_sel.range);
    }

    function linkifyPages(el) {
      if (typeof opts.onPageJump !== "function") return;
      var re = /\b(?:pages?|at)\s+(\d+)(?:\s*[-–]\s*(\d+))?\b/gi;
      var walk = function (node) {
        if (node.nodeType === Node.TEXT_NODE) {
          var text = node.textContent, m, parts = [], last = 0, any = false;
          re.lastIndex = 0;
          while ((m = re.exec(text)) !== null) {
            any = true;
            if (m.index > last) parts.push(document.createTextNode(text.slice(last, m.index)));
            var a = document.createElement("span");
            a.className = "an-ai-pop-pagelink";
            a.setAttribute("data-page", m[1]);
            a.textContent = m[0];
            parts.push(a);
            last = m.index + m[0].length;
          }
          if (any) {
            if (last < text.length) parts.push(document.createTextNode(text.slice(last)));
            var frag = document.createDocumentFragment();
            parts.forEach(function (x) { frag.appendChild(x); });
            node.parentNode.replaceChild(frag, node);
          }
        } else if (node.nodeType === Node.ELEMENT_NODE && ["I", "EM", "U", "SPAN"].indexOf(node.tagName) === -1) {
          Array.prototype.slice.call(node.childNodes).forEach(walk);
        }
      };
      try { walk(el); } catch (_) {}
      el.querySelectorAll(".an-ai-pop-pagelink").forEach(function (link) {
        link.addEventListener("click", function () {
          var pg = parseInt(link.getAttribute("data-page"), 10);
          if (!isNaN(pg)) { try { opts.onPageJump(pg); } catch (_) {} }
        });
      });
    }

    function ask() {
      var inp = pop().querySelector(".an-ai-pop-input");
      var q = inp.value.trim();
      if (!q) { try { inp.focus({ preventScroll: true }); } catch (_) {} return; }
      var rp = (opts.ask && typeof opts.ask.buildPrompt === "function")
        ? opts.ask.buildPrompt(_sel.text, q)
        : analysisAskPrompt(q);
      runDrafter({ revisePrompt: rp, temperature: (opts.ask && typeof opts.ask.temperature === "number") ? opts.ask.temperature : 0.3, busyLabel: (opts.ask && opts.ask.busyLabel) || "Asking the Legal Drafter…" });
    }

    function runReady() {
      if (!opts.ready || !_sel || !_sel.text) return;
      var out;
      try { out = opts.ready.buildPrompt(_sel.text, _sel.range); } catch (_) { out = null; }
      if (!out || !out.revisePrompt) return;
      runDrafter({ revisePrompt: out.revisePrompt, temperature: (typeof out.temperature === "number") ? out.temperature : 0.2, busyLabel: out.busyLabel || "Making it brief ready…", appendCite: out.appendCite || null });
    }

    function resetCopyLabels() {
      var p = pop();
      var c = p.querySelector(".an-ai-pop-copy"); if (c) c.innerHTML = ICON_COPY;
      var cc = p.querySelector(".an-ai-pop-copycite"); if (cc) cc.innerHTML = ICON_COPY + "<span> + citation</span>";
    }

    function answerShowing() {
      var resEl = pop().querySelector(".an-ai-pop-result");
      return !!(resEl && resEl.style.display !== "none" && !resEl.classList.contains("err") && (resEl.textContent || "").trim());
    }

    function copyTarget() {
      var resEl = pop().querySelector(".an-ai-pop-result");
      if (answerShowing()) return { plain: resEl.textContent || "", html: resEl.innerHTML || "", isQuote: false };
      var t = (_sel && _sel.text) || "";
      if (typeof opts.cleanText === "function" && _sel) { try { t = opts.cleanText(_sel.text, _sel.range) || t; } catch (_) {} }
      return { plain: t, html: esc(t), isQuote: true };
    }
    function writeClip(plain, html, btn) {

      var origHtml = btn.innerHTML;
      var spanEl = btn.querySelector("span");
      var done = function () { btn.innerHTML = ICON_CHECK + (spanEl ? spanEl.outerHTML : ""); setTimeout(function () { btn.innerHTML = origHtml; }, 1500); };
      var plainOnly = function () { try { navigator.clipboard.writeText(plain).then(done).catch(function () {}); } catch (_) {} };
      try {
        if (html && navigator.clipboard && typeof ClipboardItem !== "undefined") {
          var item = new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) });
          navigator.clipboard.write([item]).then(done).catch(plainOnly);
        } else { plainOnly(); }
      } catch (_) { plainOnly(); }
    }
    function doCopy() {
      var tgt = copyTarget();
      if (!tgt.plain) return;
      writeClip(tgt.plain, tgt.html, pop().querySelector(".an-ai-pop-copy"));
    }

    function liveRange() {
      if (!_sel) return null;

      var _norm = function (s) { return String(s == null ? "" : s).replace(/\s+/g, ""); };
      try {
        if (_sel.range && !_sel.range.collapsed
          && root.contains(_sel.range.startContainer) && root.contains(_sel.range.endContainer)
          && _norm(_sel.range.toString()) === _norm(_sel.text)) return _sel.range;
      } catch (_) {}
      try {
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
        while ((n = walker.nextNode())) {

          if (_pop && _pop.contains(n)) continue;
          if (_menu && _menu.contains(n)) continue;
          var i = n.nodeValue.indexOf(_sel.text);
          if (i >= 0) {
            var rr = document.createRange();
            rr.setStart(n, i); rr.setEnd(n, i + _sel.text.length);
            return rr;
          }
        }
      } catch (_) {}
      return null;
    }
    function warnLost() {
      var resEl = pop().querySelector(".an-ai-pop-result");
      if (!resEl) return;
      resEl.style.display = "block";
      resEl.classList.add("err");
      resEl.textContent = "That passage moved. Select it again.";
    }

    function doRemove() {
      if (!opts.remove || typeof opts.remove.onRemove !== "function" || !_sel) return;
      var range = liveRange();
      if (!range) { warnLost(); return; }
      try { opts.remove.onRemove({ range: range, selectedText: _sel.text }); } catch (_) {}
      close();
    }

    function withEdgeSpaces(answer, selected) {
      var a = String(answer == null ? "" : answer), s = String(selected == null ? "" : selected);
      var lead = (s.match(/^[ \t ]+/) || [""])[0], trail = (s.match(/[ \t ]+$/) || [""])[0];
      if (/^\s/.test(a)) lead = "";
      if (/\s$/.test(a)) trail = "";
      return lead + a + trail;
    }

    function doReplace() {
      if (!opts.replace || typeof opts.replace.onReplace !== "function") return;
      if (!_answer || !_sel) return;
      var resEl = pop().querySelector(".an-ai-pop-result");
      var range = liveRange();
      if (!range) { warnLost(); return; }

      var payload = { text: withEdgeSpaces(_answer, (function () { try { return range.toString(); } catch (_) { return _sel.text; } })()), html: (resEl && resEl.innerHTML) || "", range: range, selectedText: _sel.text };
      try { opts.replace.onReplace(payload); } catch (_) {}
      close();
    }
    function doCopyWithCite() {
      var btn = pop().querySelector(".an-ai-pop-copycite"); if (!btn) return;
      var tgt = copyTarget();
      if (!tgt.plain) return;
      var cite = null;
      if (typeof opts.cite === "function" && _sel) { try { cite = opts.cite(_sel.text, _sel.range); } catch (_) {} }
      if (!cite || !cite.plain) { doCopy(); return; }
      var plain, html;
      if (tgt.isQuote) {

        var q = String(tgt.plain).replace(/[“”"]/g, "'");
        plain = '"' + q + '" ' + cite.plain + ".";
        html = '"' + esc(q) + '" ' + (cite.html || esc(cite.plain)) + ".";
      } else {

        var tail = /[.?!]\s*$/.test(tgt.plain) ? " " : ". ";
        plain = tgt.plain + tail + cite.plain + ".";
        html = tgt.html + tail + (cite.html || esc(cite.plain)) + ".";
      }
      writeClip(plain, html, btn);
    }

    var _pointer = null;
    var _mouseDown = false;
    function tryOpen() {
      var s = window.getSelection();
      var ok = s && !s.isCollapsed && root.contains(s.anchorNode) && root.contains(s.focusNode);
      if (ok && opts.within) {

        var a = s.anchorNode; a = (a && a.nodeType === 1) ? a : (a && a.parentElement);
        ok = !!(a && a.closest && a.closest(opts.within) && root.contains(a));
      }
      var sel = ok ? s.toString().trim() : "";
      if (!sel) return;
      if (_pop && _pop.classList.contains("open") && _sel && _sel.text === sel) return;
      var range = null; try { range = s.getRangeAt(0).cloneRange(); } catch (_) {}
      open(sel, range);
    }
    function onMouseUp(ev) {
      _mouseDown = false;
      try { if (ev && typeof ev.clientY === "number") _pointer = { x: ev.clientX, y: ev.clientY }; } catch (_) {}
      setTimeout(tryOpen, 0);
    }
    function onKeyUp(e) {
      if (_mouseDown) return;
      var k = String(e.key || "");
      if (k !== "Shift" && !((e.ctrlKey || e.metaKey) && k.toLowerCase() === "a")) return;
      setTimeout(tryOpen, 0);
    }
    function onDocMouseDown(e) {
      _mouseDown = true;
      if (menuOpen() && _menu && !_menu.contains(e.target)) hideMenu();
      if (!_pop || !_pop.classList.contains("open")) return;
      if (_pop.contains(e.target)) return;
      if (_menu && _menu.contains(e.target)) return;
      close();
    }
    function onKeyDown(e) {
      if (e.key === "Escape") {

        if (menuOpen()) hideMenu();
        if (_pop && _pop.classList.contains("open")) { close(); return; }
        try {
          var eSel = window.getSelection();
          if (eSel && eSel.rangeCount && !eSel.isCollapsed && eSel.anchorNode && root.contains(eSel.anchorNode)) {
            if (!opts.keepFocus) eSel.removeAllRanges(); else eSel.collapseToEnd();
          }
        } catch (_) {}
        clearHl();
        _sel = null;
        return;
      }

      var kLow = String(e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (kLow === "c" || kLow === "x")
        && _sel && _pop && _pop.classList.contains("open")) {
        var cSel = null; try { cSel = window.getSelection(); } catch (_) {}
        var cAe = document.activeElement;
        var inPanel = !!(cSel && !cSel.isCollapsed && cSel.anchorNode && _pop.contains(cSel.anchorNode));

        var focusInPanel = !!(cAe && _pop.contains(cAe));
        var liveInHost = !focusInPanel && !!(cSel && !cSel.isCollapsed && cSel.anchorNode && root.contains(cSel.anchorNode) && !_pop.contains(cSel.anchorNode));
        if (kLow === "x") {

          if (liveInHost && !inPanel) setTimeout(close, 0);
          return;
        }
        var inInput = !!(cAe && cAe.classList && cAe.classList.contains("an-ai-pop-input")
          && cAe.selectionStart !== cAe.selectionEnd);
        if (!inPanel && !inInput && !liveInHost) { e.preventDefault(); doCopy(); }
        return;
      }

      if ((e.key === "Backspace" || e.key === "Delete")
        && opts.remove && _sel && _pop && _pop.classList.contains("open") && !menuOpen()) {
        var askInp = _pop.querySelector(".an-ai-pop-input");
        if (askInp && askInp.value && askInp.value.length) return;
        e.preventDefault();
        doRemove();
      }
    }
    function onScroll() { if (menuOpen()) hideMenu(); if (_pop && _pop.classList.contains("open")) close(); }

    function onSelChange() {
      if (!opts.keepFocus || !_sel || !_pop || !_pop.classList.contains("open")) return;
      var s = null; try { s = window.getSelection(); } catch (_) {}
      var ae = document.activeElement;
      if (ae && _pop.contains(ae)) { if (!s || s.isCollapsed) setHl(_sel.range); return; }
      if (!s || s.isCollapsed || !s.anchorNode || !root.contains(s.anchorNode)) { close(); return; }
      if (_pop.contains(s.anchorNode)) return;
      var t = s.toString();
      if (t && t.trim() && t !== _sel.text) {
        var r = null; try { r = s.getRangeAt(0).cloneRange(); } catch (_) {}
        _sel = { text: t.trim(), range: r || _sel.range };
        try { _pop.querySelector(".an-ai-pop-ctx").textContent = _sel.text.length > 200 ? _sel.text.slice(0, 200) + "…" : _sel.text; } catch (_) {}
      }
    }

    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    if (opts.keepFocus) document.addEventListener("selectionchange", onSelChange);
    if (opts.scroller) opts.scroller.addEventListener("scroll", onScroll, true);

    return {
      destroy: function () {
        try { document.removeEventListener("mouseup", onMouseUp); } catch (_) {}
        try { document.removeEventListener("keyup", onKeyUp); } catch (_) {}
        try { document.removeEventListener("mousedown", onDocMouseDown); } catch (_) {}
        try { document.removeEventListener("keydown", onKeyDown); } catch (_) {}
        try { document.removeEventListener("selectionchange", onSelChange); } catch (_) {}
        try { if (opts.scroller) opts.scroller.removeEventListener("scroll", onScroll, true); } catch (_) {}
        try { if (_pop && _pop.parentNode) _pop.parentNode.removeChild(_pop); } catch (_) {}
        try { if (_menu && _menu.parentNode) _menu.parentNode.removeChild(_menu); } catch (_) {}
        _pop = null; _menu = null; _sel = null;
      }
    };
  }

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  window.AnalysisAskAi = { attach: attach, formatCaseNames: formatCaseNames };
})();
