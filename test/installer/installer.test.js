"use strict";
// The installer of Opus Juris Word (installer/build.js, installer/opus-juris-word.nsi).
//
//   node --test "test/installer/*.test.js"
//
// First what the build makes of the manifest: the version it reads, the machine
// id on every address that loads the pane, and what it refuses to build from.
//
// Then a real install, by the TEST build only: it installs under a folder of
// this test's (OJ_INSTALLER_TEST_ROOT, or the temporary folder) and writes its
// registry values under HKCU\Software\OpusJurisWordInstallerTest\<tag>, with
// its own TEMP. Word's developer add-ins key, the real "Installed apps" entry
// and %LOCALAPPDATA%\Opus Juris Word are read before and after and must be
// untouched. The folder and the registry key are removed at the end. These
// tests are skipped where makensis is not on the computer.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const B = require(path.join(ROOT, "installer", "build.js"));
const APP = path.resolve(process.env.OPUS_APP_DIR || path.join(ROOT, "..", "agnus-dei"));
const SOURCE = fs.readFileSync(B.MANIFEST, "utf8");
const PANE = "https://app.opusjuris.com/word/taskpane.html";
const ID = "0F8FAD5B-D9CB-469F-A165-70867728950E";

// ── helpers ───────────────────────────────────────────────────────────────

// The pane's own rule for reading the id from its address (machineFromAddress in word/oj-client.js).
function paneReads(address) {
  const src = fs.readFileSync(path.join(ROOT, "word", "oj-client.js"), "utf8");
  const m = /var m = (\/.+\/)\.exec\(String\(window\.location\.search \|\| ""\) \+ String\(window\.location\.hash \|\| ""\)\)/.exec(src);
  assert.ok(m, "machineFromAddress in oj-client.js no longer reads the address the way this test knows");
  const re = new RegExp(m[1].slice(1, -1));
  const u = new URL(address);
  const got = re.exec(u.search + u.hash);
  return got ? got[1] : "";
}
const unxml = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&");
// Every address of the pane's page in a manifest, found without the build's own reading of it.
function paneAddresses(xml) {
  const plain = xml.replace(/<!--[\s\S]*?-->/g, "");
  return [...plain.matchAll(/="(https:\/\/[^"]*\/word\/taskpane\.html[^"]*)"/g)].map((m) => unxml(m[1]));
}
// Throws unless the text is well-formed XML; returns the root element's name.
function parseXml(text, file) {
  let dom = null;
  try { dom = require(path.join(APP, "node_modules", "@xmldom", "xmldom")); } catch (_) { /* the desktop app is not beside this project */ }
  if (dom) {
    const errors = [];
    const doc = new dom.DOMParser({ errorHandler: { warning() {}, error: (e) => errors.push(e), fatalError: (e) => errors.push(e) } }).parseFromString(text, "text/xml");
    assert.deepStrictEqual(errors, [], "the manifest is not well-formed XML");
    return doc.documentElement.nodeName;
  }
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "([xml](Get-Content -Raw -LiteralPath $env:OJ_XML)).DocumentElement.Name"],
    { encoding: "utf8", env: Object.assign({}, process.env, { OJ_XML: file }) });
  assert.strictEqual(r.status, 0, "the manifest is not well-formed XML: " + r.stderr);
  return r.stdout.trim();
}
function changed(from, to) {
  assert.ok(SOURCE.includes(from), "the manifest no longer has: " + from);
  return SOURCE.replace(from, to);
}
const refused = (xml, re) => assert.throws(() => B.template(xml), (e) => e instanceof B.BuildError && re.test(e.message));

// ── the manifest ──────────────────────────────────────────────────────────

test("the installer's version is the manifest's", () => {
  const m = B.inspect(SOURCE);
  assert.strictEqual(m.version, /<Version>([^<]+)<\/Version>/.exec(SOURCE)[1]);
  assert.match(m.version4, /^\d+\.\d+\.\d+\.\d+$/);
  assert.strictEqual(B.inspect(changed("<Version>1.0.0.0</Version>", "<Version>2.3</Version>")).version, "2.3");
  assert.strictEqual(B.inspect(changed("<Version>1.0.0.0</Version>", "<Version>2.3</Version>")).version4, "2.3.0.0");
  refused(changed("<Version>1.0.0.0</Version>", "<Version>1.0-beta</Version>"), /Version is 1\.0-beta/);
  refused(changed("<Version>1.0.0.0</Version>", "<Version>1.0.0.70000</Version>"), /Version/);
});

