"use strict";
// Builds the hosted Word pane (/word/) from the desktop add-in's sources.
//
//   node scripts/build-word.js [--app C:\dev\agnus-dei] [--check]
//
// The desktop app's add-in (addin/taskpane.js, taskpane.css and the helper
// scripts in lib/) stays the one copy of the pane's screens and of its work on
// the document. This script takes those files as they are and writes the
// hosted pane from them, so a later improvement in the app comes over by
// running it again. What the standalone pane does differently is kept in files
// of this project and is never edited into the output by hand:
//
//   scripts/word/patches.js       what is taken OUT of taskpane.js (by name), and the small changes inside it
//   scripts/word/overrides.js     the functions the standalone pane has in place of the app's, and its own
//   scripts/word/local-entry.js   short form, the format check and the table's entries, run in the pane
//   scripts/word/taskpane.template.html
//   word/oj-*.js, word/word.css, word/signin.html, word/signed-in.html, word/manifest.xml   written here, served as they are
//
// Written by this script (never edit them; run the build):
//   word/taskpane.js    COPIED from the app, comments taken out, then PATCHED as patches.js and overrides.js say
//   word/taskpane.css   COPIED (comments taken out)
//   word/lib/*.js       COPIED (comments taken out); analysis-ask-ai.js has its one prompt sentence taken out
//   word/lib/oj-local.js  BUNDLED: lib/shortform.js, ny-cite-form.js, toa-mark.js, authority-route.js + local-entry.js
//   word/taskpane.html  from the template, each file's ?v= set from its contents
//   word/assets/*.png   COPIED (the three ribbon icons)
//
// A patch that no longer finds its place stops the build and names itself:
// nothing is written half-patched. --check builds in memory and reports
// whether the files on disk are current (exit 1 when they are not).
//
// The JavaScript parser is the app's own (node_modules/@babel there): this
// project adds no dependency.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const HERE = path.join(__dirname, "..");
const OUT = path.join(HERE, "word");
const SRC = path.join(__dirname, "word");

function arg(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ""; }
function appDir() { return path.resolve(arg("--app") || process.env.OPUS_APP_DIR || path.join(HERE, "..", "agnus-dei")); }

class BuildError extends Error {}
function fail(msg) { throw new BuildError(msg); }

function tools(app) {
  const mod = (n) => require(path.join(app, "node_modules", n));
  return { parse: (src) => mod("@babel/parser").parse(src, { sourceType: "script", ranges: true, errorRecovery: false }), traverse: mod("@babel/traverse").default };
}

// ── text tools ────────────────────────────────────────────────────────────
// The source without its comments (the app's files are written to be read;
// the public copy only runs). Blank lines left behind are closed up.
function stripComments(T, src, name) {
  let ast;
  try { ast = T.parse(src); } catch (e) { fail(name + " does not parse: " + e.message); }
  let out = "", at = 0;
  for (const c of ast.comments || []) { out += src.slice(at, c.start); at = c.end; }
  out += src.slice(at);
  return out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
}
function stripCssComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n"); }

function count(hay, needle) { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; }

// One change inside a piece of text. find/replace: an exact string, found
// `times` times (1 unless said). from/to: everything from the first string up
// to the second is taken out (through it with `through`), and `put` stands there.
function applyChange(text, ch, where) {
  const label = "patch \"" + ch.name + "\"" + (where ? " in " + where : "");
  if (ch.find !== undefined) {
    const n = count(text, ch.find), want = ch.times || 1;
    if (n !== want) fail(label + ": expected its text " + want + " time(s), found " + n + ". The app's source changed here: read the function and correct the patch.");
    return text.split(ch.find).join(ch.replace || "");
  }
  if (ch.from !== undefined) {
    if (count(text, ch.from) !== 1) fail(label + ": its start is not found exactly once.");
    const a = text.indexOf(ch.from);
    const b = text.indexOf(ch.to, a + ch.from.length);
    if (b < 0) fail(label + ": its end is not found after its start.");
    return text.slice(0, a) + (ch.put || "") + text.slice(ch.through ? b + ch.to.length : b);
  }
  if (ch.regex) {
    const n = (text.match(ch.regex) || []).length;
    if (!n && !ch.optional) fail(label + ": nothing matches.");
    return text.replace(ch.regex, ch.replace || "");
  }
  fail(label + ": no find, from or regex.");
}

// ── the pane's script ─────────────────────────────────────────────────────
// The statements of the file's one function, each with the names it declares.
function body(T, src, name) {
  let ast;
  try { ast = T.parse(src); } catch (e) { fail(name + " does not parse: " + e.message); }
  const top = ast.program.body.filter((s) => s.type === "ExpressionStatement" && s.expression.type === "CallExpression");
  const call = top[top.length - 1];
  const fn = call && call.expression.callee;
  if (!fn || !fn.body || !Array.isArray(fn.body.body)) fail(name + " is no longer one function called at once; the build needs rewriting.");
  return fn.body.body.map((s) => ({
    start: s.start, end: s.end, type: s.type,
    names: s.type === "FunctionDeclaration" ? [s.id.name] : s.type === "VariableDeclaration" ? s.declarations.map((d) => d.id.name) : [],
  }));
}
// Names used in the script that nothing in it declares (what it expects of the page).
function freeNames(T, src, name) {
  let ast;
  try { ast = T.parse(src); } catch (e) { fail(name + " does not parse after patching: " + e.message); }
  let globals = {};
  T.traverse(ast, { Program(p) { globals = Object.assign({}, p.scope.globals); } });
  return Object.keys(globals);
}

