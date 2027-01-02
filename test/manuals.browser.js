"use strict";
// To run locally, provide Playwright and set OJ_TEST_CHROME to a Chromium executable.
// All requests, including those from the sandboxed Help frame, use local fixtures.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

if (process.env.OJ_TEST_CHROME) test("read Mini in a browser and a sandboxed app frame", async t => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({executablePath: process.env.OJ_TEST_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1300, height: 820}});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("requestfailed", req => errors.push(req.url()));
  page.setDefaultTimeout(5000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "host.test") {
      return route.fulfill({contentType: "text/html", body:
        '<script>window.signals=[];addEventListener("message",e=>signals.push(e.data))</script>' +
        '<iframe width="1200" height="760" sandbox="allow-scripts" src="https://manuals.test/manuals/#mini"></iframe>'});
    }
    if (url.hostname !== "manuals.test") return route.abort();
    const file = url.pathname === "/manuals/" ? "manuals/index.html" : url.pathname;
    return route.fulfill({path: path.join(__dirname, "..", file)});
  });
  await page.goto("https://manuals.test/manuals/");
  await page.locator('#products a[href="#mini"]').click();
  await page.getByRole("heading", {name: "Mini", exact: true}).waitFor();
  assert.equal(await page.locator("h1").innerText(), "Mini");
  assert.equal(await page.locator("#account").getAttribute("href"), "../");
  await page.locator(".hero .button").click();
  const topics = await page.evaluate(() => window.OJManuals.mini.flatMap(ch =>
    ch.pages.map(p => ({hash: "#mini/"+ch.slug+"/"+p.id, title: p.title}))));
  for (const {hash, title} of topics) {
    await page.waitForFunction(h => document.querySelector("#chapters a[aria-current]")?.hash === h &&
      document.querySelector("article img")?.naturalWidth, hash);
    assert.equal(await page.locator("h1").textContent(), title);
    assert.equal(await page.locator("#chapters a[aria-current]").getAttribute("href"), hash);
    await page.locator('a[rel="next"]').evaluate(a => a.click());
  }
  await page.locator(".hero").waitFor();
  for (const width of [760, 320]) {
    await page.setViewportSize({width, height: 720});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator("#menu").click();
    await page.locator("#query").fill("viewer");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#query").inputValue(), "");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#navigation").isVisible(), false);
  }
  await page.setViewportSize({width: 1300, height: 820});
  await page.goto("https://host.test/");
  await page.waitForFunction(() => window.signals.length);
  const frame = page.frameLocator("iframe");
  assert.equal(await frame.locator("#account").isVisible(), false);
  await frame.locator("#query").fill("reverse payment");
  await frame.locator("#query").press("Enter");
  await frame.locator("article").waitFor();
  assert.equal(await frame.locator("h1").innerText(), "Reverse an invoice payment");
  await frame.locator("#enlarge").click();
  await frame.locator("#big").click();
  await frame.locator("#fit").click();
  await frame.locator("#close").click();
  await frame.locator("#copy").click();
  assert.match(await frame.locator("#copyText").inputValue(), /#mini\/invoices\/reverse-payment$/);
  await frame.locator("#copyDone").click();
  await frame.locator('#products a[href="#suite"]').click();
  await frame.locator(".hero").waitFor();
  assert.equal(await frame.locator("h1").innerText(), "Full Suite");
  assert.deepEqual(await page.evaluate(() => window.signals), ["opus-manual-ready"]);
  assert.deepEqual(errors, []);
});
