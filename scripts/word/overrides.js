// The standalone pane's own functions (the build puts them inside the pane's
// one function: scripts/build-word.js). A function here with the name of one
// in the desktop add-in's taskpane.js takes its place; the others, and the
// statements, are added before the pane starts. They use the pane's own names
// (el, esc, flashEl, SCREENS, _an, ...), which is why this file is not run on
// its own.

// Every call the app's pane made to its bridge goes to the adapter
// (word/oj-bridge.js), which asks the server (word/oj-client.js) or does the
// work in the pane, and answers in the shape the bridge did.
async function api(path, opts) {
  return window.OJBridge.api(path, opts);
}
// The app streamed an answer; the server answers whole. The text arrives in
// one piece, through the same door.
async function streamSSE(path, body, onDelta) {
  return window.OJBridge.stream(path, body, onDelta);
}

// What the document keeps (its citation style, the order of the citation list
// and the last analysis) is kept with the account under the file's own random
// id, which the pane writes into the document's settings the first time
// something is kept (word/oj-bridge.js, doc).
async function loadDocState() {
  try {
    var r = await window.OJBridge.doc.load();
    docState.state = (r.state && typeof r.state === "object") ? r.state : {};
    docState.by = ""; docState.at = String(r.at || ""); docState.me = String(r.me || "");
  } catch (_) {}
  docState.loaded = true;
  applyDocState();
}
function saveDocState(patch) {
  if (!patch || typeof patch !== "object") return;
  for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) docState.state[k] = patch[k];
  window.OJBridge.doc.save(docState.state);
}

