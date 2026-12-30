"use strict";
// What the build wrote: it is current, it holds nothing that is out of the
// product, and the manifest and the two sign-in pages say what they must.
//   node --test "test/word/*.test.js"
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const h = require("./harness");

const word = (rel) => fs.readFileSync(path.join(h.WORD, rel), "utf8");
const served = () => {
  const out = [];
  (function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(js|html|css|xml)$/.test(e.name)) out.push(f); } })(h.WORD);
  return out;
};

test("the built files are what the build makes from the app's sources as they are now", () => {
  const out = execFileSync(process.execPath, [path.join(h.ROOT, "scripts", "build-word.js"), "--check", "--app", h.APP], { encoding: "utf8" });
  assert.match(out, /The built pane is current\./, out);
});

test("a patch that no longer finds its place stops the build and names itself", () => {
  const { applyChange, BuildError } = require(path.join(h.ROOT, "scripts", "build-word.js"));
  assert.strictEqual(applyChange("a(); b(); c();", { name: "no b", find: "b(); " }, "fn"), "a(); c();");
  assert.strictEqual(applyChange("a(); b(); c();", { name: "cut", from: "b();", to: "c();" }, "fn"), "a(); c();");
  assert.throws(() => applyChange("a(); c();", { name: "no b", find: "b(); " }, "wireToa"), (e) => e instanceof BuildError && /patch "no b" in wireToa: expected its text 1 time\(s\), found 0/.test(e.message));
  assert.throws(() => applyChange("b(); b();", { name: "cut", from: "b();", to: "c();" }, "fn"), (e) => e instanceof BuildError && /patch "cut"/.test(e.message));
});

test("nothing that is out of the product is in what is served", () => {
  const pane = word("taskpane.js");
  for (const [re, what] of [
    [/finalize/i, "Finalize"], [/snippet/i, "snippets"], [/sectionDefs|railRow|draftSection|draft-section|sendBack|sync-back/, "sections, draft-section or sync-back"],
    [/hand-?off/i, "the hand-off"], [/\/api\/doc-state/, "the desktop's doc-state"], [/uploaded decision|Add the decision|manual-upload|manual-opinions/, "uploaded opinions"],
    [/attachBtn|fileInput|file-text|addSourceFiles/, "file attachments"], [/External Research|openAppBtn|focus-app|open-statute-library/, "opening the desktop app"],
    [/handshake|__BRIDGE_NONCE__|\/api\/commands|subscribeCommands/, "the bridge handshake or the command subscription"],
    [/useAI:\s*true/, "an AI step in short form"]]) {
    const m = re.exec(pane);
    assert.strictEqual(m, null, "taskpane.js still has " + what + (m ? ": " + pane.slice(Math.max(0, m.index - 80), m.index + 80) : ""));
  }
  for (const f of served()) {
    const text = fs.readFileSync(f, "utf8"), name = path.relative(h.WORD, f);
    assert.doesNotMatch(text, /127\.0\.0\.1|\blocalhost\b/i, name + " names this computer");
    assert.doesNotMatch(text, /Rewrite the (?:passage|text) below|Return ONLY|Return only the|You are an? |You produce |Below is a passage/, name + " holds prompt wording");
    assert.doesNotMatch(text, /sk_live_|sk_test_|eyJhbGciOi|service_role|oj_mcp[ur]_[A-Za-z0-9]{12,}/, name + " holds something that looks like a secret");
  }
  assert.ok(!fs.existsSync(path.join(h.WORD, "lib", "snippet-search.js")));
});

test("the page loads nothing from another site but Office.js from Microsoft's own address", () => {
  for (const page of ["taskpane.html", "signin.html", "signed-in.html"]) {
    const html = word(page);
    const outside = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(outside, page === "signin.html" ? [] : ["https://appsforoffice.microsoft.com/lib/1/hosted/office.js"], page);
  }
  const html = word("taskpane.html");
  const local = [...html.matchAll(/(?:src|href)="([^":]+)"/g)].map((m) => m[1]);
  for (const rel of local) {
    assert.match(rel, /\?v=[0-9a-f]{10}$|\.png$/, rel + " carries a mark of its contents");
    assert.ok(fs.existsSync(path.join(h.WORD, rel.split("?")[0])), rel + " is there");
  }
});

