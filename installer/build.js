"use strict";
// Builds the Windows installer of Opus Juris Word.
//
//   node installer/build.js             installer\dist\OpusJurisWord-Setup-<version>.exe, unsigned
//   node installer/build.js --sign      the same, signed: see "Signing" below
//   node installer/build.js --check     reads and checks the manifest, builds nothing
//
// The add-in is on the web; what is installed is its manifest. The installer
// carries word/manifest.xml as it is when this runs (so it is built again when
// the manifest changes) and takes its version from the manifest's <Version>.
// On the person's computer it puts the manifest in
// %LOCALAPPDATA%\Opus Juris Word, with that computer's machine id added to
// every address that loads the pane, and tells Word to load it
// (opus-juris-word.nsi says how, step by step).
//
// The machine id. The pane reads it from its own address (?machine=<id>, see
// machineFromAddress in word/oj-client.js). This script puts a place for it on
// the DefaultSettings SourceLocation and on every bt:Url that a Runtime, a
// FunctionFile or a ShowTaskpane action names, so the ribbon button, the
// right-click commands and a pane Word opens by itself all load an address
// that carries it. The installer fills the places in on the computer.
//
// Signing (--sign). The installer writes its uninstaller when it installs, so
// signing the finished exe leaves the uninstaller unsigned. As the desktop
// app's build does for its "__uninstaller", --sign builds in two passes:
//   1. a small program is compiled that only writes the uninstaller, and run;
//   2. the uninstaller is signed;
//   3. the installer is compiled carrying that signed uninstaller;
//   4. the installer is signed.
// Both are signed by the desktop app's own hook (the one its package.json
// names in build.win.signtoolOptions.sign), looked for in --app <folder>,
// OPUS_APP_DIR, or ..\agnus-dei. The hook leaves a file unsigned without an
// error when its settings are missing, so each file's signature is read back
// and the build fails unless Windows says it is valid.
//
// makensis is the copy electron-builder keeps on this computer
// (%LOCALAPPDATA%\electron-builder\Cache\nsis), or the one MAKENSIS names.
// Nothing is downloaded.
//
// The test build (testRoot and testTag, used by test/installer) installs
// under a folder of the test's and writes its registry values under
// HKCU\Software\OpusJurisWordInstallerTest\<tag>, never Word's own key.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const HERE = __dirname;
const ROOT = path.join(HERE, "..");
const MANIFEST = path.join(ROOT, "word", "manifest.xml");
const SCRIPT = path.join(HERE, "opus-juris-word.nsi");
const ICON = path.join(HERE, "icon.ico");
const DIST = path.join(HERE, "dist");

const PRODUCT = "Opus Juris Word";
// The add-in's own Id (the desktop app's bridge add-in has another, made on each machine).
const ADDIN_ID = "a0fe8217-d716-43bd-88ed-e2dcb3588e28";
const PANE_ORIGIN = "https://app.opusjuris.com";
const PANE_PATH = "/word/taskpane.html";
// What stands for the machine id in the manifest the installer carries.
const TOKEN = "@@OJ_MACHINE_ID@@";
// What the pane takes as an id (MACHINE_OK in word/oj-client.js).
const MACHINE_OK = /^[A-Za-z0-9_\-]{16,128}$/;
const TEST_KEY = "Software\\OpusJurisWordInstallerTest";

class BuildError extends Error {}

// ── the manifest ──────────────────────────────────────────────────────────