// A citation anywhere in the pane opens in the pane's own viewers: a case in
// the Opinions panel at the cited page, a statute or rule in the Statute viewer.
async function openCitationExternal(cite, flashId, kind, page) {
  cite = String(cite || "").trim();
  if (!cite) return;
  var V = window.OJViewers;
  if (!V) { flashEl(el(flashId || "citeFlash"), "The viewer did not load. Close this pane and open it again.", true); return; }
  if (kind === "statute" || kind === "rule") { V.openSection({ citation: cite }); return; }
  if (!page) { var pin = /\d\s+[A-Z][A-Za-z0-9.' ]*?\s+\d+,\s*(\d{1,5})\b/.exec(cite); page = pin ? pin[1] : ""; }
  V.openOpinion({ citation: cite, page: page ? parseInt(page, 10) : undefined });
}

// Select text in the analysis to ask about it or make it brief ready. The
// wording of the request is the server's: the popover is handed the person's
// own words, or a mark for Brief ready, and nothing else.
var OJ_READY_MARK = "\u0001brief-ready";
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

// Changes the assistant proposes for the document (find the old words, put
// the new): made as the analysis's own changes are, as tracked changes in
// Redline mode. -> how many were made.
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

// The conversation about the selection. The answer arrives whole, and the
// server says what it is: new wording for the selection (one change, of the
// selection itself: handled as the app's pane handles a reply, by the edit
// mode), other changes for the document (listed, applied by the edit mode),
// or an answer to a question (nothing to apply).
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
    // an answer about the selection is only read: nothing offers to put it over the selection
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

// The citation format check on its own button (free, in the pane, no call):
// each citation that is not in the chosen style beside the form the style
// asks for, with Go to and Apply fix, as the validated list offers them.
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

// The tools on the home screen: the app's, and the two viewers.
function toolTilesHtml() {
  var tile = function (key, title, icon) {
    return '<button class="tool-tile" type="button" data-screen="' + key + '">' +
      '<span class="tool-tile-ic">' + (icon || menuIcon(key)) + "</span>" +
      '<span class="tool-tile-label">' + esc(title) + "</span></button>";
  };
  var scales = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 21h14"/><path d="M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0z"/><path d="M19 7l-3 7a3 3 0 0 0 6 0z"/></svg>';
  return '<div class="tool-tiles">' +
    tile("analysis", "Analysis") +
    tile("citations", "Citation") +
    '<button class="tool-tile" type="button" data-action="shortform" data-tooltip="Short form repeat citations in the document">' +
      '<span class="tool-tile-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="13" y2="12"/><line x1="4" y1="17" x2="9" y2="17"/></svg></span>' +
      '<span class="tool-tile-label">Short Form</span></button>' +
    tile("toa", "Table of Authorities") +
    tile("opinions", "Opinions", scales) +
    tile("statutes", "Statutes & Rules", menuIcon("statuteLibrary")) +
    tile("quotes", "Quotation Check", '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h4v4c0 2-1 4-4 5"/><path d="M14 7h4v4c0 2-1 4-4 5"/></svg>') +
    tile("privacy", "Sharing & Privacy") +
    "</div>";
}

// The pane when someone is signed in, and when they leave.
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
// Nothing of one person's work stays in the pane for the next.
function ojLeave() {
  convo = []; _chatAnchorSel = null;
  lastCiteResult = null; lastCiteValidatedText = null; citeItems = []; citeFixes = {}; lastRedactItems = null; ojToaText = null;
  _an.seq++;
  _an.acc = ""; _an.scope = null; _an.note = ""; _an.running = false; _an.done = false; _an.failed = ""; _an.sig = ""; _an.at = 0; _an.by = ""; _an.changed = false; _an.top = 0;
  docState = { loaded: false, state: {}, by: "", at: "", me: "" };
  setConn("connecting", "Signed out");
}

async function boot() {
  loadEditMode();
  wireLogoFallback();
  setConn("connecting", "Connecting");
  window.OJShell.start({ enter: ojEnter, leave: ojLeave });
}

// A screen's note at the right of its header ("Document changed since ..."): shown only while that screen is the
// one open, so a check that finishes late never writes on another screen's header.
function ojHeadNote(screen, on, words, tip) {
  if (curScreen !== screen) return;
  var n = el("ojHeadNote");
  if (!n) return;
  n.textContent = on ? String(words || "") : "";
  if (tip) n.title = tip; else n.removeAttribute("title");
  n.hidden = !on;
}

// The table of authorities: the document as it stood when the table was last made or refreshed while the pane
// was open, to say when it has changed since. A table made in an earlier sitting is not known here.
var ojToaText = null, ojToaTimer = null;
async function ojToaMade() {
  try { ojToaText = String(await analysisDocText() || "").trim(); } catch (_) { ojToaText = null; }
  ojHeadNote("toa", false);
}
async function ojToaCheck() {
  if (ojToaText == null || curScreen !== "toa") return;
  try {
    var now = String(await analysisDocText() || "").trim();
    ojHeadNote("toa", now !== ojToaText, "Document changed since the table was made", "Press Regenerate, or Refresh page numbers");
  } catch (_) {}
}
function ojToaSchedule() {
  if (ojToaText == null || curScreen !== "toa") return;
  clearTimeout(ojToaTimer);
  ojToaTimer = setTimeout(ojToaCheck, 1000);
}

// What the pane's other scripts (the shell, the viewers) may use of it.
window.OJPane = {
  el: el, esc: esc, toast: toast, flashEl: flashEl, icon: paneIcon, ghost: paneGhost, unghost: paneUnghost, selects: paneSelects,
  screens: SCREENS, showScreen: showScreen, current: function () { return curScreen; },
  copy: copyToClipboard, citeMode: function () { return activeCiteMode(); },
  refusalHtml: function (e) { return window.OJShell.refusalHtml(e); },
  docText: analysisDocText, context: captureContext, applyEdit: anApplyEdit, headNote: ojHeadNote,
  goTo: function (text) { return jumpToCitation(text); },
  openCitation: openCitationExternal,
  // for the tests
  _: { removeMetadata: removeMetadata, scanCitations: scanCitations, shortformDocument: shortformDocument, fetchCiteFixes: fetchCiteFixes,
       runDocAnalysis: runDocAnalysis, sendChat: sendChat, runSpellCheck: runSpellCheck, scanRedactions: scanRedactions,
       previewToa: previewToaAuthorities, analysis: function () { return _an; }, docState: function () { return docState; },
       citeFixes: function () { return citeFixes; } }
};
