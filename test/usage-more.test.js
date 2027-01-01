"use strict";
// More on the accounts page's Usage tab (app.js), in jsdom: the daily chart and its table with no data, one day and
// many days, days the server could not give, the cases and people lists and their search, and the work recorded
// with no case number broken out by activity. The back end is stood in for (portal-pages.js) and the clock is
// fixed at 2027-01-01 15:00 UTC: no call leaves this machine.
//   OPUS_APP_DIR=C:/dev/agnus-dei node --test --test-timeout=120000 test/usage-more.test.js
process.env.TZ = "UTC";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openAccounts } = require("./portal-pages.js");

const FIRM = { firm_name: "Meridian Law Group", admin_email: "alex@example.test" };
// day(0) is today on the page's clock, day(1) yesterday, and so on
const day = (back) => new Date(Date.UTC(2027, 0, 1 - back)).toISOString().slice(0, 10);
const words = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const money = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const UNAVAILABLE = "Some daily details are unavailable. The usage total above comes directly from the billing meter.";

// A meter as the server gives it for a firm billed by the month, with nothing used.
function month(more) {
  return Object.assign({ start: day(0).slice(0, 8) + "01", days_left: 30, window_start: null, on_tokens: false, usage_rate: 1, total_usd: 0,
    by_user: [], by_case: [], by_day: [], case_list_complete: true, other_work: [] }, more || {});
}
const usageOf = (mo, series, more) => Object.assign({ month: mo, series: series || [], series_complete: true }, more || {});

async function page(t, usage, more) {
  const h = await openAccounts(Object.assign({ server: (p) => (p === "/api/overview" ? { json: Object.assign({ ok: true, account: FIRM }, usage === undefined ? {} : { usage }) } : null) }, more || {}));
  t.after(() => { assert.deepEqual(h.seen.errors, []); assert.deepEqual(h.seen.other, []); h.close(); });
  h.bars = () => h.all("#chart .cbar");
  h.range = async (n) => { h.click(h.document.querySelector('#chart-range [data-range="' + n + '"]')); await h.settle(3); };
  h.view = async (v) => { h.click(h.document.querySelector('#chart-view [data-view="' + v + '"]')); await h.settle(3); };
  h.table = () => h.all("#chart tbody tr").map((tr) => [...tr.children].map((td) => h.text(td)));
  h.rows = (id) => h.all("#" + id + " .brow").map((r) => [".n", ".a", ".more"].map((s) => r.querySelector(s)).filter(Boolean).map((e) => h.text(e)));
  h.widths = (id) => h.all("#" + id + " .brow .t i").map((i) => i.style.width);
  h.search = async (q) => { h.type("bd-search", q); await h.settle(3); };
  h.people = async () => { h.click(h.document.querySelector('#bd-tabs [data-mode="user"]')); await h.settle(3); };
  h.cases = async () => { h.click(h.document.querySelector('#bd-tabs [data-mode="case"]')); await h.settle(3); };
  return h;
}

// ── no data ──
for (const [what, usage] of [["no usage at all", undefined], ["a null usage", null], ["an empty usage", {}], ["a usage with no meter", { series: [{ day: day(1), usd: 9 }], series_complete: true }]]) {
  test("with " + what + " from the server, every part of the tab says usage is unavailable and no amount is made up", async (t) => {
    const h = await page(t, usage);
    assert.equal(h.text("st-usage"), "n/a");
    assert.equal(h.bars().length, 0);
    assert.equal(h.text("chart-coverage"), UNAVAILABLE);
    assert.equal(h.$("chart").querySelector(".empty"), null);          // not "No usage": nobody knows
    assert.equal(h.text("bd-sub"), "Usage unavailable");
    assert.equal(h.text("bd-list"), "Usage unavailable.");
    assert.equal(h.text("other-total"), "—");
    assert.equal(h.text("other-list"), "Usage unavailable.");
    await h.view("table");
    const rows = h.table();
    assert.equal(rows.length, 31);
    assert.deepEqual(rows[0], [words(day(0)), "Unavailable"]);
    assert.deepEqual(rows[29], [words(day(29)), "Unavailable"]);
    assert.deepEqual(rows[30], ["Available days", "$0.00"]);
    assert.equal(h.$("tab-usage").textContent.includes("$9"), false);
  });
}