test("the machine id is put on every address that loads the pane, and on nothing else", () => {
  const out = B.withMachine(SOURCE, ID);
  const addresses = paneAddresses(out);
  assert.ok(addresses.length >= 2, "the manifest has the SourceLocation and the shared runtime's address");
  assert.strictEqual(addresses.length, paneAddresses(SOURCE).length);
  for (const a of addresses) assert.strictEqual(a, PANE + "?machine=" + ID);
  assert.ok(!out.includes(B.TOKEN));
  // Nothing else changed: taking the id back out gives the manifest as it was.
  assert.strictEqual(out.split("?machine=" + ID).join(""), SOURCE);
  assert.strictEqual(parseXml(out, B.MANIFEST), "OfficeApp");
  // What the ribbon button, the commands and the shared runtime load is one address, the one that was changed.
  const resids = new Set([...SOURCE.matchAll(/<(?:Runtime|FunctionFile|SourceLocation) resid="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(resids.size >= 1);
  for (const r of resids) assert.ok(out.includes('<bt:Url id="' + r + '" DefaultValue="' + PANE + "?machine=" + ID + '"'), r);
});

test("the pane reads the id from the address as Word opens it", () => {
  for (const a of paneAddresses(B.withMachine(SOURCE, ID))) {
    assert.strictEqual(paneReads(a), ID);
    assert.strictEqual(paneReads(a + "&_host_Info=Word$Win32$16.01$en-US$$$$0"), ID, "with what Word adds to the address");
    assert.strictEqual(paneReads(a + "#x=1"), ID);
  }
  assert.strictEqual(paneReads(PANE), "", "without the installer there is none on the address");
});

test("a second page address, a query, a fragment and an override all get the id; another link does not", () => {
  // A FunctionFile of its own, on the same page.
  let xml = changed('<FunctionFile resid="Taskpane.Url" />', '<FunctionFile resid="Commands.Url" />');
  xml = xml.replace('<bt:Urls>', '<bt:Urls>\n        <bt:Url id="Commands.Url" DefaultValue="' + PANE + '" />\n        <bt:Url id="Help.Url" DefaultValue="https://www.opusjuris.com/help" />');
  let t = B.template(xml);
  assert.strictEqual(t.count, 3);
  assert.deepStrictEqual(t.info.addresses.map((a) => a.where).sort(), ["SourceLocation", "Url Commands.Url", "Url Taskpane.Url"]);
  assert.ok(t.text.includes('<bt:Url id="Help.Url" DefaultValue="https://www.opusjuris.com/help" />'));
  // A name that has no address is a mistake in the manifest, not something to install.
  refused(changed('<FunctionFile resid="Taskpane.Url" />', '<FunctionFile resid="Commands.Url" />'), /"Commands\.Url" \(resid\) but has no bt:Url/);

  // A query and a fragment already on the address.
  xml = SOURCE.split('"' + PANE + '"').join('"' + PANE + '?v=2&amp;x=a#top"');
  const out = B.withMachine(xml, ID);
  for (const a of paneAddresses(out)) { assert.strictEqual(a, PANE + "?v=2&x=a&machine=" + ID + "#top"); assert.strictEqual(paneReads(a), ID); }
  assert.ok(out.includes('"' + PANE + "?v=2&amp;x=a&amp;machine=" + ID + '#top"'), "the & stays written as XML");
  parseXml(out, B.MANIFEST);

  // Another language's address of the same page.
  xml = changed('<SourceLocation DefaultValue="' + PANE + '" />', '<SourceLocation DefaultValue="' + PANE + '">\n      <Override Locale="tr-TR" Value="' + PANE + '?l=tr" />\n    </SourceLocation>');
  t = B.template(xml);
  assert.strictEqual(t.count, 3);
  assert.ok(B.render(t.text, ID).includes('<Override Locale="tr-TR" Value="' + PANE + "?l=tr&amp;machine=" + ID + '" />'));

  // The installer reads plain ASCII: a letter outside it is written as its number.
  t = B.template(changed('DefaultValue="Open Opus Juris Word."', 'DefaultValue="Opus Juris Word\u2019\u00fc a\u00e7."'));
  assert.ok(!/[^\x00-\x7F]/.test(t.text));
  assert.ok(t.text.includes('DefaultValue="Opus Juris Word&#x2019;&#xFC; a&#xE7;."'));
  parseXml(B.render(t.text, ID), B.MANIFEST);
});

test("only an id the pane takes is written", () => {
  const t = B.template(SOURCE).text;
  for (const bad of ["", "short", "has space in it 0123456789", "x".repeat(129), 'a"b<c>0123456789012345']) assert.throws(() => B.render(t, bad), B.BuildError, bad);
  assert.ok(B.render(t, "Abc_def-0123456789xyz").includes("?machine=Abc_def-0123456789xyz"));
});

test("a manifest that is not the hosted add-in's is refused", () => {
  // The desktop app's bridge add-in: a template, served from the person's own computer.
  const desktop = SOURCE.replace(/<Id>[^<]+<\/Id>/, "<Id>{{ID}}</Id>").split("https://app.opusjuris.com/word").join("{{BASE}}");
  refused(desktop, /\{\{\.\.\.\}\} place to fill in/);
  refused(SOURCE.split("https://app.opusjuris.com/word").join("https://localhost:47823"), /not the hosted pane|names this computer/);
  refused(changed("a0fe8217-d716-43bd-88ed-e2dcb3588e28", "11111111-2222-3333-4444-555555555555"), /Id is 11111111.*not Opus Juris Word's/);
  refused(SOURCE.split(PANE).join("https://example.com/word/taskpane.html"), /not the hosted pane/);
  refused(SOURCE.split(PANE).join("https://app.opusjuris.com/word/other.html"), /not the hosted pane/);
  refused(changed('<DisplayName DefaultValue="Opus Juris Word" />', '<DisplayName DefaultValue="Opus Juris" />'), /DisplayName is Opus Juris, not Opus Juris Word/);
  refused(changed('xsi:type="TaskPaneApp"', 'xsi:type="MailApp"'), /not a task pane add-in/);
  refused(changed('<Host Name="Document" />', '<Host Name="Workbook" />'), /not for Word/);
  refused(SOURCE.split('"' + PANE + '"').join('"' + PANE + '?machine=0123456789abcdef0123"'), /already carries a machine id/);
  refused(changed('<bt:Url id="Taskpane.Url" DefaultValue="' + PANE + '" />', '<bt:Url id="Taskpane.Url" DefaultValue="http://127.0.0.1:8080/word/taskpane.html" />'), /not the hosted pane|names this computer/);
  refused("<html></html>", /not an Office add-in/);
  // An address in a comment is not an address of the manifest.
  assert.strictEqual(B.template(changed("<Hosts>", '<!-- <SourceLocation DefaultValue="https://localhost:1/x" /> --><Hosts>')).count, 2);
});

test("settings are written into the installer's script as text, never as script", () => {
  assert.strictEqual(B.nsisString("C:\\a b\\c"), '"C:\\a b\\c"');
  assert.strictEqual(B.nsisString('say "hi" for $5'), '"say $\\"hi$\\" for $$5"');
  assert.throws(() => B.nsisString("a\nb"), B.BuildError);
});

test("without makensis the build says where it looked and downloads nothing", () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "oj-no-nsis-"));
  try {
    const got = B.findMakensis({ LOCALAPPDATA: empty });
    assert.strictEqual(got.exe, "");
    assert.match(got.seen.join("\n"), /electron-builder.*not there/);
    const bad = B.findMakensis({ MAKENSIS: path.join(empty, "makensis.exe") });
    assert.strictEqual(bad.exe, "");
  } finally { fs.rmSync(empty, { recursive: true, force: true }); }
});

test("signing uses the desktop app's own hook", { skip: !fs.existsSync(path.join(APP, "package.json")) && "the desktop app is not beside this project" }, () => {
  const hook = B.signHook(APP);
  const named = JSON.parse(fs.readFileSync(path.join(APP, "package.json"), "utf8")).build.win.signtoolOptions.sign;
  assert.strictEqual(hook, path.resolve(APP, named));
  assert.throws(() => B.signHook(path.join(os.tmpdir(), "no-such-app-" + process.pid)), B.BuildError);
});

// ── a real install, in a place of the test's own ──────────────────────────

const TOOL = B.findMakensis();
const BASE = path.resolve(process.env.OJ_INSTALLER_TEST_ROOT || path.join(os.tmpdir(), "oj-word-installer-test"));
const TEST_KEY = "HKCU\\" + B.TEST_KEY;
const REAL_WEF = "HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\Developer";
const REAL_UNINSTALL = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Opus Juris Word";
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");

function reg(args) { return spawnSync("reg.exe", args, { encoding: "utf8", windowsHide: true }); }
// The values of a key, name to data; null when there is no such key.
function regValues(key) {
  const r = reg(["query", key]);
  if (r.status !== 0) return null;
  const out = {};
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^ {4}(.+?) {4}(REG_\w+) {4}(.*)$/.exec(line);
    if (m) out[m[1]] = m[3];
  }
  return out;
}
function mine(key) { assert.ok(key.startsWith(TEST_KEY + "\\"), "not a key of this test: " + key); return key; }
function regSet(key, name, data) { assert.strictEqual(reg(["add", mine(key), "/v", name, "/t", "REG_SZ", "/d", data, "/f"]).status, 0); }
function regRemove(key) {
  reg(["delete", mine(key), "/f"]);
  const left = reg(["query", TEST_KEY]);
  if (left.status === 0 && !left.stdout.split(/\r?\n/).some((l) => l.trim().toUpperCase().startsWith("HKEY_CURRENT_USER\\SOFTWARE\\OPUSJURISWORDINSTALLERTEST\\"))) reg(["delete", TEST_KEY, "/f"]);
}
// What must not change: Word's own key, the real entry in "Installed apps", the real folders.
function realProfile() {
  return {
    wef: reg(["query", REAL_WEF]).stdout,
    uninstall: reg(["query", REAL_UNINSTALL]).stdout,
    folder: fs.existsSync(path.join(LOCAL, "Opus Juris Word")),
    kept: fs.existsSync(path.join(LOCAL, "Opus Juris")),
  };
}
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  for (;;) {
    if (fn()) return;
    if (Date.now() > end) throw new Error("timed out waiting for " + what);
    await new Promise((r) => setTimeout(r, 100));
  }
}

