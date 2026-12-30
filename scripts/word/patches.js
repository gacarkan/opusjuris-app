"use strict";
// What the build (scripts/build-word.js) takes out of the desktop add-in's
// taskpane.js and changes inside it, to make the standalone pane. The app's
// file is read with its comments taken out, so the texts below are the code's
// own. A text that is no longer found stops the build with this entry's name.
//
// The product (the owner, 2026-12-29/30). OUT of the pane: Finalize, snippets,
// sections and draft-section, the document's hand-off and sync-back, uploaded
// opinions, file attachments, "open in the desktop app", the bridge handshake
// and the command subscription. Short form has no AI step. Nothing charged
// starts by itself.

// ── declared at the top level of the pane's function, taken out whole ─────
const remove = [
  // the bridge
  "token", "answerFailText", "handshake", "showReconnect", "ICON_OPEN_APP",
  // what a document kept through the app (the standalone pane keeps it by the file's own id: overrides.js)
  "docUrl", "_dsQueue",
  // snippets, and the draft canvas a snippet opened in
  "allSnippets", "openPopTag", "snipInsSelected",
  "loadSnippets", "snippetTextToHtml", "styleCitesForDoc", "snippetFieldHtml", "toggleSnippetPop", "snipApproveThumb", "renderPopList",
  "insertSnippetIntoSection", "snippetWholeHtml", "snipSearch", "snipInsMatches", "renderSnipInsList", "openSelectedSnippetInCanvas",
  "openSnippetInCanvas", "htmlToPlainText", "saveSelectionAsSnippet", "saveSelectionFromAssistant", "openSnippetsLibrary",
  "_canvasHist", "_canvasIdx", "_canvasText", "_canvasSel", "_canvasFind", "ICON_TRASH", "ICON_REDO",
  "wrapCanvasCites", "fillCanvasBody", "updateCanvasUndo", "pushCanvasHist", "gotoCanvasHist", "insertCanvasAtCursor", "canvasChild",
  "_cvFindHl", "_cvFindClearHl", "_cvFindCompute", "_cvFindPaint", "runCanvasFind", "canvasFindNav", "openCanvasFind", "closeCanvasFind",
  "showCanvasSelMarker", "deleteCanvasSel", "canvasHlObj", "setCanvasHl", "clearCanvasHl", "clearCanvasSel", "attachCanvasSelection",
  "canvasAiEdit", "openSnippetCanvas",
  // sections and draft-section, sync-back
  "sectionDefs", "railRows", "ROMAN", "roman",
  "loadSectionDefs", "discoverSections", "railRowHtml", "refreshRail", "jumpToSection", "getSectionText", "setSectionHtml",
  "collectSectionsHtml", "sendBackToApp", "draftSection", "addPoint",
  // file attachments
  "attachments", "renderAttachments", "readFileBase64", "addSourceFiles", "attachmentsText",
  // uploaded opinions
  "loadManualPick", "submitManualDecision",
  // the desktop's windows: the authorities as a PDF, External Research, the statute library window
  "_citePdfBusy", "citePdfState", "citePdfRequest", "openAuthoritiesPdf", "uint8ToBase64", "openDocExternal", "openStatuteLibrary",
  // Finalize
  "getDocBytes", "baseName", "renderFinalizeResult", "finalizeDoc",
  // the app's hand-off and its commands
  "handleCommand", "subscribeCommands", "loadHandoff",
  // a review of the selection from a button no screen has
  "analyzeSelection",
  // content controls are the person's own here: none is taken out when the pane opens or the selection moves
  "maybeStripOnSelection",
];

