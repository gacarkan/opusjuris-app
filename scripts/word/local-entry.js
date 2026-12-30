  // What the pane does itself, with the desktop app's own libraries packed
  // above (mods) and no call to any server: short form with no AI step, the
  // citation format check, the entries of the table of authorities, and where
  // a citation's law is kept. (Ours: not copied from the app, except where a
  // function says what it follows.)

  function clean(s) { return String(s == null ? "" : s).replace(/[\u200B-\u200D\uFEFF\u00AD]/g, ""); }

  // Short form: lib/shortform.js as it is. The app's optional step that asks
  // an AI for an uncertain short name is not here at all (the owner, 2026-12-30).
  function shortform(text) {
    try {
      var r = mods.shortform.convertToShortForm(String(text || ""));
      return { ok: true, text: r.text, changes: r.changes || [], replacements: r.replacements || [], count: (r.replacements || []).length, aiResolved: 0 };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  // The citation format check: each citation as typed, beside the form the
  // chosen style asks for, when the two differ. Follows the app's
  // runCheckCitationFormat (main.js) step for step, with the citations read
  // as its runExtractCitationsOnly reads them and no library lookup.
  function normQuotes(x) { return String(x == null ? "" : x).replace(/[\u2018\u2019]/g, "'"); }
  function normCompare(x) { return normQuotes(x).replace(/\s+/g, " ").trim(); }
  function formatCheck(text, mode) {
    var t = clean(text).trim();
    if (!t) return { ok: true, items: [] };
    var m = (mode === "ny" || mode === "nj") ? mode : "bluebook";
    try {
      var C = mods.citations, S = mods.statutes, bb = mods.bluebook, ny = mods["ny-cite-form"];
      var cases = (C.extractCaseCitations(t, 1000).citations || []).map(function (c) {
        var full = String(c.matchText || c.displayText || "").trim(), raw = c.rawText || full;
        return { forms: [raw].concat((c.altRawTexts || c.altTexts || []).filter(function (x) { return x && x !== raw; })) };
      });
      var law = function (list) { return (list || []).map(function (s) { return { forms: [String(s.matchText || s.canonical || "").trim()] }; }); };
      var groups = [
        { arr: cases, kind: "case" },
        { arr: law(S.extractStatutes(t, 2000).statutes), kind: "statute" },
        { arr: law(S.extractCourtRules(t, 3000).rules), kind: "rule" }
      ];
      var items = [], seen = {};
      groups.forEach(function (g) {
        g.arr.forEach(function (c) {
          c.forms.forEach(function (form) {
            var original = String(form || "").trim();
            if (!original || seen[original.toLowerCase()]) return;
            seen[original.toLowerCase()] = true;
            var suggested = "";
            if (g.kind !== "case") {
              if (m === "nj") return;
              try { suggested = String(bb.toGridCanon(original, g.kind, m) || "").trim(); } catch (_) { suggested = ""; }
              if (suggested && normQuotes(suggested) !== normQuotes(original)) items.push({ original: original, suggested: suggested });
              return;
            }
            try { suggested = String(bb.toGridCanon(original, "case", m) || "").trim(); } catch (_) { suggested = ""; }
            var from = original;
            if (m === "ny" && suggested) {
              var f = ny.nyForm(original, t, function (x) { return bb.toGridCanon(x, "case", "ny"); });
              from = f.original; suggested = f.suggested;
            }
            if (suggested && normCompare(suggested) !== normCompare(from)) items.push({ original: from, suggested: suggested });
          });
        });
      });
      return { ok: true, items: items };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  // The table of authorities' entries, as Word's Mark Citation needs them
  // (the words to find in the body, the entry as it reads in the table):
  // lib/toa-mark.js extractToaEntries, as the app's bridge answered.
  function toaEntries(text) {
    try {
      var r = mods["toa-mark"].extractToaEntries(String(text || ""), {});
      return { ok: true, cases: r.cases || [], statutes: r.statutes || [], rules: r.rules || [] };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  window.OJLocal = {
    shortform: shortform, formatCheck: formatCheck, toaEntries: toaEntries,
    kindsForCitation: mods["authority-route"].kindsForCitation
  };
