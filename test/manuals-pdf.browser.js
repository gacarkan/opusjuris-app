"use strict";
// OJ_TEST_CHROME=/path/to/chrome node --test test/manuals-pdf.browser.js
// Serve the real reader and manual data offline. Stub PDF transfers only.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const http = require("node:http");
const files = {
  suite: "Opus-Juris-User-Manual.pdf",
  mini: "Opus-Juris-Mini-Manual.pdf",
  word: "Opus-Juris-Standalone-Word-Tutorial.pdf",
  mcp: "Opus-Juris-MCP-Tutorial.pdf"
};
const tutorial = "Opus-Juris-Mini-PDF-Tutorial.pdf";

if (process.env.OJ_TEST_CHROME) test("PDF controls, old Suite links and embedded Help", async t => {
  const {chromium} = require("playwright");
  const browser = await chromium.launch({executablePath:process.env.OJ_TEST_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [], requested = [];
  // Chromium's download manager bypasses page.route for <a download>.
  const server = http.createServer((req,res) => {
    if (!req.url.startsWith("/manuals/pdf/")) return res.writeHead(404).end();
    requested.push(req.url);
    res.writeHead(200,{"Content-Type":"application/pdf"}).end("offline transfer fixture");
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:"+server.address().port+"/manuals/";
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.origin === "https://shell.test") return route.fulfill({contentType:"text/html",body:
      '<iframe width="990" height="710" sandbox="allow-scripts" src="' + url + '#mini/mini-pdf-tools"></iframe>'});
    if (!u.href.startsWith(url) && u.pathname !== "/assets/logo.png") return route.abort();
    if (u.pathname.startsWith("/manuals/pdf/")) {
      return route.continue();
    }
    const file = u.pathname === "/manuals/" ? "manuals/index.html" : u.pathname;
    return route.fulfill({path:path.join(__dirname,"..",file)});
  });
  const control = "#manualDownload .pdf-link", extra = ".pdf-tutorial .pdf-link";
  async function download(selector, file) {
    const [item] = await Promise.all([page.waitForEvent("download"),page.locator(selector).click()]);
    assert.equal(item.suggestedFilename(),file);
    assert.equal(item.url(), url+"pdf/"+file);
    assert.equal(await item.failure(),null);
  }
  await page.goto(url);
  for (const [key, file] of Object.entries(files)) {
    await page.locator('#products a[href="#'+key+'"]').click();
    await page.locator('#manualDownload [download="'+file+'"]').waitFor();
    assert.equal(await page.getByRole("link", {name: "Account", exact: true}).count(), 0);
    await download(control,file);
    await page.locator(".hero .button").click();
    await page.locator("article").waitFor();
    assert.equal(await page.locator(control).getAttribute("download"),file);
    assert.equal(await page.locator(extra).count(),0);
  }
  for (const key of ["suite","mini"]) {
    await page.goto(url+"#"+key+"/mini-pdf-tools");
    await page.locator('#manualDownload [download="'+files[key]+'"]').waitFor();
    await download(extra,tutorial);
    await page.locator('a[rel="next"]').click();
    await page.locator(extra).waitFor();
    assert.equal(await page.locator(extra).getAttribute("download"),tutorial);
  }
  for (const width of [1024,881,861,768,536,436,366,320]) {
    await page.setViewportSize({width,height:750});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow at "+width);
    assert.ok(await page.locator(control).isVisible());
    assert.ok(await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("header a, header button")).filter(b=>b.offsetWidth);
      return buttons.every(b=>{
        const rect=b.getBoundingClientRect();
        return rect.left>=0 && rect.right<=innerWidth && rect.bottom<=document.querySelector("header").offsetHeight;
      });
    }), "toolbar at "+width);
  }
  await download(control,files.mini);
  await page.setViewportSize({width:1280,height:800});
  for (const [suffix,slug] of [
    ["","smart-draft"],["/start-a-smart-draft-from-a-case","smart-draft"],
    ["/open-a-new-or-existing-word-document","desktop-word"],
    ["/work-with-a-passage-in-the-word-pane","desktop-word"]
  ]) {
    await page.goto(url+"#suite/word-and-smart-draft"+suffix);
    await page.waitForFunction(expected => document.querySelector("#chapters a[aria-current]")?.hash.startsWith(expected),
      "#suite/"+slug+"/");
    assert.equal(await page.locator(control).getAttribute("download"),files.suite);
  }
  await page.goto("https://shell.test/");
  const frame=page.frameLocator("iframe"), count=requested.length;
  assert.equal(count,7);
  for (const [selector, file] of [[control,files.mini],[extra,tutorial]]) {
    const button=frame.locator(selector);
    assert.equal(await button.innerText(),"Copy PDF link");
    await button.click();
    assert.equal(await frame.locator("#copyText").inputValue(), url+"pdf/"+file);
    assert.match(await frame.locator("#copyLabel").innerText(),/browser/);
    await frame.locator("#copyDone").click();
  }
  await frame.locator("#copy").click();
  assert.doesNotMatch(await frame.locator("#copyLabel").innerText(),/browser/);
  assert.equal(await frame.locator("[download]").count(),0);
  assert.equal(requested.length,count);
  assert.deepEqual(errors,[]);
});