test("a firm on tokens whose meter did not answer is still told the tokens it used, and the chart says it has no days", async (t) => {
  const h = await page(t, { tokens: { granted: 100, used: 12.5, left: 87.5 }, seats: { used: 3, seats: 5 } });
  assert.equal(h.text("st-usage"), "12.5 tokens");
  assert.equal(h.text("st-tokens"), "87.5");
  assert.equal(h.text("st-seats"), "3");
  assert.equal(h.text("chart-coverage"), UNAVAILABLE);
  assert.equal(h.text("other-total"), "—");
});

test("a meter with nothing used says no usage, in the chart, the table, the cases and the other work", async (t) => {
  const h = await page(t, usageOf(month()));
  assert.equal(h.text("st-usage"), "$0.00");
  assert.equal(h.bars().length, 0);
  assert.equal(h.text("chart-coverage"), "");
  assert.equal(h.text(h.$("chart").querySelector(".empty")), "No usage in the last 30 days.");
  assert.equal(h.text("bd-sub"), "0 cases · this month");
  assert.equal(h.text("bd-list"), "No usage in this period.");
  assert.equal(h.text("other-total"), "$0.00");
  assert.equal(h.text("other-list"), "No other work in this period.");
  await h.range(7);
  assert.equal(h.text(h.$("chart").querySelector(".empty")), "No usage in the last 7 days.");
  await h.view("table");
  assert.equal(h.text("chart"), "No usage in the last 7 days.");
  assert.equal(h.all("#chart table").length, 0);
  await h.range(90);
  assert.equal(h.text("chart"), "No usage in the last 90 days.");
  await h.people();
  assert.equal(h.text("bd-sub"), "0 people · this month");
  assert.equal(h.text("bd-list"), "No usage in this period.");
});

// ── one day ──
test("one day of usage is one bar, one line of the table, and the total", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 12.5 }), [{ day: day(3), usd: 12.5 }]));
  assert.equal(h.bars().length, 1);
  assert.equal(h.bars()[0].getAttribute("data-i"), "26");               // the fourth bar from the right of thirty
  assert.equal(h.$("chart").querySelector(".empty"), null);
  assert.deepEqual(h.all("#chart .ylab").map((e) => h.text(e)), ["$0", "$5", "$10", "$15"]);
  assert.equal(h.$("chart").querySelector("svg").getAttribute("aria-label"), "Usage by day");
  await h.view("table");
  assert.deepEqual(h.table(), [[words(day(3)), "$12.50"], ["Total, 30 days", "$12.50"]]);
  await h.range(7);
  assert.deepEqual(h.table(), [[words(day(3)), "$12.50"], ["Total, 7 days", "$12.50"]]);
  await h.view("chart");
  assert.equal(h.bars().length, 1);
  assert.equal(h.bars()[0].getAttribute("data-i"), "3");
});

test("a day outside the days shown is not drawn, and the shorter view says there was none", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 40 }), [{ day: day(10), usd: 40 }]));
  assert.equal(h.bars().length, 1);
  await h.range(7);
  assert.equal(h.bars().length, 0);
  assert.equal(h.text(h.$("chart").querySelector(".empty")), "No usage in the last 7 days.");
  await h.range(90);
  assert.equal(h.bars().length, 1);
  assert.equal(h.bars()[0].getAttribute("data-i"), "79");
});

test("today and the first day of each view are inside it, and the day before the first is not", async (t) => {
  const series = [0, 6, 7, 29, 30, 89, 90].map((back) => ({ day: day(back), usd: 1 }));
  const h = await page(t, usageOf(month({ total_usd: 7 }), series.concat([{ day: "2027-01-02", usd: 500 }])));    // and a day that has not come
  assert.equal(h.bars().length, 4);                                      // 0, 6, 7 and 29 days ago
  await h.range(7);
  assert.equal(h.bars().length, 2);
  await h.range(90);
  assert.equal(h.bars().length, 6);
  await h.view("table");
  assert.deepEqual(h.table().map((r) => r[0]), [0, 6, 7, 29, 30, 89].map((b) => words(day(b))).concat(["Total, 90 days"]));
  assert.deepEqual(h.table().pop(), ["Total, 90 days", "$6.00"]);
});

