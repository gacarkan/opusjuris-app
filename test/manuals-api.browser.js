"use strict";
// OJ_TEST_CHROME=/path/to/chrome node --test test/manuals-api.browser.js
// Use the published reader files locally. No portal sign-in or API traffic.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

if (process.env.OJ_TEST_CHROME) test("Developer API reference, navigation and embedded Help", async t => {
  const {chromium} = require("playwright");
  const browser = await chromium.launch({executablePath:process.env.OJ_TEST_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const root = path.join(__dirname,".."), url = "https://portal.test/manuals/";
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.href === "https://shell.test/") return route.fulfill({contentType:"text/html",body:
      '<iframe width="990" height="710" sandbox="allow-scripts" src="'+url+'#api"></iframe>'});
    if (!u.href.startsWith(url) && u.href !== "https://portal.test/assets/logo.png") return route.abort();
    return route.fulfill({path:path.join(root,u.pathname === "/manuals/" ? "manuals/index.html" : u.pathname)});
  });
  // Exercise the fallback even if the local browser grants clipboard permission.
  await page.addInitScript(() => {
    if (window === top) Object.defineProperty(navigator,"clipboard",{value:undefined});
  });
  const developer = await page.evaluate(html => {
    const doc = new DOMParser().parseFromString(html,"text/html");
    const heading = [...doc.querySelectorAll(".page-head h1")].find(h => h.textContent.trim() === "Developer");
    const link = heading.closest(".page-head").querySelector('a[href="manuals/#api"]');
    return {href:link.getAttribute("href"),label:link.textContent.trim()};
  },fs.readFileSync(path.join(root,"index.html"),"utf8"));
  assert.match(developer.label,/^API Reference\b/);
  await page.goto(new URL(developer.href,"https://portal.test/").href);

  const api = page.locator("#products a").nth(4);
  const articles = page.locator("#content article[data-route]");
  const query = page.locator("#query"), menu = page.locator("#menu");
  const cases = 'article[data-route="GET /cases"]';
  const override = 'article[data-route="PATCH /timesheets/{id}/billing-override"]';
  async function fullDocument() {
    await page.locator(cases).waitFor();
    assert.equal(await api.getAttribute("aria-current"),"page");
    assert.equal(await page.getByRole("link",{name:"Account",exact:true}).count(),0);
    assert.equal(await articles.count(),41);
    const shown = await articles.evaluateAll(nodes => nodes.filter(n => n.getClientRects().length).map(n => n.dataset.route));
    assert.equal(new Set(shown).size,41);
    assert.ok(shown.includes("PATCH /tasks/{id}"));
    assert.deepEqual(shown.sort(), await page.evaluate(() => window.OJApiRoutes.map(r=>r.method+" "+r.path).sort()));
  }
  async function openResult(route,term) {
    const hash = "#"+await page.locator(route).getAttribute("id");
    assert.match(hash,/^#api\//);
    await query.fill(term);
    const results = page.locator("#chapters a");
    assert.ok(await results.count() > 0 && await results.count() < 41, "filtered sidebar");
    await fullDocument();
    await page.locator('#chapters a[href="'+hash+'"]').click();
    await page.waitForURL(url+hash);
    await page.waitForFunction(id => document.activeElement.id === id, hash.slice(1));
    await fullDocument();
    return hash;
  }
  async function copyExample(view) {
    const copy = view.locator(cases+" button[data-copy]").first();
    const expected = await copy.getAttribute("data-copy");
    assert.ok(expected);
    await copy.click();
    await view.locator("#copyDialog[open]").waitFor();
    const field = view.locator("#copyText");
    assert.equal(await field.inputValue(),expected);
    assert.ok(await field.evaluate(n => n.selectionStart === 0 && n.selectionEnd === n.value.length));
    await view.locator("#copyDone").click();
    await view.locator("#copyDialog").waitFor({state:"hidden"});
  }
  await fullDocument();
  assert.equal(await api.getAttribute("href"),"#api");
  assert.equal((await api.innerText()).replace(/\s+/g," "),"API Reference");
  await copyExample(page);
  await query.fill("no_such_api_field_999");
  assert.equal(await page.locator("#chapters a").count(),0);
  await fullDocument();
  const deepLink = await openResult(override,"billing_override_minutes");
  await page.reload();
  await fullDocument();
  assert.equal(page.url(),url+deepLink);
  assert.equal(await page.locator("#chapters a[aria-current]").getAttribute("href"),deepLink);
  assert.ok(await page.locator(override).evaluate(n => {
    const rect = n.getBoundingClientRect();
    return rect.top >= document.querySelector("header").getBoundingClientRect().bottom - 1 && rect.top < innerHeight;
  }), "deep link brings the endpoint into view below the header");
  await page.locator('#products a[href="#mini"]').click();
  await page.locator(".hero").waitFor();
  assert.equal(await articles.count(),0);
  await api.click();
  await fullDocument();
  assert.equal(await query.inputValue(),"");
  for (const width of [1280,1024,881,768,536,390,320]) {
    await page.setViewportSize({width,height:750});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),"overflow at "+width);
    assert.ok(await api.isVisible());
    assert.ok(await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("header a, header button")].filter(b=>b.offsetWidth);
      return buttons.every(b => {
        const rect=b.getBoundingClientRect();
        return rect.left>=0 && rect.right<=innerWidth && rect.bottom<=document.querySelector("header").offsetHeight;
      });
    }),"toolbar at "+width);
  }
  await menu.click();
  assert.equal(await menu.getAttribute("aria-expanded"),"true");
  await openResult(override,"billing_override_minutes");
  assert.equal(await menu.getAttribute("aria-expanded"),"false");
  await page.setViewportSize({width:1280,height:800});
  await page.goto("https://shell.test/");
  const frame = page.frameLocator("iframe");
  await frame.locator(cases).waitFor();
  assert.equal(await frame.locator("article[data-route]").count(),41);
  assert.equal(await frame.getByRole("link",{name:"Account",exact:true}).count(),0);
  await copyExample(frame);
  assert.deepEqual(errors,[]);
});
