/* Opus Juris Word: what stands where the desktop app's bridge stood (window.OJBridge).
 *
 * The pane's screens were written against the bridge the desktop app runs on
 * the same computer: api("/api/validate-citations", ...) and the like. Here
 * each of those calls is answered in the same shape, by the server
 * (oj-client.js) or, for short form, the citation format check and the table
 * of authorities' entries, by the app's own libraries in the pane
 * (lib/oj-local.js: no call is made). A path that is not in the product has
 * no answer here.
 *
 * Also here: the file's own id. The pane writes a random id into the
 * document's settings (not a document property, so Remove metadata does not
 * take it) the first time something is kept for the file, and what the file
 * keeps (its citation style, the order of the citation list, the last
 * analysis) is saved with the account under that id.
 */
(function () {
  "use strict";

  function OJ() { return window.OJ; }
  function local() { return window.OJLocal || {}; }
  function bodyOf(opts) {
    try { return (opts && opts.body) ? JSON.parse(opts.body) : {}; } catch (_) { return {}; }
  }
  function caseContext(b) { var c = String((b && b.caseContext) || "").trim(); return c ? c.slice(0, 20000) : undefined; }

  // ── the file's id, in the document ────────────────────────────────────────
  var FILE_KEY = "ojw.file", FILE_OK = /^[A-Za-z0-9_\-]{8,128}$/;
  var doc = {
    _id: "", _kept: null, _queue: Promise.resolve(),
    settings: function () { try { return window.Office.context.document.settings; } catch (_) { return null; } },
    // The id the document carries, "" when it has none.
    read: function () {
      var s = doc.settings(), id = "";
      try { id = String((s && s.get(FILE_KEY)) || ""); } catch (_) { id = ""; }
      if (FILE_OK.test(id)) doc._id = id;
      return FILE_OK.test(id) ? id : "";
    },
    write: function (id) {
      return new Promise(function (resolve) {
        var s = doc.settings();
        if (!s) { resolve(false); return; }
        try { s.set(FILE_KEY, id); s.saveAsync(function (r) { resolve(!r || r.status !== "failed"); }); } catch (_) { resolve(false); }
      });
    },
    // The id, made and written into the document when it has none yet.
    id: async function () {
      var id = doc.read();
      if (id) return id;
      if (!doc.settings()) return "";
      var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", bytes = new Uint8Array(32);
      window.crypto.getRandomValues(bytes);
      id = "";
      for (var i = 0; i < bytes.length; i++) id += abc.charAt(bytes[i] % abc.length);
      doc._id = id;
      await doc.write(id);
      return id;
    },
    // After Remove metadata: the id is still in the document (written again if anything took it).
    keep: async function () {
      var had = doc._id;
      var now = doc.read();
      if (!now && had) { doc._id = had; await doc.write(had); }
      return doc._id;
    },
    // What the account keeps for this file.
    load: async function () {
      doc._kept = {};
      var me = (OJ().me() || {}).email || "";
      var id = doc.read();
      if (!id) return { state: {}, at: "", me: me };
      var r = await OJ().call("analysis/get", { file: id });
      var kept = (r.found && r.analysis && typeof r.analysis === "object") ? r.analysis : {};
      // An analysis that ended after the pane had gone was kept by the server itself, as its text alone.
      if (typeof kept.text === "string" && !kept.analysis) kept = { analysis: { text: kept.text, sig: "", at: Date.parse(r.saved || "") || 0, scope: null } };
      doc._kept = kept;
      return { state: doc._kept, at: r.saved || "", me: me };
    },
    // One write at a time, in order; a failed one is not the person's to deal with.
    save: function (state) {
      var copy;
      try { copy = JSON.parse(JSON.stringify(state || {})); } catch (_) { return doc._queue; }
      doc._kept = copy;
      doc._queue = doc._queue.then(async function () {
        var id = await doc.id();
        if (!id) return;
        await OJ().call("analysis/put", { file: id, analysis: copy });
      }).catch(function () {});
      return doc._queue;
    }
  };

  // ── the server's answers, in the shapes the pane's screens read ───────────
  // validate_citations' rows -> the citation list's rows.
  function nameWritten(citation) {
    var s = String(citation || "").trim();
    var m = /^(.*?),\s*\d/.exec(s);
    var name = m ? m[1].trim() : "";
    return /\sv\.?\s|^(?:In re|Matter of|In the Matter of|Estate of|Ex parte)\b/i.test(name) ? name : "";
  }
  function validation(result) {
    var out = { ok: true, verified: true, note: String(result.note || ""), cases: [], statutes: [], rules: [] };
    if (result.truncated) out.truncated = true;
    (result.authorities || []).forEach(function (r) {
      if (!r || !r.citation) return;
      if (r.type === "case") {
        var written = nameWritten(r.citation);
        out.cases.push({ kind: "case", citation: String(r.citation), caseName: written || (r.result === "found" ? String(r.matched_case || "") : ""),
          court: String(r.court || ""), dateFiled: String(r.year || ""), validated: true, found: r.result === "found",
          nameMismatch: r.result === "wrong_name", matchedCaseName: String(r.matched_case || ""), matchedCitation: String(r.matched_citation || "") });
      } else {
        (r.type === "rule" ? out.rules : out.statutes).push({ kind: r.type === "rule" ? "rule" : "statute", citation: String(r.citation), authorityFound: r.result === "found" });
      }
    });
    return out;
  }
  function opinionRows(result) {
    return (result.results || []).map(function (r) {
      return { caseName: String(r.case_name || ""), citation: String(r.citation || ""), court: String(r.court || ""),
               dateFiled: String(r.date_filed || r.year || ""), opinionId: String(r.id || ""), docket: String(r.docket || "") };
    });
  }

  // ── the bridge's paths ────────────────────────────────────────────────────
  var ROUTES = {
    "/api/validate-citations": async function (b) {
      var r = await OJ().call("validate", { text: String(b.text || "") });
      return validation(r.result || {});
    },
    "/api/check-citation-format": async function (b) { return local().formatCheck(String(b.text || ""), b.mode); },
    "/api/shortform": async function (b) { return local().shortform(String(b.text || "")); },
    "/api/toa-scan": async function (b) { return local().toaEntries(String(b.text || "")); },
    "/api/search-authority": async function (b) {
      var r = await OJ().call("search-opinions", { query: String(b.query || "") });
      var rows = opinionRows(r.result || {});
      return { ok: true, results: rows, count: rows.length };
    },
    "/api/apply-case": async function (b) {
      // the authority as the server reads it: its citation, why the analysis suggests it, and whether a citation is being corrected
      var got = await OJ().ai("apply-case", { text: String(b.text || ""), "case": { citation: String(b.cite || ""), why: String(b.why || ""), fix: b.fix === true },
        citation: String(b.cite || ""), options: { fix: b.fix === true, caseContext: caseContext(b) } });
      var edits = (got.result.edits || []).filter(function (e) { return e && typeof e.find === "string" && typeof e.replace === "string"; });
      return edits.length ? { ok: true, edits: edits, note: String(got.result.note || "") } : { none: true, error: String(got.result.note || "") || undefined };
    },
    "/api/ai-revise": async function (b) {
      var got = await OJ().ai("ai-revise", { selection: String(b.text || ""), instruction: String(b.revisePrompt || "") });
      return { text: String(got.result.text || "") };
    },
    "/api/proofread": async function (b) {
      var got = await OJ().ai("proofread", { text: String(b.text || "") });
      return { ok: true, issues: (got.result.items || []).filter(function (it) { return it && it.find && it.replace; })
        .map(function (it) { return { wrong: String(it.find), correct: String(it.replace), context: String(it.why || "") }; }) };
    },
    "/api/detect-redactions": async function (b) {
      var got = await OJ().ai("detect-redactions", { text: String(b.text || "") });
      return { ok: true, items: (got.result.items || []).filter(function (it) { return it && it.text; })
        .map(function (it) { return { category: String(it.category || ""), text: String(it.text), count: Number(it.count) || 1 }; }) };
    }
  };

  async function api(path, opts) {
    var route = ROUTES[String(path || "").split("?")[0]];
    if (!route) throw OJ().Refusal("notready", "This is not part of Opus Juris Word.");
    return route(bodyOf(opts));
  }

  // The app's streamed answers: the whole text, handed over once.
  var STREAMS = {
    // The file's id goes with an analysis (made now if the document has none), so the server keeps the
    // analysis for the file even when the pane has gone by the time it ends.
    "/api/memo-analyze": async function (b) {
      // a selection is reviewed on its own, with the whole document beside it
      var body = b.background ? { text: String(b.background), selection: String(b.text || "") } : { text: String(b.text || "") };
      body.file = (await doc.id()) || undefined;
      if (caseContext(b)) body.options = { caseContext: caseContext(b) };
      return OJ().ai("memo-analyze", body);
    },
    "/api/analyze": async function (b) {
      var body = { text: String(b.text || ""), file: (await doc.id()) || undefined };
      if (caseContext(b)) body.options = { caseContext: caseContext(b) };
      return OJ().ai("analyze", body);
    }
  };
  async function stream(path, body, onDelta) {
    var start = STREAMS[String(path || "")];
    if (!start) throw OJ().Refusal("notready", "This is not part of Opus Juris Word.");
    var got = await start(body || {});
    var text = String((got.result && got.result.text) || "");
    if (text && typeof onDelta === "function") onDelta(text);
  }

  // The conversation about the selection: the person's words now, what was said before, the selection and the document.
  async function editChat(a) {
    var got = await OJ().ai("edit-chat", { text: String(a.fullText || ""), selection: String(a.selection || "") || undefined,
      instruction: String(a.instruction || ""), history: (a.history || []).map(function (m) { return { role: m.role, content: String(m.content || "") }; }) });
    return { reply: String(got.result.reply || ""), edits: Array.isArray(got.result.edits) ? got.result.edits : [] };
  }

  window.OJBridge = { api: api, stream: stream, editChat: editChat, doc: doc, validation: validation, FILE_KEY: FILE_KEY };
})();
