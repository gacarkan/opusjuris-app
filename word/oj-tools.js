/* Opus Juris Word: the quotation check (a screen of its own; the desktop
 * add-in has none). Each quotation in the document is looked up in the
 * decision cited after it, by the server's library (a lookup, at the server's price: the owner, 2026-12-30,
 * one hundredth of a token a check). A row goes to the
 * quotation in the document, and opens the decision at the page in the
 * Opinions panel.
 */
(function () {
  "use strict";
  function OJ() { return window.OJ; }
  function pane() { return window.OJPane || {}; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var last = null;   // the last answer, shown again when the screen is opened again
  var lastText = null;   // the document as it was checked, to say when it has changed since
  var staleTimer = null, watching = false;

  // "Document changed since this check", at the right of the screen's header, as the analysis and the citation
  // review say it (the owner, 2026-12-30). Looked for when the screen opens and a moment after the cursor moves.
  async function checkStale() {
    if (!last || lastText == null || !pane().headNote || !$("ojQuotesRun")) return;
    try {
      var now = String(await pane().docText() || "").trim();
      pane().headNote("quotes", now !== lastText, "Document changed since this check", "Press Check quotations again to check the current text");
    } catch (_) {}
  }
  function scheduleStale() {
    if (!last || lastText == null) return;
    clearTimeout(staleTimer);
    staleTimer = setTimeout(checkStale, 1000);
  }
  function watch() {
    if (watching) return;
    try {
      window.Office.context.document.addHandlerAsync(window.Office.EventType.DocumentSelectionChanged, scheduleStale);
      watching = true;
    } catch (_) {}
  }
  var MARK = { confirmed: ["ok", "Confirmed"], pincite: ["warn", "Found at another page"], corrected: ["warn", "Worded differently"],
               not_found: ["bad", "Not found in the decision"], not_in_library: ["unk", "Decision not found"], unchecked: ["unk", "Not checked"] };

  // What a check costs is the server's to say (its price list comes with the sign-in).
  function priceWords() {
    var me = OJ() && OJ().me && OJ().me(), p = me && me.prices && me.prices.quotations;
    if (!p) return "";
    return Number(p.tokens) > 0 ? "Each check costs " + OJ().money(p.usd, p.tokens) + "." : "This check is free.";
  }
  function html() {
    return '<div class="card">' +
        '<div class="card-title-row"><span class="card-title">Quotations in this document</span></div>' +
        '<p class="muted oj-q-intro">Each quotation is looked up in the decision cited after it. ' + esc(priceWords()) + "</p>" +
        '<div class="priv-actions"><button id="ojQuotesRun" class="btn sm primary" type="button">Check quotations</button></div>' +
        '<div id="ojQuotesFlash" class="flash"></div>' +
      "</div>" +
      '<div id="ojQuotesOut"></div>';
  }
  function rowHtml(q, i) {
    var m = MARK[q.result] || MARK.unchecked;
    var words = String(q.quotation || ""), shown = words.length > 280 ? words.slice(0, 280) + "..." : words;
    var to = [q.case_name, q.citation].filter(Boolean).join(", ") + (q.cited_page ? " at " + q.cited_page : "");
    return '<div class="card oj-q" data-i="' + i + '">' +
      '<div class="oj-q-top"><span class="oj-q-mark ' + m[0] + '">' + esc(m[1]) + "</span></div>" +
      '<div class="oj-q-words">' + esc(shown) + "</div>" +
      (to ? '<div class="oj-row-s">Cited to ' + esc(to) + "</div>" : "") +
      (q.detail ? '<div class="oj-row-s">' + esc(q.detail) + "</div>" : "") +
      '<div class="ck-actions"><button class="btn sm oj-q-goto" type="button" data-i="' + i + '">Go to in document</button>' +
      (q.citation && q.result !== "not_in_library" ? '<button class="btn sm oj-q-open" type="button" data-i="' + i + '">Open the decision</button>' : "") + "</div>" +
      "</div>";
  }
  function draw(r) {
    var out = $("ojQuotesOut");
    if (!out) return;
    var rows = (r && r.quotations) || [];
    if (!rows.length) {
      out.innerHTML = '<div class="card"><div class="muted">No quotation followed by a case citation was found.' +
        (r && r.uncited ? " " + r.uncited + (r.uncited === 1 ? " quotation has" : " quotations have") + " no case citation after " + (r.uncited === 1 ? "it." : "them.") : "") + "</div></div>";
      return;
    }
    var s = r.summary || {};
    out.innerHTML = '<div class="oj-q-sum">' + esc(rows.length + (rows.length === 1 ? " quotation" : " quotations") + ": " + (s.confirmed || 0) + " confirmed, " +
        ((s.pincite || 0) + (s.corrected || 0)) + " to look at, " + ((s.not_found || 0) + (s.not_in_library || 0)) + " not found" +
        (r.truncated ? ". Only the first part of the document was read" : "") + ".") + "</div>" +
      rows.map(rowHtml).join("") +
      (r.note ? '<p class="muted oj-q-note">' + esc(r.note) + "</p>" : "");
    var go = out.querySelectorAll(".oj-q-goto");
    for (var i = 0; i < go.length; i++) go[i].addEventListener("click", function () {
      var q = rows[parseInt(this.getAttribute("data-i"), 10)];
      if (q && pane().goTo) pane().goTo(String(q.quotation || "").slice(0, 200));
    });
    var op = out.querySelectorAll(".oj-q-open");
    for (var k = 0; k < op.length; k++) op[k].addEventListener("click", function () {
      var q = rows[parseInt(this.getAttribute("data-i"), 10)];
      if (q && window.OJViewers) window.OJViewers.openOpinion({ citation: q.citation, case_name: q.case_name, page: q.page || q.cited_page || undefined });
    });
  }
  async function run() {
    var btn = $("ojQuotesRun"), out = $("ojQuotesOut");
    if (btn && btn.disabled) return;
    if (btn) { btn.disabled = true; btn.textContent = "Checking..."; }
    try {
      var text = String(await pane().docText() || "");
      if (!text.trim()) { if (out) out.innerHTML = '<div class="card"><div class="muted">The document is empty.</div></div>'; return; }
      var r = await OJ().call("quotations", { text: text });
      last = r.result || {};
      lastText = text.trim();
      if (pane().headNote) pane().headNote("quotes", false);
      draw(last);
    } catch (e) {
      if ($("ojQuotesOut")) $("ojQuotesOut").innerHTML = pane().refusalHtml(e);
    } finally {
      btn = $("ojQuotesRun");
      if (btn) { btn.disabled = false; btn.textContent = "Check quotations"; }
    }
  }
  function wire() {
    var btn = $("ojQuotesRun");
    if (btn) btn.addEventListener("click", run);
    if (last) draw(last);
    watch();
    checkStale();
  }

  if (window.OJPane && window.OJPane.screens) window.OJPane.screens.quotes = { title: "Quotation Check", render: html, wire: wire };
  if (window.OJ && window.OJ.on) window.OJ.on("signout", function () { last = null; lastText = null; });
  window.OJTools = { runQuotes: run };
})();