let seq = 0;
function sandbox() {
  const tag = "t" + process.pid + "-" + (++seq);
  const root = path.join(BASE, tag);
  const s = {
    tag, root, key: TEST_KEY + "\\" + tag,
    dir: path.join(root, "Opus Juris Word"), keep: path.join(root, "Opus Juris", "Word", "machine.id"), tmp: path.join(root, "tmp"),
  };
  s.manifest = path.join(s.dir, "manifest.xml");
  s.wef = s.key + "\\WEF\\Developer";
  s.uninstallKey = s.key + "\\Uninstall\\Opus Juris Word";
  fs.mkdirSync(s.tmp, { recursive: true });
  s.env = Object.assign({}, process.env, { TEMP: s.tmp, TMP: s.tmp });
  s.run = (exe, args) => spawnSync(exe, args || ["/S"], { windowsHide: true, env: s.env });
  s.id = () => fs.readFileSync(path.join(s.dir, "machine.id"), "utf8");
  s.uninstall = async () => {
    assert.strictEqual(s.run(path.join(s.dir, "uninstall.exe")).status, 0);
    await until(() => !fs.existsSync(s.dir) && regValues(s.uninstallKey) === null, 30000, "the uninstall to end");
  };
  s.remove = async () => {
    regRemove(s.key);
    for (let i = 0; ; i++) {
      try { fs.rmSync(root, { recursive: true, force: true }); break; } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 200)); }
    }
    try { fs.rmdirSync(BASE); } catch (_) { /* another run's folder is still there */ }
  };
  return s;
}

