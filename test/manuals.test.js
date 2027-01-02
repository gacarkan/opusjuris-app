"use strict";

// Run with node --test test/manuals.test.js. No browser, server or network is needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const products = ["suite", "mini", "word", "mcp"];
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Evaluate the shipped data scripts together, just as the Manuals page loads them.
const context = vm.createContext({ window: {} });
for (const product of products) {
  const filename = "manuals/" + product + ".js";
  vm.runInContext(read(filename), context, { filename, timeout: 2000, displayErrors: false });
}
const { OJManuals: books, OJTools: directory } = context.window;

function nonempty(value, label) {
  assert.ok(typeof value === "string" && value.trim(), label + " requires text");
}

function pair(value, label) {
  assert.ok(Array.isArray(value) && value.length === 2, label + " requires a heading and detail");
  nonempty(value[0], label + " heading");
  nonempty(value[1], label + " detail");
}

function uniqueSlug(seen, value, label) {
  nonempty(value, label);
  assert.match(value, slug, label);
  assert.ok(!seen.has(value), label + " duplicates " + value);
  seen.add(value);
}

for (const product of products) {
  test(product + " has complete illustrated topics and unique chapter and topic links", () => {
    const chapters = books[product], slugs = new Set(), ids = new Set();
    assert.ok(Array.isArray(chapters) && chapters.length > 0);
    for (const chapter of chapters) {
      uniqueSlug(slugs, chapter.slug, product + " chapter slug");
      const section = product + "/" + chapter.slug;
      nonempty(chapter.title, section + " title");
      nonempty(chapter.intro, section + " intro");
      assert.ok(Array.isArray(chapter.pages) && chapter.pages.length, section + " needs topics");
      for (const page of chapter.pages) {
        uniqueSlug(ids, page.id, section + " topic ID");
        const topic = section + "/" + page.id;
        for (const key of ["title", "where", "lead", "caption", "shot"]) nonempty(page[key], topic + " " + key);
        assert.ok(Array.isArray(page.steps) && page.steps.length, topic + " needs steps");
        page.steps.forEach((step, i) => pair(step, topic + " step " + (i + 1)));
        pair(page.tip, topic + " tip");
        assert.ok(Array.isArray(page.size) && page.size.length === 2 &&
          page.size.every(n => Number.isSafeInteger(n) && n > 0), topic + " needs positive image dimensions");
      }
    }
  });
}

test("Mini has dedicated topics, shared sample screens and Mini navigation paths", () => {
  const pages = books.mini.flatMap(ch => ch.pages);
  const suite = books.suite.flatMap(ch => ch.pages);
  for (const id of ["sign-in-to-your-firm", "use-interactive-help", "sleep-and-wake", "viewer-access",
    "open-and-pin-floating-chat", "reverse-payment", "closed-trust-payout", "find-filter-and-export-a-report"]) {
    assert.ok(pages.some(p => p.id === id), id);
  }
  for (const page of pages) assert.match(page.where, /^(Mini|Web) →/, page.id);
  const installation = "choose-and-install-your-windows-app";
  const miniInstall = pages.find(p => p.id === installation);
  const suiteInstall = suite.find(p => p.id === installation);
  assert.equal(miniInstall.shot, suiteInstall.shot);
  assert.notEqual(miniInstall.title, suiteInstall.title);
  assert.ok(suite.find(p => p.id === "find-an-invoice-or-an-overdue-balance").where.startsWith("Desktop →"));
});

test("only referenced local screenshots are published and PNG dimensions match the page data", () => {
  const dir = path.join(root, "manuals", "screens");
  const files = new Map();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    assert.ok(entry.isFile(), entry.name + " must be a regular file");
    files.set("screens/" + entry.name, entry.name);
  }
  const images = new Map();
  for (const product of products) {
    for (const chapter of books[product]) {
      for (const { shot, size } of chapter.pages) {
        // Require a single local filename and exact casing even on Windows.
        assert.match(shot, /^screens\/[a-z0-9-]+\.png$/);
        assert.ok(files.has(shot), "Missing screenshot " + shot);
        if (!images.has(shot)) {
          const png = fs.readFileSync(path.join(dir, files.get(shot)));
          assert.equal(png.subarray(0, 16).toString("hex"), "89504e470d0a1a0a0000000d49484452", shot);
          images.set(shot, [png.readUInt32BE(16), png.readUInt32BE(20)]);
        }
        assert.deepEqual([...size], images.get(shot), shot);
      }
    }
  }
  assert.deepEqual([...files.keys()].filter(file => !images.has(file)), [], "Unreferenced files would be public");
});

test("MCP directory has distinct tool names, ordered categories and valid audience labels", () => {
  assert.ok(Array.isArray(directory) && directory.length);
  const access = new Map(), last = new Map();
  for (const row of directory) {
    assert.ok(Array.isArray(row) && row.length === 3);
    const [category, name, audience] = row;
    nonempty(category, "Tool category");
    assert.match(name, /^[a-z][a-z0-9_]*$/);
    assert.ok(!access.has(name), "Duplicate MCP tool " + name);
    assert.ok(["member", "suite", "both"].includes(audience), name + " audience");
    assert.ok(!last.has(category) || last.get(category) < name, category + " out of order at " + name);
    last.set(category, name);
    access.set(name, audience);
  }
  assert.equal(access.get("list_my_drafts"), "member");
  assert.equal(access.get("search_tasks"), "suite");
  assert.equal(access.get("validate_citations"), "both");
});

test("production Manuals page loads every guide before the reader and links all products", () => {
  const html = read("manuals/index.html");
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"[^>]*>/gi)];
  assert.deepEqual(scripts.map(m => m[1]), [...products.map(p => p + ".js"), "api-routes.js", "api.js", "guide.js"]);
  for (const [tag] of scripts) assert.ok(/\bdefer\b/.test(tag) && !/\basync\b/.test(tag), tag);
  assert.match(html, /<link\b[^>]*href="guide\.css(?:\?[^"]*)?"/);
  const nav = html.match(/<nav\b[^>]*id="products"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || "";
  assert.deepEqual([...nav.matchAll(/href="#([^"]+)"/g)].map(m => m[1]), [...products, "api"]);
  for (const id of ["query", "chapters", "content", "lightbox"]) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(read(".github/workflows/pages.yml"), /^\s*PUBLISH:[^\r\n]*\bmanuals\b/m);
});

test("portal links reach Manuals from sign-in, account navigation, MCP tools and Word accounts", () => {
  const portal = read("index.html"), member = read("member/index.html");
  assert.match(portal, /<a\b[^>]*class="manuals-link"[^>]*href="manuals\/"/);
  assert.match(portal, /<a\b[^>]*class="nav-item"[^>]*href="manuals\/"/);
  assert.match(portal, /href="manuals\/#mcp"/);
  assert.match(member, /<a\b[^>]*class="manuals-link"[^>]*href="\.\.\/manuals\/"/);
  assert.match(member, /<a\b[^>]*class="link"[^>]*href="\.\.\/manuals\/#mcp"/);
  assert.match(member, /<script\b[^>]*src="word\.js(?:\?[^"]*)?"/);
  assert.match(read("member/word.js"), /href="\.\.\/manuals\/#word"/);
});
