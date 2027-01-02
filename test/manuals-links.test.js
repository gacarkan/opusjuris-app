"use strict";

// The products' own help points at pages of the online manuals by address:
//   the Word pane (word/oj-shell.js, served from this project) at the Word manual's chapters,
//   the chat panels (the app's lib/assistant-link/ui, built into the server's widgets) at pages of the MCP manual.
// A chapter or page renamed here would leave those links opening the manual's first page instead. This test
// reads the addresses out of both and holds them to the manuals' data as it is served.
//   OPUS_APP_DIR=C:/dev/agnus-dei node --test test/manuals-links.test.js      (no browser, server or network)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const APP = path.resolve(process.env.OPUS_APP_DIR || path.join(root, "..", "agnus-dei"));
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const context = vm.createContext({ window: {} });
for (const product of ["suite", "word", "mcp"]) vm.runInContext(read("manuals/" + product + ".js"), context, { filename: product + ".js", timeout: 2000 });
const books = JSON.parse(JSON.stringify(context.window.OJManuals));   // plain copies: the data was made in another realm

// every address the manuals page answers, as manuals/guide.js makes them: #book, #book/chapter, #book/chapter/page
const known = new Map();
for (const [book, chapters] of Object.entries(books)) {
  known.set("#" + book, book);
  for (const ch of chapters) {
    known.set("#" + book + "/" + ch.slug, ch.title);
    for (const page of ch.pages) known.set("#" + book + "/" + ch.slug + "/" + page.id, page.title);
  }
}

test("the manuals page reads an address the way these links are written", () => {
  const guide = read("manuals/guide.js");
  assert.match(guide, /const path = `#\$\{key\}\/\$\{ch\.slug\}\/\$\{page\.id\}`/);
  assert.match(guide, /urls\.set\(`#\$\{key\}\/\$\{ch\.slug\}`,item\)/, "a chapter's address opens its first page");
  assert.match(guide, /window\.addEventListener\("hashchange",render\)/);
});

test("the Word pane's help: each row is a chapter of the Word manual, by its address and its title", () => {
  const shell = read("word/oj-shell.js");
  const rows = Array.from(shell.matchAll(/\["([a-z-]+)", "([^"]+)", "[^"]+"\]/g)).map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, books.word.map((c) => [c.slug, c.title]), "the six chapters, in the manual's order, under the manual's titles");
  assert.match(shell, /function tutorialUrl\(chapter\) \{ return OJ\(\)\.config\.site \+ "\/manuals\/#word" \+ \(chapter \? "\/" \+ chapter : ""\); \}/);
  for (const [chapter] of rows) assert.ok(known.has("#word/" + chapter), chapter);
  // opened in the person's browser, never shown in the pane
  assert.match(shell, /OJ\(\)\.openBrowser\(tutorialUrl\(this\.getAttribute\("data-tut"\)\)\)/);
  assert.doesNotMatch(shell, /<iframe/i);
  assert.match(read("word/oj-client.js"), /site: "https:\/\/app\.opusjuris\.com"/);
});

test("the chat panels' help: each panel's tutorial is a page of the MCP manual, under that page's title", { skip: !fs.existsSync(path.join(APP, "lib", "assistant-link", "ui", "kit.js")) && "the app is not beside this project" }, () => {
  const ui = path.join(APP, "lib", "assistant-link", "ui");
  const kit = fs.readFileSync(path.join(ui, "kit.js"), "utf8");
  assert.match(kit, /var TUTORIAL = "https:\/\/app\.opusjuris\.com\/manuals\/", TUTORIAL_BOOK = "mcp";/);
  const found = [];
  for (const file of fs.readdirSync(path.join(ui, "portal")).filter((f) => f.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(ui, "portal", file), "utf8");
    for (const m of src.matchAll(/tutorial: \["([^"]+)", "([^"]+)"\]/g)) found.push([file, m[1], m[2]]);
  }
  assert.ok(found.length >= 3, "the panels with a help button each name a page");
  for (const [file, where, title] of found) {
    assert.ok(known.has("#mcp/" + where), file + ": " + where + " is not a page of the MCP manual");
    assert.equal(known.get("#mcp/" + where), title, file + ": the title shown is the page's own");
    assert.equal(where.split("/").length, 2, file + ": a page, not only a chapter");
  }
});
