"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
let browser;
test.before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ||
    (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined) });
});
test.after(async () => browser?.close());

async function fixture(t, legacy = false) {
  const p = await browser.newPage({ viewport: { width: 1480, height: 1250 }, offline: true });
  p.setDefaultTimeout(6000);
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.clock.setFixedTime(new Date("2027-01-01T15:00:00Z"));
  await p.addInitScript(() => {
    sessionStorage.setItem("oj-account-ref", "TEST");
    window.BILLING_CONFIG = { apiBase: location.origin };
    window.supabase = { createClient: () => ({ auth: {
      getSession: async () => ({ data: { session: { access_token: "test-session" } } })
    } }) };
  });
  const clients = ["Harbor Point Supply", "Meridian Fabrication", "Juniper Square",
    "Patton & Reed", "Fairview Storage", "Oak Hollow Partners", "Willow Creek", "Elm Street Trading"];
  const rows = Array.from({ length: 125 }, (_, i) => ({
    case_ref: String(i + 1).padStart(5, "0"), client_name: i < 8 ? clients[i] : "Sample client " + (i+1),
    usd: i > 114 ? 0 : +(240 / (1 + i * .4)).toFixed(2)
  }));
  const other = ["first-draft-analyze","custom-chat-mcp","memo-analyze","snippet-analyze",
    "library-read-mcp","custom-chat-stream","courtlistener-verify","transcript-qa","ai-revise-request",""]
    .map((feature,i) => ({ feature, calls: 80 - i * 7, usd: +(96.5 / (1 + i*.56)).toFixed(2), model: "Example" }));
  const sum = a => a.reduce((s,r) => s + r.usd,0);
  rows.push({ case_ref: "other", usd: sum(other) });
  const day = i => new Date(Date.UTC(2027, 0, 1-i)).toISOString().slice(0,10);
  const series = Array.from({length: 61}, (_, i) => ({day: day(60-i), usd: 4 + 5 * ((i*17) % 11) + (i % 4) * 6}));
  const rate = sum(rows) / sum(series);
  series.forEach(row => { row.usd = +(row.usd * rate).toFixed(2); });
  const usage = {
    tokens: {left: 1000-sum(rows)/50, granted: 1000, used: sum(rows)/50},
    seats: {used: 8, seats: 20},
    month: { total_usd: sum(rows), by_case: rows, by_day: series.slice(-31),
      window_start: day(60)+"T06:00:00Z", on_tokens: true, by_user: [{name:"Taylor May",usd:sum(rows)}],
      case_list_complete: !legacy, other_work: legacy ? undefined : other },
    series_complete: legacy ? undefined : true,
    series: legacy ? Array.from({length: 1000}, () => ({day: day(34), feature:"memo-analyze",case_ref:"other",usd:.01,calls:1})) : series
  };
  if (legacy === "failed") {
    usage.series_complete = false;
    usage.series = usage.month.by_day;
  }
  await p.route("**/*", r => {
    const u = new URL(r.request().url());
    if (u.origin !== "https://portal.example.test") return r.abort();
    if (u.pathname === "/assets/logo.png" && process.env.OPUS_LOGO) return r.fulfill({path:process.env.OPUS_LOGO});
    if (u.pathname === "/api/overview") return r.fulfill({json: {
      ok:true,account:{firm_name:"Meridian Law Group",admin_email:"admin@example.test"},usage
    }});
    if (["/", "/app.js", "/downloads.css", "/downloads.js"].includes(u.pathname))
      return r.fulfill({path:path.join(root, u.pathname === "/" ? "index.html" : u.pathname)});
    return r.abort();
  });
  await p.goto("https://portal.example.test/");
  await p.locator("#bd-list .brow").first().waitFor();
  return p;
}

test("full cases and Other work scroll independently, search preserves totals and People", async t => {
  const p = await fixture(t);
  assert.equal(await p.locator("#bd-list .brow").count(), 125);
  assert.equal(await p.locator("#other-list .brow").count(), 10);
  for (const id of ["bd-list","other-list"])
    assert.ok(await p.locator("#"+id).evaluate(e => e.scrollHeight > e.clientHeight));
  assert.equal(await p.locator("#bd-list").getByText("Other work").count(), 0);
  assert.match(await p.locator("#other-list").innerText(), /First Draft analysis/);
  if (process.env.PORTAL_USAGE_SHOT) await p.screenshot({path:process.env.PORTAL_USAGE_SHOT,fullPage:true});
  const total = await p.locator("#st-usage").innerText();
  const right = await p.locator("#other-list").innerText();
  await p.locator("#bd-search").fill("00125");
  assert.equal(await p.locator("#bd-list .brow").count(), 1);
  assert.match(await p.locator("#bd-list").innerText(), /\$0\.00/);
  await p.locator("#bd-search").fill("MerIdiaN");
  assert.match(await p.locator("#bd-list").innerText(), /Case 00002/);
  await p.locator("#bd-search").fill("zzzz");
  assert.match(await p.locator("#bd-list").innerText(), /No matches/);
  assert.equal(await p.locator("#other-list").innerText(), right);
  assert.equal(await p.locator("#st-usage").innerText(), total);
  await p.getByRole("button",{name:"People",exact:true}).click();
  assert.match(await p.locator("#bd-list").innerText(), /Taylor May/);
  await p.setViewportSize({width:390,height:800});
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
});

for (const legacy of [false, true, "failed"]) test("daily totals override overlapping detail once, legacy=" + legacy, async t => {
  const p = await fixture(t,legacy);
  assert.equal(await p.locator(".cbar").count(),30);
  await p.getByText("90 days",{exact:true}).click();
  if (!legacy) assert.equal(await p.locator(".cbar").count(),61);
  await p.locator("#chart-view [aria-label=Table]").click();
  assert.match(await p.locator("#chart").innerText(),/Dec 31, 2026/);
  assert.match(await p.locator("#chart").innerText(),/Jan 1, 2027/);
  assert.equal((await p.locator("#chart-coverage").innerText()).includes("unavailable"),!!legacy);
  if (legacy) {
    assert.match(await p.locator("#chart").innerText(), /Unavailable/);
    assert.match(await p.locator("#other-list").innerText(),/No further detail/);
  }
});
