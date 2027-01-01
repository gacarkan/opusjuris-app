"use strict";
// What the site publishes (.github/workflows/pages.yml): only the pages and what they load are copied into _site
// and uploaded. The build scripts, the tests, the installer's sources and the read-me are not served. Every entry
// at the top of the repository is named in the workflow as published or as held back, and everything a published
// page loads from this site is itself published.
//   node --test "C:\dev\opusjuris-billing\test\account\*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT } = require("./harness.js");

const YML = fs.readFileSync(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8").replace(/\r\n/g, "\n");
const list = (name) => { const m = new RegExp("^\\s+" + name + ":[ \\t]+(\\S.*)$", "m").exec(YML); assert.ok(m, "pages.yml names " + name); return m[1].trim().split(/\s+/); };
const PUBLISH = list("PUBLISH"), HOLD = list("HOLD");

// The files that are, or could be, committed: what git tracks and what it would take (not what .gitignore leaves out).
function files() {
  let out;
  try { out = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" }); }
  catch (e) { return null; }
  return out.split(/\r?\n/).filter(Boolean);
}
const FILES = files();
const top = () => (FILES ? [...new Set(FILES.map((f) => f.split("/")[0]))] : fs.readdirSync(ROOT).filter((n) => n !== ".git")).sort();

test("the site that is published is these entries, and no other", () => {
  assert.deepStrictEqual([...PUBLISH].sort(), ["CNAME", "agreement", "app.js", "assets", "config.js", "connect", "downloads.css", "downloads.js", "index.html", "join", "manuals", "member", "open", "sign", "word"]);
  assert.deepStrictEqual([...HOLD].sort(), ["README.md", "_config.yml", "installer", "scripts", "test"]);
  // GitHub's own page build publishes the branch as well as the workflow: _config.yml tells it to leave the same entries out
  const cfg = fs.readFileSync(path.join(ROOT, "_config.yml"), "utf8");
  ["README.md", "scripts", "test", "installer"].forEach((e) => assert.match(cfg, new RegExp("^\\s*-\\s*" + e.replace(".", "\\.") + "\\s*$", "m"), e + " is left out by the branch build too"));
  assert.deepStrictEqual(PUBLISH.filter((e) => HOLD.includes(e)), [], "an entry is one or the other");
  [...PUBLISH, ...HOLD].forEach((e) => assert.match(e, /^[A-Za-z0-9_][A-Za-z0-9._-]*$/, e + " is one plain name at the top of the repository"));
  PUBLISH.forEach((e) => assert.ok(fs.existsSync(path.join(ROOT, e)), e + " is there to publish"));
});

test("every entry at the top of the repository is published or held back by name; dot entries are never published", () => {
  const entries = top();
  const dots = entries.filter((e) => e.startsWith(".")), plain = entries.filter((e) => !e.startsWith("."));
  assert.deepStrictEqual(plain.filter((e) => !PUBLISH.includes(e) && !HOLD.includes(e)), [], "pages.yml says of each whether it is published");
  [...PUBLISH, ...HOLD].forEach((e) => assert.ok(plain.includes(e), e + " is named in pages.yml and is at the top of the repository"));
  assert.ok(dots.includes(".github") && dots.includes(".gitignore"));
  assert.deepStrictEqual(PUBLISH.filter((e) => e.startsWith(".")), []);
  for (const held of ["scripts", "test", "installer", "README.md", ".gitignore", ".github", ".git"]) assert.ok(!PUBLISH.includes(held), held + " is not served");
});

test("the workflow uploads _site alone, made of the published entries, and stops at an entry it does not know", () => {
  const steps = YML.slice(YML.indexOf("steps:"));
  // only _site is uploaded: never the repository itself
  const paths = [...steps.matchAll(/^\s+path:\s*(\S+)\s*$/gm)].map((m) => m[1]);
  assert.deepStrictEqual(paths, ["_site"]);
  assert.ok(!/path:\s*["']?\.["']?\s*$/m.test(YML), "the whole repository is not uploaded");
  // _site is made before it is uploaded, from PUBLISH and nothing else
  const gather = steps.indexOf("mkdir _site"), copy = steps.indexOf("cp -R $PUBLISH _site/"), upload = steps.indexOf("actions/upload-pages-artifact");
  assert.ok(gather > 0 && copy > gather && upload > copy, "gathered, then uploaded");
  assert.strictEqual((steps.match(/\bcp\b/g) || []).length, 1, "one copy, of the published entries");
  assert.ok(!/\$HOLD\s+_site|cp[^\n]*\$HOLD/.test(steps), "what is held back is never copied");
  // an entry named in neither list stops the publish before anything is gathered
  const guard = steps.indexOf('for entry in *; do');
  assert.ok(guard > 0 && guard < gather && /case " \$PUBLISH \$HOLD " in/.test(steps) && /exit 1/.test(steps.slice(guard, gather)));
  assert.match(steps, /set -euo pipefail/);
  // as it was: on a push to main, with the Pages permissions and the deploy step
  assert.match(YML, /on:\n  push:\n    branches: \[main\]\n  workflow_dispatch:/);
  assert.match(YML, /actions\/checkout@v4[\s\S]*actions\/configure-pages@v5[\s\S]*actions\/upload-pages-artifact@v3[\s\S]*actions\/deploy-pages@v4/);
});

test("everything a published page loads from this site is published too, and nothing held back is asked for", () => {
  const served = (rel) => PUBLISH.includes(rel.split("/")[0]);
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(dir + "/" + e.name) : [dir + "/" + e.name]));
  const all = PUBLISH.flatMap((e) => (fs.statSync(path.join(ROOT, e)).isDirectory() ? walk(e) : [e]));
  const pages = all.filter((f) => /\.html$/.test(f));
  assert.ok(pages.length >= 8, "the pages are found");
  let checked = 0;
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    for (const m of html.matchAll(/(?:src|href)="([^"#?:]+)(?:[?#][^"]*)?"/g)) {
      const to = path.posix.normalize(path.posix.join(path.posix.dirname(page), m[1])).replace(/\/$/, "");
      if (to.startsWith("..")) continue;                        // above the site: not this site's
      // a folder is its own index.html; the top of the site is the front page
      const file = to === "." || to === "" ? "index.html" : fs.existsSync(path.join(ROOT, to)) && fs.statSync(path.join(ROOT, to)).isDirectory() ? to + "/index.html" : to;
      assert.ok(served(file), page + " loads " + m[1] + ", which is not published");
      assert.ok(fs.existsSync(path.join(ROOT, file)), page + " loads " + m[1] + ", which is not there");
      checked++;
    }
  }
  assert.ok(checked > 40, "the pages' own files were looked at: " + checked);
  // no published file names a path under what is held back
  for (const f of all.filter((x) => /\.(html|js|css|xml)$/.test(x))) {
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.ok(!/(?:src|href|fetch\()\s*=?\s*["'](?:\.\.\/|\/)*(?:scripts|test|installer)\//.test(text), f + " asks for a file that is not published");
  }
  // and no dot file hides inside a published folder (cp -R would take it along)
  if (FILES) assert.deepStrictEqual(FILES.filter((f) => served(f) && f.split("/").some((part) => part.startsWith("."))), []);
});