// ── changes inside one function ───────────────────────────────────────────
const inside = [
  // the home screen: no snippet box, no "save as snippet", no attachments
  { name: "home: no snippet box", fn: "assistantScreenHtml", from: "'<div class=\"snip-insert\">' +", to: "'<div id=\"thread\" class=\"thread\"></div>' +" },
  { name: "home: no save-as-snippet, no attachment row", fn: "assistantScreenHtml", from: "'<button id=\"selSaveSnip\"", to: "'<div id=\"attachRow\" class=\"attach-row\"></div>' +", through: true, put: "\"</div>\" + \"</div>\" +" },
  { name: "home: no file input", fn: "assistantScreenHtml", find: "'<input id=\"fileInput\" type=\"file\" multiple accept=\".pdf,.docx,.txt\" hidden />' +" },
  { name: "home: no attach button", fn: "assistantScreenHtml", from: "'<button id=\"attachBtn\"", to: "'<button id=\"chatClear\"" },
  { name: "home wiring: no save-as-snippet, no attachments", fn: "wireAssistant", from: "el(\"selSaveSnip\").addEventListener", to: "el(\"spellBtn\").addEventListener" },
  { name: "home wiring: no snippet box (1)", fn: "wireAssistant", from: "var siq = el(\"snipInsQuery\")", to: "var modeBtn = el(\"modeBtn\")" },
  { name: "home wiring: no snippet box (2)", fn: "wireAssistant", find: "snipInsSelected = null;" },
  { name: "home wiring: no attachment chips", fn: "wireAssistant", find: "renderAttachments();" },
  { name: "selection strip: no save form", fn: "paintSelection", find: "if (!clean) { var saveWrap = el(\"selSaveWrap\"); if (saveWrap) saveWrap.hidden = true; }" },
  { name: "clear conversation: no attachments (1)", fn: "clearConversation", find: "attachments = [];" },
  { name: "clear conversation: no attachments (2)", fn: "clearConversation", find: "renderAttachments();" },

  // the citation list: no uploaded decisions, no PDF of the authorities
  { name: "citation row: no Add the decision (1)", fn: "citeRowHtml", find: "var canAdd = isCase && !c.found;" },
  { name: "citation row: no Add the decision (2)", fn: "citeRowHtml", find: "if (canAdd) actions += '<button class=\"btn sm ck-addop\" type=\"button\" data-idx=\"' + idx + '\">Add the decision</button>';" },
  { name: "citation row: no upload form", fn: "citeRowHtml", from: "(canAdd ? '<div class=\"ck-manual\" hidden>'", to: "\"</div>\" : \"\") +", through: true },
  { name: "citation row: the uploads are not a source", fn: "citeRowHtml", find: "else if (c.found && c.manual) { statusTxt = \"Found among the firm's uploaded decisions\"; statusCls = \"ok\"; }" },
  { name: "citation mark: the uploads are not a source", fn: "citeStatusBadge", find: "if (c.found && c.manual) return '<span class=\"cstat ok\" title=\"Found among the firm\\'s uploaded decisions\">' + ICON_STAT_OK + \"</span>\";" },
  { name: "citation list: no PDF button state", fn: "renderCitations", find: "citePdfState();" },
  { name: "citation list: no upload wiring", fn: "renderCitations", from: "var adds = out.querySelectorAll(\".ck-addop\");", to: "var applies = out.querySelectorAll(\".ck-apply\");" },
  { name: "citation screen: no PDF button", fn: "citationsScreenHtml", from: "'<button id=\"citePdfBtn\"", to: "Open authorities as PDF</button>' +", through: true },
  { name: "citation screen: no desktop launch row", fn: "citationsScreenHtml", from: "'<div class=\"launch-row\">' +", to: "'<div class=\"auth-search-row\">' +" },
  { name: "citation wiring: no PDF button (1)", fn: "wireCitations", find: "el(\"citePdfBtn\").addEventListener(\"click\", openAuthoritiesPdf);" },
  { name: "citation wiring: no PDF button (2)", fn: "wireCitations", find: "citePdfState();" },
  { name: "citation wiring: no desktop launch row", fn: "wireCitations", from: "var slb = el(\"statuteLibBtn\");", to: "var aq = el(\"authQuery\")" },
  // the citation format check is free and runs in the pane: it has a button of its own, so it does not wait
  // on a (charged) validation (overrides.js ojFormatCheck)
  { name: "citation screen: Check format", fn: "citationsScreenHtml", find: "'<div id=\"styleFlash\" class=\"flash\"></div>' +",
    replace: "'<div id=\"styleFlash\" class=\"flash\"></div>' +\n        '<div class=\"oj-fmt\"><button id=\"ojFmtBtn\" class=\"btn sm\" type=\"button\" data-tooltip=\"Lists the citations that are not in the chosen style. Free\">Check format</button></div><div id=\"ojFmtOut\"></div>' +" },
  { name: "citation wiring: Check format", fn: "wireCitations", find: "el(\"sfConvert\").addEventListener(\"click\", shortformDocument);",
    replace: "el(\"sfConvert\").addEventListener(\"click\", shortformDocument);\n    var ojFmt = el(\"ojFmtBtn\"); if (ojFmt) ojFmt.addEventListener(\"click\", ojFormatCheck);" },
  // a validation is charged: it runs when the person presses Validate, not when the screen opens
  { name: "citation wiring: no validation by itself", fn: "wireCitations", regex: /setCiteContent\(true\); \}\s*scanCitations\(\);/, replace: "setCiteContent(true); }" },
  // the owner, 2026-12-30, trying the pane in Word: no Sort control over the list (it stays A to Z) and no note
  // under the count; and the Citation format card stands above "Citations in this document"
  { name: "citation list: no Sort control, no note", fn: "citeListHtml", find: "return citeSortToolbar() + '<div class=\"cite-summary\">' + summary + \"</div>\" + note +",
    replace: "return '<div class=\"cite-summary\">' + summary + \"</div>\" +" },
  // "the document changed" is said at the right of the screen's header (the owner, 2026-12-30), for the
  // citation review and the quotation check alike (overrides.js ojHeadNote)
  { name: "header: room for a screen's note", fn: "showScreen", find: "'<span class=\"screen-title\">' + esc(def.title) + \"</span>\";",
    replace: "'<span class=\"screen-title\">' + esc(def.title) + \"</span>\" + '<span id=\"ojHeadNote\" class=\"oj-headnote\" hidden></span>';" },
  { name: "citations: the changed warning in the header", fn: "setCiteStale", find: "if (s) s.hidden = !stale;",
    replace: "if (s) s.hidden = true; ojHeadNote(\"citations\", stale, \"Document changed since last validation\", \"Press Validate again to check the current text\");" },
  { name: "citations: the warning is looked for when the screen opens", fn: "wireCitations", find: "var ctc = el(\"ctConvert\");",
    replace: "checkCiteStale();\n    var ctc = el(\"ctConvert\");" },
  // the same for the table of authorities: the document as it stood when the table was made or refreshed
  { name: "table of authorities: made", fn: "generateNativeTOA", find: "msg += res.refreshed ? \".\" : \". Refresh page numbers to fill in the pages.\";\n      setToaStatus(msg);",
    replace: "msg += res.refreshed ? \".\" : \". Refresh page numbers to fill in the pages.\";\n      setToaStatus(msg);\n      await ojToaMade();" },
  { name: "table of authorities: refreshed", fn: "refreshNativeTOA", find: "setToaStatus(res.refreshed ? \"Page numbers refreshed.\" : \"Table rebuilt. Refresh again if the pages look off.\", !res.refreshed);",
    replace: "setToaStatus(res.refreshed ? \"Page numbers refreshed.\" : \"Table rebuilt. Refresh again if the pages look off.\", !res.refreshed);\n      await ojToaMade();" },
  { name: "table of authorities: the warning is looked for when the screen opens", fn: "wireToa", find: "previewToaAuthorities();", replace: "previewToaAuthorities();\n    ojToaCheck();" },
  { name: "the cursor moved: the table's warning too", fn: "onSelectionChanged", find: "scheduleCiteStaleCheck();", replace: "scheduleCiteStaleCheck(); ojToaSchedule();" },
  { name: "citation screen: Citation format first", fn: "wireCitations", find: "var head = el(\"citeHead\");",
    replace: "var ojFmtCard = el(\"styleSeg\") && el(\"styleSeg\").closest(\".card\"), ojCiteCard = el(\"citeCard\");\n    if (ojFmtCard && ojCiteCard && ojCiteCard.parentNode) ojCiteCard.parentNode.insertBefore(ojFmtCard, ojCiteCard);\n    var head = el(\"citeHead\");" },

  // the analysis is charged: it runs when the person presses Analyze, not when the screen opens
  { name: "analysis: no review by itself", fn: "wireAnalysis", regex: /anCheckChanged\(\); return; \}\s*runDocAnalysis\(\);/, replace: "anCheckChanged(); }" },

  // "83 N.J. at 157" opens the decision at that page
  { name: "analysis: a short form opens at its page", fn: "wireAnalysisPincites", find: "openCitationExternal(cite, \"anFlash\", \"case\");",
    replace: "openCitationExternal(cite, \"anFlash\", \"case\", (/\\sat\\s+(\\d{1,5})/.exec(span.textContent || \"\") || [])[1]);" },

  // the table of authorities: no "Export a finalized copy"
  { name: "table screen: no export card", fn: "toaScreenHtml", from: "'<div class=\"card toa-export\">' +", to: "\"</div>\";", through: true, put: "\"\";" },
  { name: "table wiring: no export", fn: "wireToa", find: "var f = el(\"finalizeBtn\"); if (f) f.addEventListener(\"click\", finalizeDoc);" },

  // the header: no "bring the app to the front"; Back goes where the screen says
  { name: "header: no open-the-app button", fn: "showScreen", find: "'<button id=\"openAppBtn\" class=\"ghost\" type=\"button\" title=\"Bring the Opus Juris app to the front\">Opus Juris' + ICON_OPEN_APP + \"</button>\"", replace: "\"\"" },
  { name: "header: no open-the-app wiring", fn: "showScreen", from: "var oa = el(\"openAppBtn\");", to: "catch (_) {} });", through: true },
  { name: "header: a screen's own Back", fn: "showScreen", find: "bb.addEventListener(\"click\", function () { showScreen(\"assistant\"); });",
    replace: "bb.addEventListener(\"click\", function () { var back = SCREENS[curScreen] && SCREENS[curScreen].back; if (typeof back === \"function\" && back() !== false) return; showScreen(\"assistant\"); });" },
  { name: "tabs: no sections tab", fn: "requestTab", find: ", sections: \"assistant\"" },

  // the right-click menu: no snippet command; short form asks nothing of a bridge
  { name: "commands: no snippet command", fn: "registerCommands", from: "Office.actions.associate(\"ctxSnippet\"", to: "});", through: true },
  { name: "right-click short form: no handshake", fn: "ctxConvertShortform", find: "if (!token) await handshake();" },

  // content controls stay the person's own when the pane opens
  { name: "open: content controls are left alone", fn: "renderToolbox", find: "stripContentControls();" },
  { name: "selection: content controls are left alone", fn: "onSelectionChanged", find: "maybeStripOnSelection(); " },

  // Remove metadata keeps the file's own id (the saved analysis is found by it)
  { name: "remove metadata keeps the file id", fn: "removeMetadata", find: "flashEl(el(\"metaFlash\"), \"Properties cleared. Word's Inspect Document removes the rest.\", false);",
    replace: "try { await window.OJBridge.doc.keep(); } catch (_) {}\n      flashEl(el(\"metaFlash\"), \"Properties cleared. Word's Inspect Document removes the rest.\", false);" },
];