function buildPane(T, app, P) {
  const file = path.join(app, "addin", "taskpane.js");
  const original = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const before = new Set(freeNames(T, original, "addin/taskpane.js"));
  const src = stripComments(T, original, "addin/taskpane.js");
  const parts = body(T, src, "addin/taskpane.js");
  const byName = new Map();
  for (const p of parts) for (const n of p.names) byName.set(n, p);

  // the standalone pane's own functions
  const overSrc = stripComments(T, fs.readFileSync(path.join(SRC, "overrides.js"), "utf8").replace(/\r\n/g, "\n"), "scripts/word/overrides.js");
  let overAst;
  try { overAst = T.parse(overSrc); } catch (e) { fail("scripts/word/overrides.js does not parse: " + e.message); }
  const replaced = new Map(), added = [];
  for (const s of overAst.program.body) {
    const text = overSrc.slice(s.start, s.end);
    if (s.type === "FunctionDeclaration" && byName.has(s.id.name)) replaced.set(s.id.name, text);
    else added.push(text);
  }

  const edits = [];   // [start, end, text] on src
  const gone = [];
  for (const n of P.remove) {
    const p = byName.get(n);
    if (!p) fail("remove \"" + n + "\": the app's pane no longer declares it. Take it off the list in scripts/word/patches.js.");
    const others = p.names.filter((x) => !P.remove.includes(x));
    if (others.length) fail("remove \"" + n + "\": it is declared in one statement with " + others.join(", ") + ", which stay(s).");
    if (replaced.has(n)) fail("\"" + n + "\" is both removed and replaced.");
    if (!edits.some((e) => e[0] === p.start)) edits.push([p.start, p.end, ""]);
    gone.push(n);
  }
  for (const [n, text] of replaced) { const p = byName.get(n); edits.push([p.start, p.end, text]); }
  const inFn = new Map();
  for (const ch of P.inside) {
    if (!byName.has(ch.fn)) fail("patch \"" + ch.name + "\": the app's pane no longer declares " + ch.fn + ".");
    if (gone.includes(ch.fn) || replaced.has(ch.fn)) fail("patch \"" + ch.name + "\": " + ch.fn + " is removed or replaced, so it cannot be patched too.");
    if (!inFn.has(ch.fn)) inFn.set(ch.fn, []);
    inFn.get(ch.fn).push(ch);
  }
  for (const [n, list] of inFn) {
    const p = byName.get(n);
    let text = src.slice(p.start, p.end);
    for (const ch of list) text = applyChange(text, ch, n);
    edits.push([p.start, p.end, text]);
  }
  // the standalone pane's own statements go in before the last one (the start: Office.onReady)
  const last = parts[parts.length - 1];
  edits.push([last.start, last.start, added.join("\n\n  ") + "\n\n  "]);

  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let out = "", at = 0;
  for (const [s, e, text] of edits) {
    if (s < at) fail("two changes touch the same statement (near character " + s + ").");
    out += src.slice(at, s) + text; at = e;
  }
  out += src.slice(at);
  for (const ch of P.everywhere) out = applyChange(out, ch, "");
  out = out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");

  // nothing taken out is still used, and nothing new is expected of the page but what is named
  const after = freeNames(T, out, "the patched pane");
  const allowed = new Set(P.pageNames);
  const dangling = after.filter((n) => !before.has(n) && !allowed.has(n));
  if (dangling.length) fail("after patching, the pane uses names nothing declares: " + dangling.join(", ") + ". Something removed is still called: patch the caller in scripts/word/patches.js.");
  let ast2 = T.parse(out);
  const used = new Set();
  T.traverse(ast2, { Identifier(p) { used.add(p.node.name); } });
  const still = gone.filter((n) => used.has(n));
  if (still.length) fail("removed but still named in the pane: " + still.join(", ") + ".");
  return "/* Opus Juris Word: the pane. BUILT by scripts/build-word.js from the desktop add-in's taskpane.js.\n" +
    " * Do not edit: change scripts/word/patches.js or overrides.js and run the build. */\n" + out;
}

// ── the helper scripts ────────────────────────────────────────────────────
function libFile(T, app, rel, changes) {
  let text = stripComments(T, fs.readFileSync(path.join(app, rel), "utf8").replace(/\r\n/g, "\n"), rel);
  for (const ch of changes || []) text = applyChange(text, ch, rel);
  return "/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's " + rel.replace(/\\/g, "/") + ". Do not edit. */\n" + text;
}