// ── many days ──
test("ninety days of usage: each view draws its own days and the table adds up exactly those", async (t) => {
  const series = Array.from({ length: 120 }, (_, back) => ({ day: day(back), usd: back + 1 }));       // more than the page ever shows
  const sum = (n) => (n * (n + 1)) / 2;
  const h = await page(t, usageOf(month({ total_usd: sum(120) }), series));
  assert.equal(h.bars().length, 30);
  for (const n of [7, 90, 30]) {
    await h.range(n);
    assert.equal(h.bars().length, n);
    assert.deepEqual(h.all("#chart-range .seg.on").map((b) => b.dataset.range), [String(n)]);
    await h.view("table");
    const rows = h.table();
    assert.equal(rows.length, n + 1);
    assert.deepEqual(rows[0], [words(day(0)), "$1.00"]);                  // newest first
    assert.deepEqual(rows[n - 1], [words(day(n - 1)), money(n)]);
    assert.deepEqual(rows[n], ["Total, " + n + " days", money(sum(n))]);
    await h.view("chart");
  }
  assert.equal(h.text("chart-coverage"), "");
  assert.equal(h.text("st-usage"), money(sum(120)));                     // the meter's total, whatever the chart shows
});

test("several rows for one day are one bar and one line, added together", async (t) => {
  const series = [{ day: day(2), usd: 1.25, feature: "memo-analyze" }, { day: day(2), usd: "2.5", feature: "transcript-qa" },
    { day: day(2) + "T23:59:59Z", usd: 0.25 }, { day: day(2), usd: null }, { day: day(2), usd: "a lot" }, { day: day(5), usd: 3 }];
  const h = await page(t, usageOf(month({ total_usd: 7 }), series));
  assert.equal(h.bars().length, 2);
  await h.view("table");
  assert.deepEqual(h.table(), [[words(day(2)), "$4.00"], [words(day(5)), "$3.00"], ["Total, 30 days", "$7.00"]]);
});

test("the taller the day the taller its bar, and a day with nothing has none", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 111 }), [{ day: day(0), usd: 100 }, { day: day(1), usd: 10 }, { day: day(2), usd: 0 }, { day: day(3), usd: 1 }, { day: day(4), usd: 0.001 }]));
  const bars = h.bars().map((b) => [Number(b.getAttribute("data-i")), Number(b.getAttribute("height"))]);
  assert.deepEqual(bars.map((b) => b[0]), [25, 26, 28, 29]);             // none for the day with nothing
  const height = Object.fromEntries(bars);
  assert.ok(height[29] > height[28] && height[28] > height[26] && height[26] >= height[25]);
  assert.equal(height[29], 204);                                         // the whole height of the chart: $100 of a $100 top
  assert.equal(height[25], 2);                                           // a tenth of a cent is still seen
});

// ── a firm on tokens: the days before its tokens began ──
test("days before the firm's tokens began are empty and the table's total says since when", async (t) => {
  const series = Array.from({ length: 90 }, (_, back) => ({ day: day(back), usd: 2 }));
  const mo = month({ on_tokens: true, window_start: day(20) + "T06:00:00Z", total_usd: 42 });
  const h = await page(t, usageOf(mo, series, { tokens: { granted: 10, used: 0.84, left: 9.16 } }));
  assert.equal(h.text("usage-period"), "Since " + words(day(20)) + ", at your firm’s prices.");
  assert.equal(h.text("st-usage-k"), "Usage since " + words(day(20)));
  assert.equal(h.bars().length, 21);                                     // the first day itself and the twenty after
  await h.view("table");
  let rows = h.table();
  assert.equal(rows.length, 22);
  assert.deepEqual(rows[20], [words(day(20)), "$2.00"]);
  assert.deepEqual(rows[21], ["Total since " + words(day(20)), "$42.00"]);
  await h.range(90);
  rows = h.table();
  assert.deepEqual(rows[rows.length - 1], ["Total since " + words(day(20)), "$42.00"]);
  await h.range(7);
  rows = h.table();
  assert.deepEqual(rows[rows.length - 1], ["Total, 7 days", "$14.00"]);  // all seven days are the firm's own
  assert.equal(h.text("chart-coverage"), "");
});

test("a firm not on tokens keeps every day of the series whatever window the meter names", async (t) => {
  const series = Array.from({ length: 30 }, (_, back) => ({ day: day(back), usd: 2 }));
  const h = await page(t, usageOf(month({ on_tokens: false, window_start: day(5) + "T00:00:00Z", total_usd: 60 }), series));
  assert.equal(h.bars().length, 30);
  assert.equal(h.text("usage-period"), "Since the start of the month, at your firm’s prices.");
});