// ── changes wherever the text is ──────────────────────────────────────────
const everywhere = [
  // a source opens in the pane's own viewers
  { name: "no External Research in the words", regex: / in External Research/g, replace: "" },
  // short form never asks an AI for a name
  { name: "short form: no AI step", find: "useAI: true", replace: "useAI: false", times: 4 },
];

// ── the helper scripts copied beside the pane ─────────────────────────────
const libs = [
  { from: "lib/cite-highlight.js" }, { from: "lib/citations.js" }, { from: "lib/editor-text.js" },
  { from: "lib/statute-key.js" }, { from: "lib/cfr-key.js" }, { from: "lib/rules-key.js" }, { from: "lib/statutes.js" },
  { from: "lib/bluebook.js" }, { from: "lib/authority-spans.js" },
  // No prompt wording goes to the browser: the server writes the request. The popover is given the person's own words.
  { from: "lib/analysis-ask-ai.js", changes: [
    { name: "ask: no prompt sentence", from: "function analysisAskPrompt(q) {", to: "\n}", through: true, put: "function analysisAskPrompt(q) {\n  return String(q == null ? \"\" : q);\n}" },
  ] },
  { from: "lib/redline.js" }, { from: "lib/analysis-edits.js" }, { from: "lib/analysis-panels.js" },
  // the web viewers' own pieces (the MCP's pages), for the Opinions panel and the Statute viewer
  { from: "lib/assistant-link/ui/portal/authority-text.js" }, { from: "lib/assistant-link/ui/portal/citing.js" },
];
// packed into word/lib/oj-local.js, in this order (each may ask for the ones before it, and for the page's
// Citations, Statutes and OpusBluebook)
const bundle = ["shortform", "ny-cite-form", "toa-mark", "authority-route"];
const assets = [
  { from: "assets/oj-ribbon-16.png", as: "oj-ribbon-16.png" },
  { from: "assets/oj-ribbon-32.png", as: "oj-ribbon-32.png" },
  { from: "assets/oj-ribbon-80.png", as: "oj-ribbon-80.png" },
];