const needsMakensis = { skip: !TOOL.exe && "makensis is not on this computer" };

test("install, install again, update, uninstall and reinstall, by the test build", needsMakensis, async (t) => {
  const before = realProfile();
  const s = sandbox();
  t.after(() => s.remove());
  const built = await B.build({ testRoot: s.root, testTag: s.tag, quiet: true });
  assert.match(path.basename(built.file), /^OpusJurisWord-Setup-\d[\d.]*-TEST\.exe$/);
  let first = "";

  await t.test("a first install writes the manifest with a new machine id, the id and the uninstaller", () => {
    assert.strictEqual(s.run(built.file).status, 0);
    assert.deepStrictEqual(fs.readdirSync(s.dir).sort(), ["machine.id", "manifest.xml", "uninstall.exe"]);
    first = s.id();
    assert.match(first, /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/, "a GUID");
    assert.strictEqual(fs.readFileSync(s.keep, "utf8"), first, "the copy an uninstall leaves");
    const xml = fs.readFileSync(s.manifest, "utf8");
    assert.strictEqual(xml, B.render(built.template, first), "byte for byte what the build says it writes");
    assert.strictEqual(xml, B.withMachine(SOURCE, first));
    assert.strictEqual(parseXml(xml, s.manifest), "OfficeApp");
    const addresses = paneAddresses(xml);
    assert.ok(addresses.length >= 2);
    for (const a of addresses) { assert.strictEqual(a, PANE + "?machine=" + first); assert.strictEqual(paneReads(a), first); }
  });

  await t.test("Word is told by a value whose name and data are the manifest's path, and Installed apps has its entry", () => {
    assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
    const u = regValues(s.uninstallKey);
    assert.strictEqual(u.DisplayName, "Opus Juris Word");
    assert.strictEqual(u.DisplayVersion, built.version);
    assert.strictEqual(u.Publisher, "Opus Juris");
    assert.strictEqual(u.UninstallString, '"' + path.join(s.dir, "uninstall.exe") + '"');
    assert.strictEqual(u.QuietUninstallString, '"' + path.join(s.dir, "uninstall.exe") + '" /S');
    assert.strictEqual(u.InstallLocation, s.dir);
    assert.strictEqual(u.ManifestPath, s.manifest);
    assert.strictEqual(u.NoModify, "0x1");
    assert.strictEqual(u.NoRepair, "0x1");
    assert.ok(fs.existsSync(u.DisplayIcon), "the icon is the uninstaller's own");
    assert.ok(parseInt(u.EstimatedSize, 16) > 0);
  });

  await t.test("installing again keeps the machine id", () => {
    assert.strictEqual(s.run(built.file).status, 0);
    assert.strictEqual(s.id(), first);
    assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, first));
    assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
    assert.deepStrictEqual(fs.readdirSync(s.dir).sort(), ["machine.id", "manifest.xml", "uninstall.exe"]);
  });

  await t.test("installing over an older manifest replaces it and keeps the machine id", () => {
    fs.writeFileSync(s.manifest, "<OfficeApp><Version>0.9.0.0</Version></OfficeApp>");
    assert.strictEqual(s.run(built.file).status, 0);
    assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, first));
    assert.strictEqual(s.id(), first);
  });

  await t.test("the place is fixed, and a value left by an install elsewhere is dropped", () => {
    const old = path.join(s.root, "old place", "manifest.xml");
    regSet(s.wef, old, old);
    regSet(s.uninstallKey, "ManifestPath", old);
    const elsewhere = path.join(s.root, "elsewhere");
    assert.strictEqual(s.run(built.file, ["/S", "/D=" + elsewhere]).status, 0);
    assert.ok(!fs.existsSync(elsewhere), "/D= does not move the install");
    assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
    assert.strictEqual(regValues(s.uninstallKey).ManifestPath, s.manifest);
  });

  await t.test("uninstall removes the folder and both registry entries, and leaves only the copy of the id", async () => {
    await s.uninstall();
    assert.ok(!fs.existsSync(s.dir));
    assert.deepStrictEqual(regValues(s.wef), {}, "Word's value is gone");
    assert.strictEqual(regValues(s.uninstallKey), null);
    assert.strictEqual(fs.readFileSync(s.keep, "utf8"), first);
  });

  await t.test("installing after an uninstall is the same computer", () => {
    assert.strictEqual(s.run(built.file).status, 0);
    assert.strictEqual(s.id(), first);
    assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, first));
    assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
  });

  await t.test("an id put there by hand is kept when the pane would take it, and replaced when it would not", () => {
    const given = "Abc_def-0123456789xyz";
    fs.writeFileSync(path.join(s.dir, "machine.id"), given + "\r\n");
    assert.strictEqual(s.run(built.file).status, 0);
    assert.strictEqual(s.id(), given);
    assert.strictEqual(fs.readFileSync(s.keep, "utf8"), given);
    assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, given));

    for (const bad of ["short", "has a space 0123456789abc", "x".repeat(130), ""]) {
      fs.writeFileSync(path.join(s.dir, "machine.id"), bad);
      fs.writeFileSync(s.keep, bad);
      assert.strictEqual(s.run(built.file).status, 0);
      assert.match(s.id(), /^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/, JSON.stringify(bad));
      assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, s.id()));
    }
  });

  await t.test("an install that cannot write the manifest fails, says so by its exit code, and Word is not told", async () => {
    await s.uninstall();
    fs.mkdirSync(path.join(s.manifest, "in the way"), { recursive: true });
    const r = s.run(built.file);
    assert.strictEqual(r.status, 2);
    assert.deepStrictEqual(regValues(s.wef), {});
    assert.strictEqual(regValues(s.uninstallKey), null);
    assert.ok(!fs.existsSync(path.join(s.dir, "manifest.xml.new")));
    fs.rmSync(s.manifest, { recursive: true, force: true });
    assert.strictEqual(s.run(built.file).status, 0);
    assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
    await s.uninstall();
  });

  assert.deepStrictEqual(realProfile(), before, "Word's own key, the real Installed apps entry and the real folders are untouched");
});