// ── the meter's own days and the series ──
test("a day the meter itself reports replaces the series' figure for it and is never added to it", async (t) => {
  const series = [{ day: day(1), usd: 100 }, { day: day(2), usd: 100 }, { day: day(3), usd: 5 }];
  const mo = month({ total_usd: 11.25, by_day: [{ day: day(1), usd: 6 }, { day: day(2) + "T00:00:00Z", usd: "0.25" }, { day: day(0), usd: 0 }] });
  const h = await page(t, usageOf(mo, series));
  await h.view("table");
  assert.deepEqual(h.table(), [[words(day(1)), "$6.00"], [words(day(2)), "$0.25"], [words(day(3)), "$5.00"], ["Total, 30 days", "$11.25"]]);
});

// ── days the server could not give ──
test("an older server's series cut at a thousand rows: the days it may have lost are marked, never shown as nothing", async (t) => {
  // a thousand rows that all fall forty days back; the meter covers the last thirty days itself
  const cut = Array.from({ length: 1000 }, () => ({ day: day(40), usd: 0.01, case_ref: "other", feature: "memo-analyze", calls: 1 }));
  const recent = Array.from({ length: 31 }, (_, back) => ({ day: day(back), usd: 3 }));
  const mo = month({ on_tokens: true, window_start: day(60) + "T06:00:00Z", total_usd: 500, by_day: recent });
  delete mo.other_work; delete mo.case_list_complete;
  const h = await page(t, { month: mo, series: cut, tokens: { granted: 100, used: 10, left: 90 } });
  assert.equal(h.bars().length, 30);                                     // thirty days: all the meter's own
  assert.equal(h.text("chart-coverage"), "");
  await h.range(90);
  assert.equal(h.text("chart-coverage"), UNAVAILABLE);
  assert.equal(h.bars().length, 31);
  await h.view("table");
  const rows = h.table();
  const lost = rows.filter((r) => r[1] === "Unavailable").map((r) => r[0]);
  // from the last day the cut series reached up to where the meter takes over
  assert.deepEqual(lost, [31, 32, 33, 34, 35, 36, 37, 38, 39, 40].map((b) => words(day(b))));
  assert.deepEqual(rows[rows.length - 1], ["Available days", "$93.00"]);
  assert.equal(rows.some((r) => r[0] === words(day(41))), false);        // before the cut the series was whole: nothing that day
  assert.equal(h.text("st-usage"), "$500.00");
});

test("one row short of a thousand is a whole series: no day is marked", async (t) => {
  const rows = Array.from({ length: 999 }, () => ({ day: day(40), usd: 0.01 }));
  const mo = month({ total_usd: 9.99 });
  const h = await page(t, { month: mo, series: rows });                  // no series_complete: an older server
  await h.range(90);
  assert.equal(h.text("chart-coverage"), "");
  await h.view("table");
  assert.deepEqual(h.table(), [[words(day(40)), "$9.99"], ["Total, 90 days", "$9.99"]]);
});

test("a server that says its series is whole is believed past a thousand rows", async (t) => {
  const rows = Array.from({ length: 1500 }, (_, i) => ({ day: day(40 + (i % 3)), usd: 0.01 }));
  const h = await page(t, usageOf(month({ total_usd: 15 }), rows));
  await h.range(90);
  assert.equal(h.text("chart-coverage"), "");
  assert.equal(h.bars().length, 3);
});

test("when the server could not read the history, the days only the history had are marked and the meter's days stay", async (t) => {
  const recent = Array.from({ length: 31 }, (_, back) => ({ day: day(back), usd: back === 4 ? 0 : 3 }));
  const mo = month({ on_tokens: true, window_start: day(60) + "T06:00:00Z", total_usd: 400, by_day: recent });
  delete mo.other_work;
  const h = await page(t, { month: mo, series: recent, series_complete: false, tokens: { granted: 100, used: 8, left: 92 } });
  assert.equal(h.text("chart-coverage"), "");                            // thirty days: the meter has them all
  assert.equal(h.bars().length, 29);
  await h.range(90);
  assert.equal(h.text("chart-coverage"), UNAVAILABLE);
  await h.view("table");
  const rows = h.table();
  assert.equal(rows.filter((r) => r[1] === "Unavailable").length, 30);   // day 31 back to day 60, the firm's first
  assert.equal(rows.some((r) => r[0] === words(day(61))), false);        // before its tokens began: simply not the firm's
  assert.deepEqual(rows[rows.length - 1], ["Available days", "$90.00"]);
  assert.equal(h.text("other-list").includes("No further detail"), false);
});