// lib/shortform.js and the others written for Node (require), each in a
// function of its own, as the app's own pages pack them (lib/assistant-link/ui/index.js).
// The three the page already has as globals are not packed twice.
function localBundle(T, app, P) {
  const part = (n) => "  def(" + JSON.stringify(n) + ", function (module, exports, require) {\n" +
    stripComments(T, fs.readFileSync(path.join(app, "lib", n + ".js"), "utf8").replace(/\r\n/g, "\n"), "lib/" + n + ".js") + "\n  });\n";
  const entry = stripComments(T, fs.readFileSync(path.join(SRC, "local-entry.js"), "utf8").replace(/\r\n/g, "\n"), "scripts/word/local-entry.js");
  return "/* Opus Juris Word: what runs in the pane with no call to the server (short form, the citation format check,\n" +
    " * the table of authorities' entries, where a citation's law is kept). BUNDLED by scripts/build-word.js from the\n" +
    " * desktop app's lib/" + P.bundle.join(".js, lib/") + ".js and scripts/word/local-entry.js. Do not edit. */\n" +
    "(function () {\n  \"use strict\";\n" +
    "  var mods = { citations: window.Citations, statutes: window.Statutes, bluebook: window.OpusBluebook };\n" +
    "  function def(name, fn) { var module = { exports: {} }; fn(module, module.exports, function (n) { return mods[String(n).replace(/^\\.\\//, \"\").replace(/\\.js$/, \"\")]; }); mods[name] = module.exports; }\n" +
    P.bundle.map(part).join("") + entry + "\n})();\n";
}

function stamp(text) { return crypto.createHash("sha256").update(text).digest("hex").slice(0, 10); }

function build(app) {
  const T = tools(app);
  delete require.cache[require.resolve(path.join(SRC, "patches.js"))];
  const P = require(path.join(SRC, "patches.js"));
  const files = new Map();   // path under word/ -> text or Buffer
  files.set("taskpane.js", buildPane(T, app, P));
  files.set("taskpane.css", "/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's addin/taskpane.css. Do not edit:\n" +
    " * what the standalone pane adds is in word.css. */\n" + stripCssComments(fs.readFileSync(path.join(app, "addin", "taskpane.css"), "utf8").replace(/\r\n/g, "\n")));
  for (const lib of P.libs) files.set("lib/" + path.basename(lib.from), libFile(T, app, lib.from, lib.changes));
  files.set("lib/oj-local.js", localBundle(T, app, P));
  for (const a of P.assets) files.set("assets/" + a.as, fs.readFileSync(path.join(app, a.from)));

  // nothing of what is out of the product, no prompt wording, no address of the desktop's bridge
  for (const [name, text] of files) {
    if (Buffer.isBuffer(text)) continue;
    for (const f of P.forbidden) {
      if (f.only && !f.only.includes(name)) continue;
      const m = f.re.exec(text);
      if (m) fail(name + " still holds \"" + m[0] + "\" (" + f.why + "), near: " + text.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, " "));
    }
  }

  // the page, each file's address carrying a mark of its contents
  let page = fs.readFileSync(path.join(SRC, "taskpane.template.html"), "utf8").replace(/\r\n/g, "\n");
  page = page.replace(/(href|src)="([\w./-]+\.(?:js|css))"/g, (m, attr, rel) => {
    const text = files.has(rel) ? files.get(rel) : fs.existsSync(path.join(OUT, rel)) ? fs.readFileSync(path.join(OUT, rel), "utf8").replace(/\r\n/g, "\n") : null;
    if (text === null) fail("taskpane.template.html names " + rel + ", which is neither built nor in word/.");
    return attr + '="' + rel + "?v=" + stamp(text) + '"';
  });
  files.set("taskpane.html", page);
  return files;
}

function main() {
  const app = appDir();
  if (!fs.existsSync(path.join(app, "addin", "taskpane.js"))) fail("The desktop app is not at " + app + ". Say where with --app.");
  const files = build(app);
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [rel, text] of files) {
    const to = path.join(OUT, rel);
    const now = fs.existsSync(to) ? fs.readFileSync(to) : null;
    const buf = Buffer.isBuffer(text) ? text : Buffer.from(text, "utf8");
    if (now && Buffer.compare(now, buf) === 0) continue;
    stale++;
    if (check) { console.log("not current: word/" + rel); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, buf);
    console.log("wrote word/" + rel + " (" + buf.length + " bytes)");
  }
  console.log(check ? (stale ? stale + " file(s) are not current: run node scripts/build-word.js" : "The built pane is current.") : (stale ? "Built." : "Nothing changed."));
  if (check && stale) process.exitCode = 1;
}

if (require.main === module) {
  try { main(); } catch (e) {
    if (e instanceof BuildError) { console.error("BUILD STOPPED: " + e.message); process.exitCode = 1; } else throw e;
  }
}
module.exports = { build, appDir, applyChange, BuildError };