// What the standalone pane expects of its page beside what the app's pane did.
const pageNames = ["OJ", "OJShell", "OJBridge", "OJViewers", "OJLocal"];

// ── what must not be in what is written ───────────────────────────────────
const PANE = ["taskpane.js"];
const forbidden = [
  { re: /127\.0\.0\.1|\blocalhost\b/i, why: "the desktop bridge's address" },
  { re: /__BRIDGE_NONCE__|BRIDGE_BOOTSTRAP|\/api\/handshake|\/api\/health|\/api\/commands/, why: "the bridge handshake or its commands" },
  { re: /\/api\/(?:snippets|sections|sync-back|draft-section|handoff|finalize|file-text|manual-|doc-state|focus-app|open-)/, why: "a route of the desktop bridge that is out of the product" },
  { re: /finalize/i, why: "Finalize", only: PANE },
  { re: /snippet/i, why: "snippets", only: PANE },
  { re: /sectionDefs|railRow|draftSection|sendBack|sync-back/, why: "sections or sync-back", only: PANE },
  { re: /hand-?off/i, why: "the hand-off", only: PANE },
  { re: /Add the decision|ck-manual|uploaded decision/, why: "uploaded opinions", only: PANE },
  { re: /attachBtn|fileInput|Attach a file/, why: "file attachments", only: PANE },
  { re: /External Research|openAppBtn|Open the app/, why: "opening the desktop app", only: PANE },
  { re: /Rewrite the (?:passage|text) below|Return ONLY|Return only the|You are an? |You produce |Below is a passage/, why: "prompt wording" },
];

module.exports = { remove, inside, everywhere, libs, bundle, assets, pageNames, forbidden };