function unxml(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
function xmlAttr(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
function localName(name) { return name.replace(/^[^:]*:/, ""); }

// Every tag outside the comments: { close, name, local, attrs: { name: { value, from, to } }, selfClosing }.
// from and to are where the value's text is in the manifest, between its quotes.
function tags(xml) {
  const plain = xml.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length));
  const out = [];
  const re = /<(\/?)([A-Za-z_][\w.\-]*(?::[\w.\-]+)?)((?:\s[^<>]*?)?)(\/?)>/g;
  let m;
  while ((m = re.exec(plain))) {
    const attrs = {}, at = m.index + 1 + m[1].length + m[2].length;
    const are = /([A-Za-z_][\w.\-:]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a;
    while ((a = are.exec(m[3]))) {
      const value = a[2] !== undefined ? a[2] : a[3];
      const to = at + a.index + a[0].length - 1;
      attrs[a[1]] = { value, from: to - value.length, to };
    }
    out.push({ close: !!m[1], name: m[2], local: localName(m[2]), attrs, selfClosing: !!m[4] });
  }
  return { plain, list: out };
}

function textOf(plain, name) {
  const m = new RegExp("<" + name + "\\s*>([^<]*)</" + name + "\\s*>").exec(plain);
  return m ? unxml(m[1]).trim() : "";
}

// An address of the pane: this site's /word/taskpane.html, with no machine id on it yet.
function paneAddress(raw, where) {
  const text = unxml(raw);
  let u;
  try { u = new URL(text); } catch (_) { throw new BuildError(where + " is not an address: " + text); }
  if (u.origin !== PANE_ORIGIN || u.pathname !== PANE_PATH) {
    throw new BuildError(where + " is " + text + ", not the hosted pane (" + PANE_ORIGIN + PANE_PATH + "). This is not the manifest of Opus Juris Word.");
  }
  if (/[?&#]machine=/.test(u.search + u.hash)) throw new BuildError(where + " already carries a machine id: " + text);
  return { text, withId: (id) => u.origin + u.pathname + u.search + (u.search ? "&" : "?") + "machine=" + id + u.hash };
}

// Reads the manifest's text: what it is, and where the pane's addresses are.
// Throws a BuildError when it is not the hosted add-in's manifest.
function inspect(xml) {
  xml = String(xml).replace(/^\uFEFF/, "");
  if (xml.includes(TOKEN)) throw new BuildError("The manifest holds " + TOKEN + ", which the installer keeps for the machine id.");
  if (/\{\{\s*\w+\s*\}\}/.test(xml)) throw new BuildError("The manifest still has a {{...}} place to fill in: it is a template (the desktop app's?), not the manifest of Opus Juris Word.");
  const { plain, list } = tags(xml);

  const root = list.find((t) => !t.close);
  if (!root || root.local !== "OfficeApp") throw new BuildError("The manifest is not an Office add-in's (no OfficeApp).");
  if (!root.attrs["xsi:type"] || root.attrs["xsi:type"].value !== "TaskPaneApp") throw new BuildError("The manifest is not a task pane add-in's.");
  const id = textOf(plain, "Id");
  if (id.toLowerCase() !== ADDIN_ID) throw new BuildError("The manifest's Id is " + (id || "missing") + ", not Opus Juris Word's (" + ADDIN_ID + ").");
  const version = textOf(plain, "Version");
  if (!/^\d{1,5}(\.\d{1,5}){0,3}$/.test(version) || version.split(".").some((n) => Number(n) > 65535)) {
    throw new BuildError("The manifest's Version is " + (version || "missing") + "; it must be one to four numbers with dots (1.0.0.0).");
  }
  const parts = version.split(".").map(Number);
  while (parts.length < 4) parts.push(0);
  const first = (name) => list.find((t) => !t.close && t.local === name && t.attrs.DefaultValue);
  const displayName = first("DisplayName") ? unxml(first("DisplayName").attrs.DefaultValue.value) : "";
  if (displayName !== PRODUCT) throw new BuildError("The manifest's DisplayName is " + (displayName || "missing") + ", not " + PRODUCT + ".");
  if (!list.some((t) => !t.close && t.local === "Host" && t.attrs.Name && t.attrs.Name.value === "Document")) throw new BuildError("The manifest is not for Word (no Host Document).");
  const provider = textOf(plain, "ProviderName") || "Opus Juris";
  const supportUrl = first("SupportUrl") ? unxml(first("SupportUrl").attrs.DefaultValue.value) : "";

  // The addresses that load the pane or its shared runtime.
  const named = new Set();          // the resids a Runtime, a FunctionFile or a ShowTaskpane action names
  for (const t of list) if (!t.close && /^(Runtime|FunctionFile|SourceLocation)$/.test(t.local) && t.attrs.resid) named.add(t.attrs.resid.value);
  const places = [];                // { from, to, where, address }
  const found = new Set();
  let inside = null;                // the SourceLocation or Url whose Override children are being read
  for (const t of list) {
    if (t.close) { if (inside && t.local === inside.local) inside = null; continue; }
    let where = "";
    if (t.local === "SourceLocation" && t.attrs.DefaultValue) where = "SourceLocation";
    else if (t.local === "Url" && t.attrs.id && named.has(t.attrs.id.value) && t.attrs.DefaultValue) { where = "Url " + t.attrs.id.value; found.add(t.attrs.id.value); }
    if (where) {
      places.push({ from: t.attrs.DefaultValue.from, to: t.attrs.DefaultValue.to, where, address: paneAddress(t.attrs.DefaultValue.value, where) });
      inside = t.selfClosing ? null : { local: t.local, where };
    } else if (inside && t.local === "Override" && t.attrs.Value) {
      const w = inside.where + " (" + ((t.attrs.Locale && t.attrs.Locale.value) || "override") + ")";
      places.push({ from: t.attrs.Value.from, to: t.attrs.Value.to, where: w, address: paneAddress(t.attrs.Value.value, w) });
    }
  }
  if (!places.some((p) => p.where === "SourceLocation")) throw new BuildError("The manifest has no SourceLocation with an address.");
  for (const r of named) if (!found.has(r)) throw new BuildError('The manifest names the address "' + r + '" (resid) but has no bt:Url with that id.');
  for (const t of list) {
    for (const k of Object.keys(t.attrs)) {
      if (/\/\/(localhost|127\.0\.0\.1|\[::1\])([:\/]|$)/i.test(t.attrs[k].value)) throw new BuildError("The manifest names this computer (" + t.attrs[k].value + "): it is not the hosted add-in's.");
    }
  }
  return { xml, version, version4: parts.join("."), id, displayName, provider, supportUrl, places, addresses: places.map((p) => ({ where: p.where, address: p.address.text })) };
}

// The manifest as the installer carries it: TOKEN where the machine id goes,
// in plain ASCII (the installer reads it a line at a time), no line too long.
function template(xml) {
  const m = inspect(xml);
  let text = m.xml;
  for (const p of m.places.slice().sort((a, b) => b.from - a.from)) {
    text = text.slice(0, p.from) + xmlAttr(p.address.withId(TOKEN)) + text.slice(p.to);
  }
  text = text.replace(/[^\x00-\x7F]/gu, (c) => "&#x" + c.codePointAt(0).toString(16).toUpperCase() + ";");
  const lines = text.split("\n");
  const long = lines.findIndex((l) => l.length > 1000);
  if (long >= 0) throw new BuildError("Line " + (long + 1) + " of the manifest is over 1000 characters; the installer reads it a line at a time.");
  const tokenLines = lines.filter((l) => l.includes(TOKEN)).length;
  const count = text.split(TOKEN).length - 1;
  if (count !== m.places.length || tokenLines < 1) throw new BuildError("The machine id's places could not be written into the manifest.");
  return { text, count, tokenLines, info: m };
}

// What the installer writes on a computer whose machine id is `id`.
function render(templateText, id) {
  if (!MACHINE_OK.test(String(id))) throw new BuildError("Not a machine id the pane takes: " + id);
  return String(templateText).split(TOKEN).join(id);
}
function withMachine(xml, id) { return render(template(xml).text, id); }

// ── makensis ──────────────────────────────────────────────────────────────

// The makensis already on this computer: { exe, nsisDir }, or { exe: "", seen } with what was looked at.
function findMakensis(env) {
  env = env || process.env;
  const seen = [];
  const usable = (dir) => {
    const exe = [path.join(dir, "Bin", "makensis.exe"), path.join(dir, "makensis.exe")].find((f) => fs.existsSync(f));
    const whole = exe && fs.existsSync(path.join(dir, "Include", "MUI2.nsh")) && fs.existsSync(path.join(dir, "Plugins", "x86-unicode", "System.dll"));
    seen.push(dir + (whole ? "" : exe ? " (makensis without its Include or Plugins)" : " (no makensis.exe)"));
    return whole ? { exe, nsisDir: dir } : null;
  };
  if (env.MAKENSIS) {
    const exe = path.resolve(env.MAKENSIS);
    const dir = /^bin$/i.test(path.basename(path.dirname(exe))) ? path.dirname(path.dirname(exe)) : path.dirname(exe);
    return usable(dir) || { exe: "", seen };
  }
  const cache = path.join(env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "electron-builder", "Cache", "nsis");
  let dirs = [];
  try { dirs = fs.readdirSync(cache).filter((d) => /^nsis-\d/.test(d)); } catch (_) { seen.push(cache + " (not there)"); }
  const num = (d) => (d.match(/\d+/g) || []).slice(0, 4).map(Number);
  dirs.sort((a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return a.length - b.length; });
  for (const d of dirs) { const got = usable(path.join(cache, d)); if (got) return Object.assign(got, { seen }); }
  return { exe: "", seen };
}

// A value inside "..." in an NSIS script.
function nsisString(s) {
  s = String(s);
  if (/[\r\n]/.test(s)) throw new BuildError("A setting has a line break in it: " + JSON.stringify(s));
  return '"' + s.replace(/\$/g, "$$$$").replace(/"/g, '$\\"') + '"';
}

function makensis(tool, definesFile, defines) {
  fs.writeFileSync(definesFile, Object.keys(defines).map((k) => "!define " + k + (defines[k] === true ? "" : " " + nsisString(defines[k]))).join("\r\n") + "\r\n", "utf8");
  const r = spawnSync(tool.exe, ["-INPUTCHARSET", "UTF8", "-WX", "-V2", "-DDEFINES=" + definesFile, SCRIPT], {
    encoding: "utf8", windowsHide: true, env: Object.assign({}, process.env, { NSISDIR: tool.nsisDir }),
  });
  const out = ((r.stdout || "") + (r.stderr || "")).trim();
  if (r.error) throw new BuildError("makensis could not be started: " + r.error.message);
  if (r.status !== 0) throw new BuildError("makensis refused the script (exit " + r.status + "):\n" + out);
  return out;
}

// ── signing ───────────────────────────────────────────────────────────────

function appDir(given) { return path.resolve(given || process.env.OPUS_APP_DIR || path.join(ROOT, "..", "agnus-dei")); }

// The desktop app's own signing hook: the file its package.json names.
function signHook(app) {
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")); } catch (e) { throw new BuildError("The desktop app was not found in " + app + " (--app <folder> or OPUS_APP_DIR says where): " + e.message); }
  const rel = (((pkg.build || {}).win || {}).signtoolOptions || {}).sign;
  if (!rel || typeof rel !== "string") throw new BuildError("The desktop app's package.json names no signing hook (build.win.signtoolOptions.sign).");
  const file = path.resolve(app, rel);
  if (!fs.existsSync(file)) throw new BuildError("The desktop app's signing hook is not there: " + file);
  return file;
}

// What Windows says of a file's signature: { status, signer }.
function signature(file) {
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "$s = Get-AuthenticodeSignature -LiteralPath $env:OJ_SIGNED_FILE; $s.Status.ToString(); if ($s.SignerCertificate) { $s.SignerCertificate.Subject }"],
  { encoding: "utf8", windowsHide: true, env: Object.assign({}, process.env, { OJ_SIGNED_FILE: file }) });
  const lines = String(r.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return { status: lines[0] || "Unknown", signer: lines[1] || "" };
}

async function signFile(file, hookFile, say) {
  const hook = require(hookFile);
  if (typeof hook !== "function") throw new BuildError("The signing hook " + hookFile + " is not a function.");
  await hook({ path: file, hash: "sha256", isNest: false });
  const s = signature(file);
  if (s.status !== "Valid") {
    throw new BuildError(path.basename(file) + " is not signed (Windows says: " + s.status + "). The hook leaves a file unsigned when its settings are missing, when SKIP_SIGN is set, or for a pilot version of the desktop app; nothing was kept.");
  }
  say("  signed   : " + path.basename(file) + " by " + s.signer);
  return s;
}

// ── the build ─────────────────────────────────────────────────────────────

// opts: sign, twoPass (the two passes without signing), app, outDir, manifest,
// testRoot + testTag (the test build), quiet.
async function build(opts) {
  const o = Object.assign({}, opts);
  const say = o.quiet ? () => {} : (s) => console.log(s);
  const test = !!(o.testRoot || o.testTag);
  if (test) {
    if (!o.testRoot || !o.testTag) throw new BuildError("The test build needs both testRoot and testTag.");
    if (!path.isAbsolute(o.testRoot) || /[$"%\r\n]/.test(o.testRoot)) throw new BuildError("testRoot must be a full path without $, % or quotes: " + o.testRoot);
    if (!/^[A-Za-z0-9_\-]{1,40}$/.test(o.testTag)) throw new BuildError("testTag must be 1 to 40 letters, digits, _ or -: " + o.testTag);
    if (o.sign && !o.signHookFile) throw new BuildError("A test build is never signed.");
  }
  const t = template(fs.readFileSync(o.manifest || MANIFEST, "utf8"));
  const info = t.info;
  const tool = findMakensis();
  if (!tool.exe) throw new BuildError("makensis was not found, and nothing is downloaded. Looked at:\n  " + (tool.seen.length ? tool.seen.join("\n  ") : "(nothing)") + "\nSet MAKENSIS to a makensis.exe that has its Include and Plugins folders.");
  const hookFile = o.sign ? (o.signHookFile || signHook(appDir(o.app))) : "";

  const outDir = path.resolve(o.outDir || (test ? path.join(o.testRoot, "build") : DIST));
  const name = "OpusJurisWord-Setup-" + info.version + (test ? "-TEST" : "");
  const out = path.join(outDir, name + ".exe");
  const work = path.join(outDir, ".work-" + name + "-" + process.pid);
  fs.mkdirSync(work, { recursive: true });
  try {
    const templateFile = path.join(work, "manifest.template.xml");
    fs.writeFileSync(templateFile, t.text, "utf8");
    const defines = {
      VERSION: info.version, VERSION4: info.version4, PUBLISHER: info.provider, SUPPORT_URL: info.supportUrl,
      TEMPLATE: templateFile, TOKEN: TOKEN, TOKEN_LINES: String(t.tokenLines), ICON: ICON, OUTFILE: out,
    };
    if (test) { defines.TESTROOT = path.resolve(o.testRoot); defines.TESTTAG = o.testTag; }
    say("Opus Juris Word " + info.version + (test ? " (TEST build: " + defines.TESTROOT + ", HKCU\\" + TEST_KEY + "\\" + o.testTag + ")" : ""));
    for (const a of info.addresses) say("  machine id on " + a.where + ": " + a.address);
    say("  makensis : " + tool.exe);

    if (o.sign || o.twoPass) {
      const maker = path.join(work, "make-uninstaller.exe");
      const uninstaller = path.join(work, name + ".__uninstaller.exe");
      makensis(tool, path.join(work, "defines-uninstaller.nsh"), Object.assign({}, defines, { MAKE_UNINSTALLER: true, UNINSTALLER_OUT: uninstaller, OUTFILE: maker }));
      const tmp = path.join(work, "tmp");
      fs.mkdirSync(tmp, { recursive: true });
      const r = spawnSync(maker, [], { windowsHide: true, env: Object.assign({}, process.env, { __COMPAT_LAYER: "RunAsInvoker", TEMP: tmp, TMP: tmp }) });
      if (r.error || r.status !== 0 || !fs.existsSync(uninstaller) || !fs.statSync(uninstaller).size) {
        throw new BuildError("The uninstaller was not written (" + (r.error ? r.error.message : "exit " + r.status) + ").");
      }
      if (o.sign) await signFile(uninstaller, hookFile, say);
      defines.UNINSTALLER_FILE = uninstaller;
    }
    fs.rmSync(out, { force: true });
    makensis(tool, path.join(work, "defines.nsh"), defines);
    if (!fs.existsSync(out)) throw new BuildError("makensis ended without writing " + out);
    try {
      if (o.sign) await signFile(out, hookFile, say);
    } catch (e) { fs.rmSync(out, { force: true }); throw e; }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const bytes = fs.readFileSync(out);
  const res = {
    file: out, version: info.version, size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    signed: !!o.sign, test, addresses: info.addresses, template: t.text,
    registry: test ? "HKCU\\" + TEST_KEY + "\\" + o.testTag : "",
  };
  say("  written  : " + out + " (" + Math.round(res.size / 1024) + " KB" + (o.sign ? ", signed" : ", NOT signed") + ")");
  say("  sha256   : " + res.sha256);
  return res;
}

module.exports = { build, inspect, template, render, withMachine, findMakensis, signHook, signature, nsisString, BuildError,
  TOKEN, ADDIN_ID, PRODUCT, TEST_KEY, MANIFEST, SCRIPT, DIST };

if (require.main === module) {
  const args = process.argv.slice(2);
  const after = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const known = ["--sign", "--check", "--app", "--help"];
  const bad = args.find((a, i) => a.startsWith("--") ? !known.includes(a) : args[i - 1] !== "--app");
  (async () => {
    if (bad || args.includes("--help")) {
      console.log("node installer/build.js [--sign [--app <the desktop app's folder>]] [--check]");
      process.exit(bad ? 2 : 0);
    }
    if (args.includes("--check")) {
      const t = template(fs.readFileSync(MANIFEST, "utf8"));
      console.log("Opus Juris Word " + t.info.version + ": the manifest is the hosted add-in's.");
      for (const a of t.info.addresses) console.log("  machine id on " + a.where + ": " + a.address);
      const tool = findMakensis();
      console.log("  makensis : " + (tool.exe || "NOT FOUND (" + tool.seen.join("; ") + ")"));
      process.exit(tool.exe ? 0 : 1);
    }
    await build({ sign: args.includes("--sign"), app: after("--app") });
  })().catch((e) => {
    console.error(e instanceof BuildError ? "Not built. " + e.message : e);
    process.exit(1);
  });
}