test("a server that sends no series at all marks what the meter does not cover", async (t) => {
  const recent = Array.from({ length: 31 }, (_, back) => ({ day: day(back), usd: 1 }));
  const h = await page(t, { month: month({ start: day(45), total_usd: 31, by_day: recent }) });
  assert.equal(h.bars().length, 30);
  assert.equal(h.text("chart-coverage"), "");
  await h.range(90);
  assert.equal(h.text("chart-coverage"), UNAVAILABLE);
  await h.view("table");
  assert.equal(h.table().filter((r) => r[1] === "Unavailable").length, 59);
});

// ── the pointer on the chart ──
test("the pointer over a day names its amount and date, and over a day that is not known says so", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 12.5 }), [{ day: day(0), usd: 12.5 }]));
  const over = (i, n) => h.$("chart").querySelector("svg").dispatchEvent(new h.window.MouseEvent("mousemove", { clientX: 44 + (588 / n) * i + 2, bubbles: true }));
  const tip = () => h.$("chart").querySelector(".tip");
  assert.equal(tip().style.opacity, "0");
  over(29, 30);
  assert.equal(tip().style.opacity, "1");
  assert.equal(h.text(tip()), "$12.50" + words(day(0)));
  over(28, 30);
  assert.equal(h.text(tip()), "$0.00" + words(day(1)));
  h.$("chart").querySelector("svg").dispatchEvent(new h.window.MouseEvent("mouseleave"));
  assert.equal(tip().style.opacity, "0");
  const none = await page(t, {});
  none.$("chart").querySelector("svg").dispatchEvent(new none.window.MouseEvent("mousemove", { clientX: 44 + (588 / 30) * 29 + 2, bubbles: true }));
  assert.equal(none.text(none.$("chart").querySelector(".tip")), "Details unavailable" + words(day(0)));
});

// ── where it went: cases and people ──
const CASES = [{ case_ref: "00001", client_name: "Harbor Point Supply", usd: 240 }, { case_ref: "00002", client_name: "Meridian Fabrication", usd: 60 },
  { case_ref: "00003", usd: 12 }, { case_ref: "00004", client_name: "", usd: 0.6 }, { case_ref: "00005", client_name: "Juniper Square", usd: 0 },
  { case_ref: "other", usd: 30 }];
const PEOPLE = [{ email: "taylor@example.test", name: "Taylor May", usd: 300 }, { email: "sam@example.test", name: "", usd: 42.6 }, { usd: 0 }];

test("the cases are listed with their clients, their amounts and a bar for each one's share", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 342.6, by_case: CASES, by_user: PEOPLE, other_work: [{ feature: "memo-analyze", model: "", usd: 30, calls: 4 }] })));
  assert.deepEqual(h.rows("bd-list"), [["Case 00001 · Harbor Point Supply", "$240.00"], ["Case 00002 · Meridian Fabrication", "$60.00"],
    ["Case 00003", "$12.00"], ["Case 00004", "$0.60"], ["Case 00005 · Juniper Square", "$0.00"]]);
  assert.deepEqual(h.widths("bd-list"), ["100%", "25%", "5%", "1%", "0%"]);        // the smallest amount is still seen; nothing is nothing
  assert.equal(h.text("bd-sub"), "5 cases · this month");
  assert.equal(h.$("bd-search").getAttribute("placeholder"), "Search by case number or client");
  assert.deepEqual(h.all("#bd-tabs button").map((b) => [h.text(b), b.getAttribute("aria-pressed")]), [["Cases", "true"], ["People", "false"]]);
  assert.equal(h.$("bd-list").textContent.toLowerCase().includes("other"), false);  // the work with no case is not a case
});

test("a case list the server could not complete says it shows only the cases with usage", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 300, by_case: CASES.slice(0, 2), case_list_complete: false })));
  assert.equal(h.text("bd-sub"), "2 cases with usage · this month");
  const one = await page(t, usageOf(month({ on_tokens: true, window_start: day(9) + "T00:00:00Z", total_usd: 240, by_case: CASES.slice(0, 1) })));
  assert.equal(one.text("bd-sub"), "1 case · since " + words(day(9)));
});