test("the manifest: its own id, the hosted pane, the domains of the sign-in, the Draft button, no snippet command, the shared runtime", () => {
  const m = word("manifest.xml").replace(/<!--[\s\S]*?-->/g, "");
  const id = /<Id>([^<]+)<\/Id>/.exec(m)[1];
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(m, /<DisplayName DefaultValue="Opus Juris Word" \/>/);
  assert.match(m, /<SourceLocation DefaultValue="https:\/\/app\.opusjuris\.com\/word\/taskpane\.html" \/>/);
  assert.match(m, /<bt:Url id="Taskpane\.Url" DefaultValue="https:\/\/app\.opusjuris\.com\/word\/taskpane\.html" \/>/);
  const domains = [...m.matchAll(/<AppDomain>([^<]+)<\/AppDomain>/g)].map((x) => x[1]);
  for (const d of ["https://app.opusjuris.com", "https://api.opusjuris.com", "https://login.microsoftonline.com"]) assert.ok(domains.includes(d), d);
  assert.match(m, /<bt:String id="group\.label" DefaultValue="Opus Juris" \/>/);
  assert.match(m, /<bt:String id="open\.label" DefaultValue="Draft" \/>/);
  assert.deepStrictEqual([...m.matchAll(/<FunctionName>([^<]+)<\/FunctionName>/g)].map((x) => x[1]), ["ctxShortform", "ctxDraft"]);
  assert.doesNotMatch(m, /snippet/i);
  assert.match(m, /<bt:Set Name="SharedRuntime" MinVersion="1\.1" \/>/);
  assert.match(m, /<Runtime resid="Taskpane\.Url" lifetime="long" \/>/);
  for (const size of ["16", "32", "80"]) {
    assert.match(m, new RegExp('DefaultValue="https://app\\.opusjuris\\.com/word/assets/oj-ribbon-' + size + '\\.png"'));
    assert.ok(fs.statSync(path.join(h.WORD, "assets", "oj-ribbon-" + size + ".png")).size > 100);
  }
  assert.doesNotMatch(m, /\{\{|127\.0\.0\.1/);
  // well-formed, as far as a parser here can tell
  const { JSDOM } = require(path.join(h.APP, "node_modules", "jsdom"));
  const doc = new JSDOM(word("manifest.xml"), { contentType: "text/xml" }).window.document;
  assert.strictEqual(doc.documentElement.localName, "OfficeApp");
  assert.strictEqual(doc.getElementsByTagName("parsererror").length, 0);
});

test("the sign-in window's first page sends the request to the server's sign-in and nowhere else", async () => {
  const { JSDOM } = require(path.join(h.APP, "node_modules", "jsdom"));
  const went = async (hash) => {
    let to = null;
    const dom = new JSDOM(word("signin.html").replace("location.replace(", "window.__go("), { url: "https://app.opusjuris.com/word/signin.html" + hash, runScripts: "dangerously",
      beforeParse(w) { w.__go = (u) => { to = u; }; } });
    await h.tick(20);
    const said = dom.window.document.getElementById("say").textContent;
    dom.window.close();
    return { to, said };
  };
  const good = "#client_id=ojc_x&redirect_uri=" + encodeURIComponent("https://app.opusjuris.com/word/signed-in.html") + "&response_type=code&code_challenge=abc&code_challenge_method=S256&state=s1&scope=word";
  const a = await went(good);
  assert.ok(a.to.startsWith("https://api.opusjuris.com/oauth/authorize?client_id=ojc_x&"), a.to);
  assert.match(a.to, /scope=word/);
  // another return address, or a request not for the add-in: nobody is sent anywhere
  assert.strictEqual((await went(good.replace(encodeURIComponent("https://app.opusjuris.com/word/signed-in.html"), encodeURIComponent("https://elsewhere.example/x")))).to, null);
  assert.strictEqual((await went(good.replace("scope=word", "scope=mcp"))).to, null);
  assert.strictEqual((await went(good + "&next=" + encodeURIComponent("https://elsewhere.example"))).to.includes("elsewhere"), false);
  assert.match((await went("")).said, /opens from the Opus Juris pane/);
});

test("the sign-in window's last page hands the code to the pane and takes it off the address", async () => {
  const { JSDOM } = require(path.join(h.APP, "node_modules", "jsdom"));
  let told = null;
  const dom = new JSDOM(word("signed-in.html").replace(/<script src="https:[^"]+"><\/script>/, ""), { url: "https://app.opusjuris.com/word/signed-in.html?code=oj_mcpc_abc&state=s1", runScripts: "dangerously",
    beforeParse(w) { w.Office = { onReady(cb) { cb(); }, context: { ui: { messageParent(m) { told = JSON.parse(m); } } } }; } });
  await h.tick(20);
  assert.deepStrictEqual(told, { code: "oj_mcpc_abc", state: "s1" });
  assert.strictEqual(dom.window.location.search, "");
  dom.window.close();
});