test("the two-pass build carries an uninstaller made beforehand, and it uninstalls", needsMakensis, async (t) => {
  const before = realProfile();
  const s = sandbox();
  t.after(() => s.remove());
  const built = await B.build({ testRoot: s.root, testTag: s.tag, twoPass: true, quiet: true });
  assert.deepStrictEqual(fs.readdirSync(path.dirname(built.file)), [path.basename(built.file)], "the build leaves only the installer");
  assert.strictEqual(s.run(built.file).status, 0);
  assert.deepStrictEqual(fs.readdirSync(s.dir).sort(), ["machine.id", "manifest.xml", "uninstall.exe"]);
  const id = s.id();
  assert.strictEqual(fs.readFileSync(s.manifest, "utf8"), B.render(built.template, id));
  assert.deepStrictEqual(regValues(s.wef), { [s.manifest]: s.manifest });
  await s.uninstall();
  assert.deepStrictEqual(regValues(s.wef), {});
  assert.strictEqual(fs.readFileSync(s.keep, "utf8"), id);
  assert.deepStrictEqual(realProfile(), before);
});

test("--sign signs the uninstaller first, and a file the hook left unsigned stops the build", needsMakensis, async (t) => {
  const s = sandbox();
  t.after(() => s.remove());
  // A hook that signs nothing, as the desktop's does when its settings are missing.
  const hook = path.join(s.root, "hook.js"), seen = path.join(s.root, "seen.txt");
  fs.writeFileSync(hook, "module.exports = async (c) => { require('fs').appendFileSync(" + JSON.stringify(seen) + ", require('path').basename(c.path) + '\\n'); };");
  await assert.rejects(B.build({ testRoot: s.root, testTag: s.tag, sign: true, signHookFile: hook, quiet: true }), (e) => e instanceof B.BuildError && /__uninstaller\.exe is not signed \(Windows says: NotSigned\)/.test(e.message));
  assert.deepStrictEqual(fs.readFileSync(seen, "utf8").trim().split("\n"), ["OpusJurisWord-Setup-" + B.inspect(SOURCE).version + "-TEST.__uninstaller.exe"]);
  assert.ok(!fs.existsSync(path.join(s.root, "build")) || fs.readdirSync(path.join(s.root, "build")).length === 0, "no installer is left from a build that was not signed");
  await assert.rejects(B.build({ testRoot: s.root, testTag: s.tag, sign: true, quiet: true }), /A test build is never signed/);
  await assert.rejects(B.build({ testRoot: s.root, quiet: true }), /needs both testRoot and testTag/);
});