test("searching the cases finds a number or a client in any letter case, counts what it found, and changes nothing else", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 342.6, by_case: CASES, by_user: PEOPLE, other_work: [{ feature: "memo-analyze", model: "", usd: 30, calls: 4 }] })));
  const total = h.text("st-usage"), other = h.$("other-list").innerHTML;
  await h.search("00003");
  assert.deepEqual(h.rows("bd-list"), [["Case 00003", "$12.00"]]);
  assert.equal(h.text("bd-sub"), "1 of 5 cases · this month");
  assert.deepEqual(h.widths("bd-list"), ["5%"]);                          // its share of the largest case, found or not
  await h.search("  MerIdiaN ");
  assert.deepEqual(h.rows("bd-list"), [["Case 00002 · Meridian Fabrication", "$60.00"]]);
  await h.search("0000");
  assert.equal(h.rows("bd-list").length, 5);
  assert.equal(h.text("bd-sub"), "5 of 5 cases · this month");
  await h.search("zzzz");
  assert.equal(h.text("bd-list"), "No matches. Try another search.");
  assert.equal(h.text("bd-sub"), "0 of 5 cases · this month");
  await h.search("other");
  assert.equal(h.text("bd-list"), "No matches. Try another search.");    // searching never brings the other work in
  await h.search("");
  assert.equal(h.rows("bd-list").length, 5);
  assert.equal(h.text("st-usage"), total);
  assert.equal(h.$("other-list").innerHTML, other);
});

test("People lists each person by name, else address, else Unknown, and changing lists empties the search", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 342.6, by_case: CASES, by_user: PEOPLE })));
  await h.search("harbor");
  assert.equal(h.rows("bd-list").length, 1);
  await h.people();
  assert.equal(h.$("bd-search").value, "");
  assert.deepEqual(h.rows("bd-list"), [["Taylor May", "$300.00"], ["sam@example.test", "$42.60"], ["Unknown", "$0.00"]]);
  assert.equal(h.text("bd-sub"), "3 people · this month");
  assert.equal(h.$("bd-search").getAttribute("placeholder"), "Search people");
  assert.equal(h.$("bd-search").getAttribute("aria-label"), "Search people");
  assert.deepEqual(h.all("#bd-tabs button").map((b) => b.getAttribute("aria-pressed")), ["false", "true"]);
  await h.search("SAM@");
  assert.deepEqual(h.rows("bd-list"), [["sam@example.test", "$42.60"]]);
  assert.equal(h.text("bd-sub"), "1 of 3 people · this month");
  await h.cases();
  assert.equal(h.$("bd-search").value, "");
  assert.equal(h.rows("bd-list").length, 5);
  const one = await page(t, usageOf(month({ total_usd: 300, by_user: PEOPLE.slice(0, 1) })));
  await one.people();
  assert.equal(one.text("bd-sub"), "1 person · this month");
});

// ── work with no case number ──
test("the work with no case number is broken out by activity, each with its requests, and adds up to its total", async (t) => {
  const other = [
    { feature: "first-draft-analyze", model: "", usd: 12, calls: 40 }, { feature: "custom-chat-mcp", model: "", usd: 8, calls: 1234 },
    { feature: "library-read-mcp", model: "", usd: 5, calls: 1 }, { feature: "my_custom-thing", model: "", usd: 3, calls: 2 },
    { feature: "", model: "Model A", usd: 1.5, calls: 3 }, { feature: "", model: "other", usd: 0.5, calls: 0 }, { feature: "", model: "", usd: 0, calls: 7 },
  ];
  const h = await page(t, usageOf(month({ total_usd: 270, by_case: CASES, other_work: other })));
  assert.equal(h.text("other-total"), "$30.00");
  assert.deepEqual(h.rows("other-list"), [
    ["First Draft analysis", "$12.00", "40 requests"], ["Research chat via MCP", "$8.00", "1,234 requests"],
    ["Library reads via MCP", "$5.00", "1 request"], ["My custom thing", "$3.00", "2 requests"],
    ["Unlabeled activity · Model A", "$1.50", "3 requests"], ["Unlabeled activity", "$0.50", "0 requests"], ["Unlabeled activity", "$0.00", "7 requests"]]);
  assert.deepEqual(h.widths("other-list"), ["100%", "67%", "42%", "25%", "13%", "4%", "0%"]);
});

test("every activity the app records has its own plain name", async (t) => {
  const names = { "first-draft-analyze": "First Draft analysis", "auto-draft-run": "Automated drafting", "memo-analyze": "Memo analysis",
    "custom-chat-mcp": "Research chat via MCP", "snippet-analyze": "Snippet analysis", "custom-chat-stream": "Research chat",
    "custom-chat-route": "Research request routing", "library-read-mcp": "Library reads via MCP", "ai-revise-request": "Document revisions",
    "courtlistener-verify": "Citation verification", "transcript-qa": "Transcript questions", "opinion-chat-stream": "Opinion research",
    "case-motions-analyze": "Motion analysis", "case-import-analyze": "Case import analysis" };
  const other = Object.keys(names).map((feature) => ({ feature, model: "Model A", usd: 1, calls: 1 }));
  const h = await page(t, usageOf(month({ total_usd: 14, by_case: [{ case_ref: "other", usd: 14 }], other_work: other })));
  assert.deepEqual(h.rows("other-list").map((r) => r[0]), Object.values(names));
  assert.equal(h.$("other-list").textContent.includes("Model A"), false);    // a named activity does not name its model
});

test("an activity named like something built in is still only a name", async (t) => {
  const other = ["constructor", "toString", "hasOwnProperty", "other", "OTHER", "x"].map((feature) => ({ feature, model: "Model A", usd: 1, calls: 1 }));
  const h = await page(t, usageOf(month({ total_usd: 6, by_case: [{ case_ref: "other", usd: 6 }], other_work: other })));
  assert.deepEqual(h.rows("other-list").map((r) => r[0]),
    ["Constructor", "ToString", "HasOwnProperty", "Unlabeled activity · Model A", "OTHER", "X"]);
});

test("amounts with no case number under any of its three spellings are one total, and are never listed as cases", async (t) => {
  const by_case = [{ case_ref: "other", usd: 4 }, { case_ref: null, usd: 1 }, { case_ref: "", usd: 2 }, { usd: 0.5 }, { case_ref: "00001", usd: 9 }];
  const h = await page(t, usageOf(month({ total_usd: 16.5, by_case, other_work: [{ feature: "memo-analyze", model: "", usd: 7.5, calls: 3 }] })));
  assert.equal(h.text("other-total"), "$7.50");
  assert.deepEqual(h.rows("bd-list"), [["Case 00001", "$9.00"]]);
  assert.deepEqual(h.rows("other-list"), [["Memo analysis", "$7.50", "3 requests"]]);
});

test("with no amount outside the cases there is no other work, whatever detail rides along", async (t) => {
  const h = await page(t, usageOf(month({ total_usd: 9, by_case: [{ case_ref: "00001", usd: 9 }], other_work: [{ feature: "memo-analyze", model: "", usd: 7.5, calls: 3 }] })));
  assert.equal(h.text("other-total"), "$0.00");
  assert.equal(h.text("other-list"), "No other work in this period.");
});

test("detail that adds up to less than the total shows the rest as a line of its own, past a cent or two of rounding", async (t) => {
  const three = (a) => [{ feature: "memo-analyze", model: "", usd: a, calls: 1 }, { feature: "transcript-qa", model: "", usd: 2, calls: 1 }, { feature: "", model: "Model A", usd: 1, calls: 1 }];
  const at = (total, rows) => page(t, usageOf(month({ total_usd: total, by_case: [{ case_ref: "other", usd: total }], other_work: rows })));
  let h = await at(10, three(3));                                        // $6.00 of $10.00 is accounted for
  assert.deepEqual(h.rows("other-list").pop(), ["No further detail available", "$4.00", "The server returned only part of the activity."]);
  assert.equal(h.rows("other-list").length, 4);
  assert.deepEqual(h.widths("other-list"), ["75%", "50%", "25%", "100%"]);
  assert.equal(h.text("other-total"), "$10.00");
  h = await at(6.02, three(3));                                          // three rows may round two cents apart
  assert.equal(h.rows("other-list").length, 3);
  h = await at(6.03, three(3));
  assert.deepEqual(h.rows("other-list").pop(), ["No further detail available", "$0.03", "The server returned only part of the activity."]);
  h = await at(5, []);                                                   // a total and no detail at all
  assert.deepEqual(h.rows("other-list"), [["No further detail available", "$5.00", "The server returned only part of the activity."]]);
});

test("detail that adds up to more than the total is not shown: the person is asked to refresh", async (t) => {
  const rows = [{ feature: "memo-analyze", model: "", usd: 8, calls: 1 }, { feature: "transcript-qa", model: "", usd: 4, calls: 1 }];
  const at = (total) => page(t, usageOf(month({ total_usd: total, by_case: [{ case_ref: "other", usd: total }], other_work: rows })));
  let h = await at(10);
  assert.equal(h.text("other-list"), "The detail has changed. Refresh to load the latest breakdown.");
  assert.equal(h.rows("other-list").length, 0);
  assert.equal(h.text("other-total"), "$10.00");
  h = await at(11.99);                                                   // a cent over is rounding
  assert.equal(h.rows("other-list").length, 2);
  h = await at(11.98);
  assert.equal(h.text("other-list"), "The detail has changed. Refresh to load the latest breakdown.");
});

test("an older server with no breakdown: the other work is gathered from the series, its own rows and the firm's window only", async (t) => {
  const series = [
    { day: day(1), case_ref: "other", feature: "memo-analyze", model: "Model A", usd: 2, calls: 2 },
    { day: day(2), case_ref: "other", feature: "memo-analyze", model: "Model B", usd: 1, calls: 1 },
    { day: day(2), case_ref: "other", feature: "other", model: "Model A", usd: 1.5, calls: 3 },
    { day: day(3), case_ref: "other", feature: "other", model: "Model B", usd: 0.5, calls: 1 },
    { day: day(3), case_ref: "00001", feature: "memo-analyze", model: "Model A", usd: 50, calls: 9 },           // a case's work is not other work
    { day: day(3), case_ref: "", feature: "transcript-qa", model: "Model A", usd: 70, calls: 9 },                // only rows the series calls other
    { day: day(12), case_ref: "other", feature: "transcript-qa", model: "Model A", usd: 90, calls: 9 },          // before the tokens began
  ];
  const mo = month({ on_tokens: true, window_start: day(10) + "T00:00:00Z", total_usd: 55, by_case: [{ case_ref: "00001", usd: 50 }, { case_ref: "other", usd: 5 }] });
  delete mo.other_work;
  const h = await page(t, { month: mo, series, tokens: { granted: 10, used: 1.1, left: 8.9 } });
  assert.equal(h.text("other-total"), "$5.00");
  assert.deepEqual(h.rows("other-list"), [["Memo analysis", "$3.00", "3 requests"], ["Unlabeled activity · Model A", "$1.50", "3 requests"],
    ["Unlabeled activity · Model B", "$0.50", "1 request"]]);
});

// ── names that come from outside are text ──
test("markup in a client's name, a person's name, a case number or an activity is shown as text and runs nothing", async (t) => {
  const evil = '<img src=x onerror="window.pwned=1"><script>window.pwned=2</script>"\'>&amp;';
  const mo = month({ total_usd: 30,
    by_case: [{ case_ref: "00001", client_name: evil, usd: 10 }, { case_ref: evil, client_name: "Plain", usd: 5 }, { case_ref: "other", usd: 15 }],
    by_user: [{ name: evil, email: "x@example.test", usd: 20 }, { email: evil, usd: 10 }],
    other_work: [{ feature: evil, model: evil, usd: 10, calls: 1 }, { feature: "", model: evil, usd: 5, calls: 1 }] });
  const h = await page(t, usageOf(mo, [{ day: evil, usd: 3 }, { day: day(1), usd: evil }]));
  const clean = () => {
    assert.equal(h.all("#tab-usage img, #tab-usage script, #tab-usage iframe").length, 0);
    assert.equal(h.window.pwned, undefined);
  };
  clean();
  assert.equal(h.rows("bd-list")[0][0], "Case 00001 · " + evil);
  assert.equal(h.rows("bd-list")[1][0], "Case " + evil + " · Plain");
  assert.equal(h.all("#bd-list .n")[0].getAttribute("title"), "Case 00001 · " + evil);
  assert.equal(h.rows("other-list")[1][0], "Unlabeled activity · " + evil);
  assert.equal(h.all("#other-list .n")[1].getAttribute("title"), "Unlabeled activity · " + evil);
  await h.search("<img");
  assert.equal(h.rows("bd-list").length, 2);
  clean();
  await h.people();
  assert.deepEqual(h.rows("bd-list").map((r) => r[0]), [evil, evil]);
  clean();
  await h.view("table");
  clean();
});
