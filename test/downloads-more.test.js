"use strict";
// More on the Download tab (downloads.js, and where app.js, member/member.js and member/word.js open it), in jsdom:
// what each kind of account sees, signed and unsigned builds, an empty catalog, the catalog service failing, a person
// with no product, the links that must never be shown, and names that come from outside. The sign-in service, the
// back end, the installer feed and the public archive are stood in for (portal-pages.js): no call leaves this machine.
//   OPUS_APP_DIR=C:/dev/agnus-dei node --test --test-timeout=120000 test/downloads-more.test.js
process.env.TZ = "UTC";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPanel, openAccounts, openMember, installer, CATALOG, FEED, CDN, RELEASES } = require("./portal-pages.js");
const { world, wordServer } = require("./account/word-server.js");

const NONE = "No release available";
const DENIED = "Download access could not be verified. Sign in again.";
const UNREADABLE = "Could not read installer information. Please refresh.";
const FROM_ARCHIVE = "The live feed is unavailable. Showing publisher-labeled releases from the public archive. Signatures have not been checked.";
const feedOf = (files, more) => () => ({ json: Object.assign({ ok: true, files }, more || {}) });
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const firmUrls = () => CATALOG().filter((f) => f.product !== "word").map((f) => f.url);
const wordUrls = () => CATALOG().filter((f) => f.product === "word").map((f) => f.url);
const clean = (t, h) => t.after(() => { assert.deepEqual(h.seen.errors, []); assert.deepEqual(h.seen.other, []); h.close(); });

// ── the panel: what each account is shown ──
test("a firm account is shown Desktop and Mini, each with its signed and its unsigned build, and never Word", async (t) => {
  const h = await openPanel({ account: "firm" }); clean(t, h);
  assert.deepEqual(h.cards(), {
    "Opus Juris Desktop": {
      Alpha: { badge: "Signed", version: "v4.5.14", info: "Dec 23, 2026 · 148.0 MB", href: CDN + "Opus-Juris-Setup-4.5.14.exe" },
      Beta: { badge: "Unsigned", version: "v4.5.15", info: "Dec 31, 2026 · 147.3 MB", href: CDN + "Opus-Juris-Setup-4.5.15.exe" } },
    "Opus Juris Mini": {
      Alpha: { badge: "Signed", version: "v1.4.0", info: "Dec 23, 2026 · 96.0 MB", href: CDN + "Opus-Juris-Mini-Setup-1.4.0.exe" },
      Beta: { badge: "Unsigned", version: "v1.4.1", info: "Dec 31, 2026 · 50.0 MB", href: CDN + "Opus-Juris-Mini-Setup-1.4.1.exe" } },
  });
  assert.deepEqual(h.links(), firmUrls());
  assert.equal(h.root.textContent.includes("Word"), false);
  assert.equal(h.status(), "");
  assert.equal(h.text(h.root.querySelector("h1")), "Download");
});

test("a Word account is shown Word alone, whatever else the feed sends", async (t) => {
  const h = await openPanel({ account: "word", ref: undefined }); clean(t, h);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
  assert.deepEqual(h.links(), wordUrls());
  assert.equal(/Desktop|Mini/.test(h.root.textContent), false);
  assert.deepEqual(h.seen.feed[0].body, { account: "word" });     // no firm code rides with a Word request
});

test("the cards keep their order and rows whatever order the feed lists the files in", async (t) => {
  const h = await openPanel({ feed: feedOf(CATALOG().reverse()) }); clean(t, h);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Desktop", "Opus Juris Mini"]);
  assert.deepEqual(h.links(), firmUrls());
  for (const card of Object.values(h.cards())) assert.deepEqual(Object.keys(card), ["Alpha", "Beta"]);
});

test("the signed build is marked Signed and the unsigned one Unsigned, and only the unsigned button is the quiet one", async (t) => {
  const h = await openPanel({}); clean(t, h);
  const lines = h.all(".dl-line", h.root);
  assert.equal(lines.length, 4);
  lines.forEach((line, i) => {
    const signed = i % 2 === 0, badge = line.querySelector(".dl-badge"), a = line.querySelector("a");
    assert.equal(h.text(line.querySelector("strong")), signed ? "Alpha" : "Beta");
    assert.equal(h.text(badge), signed ? "Signed" : "Unsigned");
    assert.equal(badge.classList.contains("dl-alpha"), signed);
    assert.equal(badge.classList.contains("dl-beta"), !signed);
    assert.equal(a.classList.contains("quiet"), !signed);
    assert.equal(a.getAttribute("aria-label"), "Download Opus Juris " + (i < 2 ? "Desktop" : "Mini") + (signed ? " Alpha, Signed" : " Beta, Unsigned"));
  });
  assert.match(h.text(h.root.querySelector(".dl-note")), /^Alpha installers contain an embedded signature\. .* Beta installers are unsigned and may trigger a Windows warning\.$/);
});

test("a build is never shown under the other channel's row", async (t) => {
  // only unsigned builds exist: the Signed rows stay empty rather than borrow one
  const h = await openPanel({ feed: feedOf(CATALOG().filter((f) => f.channel === "beta")) }); clean(t, h);
  const cards = h.cards();
  for (const name of ["Opus Juris Desktop", "Opus Juris Mini"]) {
    assert.equal(cards[name].Alpha, NONE);
    assert.equal(cards[name].Beta.badge, "Unsigned");
  }
  assert.deepEqual(h.links(), firmUrls().filter((u) => /4\.5\.15|1\.4\.1/.test(u)));
});

test("a download link opens nothing with it: no referrer, no opener, no new window, and it names the file", async (t) => {
  const h = await openPanel({}); clean(t, h);
  const links = h.all(".dl-line a", h.root);
  assert.equal(links.length, 4);
  links.forEach((a, i) => {
    assert.equal(a.getAttribute("rel"), "noopener noreferrer");
    assert.equal(a.referrerPolicy, "no-referrer");
    assert.equal(a.hasAttribute("target"), false);
    assert.equal(a.getAttribute("title"), firmUrls()[i].slice(CDN.length));
    assert.equal(h.text(a), "Download .exe");
    assert.equal(a.protocol, "https:");
  });
});

test("the feed is asked once, with the person's own sign-in, the account and the firm code, and nothing else is called", async (t) => {
  const h = await openPanel({ account: "firm", ref: "TEST", session: { email: "robin@example.test" } }); clean(t, h);
  assert.equal(h.seen.feed.length, 1);
  const { url, init, body } = h.seen.feed[0];
  assert.equal(url, FEED);
  assert.equal(init.method, "POST");
  assert.deepEqual({ ...init.headers }, { Authorization: "Bearer tok-robin@example.test", "Content-Type": "application/json" });
  assert.deepEqual(body, { account: "firm", ref: "TEST" });
  assert.equal(init.credentials, "omit");
  assert.equal(init.referrerPolicy, "no-referrer");
  assert.equal(init.cache, "no-store");
  assert.equal(init.redirect, "error");
  assert.deepEqual(h.seen.archive, []);
  assert.deepEqual(h.seen.calls, []);
});

test("an account that is not the firm's is never shown the firm's installers", async (t) => {
  for (const account of ["mcp", "FIRM", "Firm ", "", undefined, null, "desktop"]) {
    const h = await openPanel({ account: null }); clean(t, h);
    await h.show(account, "TEST");
    assert.equal(/Desktop|Mini/.test(h.root.textContent), false, String(account));
    assert.equal(h.links().some((u) => !/Word/.test(u)), false, String(account));
    assert.equal(h.seen.feed[0].body.account, account === undefined ? undefined : account);   // the service is told what was asked and decides
  }
});

// ── the version, the day and the size ──
test("the day is the release's day in UTC, and the size is shown only when it is a real one", async (t) => {
  const sizes = [[148 * 1048576, " · 148.0 MB"], [1048576, " · 1.0 MB"], [52429, " · 0.1 MB"], [1, " · 0.0 MB"], [0, ""], [-5, ""], [NaN, ""],
    [Infinity, ""], ["155189248", ""], [null, ""], [undefined, ""]];
  for (const [size, shown] of sizes) {
    const h = await openPanel({ feed: feedOf([installer("desktop", "alpha", "4.5.14", { size })]) }); clean(t, h);
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha.info, "Dec 23, 2026" + shown, String(size));
  }
  const days = [["2026-12-23", "Dec 23, 2026"], ["2026-12-23T23:59:59Z", "Dec 23, 2026"], ["2026-12-23T23:30:00-05:00", "Dec 24, 2026"],
    ["2026-12-24T00:30:00+14:00", "Dec 23, 2026"], ["2027-01-01T00:00:00.000Z", "Jan 1, 2027"]];
  for (const [published, shown] of days) {
    const h = await openPanel({ feed: feedOf([installer("desktop", "alpha", "4.5.14", { published, size: 0 })]) }); clean(t, h);
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha.info, shown, published);
  }
});

test("of two builds of one product and channel, the one released last is the one shown", async (t) => {
  const older = installer("desktop", "alpha", "4.6.0", { published: "2026-11-01T00:00:00Z" });
  const newer = installer("desktop", "alpha", "4.5.14", { published: "2026-12-23T00:00:00Z" });       // a lower number, released later
  for (const files of [[older, newer], [newer, older]]) {
    const h = await openPanel({ feed: feedOf(files) }); clean(t, h);
    assert.deepEqual(h.links(), [newer.url]);
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha.version, "v4.5.14");
  }
});

test("a prerelease version and each file name the products have had are read", async (t) => {
  const named = [
    ["Acarkan-Law-Opus-Juris-Setup-4.5.14.exe", "desktop", "4.5.14"], ["Opus-Juris-Setup-4.5.15-beta.2.exe", "desktop", "4.5.15-beta.2"],
    ["OpusJuris-Setup-4.6.0+build.7.exe", "desktop", "4.6.0+build.7"], ["Opus-Juris-Desktop-Setup-4.6.1.exe", "desktop", "4.6.1"],
    ["Opus-Juris-Mini-Setup-1.4.0.exe", "mini", "1.4.0"], ["OpusJurisMini-Setup-1.4.2.exe", "mini", "1.4.2"],
    ["OpusJurisWord-Setup-1.3.0.exe", "word", "1.3.0"], ["opus-juris-word-setup-1.3.2.EXE", "word", "1.3.2"],
  ];
  for (const [name, product, version] of named) {
    const h = await openPanel({ account: null, feed: feedOf([{ product, channel: "beta", name, version, size: 0, published: "2026-12-23", url: CDN + name }]) }); clean(t, h);
    await h.show(product === "word" ? "word" : "firm", "TEST");
    assert.deepEqual(h.links(), [CDN + name], name);
    assert.equal(h.root.querySelector(".dl-info b").textContent, "v" + version);
  }
});

// ── an empty catalog, and part of one ──
test("an empty catalog shows every row with no release and no link", async (t) => {
  for (const account of ["firm", "word"]) {
    const h = await openPanel({ account, feed: feedOf([]) }); clean(t, h);
    const cards = h.cards();
    assert.deepEqual(Object.keys(cards), account === "firm" ? ["Opus Juris Desktop", "Opus Juris Mini"] : ["Opus Juris Word"]);
    for (const card of Object.values(cards)) assert.deepEqual(card, { Alpha: NONE, Beta: NONE });
    assert.deepEqual(h.links(), []);
    assert.equal(h.all("a", h.root).length, 0);
    assert.equal(h.status(), "");
    assert.equal(h.root.querySelector("button").disabled, false);
    assert.deepEqual(h.seen.archive, []);                        // nothing released is not a feed that is down
  }
});

test("a catalog with one build shows that one and says the rest are not available", async (t) => {
  const only = installer("mini", "beta", "1.4.1");
  const h = await openPanel({ feed: feedOf([only]) }); clean(t, h);
  const cards = h.cards();
  assert.deepEqual(cards["Opus Juris Desktop"], { Alpha: NONE, Beta: NONE });
  assert.equal(cards["Opus Juris Mini"].Alpha, NONE);
  assert.equal(cards["Opus Juris Mini"].Beta.href, only.url);
  assert.deepEqual(h.links(), [only.url]);
});

test("a catalog the service could check only in part says so above what it shows", async (t) => {
  const h = await openPanel({ feed: feedOf([installer("desktop", "alpha", "4.5.14")], { partial: true }) }); clean(t, h);
  assert.equal(h.status(), "Some releases could not be checked. Refresh to try again.");
  assert.equal(h.links().length, 1);
  for (const partial of [false, undefined, null, 0, ""]) {
    const whole = await openPanel({ feed: feedOf([installer("desktop", "alpha", "4.5.14")], { partial }) }); clean(t, whole);
    assert.equal(whole.status(), "");
  }
});

// ── links that must never be shown ──
const good = () => installer("desktop", "alpha", "4.5.14");
const NAME = "Opus-Juris-Setup-4.5.14.exe";
const NEVER = [
  ["a plain http address", { url: "http://release-assets.githubusercontent.com/" + NAME }],
  ["a script address", { url: "javascript:alert(1)//release-assets.githubusercontent.com/" + NAME }],
  ["a data address", { url: "data:text/html,<script>alert(1)</script>" }],
  ["a file on this computer", { url: "file:///C:/Windows/System32/cmd.exe" }],
  ["another site", { url: "https://downloads.example.test/" + NAME }],
  ["a site named to look like the release store", { url: "https://release-assets.githubusercontent.com.example.test/" + NAME }],
  ["a host under the release store's name", { url: "https://evil.release-assets.githubusercontent.com/" + NAME }],
  ["the release store as a path of another site", { url: "https://example.test/release-assets.githubusercontent.com/" + NAME }],
  ["the release store after an @", { url: "https://release-assets.githubusercontent.com@example.test/" + NAME }],
  ["a user name in the address", { url: "https://someone@release-assets.githubusercontent.com/" + NAME }],
  ["a password in the address", { url: "https://someone:secret@release-assets.githubusercontent.com/" + NAME }],
  ["another port", { url: "https://release-assets.githubusercontent.com:8443/" + NAME }],
  ["the public repository's address from the private feed", { url: RELEASES + "v4.5.14/" + NAME }],
  ["github.com itself", { url: "https://github.com/someone/else/releases/download/v1/" + NAME }],
  ["an address with no scheme", { url: "//release-assets.githubusercontent.com/" + NAME }],
  ["a bare file name", { url: NAME }],
  ["no address", { url: "" }], ["a null address", { url: null }], ["a missing address", { url: undefined }], ["a number for an address", { url: 7 }],
  ["a file that is no installer", { name: "readme.txt" }],
  ["an installer of another kind", { name: "Opus-Juris-Setup-4.5.14.msi" }],
  ["an installer name with more after it", { name: NAME + ".lnk" }],
  ["an installer name with a folder before it", { name: "../" + NAME }],
  ["an installer name with a line after it", { name: NAME + "\n" }],
  ["another product's name", { name: "Notepad-Setup-4.5.14.exe" }],
  ["a name with no version", { name: "Opus-Juris-Setup-latest.exe", version: "latest" }],
  ["a name with half a version", { name: "Opus-Juris-Setup-4.5.exe", version: "4.5" }],
  ["a name carrying markup", { name: "Opus-Juris-Setup-4.5.14<img src=x>.exe" }],
  ["no name", { name: null }], ["a list for a name", { name: [NAME] }],
  ["a version the name does not carry", { version: "4.5.15" }], ["no version", { version: undefined }], ["a number for a version", { version: 4.5 }],
  ["Mini's file named as Desktop's", { name: "Opus-Juris-Mini-Setup-4.5.14.exe" }],
  ["a product the file name does not say", { product: "mini" }],
  ["a product in capitals", { product: "Desktop" }], ["no product", { product: undefined }],
  ["a channel that is neither", { channel: "stable" }], ["a channel in capitals", { channel: "Alpha" }], ["no channel", { channel: "" }],
  ["a null channel", { channel: null }], ["a channel with a space", { channel: "alpha " }],
  ["a day that is no day", { published: "soon" }], ["no day", { published: "" }], ["a null day", { published: null }], ["a missing day", { published: undefined }],
];
for (const [what, change] of NEVER) {
  test("never shown: " + what, async (t) => {
    const bad = Object.assign(good(), change);
    const rest = CATALOG().filter((f) => !(f.product === "desktop" && f.channel === "alpha"));
    const h = await openPanel({ feed: feedOf([bad, ...rest]) }); clean(t, h);
    // the rest of the catalog is still shown, and the bad one's own row says there is none
    assert.deepEqual(h.links(), rest.filter((f) => f.product !== "word").map((f) => f.url));
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha, NONE);
    const html = h.root.innerHTML;
    if (typeof change.url === "string" && change.url.length > 20) assert.equal(html.includes(change.url), false);
    assert.equal(h.all("img, script, iframe", h.root).length, 0);
    assert.equal(h.status(), "");
  });
}

test("never shown: an entry that is no file at all, and it takes nothing else down with it", async (t) => {
  for (const junk of [null, undefined, "Opus-Juris-Setup-4.5.14.exe", 7, true, [], [CDN + NAME], {}, { url: CDN + NAME }]) {
    const h = await openPanel({ feed: feedOf([junk, ...CATALOG()]) }); clean(t, h);
    assert.deepEqual(h.links(), firmUrls(), JSON.stringify(junk));
  }
});

test("never shown: another account's product, even when the feed sends it first and newest", async (t) => {
  const word = installer("word", "alpha", "9.9.9", { published: "2027-01-01T00:00:00Z" });
  const desktop = installer("desktop", "alpha", "9.9.9", { published: "2027-01-01T00:00:00Z" });
  let h = await openPanel({ account: "firm", feed: feedOf([word, ...CATALOG().filter((f) => f.product !== "word")]) }); clean(t, h);
  assert.equal(h.links().includes(word.url), false);
  assert.deepEqual(h.links(), firmUrls());
  h = await openPanel({ account: "word", feed: feedOf([desktop, installer("mini", "beta", "9.9.9")]) }); clean(t, h);
  assert.deepEqual(h.links(), []);
  assert.deepEqual(h.cards(), { "Opus Juris Word": { Alpha: NONE, Beta: NONE } });
});

test("each of the release store's three hosts is taken, with a signed address kept whole", async (t) => {
  for (const host of ["release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com"]) {
    const url = "https://" + host + "/github-production-release-asset/1/2?X-Amz-Signature=abc123&response-content-disposition=attachment%3B%20filename%3D" + NAME + "&a=1";
    const h = await openPanel({ feed: feedOf([Object.assign(good(), { url })]) }); clean(t, h);
    assert.deepEqual(h.links(), [url], host);
  }
});

// ── names that come from outside are text ──
test("markup in anything the feed sends is never made into the page", async (t) => {
  const evil = '"><img src=x onerror="window.pwned=1"><script>window.pwned=1</script>';
  const files = [
    Object.assign(good(), { url: CDN + NAME + "?x=" + evil, label: evil, notes: evil, size: evil }),
    Object.assign(installer("mini", "beta", "1.4.1"), { url: "https://objects.githubusercontent.com/" + evil }),
  ];
  const h = await openPanel({ feed: () => ({ json: { ok: true, files, partial: evil, message: evil } }) }); clean(t, h);
  assert.equal(h.all("img, script, iframe, svg", h.root).length, 0);
  assert.equal(h.window.pwned, undefined);
  assert.equal(h.links().length, 2);
  for (const a of h.all("a", h.root)) {
    assert.equal(a.hostname.endsWith(".githubusercontent.com"), true);
    assert.equal(a.protocol, "https:");
    assert.equal(a.children.length, 0);
  }
  assert.equal(h.status(), "Some releases could not be checked. Refresh to try again.");      // its own words, never the feed's
});

// ── the catalog service failing ──
for (const status of [401, 403]) {
  test("a feed that answers " + status + " says access could not be verified and never falls back to the public archive", async (t) => {
    const h = await openPanel({ feed: () => ({ status, json: { ok: false, error: "<b>no</b>" } }) }); clean(t, h);
    assert.equal(h.status(), DENIED);
    assert.deepEqual(h.cards(), {});
    assert.deepEqual(h.links(), []);
    assert.deepEqual(h.seen.archive, []);
    assert.equal(h.root.querySelector(".dl-note"), null);
    assert.equal(h.root.querySelector("button").disabled, false);   // the person can try again
  });
}

for (const [what, answer] of [["not ok", { ok: false, files: CATALOG() }], ["no list of files", { ok: true }], ["files that are no list", { ok: true, files: { 0: installer("desktop", "alpha", "4.5.14") } }],
  ["a null list", { ok: true, files: null }], ["an error with the files", { ok: false, error: "down", files: [] }]]) {
  test("a feed that answers 200 with " + what + " shows no link and says the information could not be read", async (t) => {
    const h = await openPanel({ feed: () => ({ json: answer }) }); clean(t, h);
    assert.equal(h.status(), UNREADABLE);
    assert.deepEqual(h.links(), []);
    assert.deepEqual(h.cards(), {});
    assert.deepEqual(h.seen.archive, []);
  });
}

test("a feed that answers 200 with a page that is not JSON says the information could not be read, in plain words",
  { todo: "downloads.js shows the JSON parser's own message (Unexpected token '<' ... is not valid JSON) instead of its own sentence" }, async (t) => {
    const h = await openPanel({ feed: () => ({ status: 200, text: "<!doctype html><title>502 Bad Gateway</title>" }) }); clean(t, h);
    assert.deepEqual(h.links(), []);
    assert.equal(h.status(), UNREADABLE);
  });

test("a feed that answers 200 with a page that is not JSON shows no link and does not go to the public archive", async (t) => {
  const h = await openPanel({ feed: () => ({ status: 200, text: "<!doctype html><title>502 Bad Gateway</title>" }) }); clean(t, h);
  assert.deepEqual(h.links(), []);
  assert.deepEqual(h.cards(), {});
  assert.notEqual(h.status(), "");
  assert.deepEqual(h.seen.archive, []);
  assert.equal(h.root.querySelector("button").disabled, false);
});

test("nobody signed in: the person is told to sign in, and nothing is asked of any service", async (t) => {
  const h = await openPanel({ session: false }); clean(t, h);
  assert.equal(h.status(), "Sign in again to download.");
  assert.deepEqual(h.seen.feed, []);
  assert.deepEqual(h.seen.archive, []);
  assert.deepEqual(h.links(), []);
});

// ── the public archive, while the feed is down ──
const asset = (name, label, more) => Object.assign({ state: "uploaded", name, label, size: 50 * 1048576, browser_download_url: RELEASES + "v1/" + name }, more || {});
const release = (assets, more) => Object.assign({ draft: false, prerelease: true, published_at: "2026-12-31T12:00:00Z", assets }, more || {});
const LABELED = () => [release([asset("Opus-Juris-Setup-4.5.14.exe", "Signed"), asset("Opus-Juris-Setup-4.5.15.exe", "Unsigned"),
  asset("Opus-Juris-Mini-Setup-1.4.0.exe", "Signed"), asset("Opus-Juris-Mini-Setup-1.4.1.exe", "Unsigned"),
  asset("OpusJurisWord-Setup-1.3.0.exe", "Signed"), asset("OpusJurisWord-Setup-1.3.1.exe", "Unsigned")])];
const down = (status) => () => (status === "offline" ? "offline" : { status, json: { ok: false } });

for (const status of [500, 502, 503, 504, 404, 429, "offline"]) {
  test("a feed that is down (" + status + ") shows the labeled releases of the public archive and says what they are", async (t) => {
    const h = await openPanel({ feed: down(status), archive: () => ({ json: LABELED() }) }); clean(t, h);
    assert.equal(h.status(), FROM_ARCHIVE);
    assert.deepEqual(h.links(), ["Opus-Juris-Setup-4.5.14.exe", "Opus-Juris-Setup-4.5.15.exe", "Opus-Juris-Mini-Setup-1.4.0.exe", "Opus-Juris-Mini-Setup-1.4.1.exe"].map((n) => RELEASES + "v1/" + n));
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha.badge, "Signed");
    assert.equal(h.cards()["Opus Juris Desktop"].Beta.badge, "Unsigned");
    assert.equal(h.text(h.root.querySelector(".dl-note")), "Check the publisher in Windows before installing. Beta installers are unsigned and may trigger a Windows warning.");
    assert.equal(/embedded signature/.test(h.root.textContent), false);      // nothing was checked: the page does not say it was
  });
}

test("the public archive is never sent the person's sign-in", async (t) => {
  const h = await openPanel({ feed: down(503), archive: () => ({ json: LABELED() }) }); clean(t, h);
  assert.equal(h.seen.archive.length, 1);
  const { url, init, page } = h.seen.archive[0];
  assert.equal(url, "https://api.github.com/repos/gacarkan/opus-juris-releases/releases?per_page=100&page=1");
  assert.equal(page, 1);
  assert.equal(init.headers, undefined);
  assert.equal(init.credentials, "omit");
  assert.equal(init.referrerPolicy, "no-referrer");
  assert.equal(init.redirect, "error");
  assert.equal(init.body, undefined);
  assert.equal(init.method, undefined);
});

test("from the archive a Word account is shown Word's releases and a firm the firm's", async (t) => {
  const h = await openPanel({ account: "word", feed: down(503), archive: () => ({ json: LABELED() }) }); clean(t, h);
  assert.deepEqual(h.links(), [RELEASES + "v1/OpusJurisWord-Setup-1.3.0.exe", RELEASES + "v1/OpusJurisWord-Setup-1.3.1.exe"]);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
});

test("from the archive only a release its publisher labeled one way is shown", async (t) => {
  const D = "Opus-Juris-Setup-", M = "Opus-Juris-Mini-Setup-";
  const list = [release([
    asset(D + "4.0.0.exe", ""), asset(D + "4.0.1.exe", null), asset(D + "4.0.2.exe", undefined),          // no label: nothing is assumed
    asset(D + "4.0.3.exe", "Signed and unsigned"), asset(D + "4.0.4.exe", "Unsigned (was signed)"),       // both words: not shown
    asset(D + "4.0.5.exe", "Designed for Windows"), asset(D + "4.0.6.exe", "countersigned"),               // a word that only contains it
    asset(M + "1.0.0.exe", "SIGNED"), asset(M + "1.0.1-unsigned.exe", ""),                                // capitals; and the name itself says so
  ])];
  const h = await openPanel({ feed: down(503), archive: () => ({ json: list }) }); clean(t, h);
  assert.deepEqual(h.cards(), {
    "Opus Juris Desktop": { Alpha: "No labeled release found", Beta: "No labeled release found" },
    "Opus Juris Mini": {
      Alpha: { badge: "Signed", version: "v1.0.0", info: "Dec 31, 2026 · 50.0 MB", href: RELEASES + "v1/" + M + "1.0.0.exe" },
      Beta: { badge: "Unsigned", version: "v1.0.1-unsigned", info: "Dec 31, 2026 · 50.0 MB", href: RELEASES + "v1/" + M + "1.0.1-unsigned.exe" } },
  });
});

test("from the archive a draft, an upload not finished, and a release with no day are left out", async (t) => {
  const n = (v) => "Opus-Juris-Setup-" + v + ".exe";
  const list = [
    release([asset(n("5.0.0"), "Signed")], { draft: true }), release([asset(n("5.0.1"), "Signed")], { draft: undefined }),
    release([asset(n("5.0.2"), "Signed")], { draft: null }), release([asset(n("5.0.3"), "Signed")], { published_at: null }),
    release([asset(n("5.0.4"), "Signed")], { published_at: "" }), release([asset(n("5.0.5"), "Signed", { state: "starter" })]),
    release([asset(n("5.0.6"), "Signed", { state: undefined })]), release(undefined), release(null), release([]),
    release([asset(n("4.5.14"), "Signed")], { published_at: "2026-12-01T00:00:00Z" }),
  ];
  const h = await openPanel({ feed: down(503), archive: () => ({ json: list }) }); clean(t, h);
  assert.deepEqual(h.links(), [RELEASES + "v1/" + n("4.5.14")]);
  assert.equal(h.cards()["Opus Juris Desktop"].Alpha.info, "Dec 1, 2026 · 50.0 MB");
});

test("from the archive a link is shown only when it is this repository's own download of that very file", async (t) => {
  const name = "Opus-Juris-Setup-4.5.14.exe", at = (browser_download_url) => release([asset(name, "Signed", { browser_download_url })]);
  const bad = [
    "https://github.com/someone/opus-juris-releases/releases/download/v1/" + name,
    "https://github.com/gacarkan/opus-juris-releases-evil/releases/download/v1/" + name,
    "https://github.com/gacarkan/opus-juris-releases/releases/download/v1/Other-Setup-4.5.14.exe",
    "https://github.com/gacarkan/opus-juris-releases/releases/download/v1/extra/" + name,
    "https://github.com/gacarkan/opus-juris-releases/releases/download/" + name,
    "https://github.com/gacarkan/opus-juris-releases/releases/download/v1/" + name + "?x=1",
    "https://github.com/gacarkan/opus-juris-releases/releases/download/v1/" + name + "#x",
    "https://github.com/gacarkan/opus-juris-releases/releases/download/v%201/" + name,
    "https://github.com/gacarkan/opus-juris-releases/raw/main/" + name,
    "https://www.github.com/gacarkan/opus-juris-releases/releases/download/v1/" + name,
    "https://github.com.example.test/gacarkan/opus-juris-releases/releases/download/v1/" + name,
    "http://github.com/gacarkan/opus-juris-releases/releases/download/v1/" + name,
    "https://github.com:8443/gacarkan/opus-juris-releases/releases/download/v1/" + name,
    "https://someone@github.com/gacarkan/opus-juris-releases/releases/download/v1/" + name,
    CDN + name, "javascript:alert(1)", "", null, undefined,
  ];
  for (const url of bad) {
    const h = await openPanel({ feed: down(503), archive: () => ({ json: [at(url)] }) }); clean(t, h);
    assert.deepEqual(h.links(), [], String(url));
    assert.equal(h.cards()["Opus Juris Desktop"].Alpha, "No labeled release found");
  }
  for (const url of [RELEASES + "v1/" + name, RELEASES + "v4.5.14-alpha+1/" + name, RELEASES + "desktop-4.5.14/" + encodeURIComponent(name)]) {
    const h = await openPanel({ feed: down(503), archive: () => ({ json: [at(url)] }) }); clean(t, h);
    assert.deepEqual(h.links(), [url], url);
  }
});

test("the archive is read a page of a hundred at a time, five pages at most, and no further once every row is filled", async (t) => {
  const empty = () => Array.from({ length: 100 }, () => release([]));
  let h = await openPanel({ feed: down(503), archive: () => ({ json: empty() }) }); clean(t, h);
  assert.deepEqual(h.seen.archive.map((a) => a.page), [1, 2, 3, 4, 5]);
  assert.equal(h.status(), FROM_ARCHIVE);
  assert.deepEqual(h.links(), []);
  h = await openPanel({ feed: down(503), archive: () => ({ json: [release([])] }) }); clean(t, h);
  assert.deepEqual(h.seen.archive.map((a) => a.page), [1]);                        // a short page is the last
  h = await openPanel({ feed: down(503), archive: () => ({ json: [] }) }); clean(t, h);
  assert.deepEqual(h.seen.archive.map((a) => a.page), [1]);
  h = await openPanel({ feed: down(503), archive: (page) => ({ json: page === 1 ? LABELED().concat(empty().slice(1)) : empty() }) }); clean(t, h);
  assert.deepEqual(h.seen.archive.map((a) => a.page), [1]);                        // all four rows found on a full first page
  assert.equal(h.links().length, 4);
  h = await openPanel({ feed: down(503), archive: (page) => ({ json: page === 3 ? LABELED().concat(empty().slice(1)) : empty() }) }); clean(t, h);
  assert.deepEqual(h.seen.archive.map((a) => a.page), [1, 2, 3]);
  assert.equal(h.links().length, 4);
});

for (const [what, answer, words] of [
  ["refuses", { status: 403, json: { message: "API rate limit exceeded" } }, "Could not reach the release archive. Please refresh."],
  ["is down", { status: 500, json: {} }, "Could not reach the release archive. Please refresh."],
  ["answers with no list", { json: { message: "Not Found" } }, "Could not read the release archive. Please refresh."],
  ["answers null", { json: null }, "Could not read the release archive. Please refresh."]]) {
  test("when the feed is down and the archive " + what + ", the page says so and shows no link", async (t) => {
    const h = await openPanel({ feed: down(503), archive: () => answer }); clean(t, h);
    assert.equal(h.status(), words);
    assert.deepEqual(h.links(), []);
    assert.deepEqual(h.cards(), {});
    assert.equal(h.root.querySelector("button").disabled, false);
  });
}

// ── Refresh, and answers that come too late ──
test("Refresh is off while the catalog is read, and asks again and replaces what was shown", async (t) => {
  const first = deferred();
  let asked = 0;
  const h = await openPanel({ account: null, feed: () => (++asked === 1 ? first.promise : { json: { ok: true, files: [installer("desktop", "alpha", "4.6.0")] } }) }); clean(t, h);
  await h.show("firm", "TEST");
  const button = () => h.root.querySelector("button");
  assert.equal(h.text(button()), "Refresh");
  assert.equal(button().disabled, true);
  assert.equal(h.status(), "Checking for releases…");
  assert.equal(h.root.querySelector(".dl-status").getAttribute("role"), "status");
  first.resolve({ json: { ok: true, files: CATALOG() } });
  await h.settle();
  assert.equal(button().disabled, false);
  assert.equal(h.links().length, 4);
  h.click(button());
  await h.settle();
  assert.equal(asked, 2);
  assert.deepEqual(h.seen.feed[1].body, { account: "firm", ref: "TEST" });
  assert.deepEqual(h.links(), [CDN + "Opus-Juris-Setup-4.6.0.exe"]);
  assert.equal(h.all(".dl-panel", h.root).length, 1);
  assert.equal(h.all(".dl-card", h.root).length, 2);
});

test("an answer that comes after the tab was left writes nothing", async (t) => {
  const late = deferred();
  const h = await openPanel({ account: null, feed: () => late.promise }); clean(t, h);
  await h.show("firm", "TEST");
  assert.equal(h.seen.feed[0].init.signal.aborted, false);
  h.window.OJDownloads.clear();
  assert.equal(h.seen.feed[0].init.signal.aborted, true);         // the request is given up, not left running
  assert.equal(h.root.children.length, 0);
  late.resolve({ json: { ok: true, files: CATALOG() } });
  await h.settle();
  assert.equal(h.root.children.length, 0);
  assert.equal(h.root.textContent, "");
  h.window.OJDownloads.clear();                                   // leaving twice is nothing
  assert.equal(h.root.children.length, 0);
});

test("opened twice in a row, only the second answer is shown, once", async (t) => {
  const slow = deferred();
  let asked = 0;
  const h = await openPanel({ account: null, feed: () => (++asked === 1 ? slow.promise : { json: { ok: true, files: [installer("mini", "beta", "1.4.1")] } }) }); clean(t, h);
  await h.show("firm", "TEST");
  await h.show("firm", "TEST");
  slow.resolve({ json: { ok: true, files: CATALOG() } });
  await h.settle();
  assert.equal(asked, 2);
  assert.equal(h.seen.feed[0].init.signal.aborted, true);
  assert.equal(h.seen.feed[1].init.signal.aborted, false);
  assert.equal(h.all(".dl-panel", h.root).length, 1);
  assert.equal(h.all(".dl-card", h.root).length, 2);
  assert.deepEqual(h.links(), [CDN + "Opus-Juris-Mini-Setup-1.4.1.exe"]);
  assert.equal(h.status(), "");
});

test("a feed that never answers is given up after 45 seconds, and the person can refresh", async (t) => {
  const h = await openPanel({ account: null, holdTimers: true, feed: () => new Promise(() => {}) }); clean(t, h);
  await h.show("firm", "TEST");
  assert.deepEqual(h.seen.timers.map((x) => x.ms), [45000]);
  assert.equal(h.status(), "Checking for releases…");
  h.seen.timers[0].fn();
  await h.settle();
  assert.equal(h.status(), "The request timed out. Please refresh.");
  assert.deepEqual(h.links(), []);
  assert.equal(h.root.querySelector("button").disabled, false);
  assert.deepEqual(h.seen.archive, []);                           // a wait that ran out is not a reason to go to the archive
});

test("the 45-second wait of a catalog that did answer is put away", async (t) => {
  const h = await openPanel({ holdTimers: true }); clean(t, h);
  assert.equal(h.links().length, 4);
  assert.deepEqual(h.seen.timers.map((x) => [x.ms, x.cleared]), [[45000, true]]);
});

// ── the accounts page: an administrator ──
const FIRM = { firm_name: "Cedarfield Law Group", admin_email: "alex@example.test" };
const adminServer = (more) => (p) => {
  if (more && more[p]) return typeof more[p] === "function" ? more[p]() : more[p];
  if (p === "/api/overview") return { json: { ok: true, account: FIRM, method: { type: "card", brand: "visa", last4: "0011" } } };
  if (p === "/api/dev/tokens") return { json: { ok: true, tokens: [] } };
  if (p === "/api/dev/api-tokens") return { json: { ok: true, data: { tokens: [], available_scopes: [] } } };
  return null;
};

test("an administrator has the Download tab beside the others once the account is read, and not before", async (t) => {
  const overview = deferred();
  const h = await openAccounts({ server: adminServer({ "/api/overview": () => overview.promise }) }); clean(t, h);
  assert.deepEqual(h.tabsShown(), ["usage", "billing", "developer"]);
  overview.resolve({ json: { ok: true, account: FIRM } });
  await h.settle();
  assert.deepEqual(h.tabsShown(), ["usage", "billing", "developer", "download"]);
  assert.equal(h.shown("tab-usage"), true);
  assert.deepEqual(h.seen.feed, []);                              // the catalog is not read until the tab is opened
});

test("an administrator opens Download: the firm's code goes to the feed, and leaving the tab empties it", async (t) => {
  const h = await openAccounts({ server: adminServer(), session: { email: "alex@example.test" } }); clean(t, h);
  h.click(h.tab("download"));
  await h.settle();
  assert.equal(h.shown("tab-download"), true);
  assert.equal(h.shown("tab-usage"), false);
  assert.equal(h.window.location.hash, "#download");
  assert.equal(h.tab("download").classList.contains("on"), true);
  assert.deepEqual(h.seen.feed.map((f) => [f.body, f.auth]), [[{ account: "firm", ref: "TEST" }, "Bearer tok-alex@example.test"]]);
  assert.deepEqual(h.links(), firmUrls());
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Desktop", "Opus Juris Mini"]);
  h.click(h.tab("usage"));
  await h.settle();
  assert.equal(h.shown("tab-download"), false);
  assert.equal(h.$("tab-download").children.length, 0);
  assert.equal(h.window.location.hash, "");
  h.click(h.tab("download"));
  await h.settle();
  assert.equal(h.seen.feed.length, 2);                            // opened again, read again: the links are short-lived
  assert.equal(h.links().length, 4);
  assert.deepEqual(h.calls(/download-seat/), []);                 // an administrator's page never asks the seat question
});

test("a link straight to #download waits for the account before it reads the catalog, and reads it once", async (t) => {
  const overview = deferred();
  const h = await openAccounts({ hash: "#download", server: adminServer({ "/api/overview": () => overview.promise }) }); clean(t, h);
  assert.equal(h.shown("tab-download"), true);
  assert.deepEqual(h.seen.feed, []);
  assert.equal(h.$("tab-download").children.length, 0);
  overview.resolve({ json: { ok: true, account: FIRM } });
  await h.settle();
  assert.equal(h.seen.feed.length, 1);
  assert.equal(h.links().length, 4);
  assert.equal(h.window.location.hash, "#download");
});

test("an administrator the firm does not vouch for is told so on the tab, with no link and no archive", async (t) => {
  const h = await openAccounts({ hash: "#download", server: adminServer(), feed: () => ({ status: 403, json: { ok: false } }) }); clean(t, h);
  assert.equal(h.text(h.$("tab-download").querySelector(".dl-status")), DENIED);
  assert.deepEqual(h.links(), []);
  assert.deepEqual(h.seen.archive, []);
  assert.equal(h.shown("signin"), false);                         // the account page itself stays
});

test("a sign-in that ran out while the account is read shows the sign-in form and never reads the catalog", async (t) => {
  const h = await openAccounts({ hash: "#download", server: adminServer({ "/api/overview": { status: 401, json: { ok: false, error: "Sign in again." } } }) }); clean(t, h);
  assert.equal(h.shown("signin"), true);
  assert.equal(h.shown("app"), false);
  assert.equal(h.text("signin-err"), "Please sign in again.");
  assert.deepEqual(h.seen.feed, []);
  assert.equal(h.$("tab-download").children.length, 0);
  assert.equal(h.seen.signedOut, 1);
});

// ── the accounts page: a download-only seat ──
const SEAT = { ok: true, firm_name: "Cedarfield Law Group", email: "robin@example.test", products: ["desktop", "mini"] };
const seatServer = (answer) => (p) => (p === "/api/download-seat" ? (answer || { json: SEAT }) : { status: 403, json: { ok: false, error: "This sign-in does not belong to that account." } });

test("a download-only seat sees the Download tab alone, with the firm's name and their own address", async (t) => {
  const h = await openAccounts({ ref: "@seat/TEST", server: seatServer(), session: { email: "robin@example.test" } }); clean(t, h);
  assert.deepEqual(h.seen.calls, [["/api/download-seat", { ref: "TEST" }, "Bearer tok-robin@example.test"]]);
  assert.deepEqual(h.tabsShown(), ["download"]);
  assert.equal(h.text("firm"), "Cedarfield Law Group");
  assert.equal(h.text("me"), "robin@example.test");
  for (const tab of ["usage", "billing", "developer"]) assert.equal(h.shown("tab-" + tab), false, tab);
  assert.equal(h.shown("tab-download"), true);
  assert.deepEqual(h.seen.feed.map((f) => f.body), [{ account: "firm", ref: "TEST" }]);      // the code itself, without the seat's mark
  assert.deepEqual(h.links(), firmUrls());
  assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), "@seat/TEST");
});

for (const hash of ["", "#usage", "#billing", "#developer", "#nothing"]) {
  test("a download-only seat lands on Download whatever the address says (" + (hash || "no hash") + "), and asks for nothing else", async (t) => {
    const h = await openAccounts({ ref: "@seat/TEST", hash, server: seatServer() }); clean(t, h);
    assert.equal(h.shown("tab-download"), true);
    assert.equal(h.window.location.hash, "#download");
    // the other tabs' buttons are hidden; were one pressed all the same, nothing opens and nothing is read
    for (const tab of ["usage", "billing", "developer"]) {
      h.click(h.tab(tab));
      await h.settle();
      assert.equal(h.shown("tab-" + tab), false, tab);
      assert.equal(h.shown("tab-download"), true);
    }
    assert.deepEqual(h.seen.calls.map((c) => c[0]), ["/api/download-seat"]);
    assert.equal(h.text("st-usage").includes("$"), false);
  });
}

test("a firm name or an address that carries markup is shown to a seat as text", async (t) => {
  const firm = '<img src=x onerror="window.pwned=1">Cedar & <b>Vale</b>', email = '"><script>window.pwned=2</script>@example.test';
  const h = await openAccounts({ ref: "@seat/TEST", server: seatServer({ json: Object.assign({}, SEAT, { firm_name: firm, email }) }) }); clean(t, h);
  assert.equal(h.$("firm").textContent, firm);
  assert.equal(h.$("me").textContent, email);
  assert.equal(h.$("firm").children.length + h.$("me").children.length, 0);
  assert.equal(h.all("#app img[src=x], #app script").length, 0);
  assert.equal(h.window.pwned, undefined);
});

for (const [what, answer, words, signedOut] of [
  ["is refused (no seat any more)", { status: 403, json: { ok: false, error: "The firm could not verify desktop access." } }, "The firm could not verify desktop access.", 0],
  ["was made a Viewer", { status: 403, json: { ok: false, error: "Your Viewer role can sign in to Opus Juris Mini only.", code: "mini_only" } }, "Your Viewer role can sign in to Opus Juris Mini only.", 1],
  ["finds the server at fault", { status: 500, json: { ok: false, error: "Something went wrong. Please try again." } }, "Something went wrong. Please try again.", 0],
  ["cannot reach the server", "offline", "The accounts service could not be reached. Try again in a moment.", 0]]) {
  test("a seat that " + what + " is back at the sign-in form with the reason, and the catalog is never read", async (t) => {
    const h = await openAccounts({ ref: "@seat/TEST", server: seatServer(answer) }); clean(t, h);
    assert.equal(h.shown("signin"), true);
    assert.equal(h.shown("app"), false);
    assert.equal(h.text("signin-err"), words);
    assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), null);
    assert.deepEqual(h.seen.feed, []);
    assert.equal(h.$("tab-download").children.length, 0);
    assert.equal(h.seen.signedOut, signedOut);
  });
}

test("a seat whose sign-in ran out is signed out and asked to sign in again", async (t) => {
  const h = await openAccounts({ ref: "@seat/TEST", server: seatServer({ status: 401, json: { ok: false, error: "Sign in again." } }) }); clean(t, h);
  assert.equal(h.shown("signin"), true);
  assert.equal(h.text("signin-err"), "Please sign in again.");
  assert.equal(h.seen.signedOut, 1);
  assert.deepEqual(h.seen.feed, []);
});

// ── signing in: which kind of session the code starts ──
async function signIn(h, ref, email) {
  h.$("ref").value = ref; h.$("email").value = email;
  h.submit("form-ref");
  await h.settle();
  const boxes = h.all("#code-row input");
  "123456".split("").forEach((d, i) => { boxes[i].value = d; boxes[i].dispatchEvent(new h.window.Event("input", { bubbles: true })); });
  await h.settle(25);
}

test("signing in asks for a download seat too, and a seat's session is kept apart from an administrator's", async (t) => {
  const server = (p) => (p === "/api/request-code" ? { json: { ok: true, download_seat: true } } : seatServer()(p));
  const h = await openAccounts({ ref: "", server }); clean(t, h);
  assert.equal(h.shown("signin"), true);
  await signIn(h, " test ", " Robin@Example.Test ");
  assert.deepEqual(h.seen.calls[0], ["/api/request-code", { ref: "TEST", email: "robin@example.test", allow_download_seat: true }, ""]);
  assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), "@seat/TEST");
  assert.deepEqual(h.seen.calls.map((c) => c[0]), ["/api/request-code", "/api/download-seat"]);
  assert.deepEqual(h.seen.calls[1][1], { ref: "TEST" });
  assert.deepEqual(h.tabsShown(), ["download"]);
  assert.equal(h.links().length, 4);
});

for (const mark of [undefined, false, "true", 1, "yes", {}]) {
  test("only the server's plain yes makes a download-only session (download_seat: " + JSON.stringify(mark) + ")", async (t) => {
    const server = (p) => (p === "/api/request-code" ? { json: Object.assign({ ok: true }, mark === undefined ? {} : { download_seat: mark }) } : adminServer()(p));
    const h = await openAccounts({ ref: "", server }); clean(t, h);
    await signIn(h, "TEST", "alex@example.test");
    assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), "TEST");
    assert.deepEqual(h.seen.calls.map((c) => c[0]), ["/api/request-code", "/api/overview"]);
    assert.deepEqual(h.tabsShown(), ["usage", "billing", "developer", "download"]);
    assert.deepEqual(h.seen.feed, []);
  });
}

test("a firm code or address the server does not know shows its words and starts no session", async (t) => {
  const server = (p) => (p === "/api/request-code" ? { status: 404, json: { ok: false, error: "Firm code not found. Check the firm code and the email address." } } : null);
  const h = await openAccounts({ ref: "", server }); clean(t, h);
  h.$("ref").value = "NOPE"; h.$("email").value = "robin@example.test";
  h.submit("form-ref");
  await h.settle();
  assert.equal(h.text("signin-err"), "Firm code not found. Check the firm code and the email address.");
  assert.equal(h.shown("form-code"), false);
  assert.equal(h.window.sessionStorage.getItem("oj-account-ref"), null);
  assert.deepEqual(h.seen.feed, []);
});

// ── the member's page: Word, MCP, both, neither ──
const NO_WORD = { products: [], wallet: null, machines: [], people: [], mine: [], purchases: 0 };
const member = (w, more) => openMember(Object.assign({ server: wordServer(w), session: { email: w.me.email } }, more || {}));

test("a person with Word has Account and Download, and Download shows Word's installers alone", async (t) => {
  const w = world({ download: "" });
  const h = await member(w); clean(t, h);
  assert.equal(h.shown("dl-nav"), true);
  assert.equal(h.$("dl-account").getAttribute("aria-pressed"), "true");
  assert.equal(h.$("dl-word").getAttribute("aria-pressed"), "false");
  assert.equal(h.shown("member-home"), true);
  assert.equal(h.shown("member-download"), false);
  assert.deepEqual(h.seen.feed, []);
  h.click("dl-word");
  await h.settle();
  assert.equal(h.shown("member-home"), false);
  assert.equal(h.shown("member-download"), true);
  assert.equal(h.$("dl-word").getAttribute("aria-pressed"), "true");
  assert.equal(h.$("dl-account").getAttribute("aria-pressed"), "false");
  assert.equal(h.window.location.hash, "#download");
  assert.deepEqual(h.seen.feed.map((f) => [f.body, f.auth]), [[{ account: "word" }, "Bearer tok-holly@zztest.test"]]);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
  assert.deepEqual(h.links(), wordUrls());
  assert.equal(/Desktop|Mini/.test(h.$("member-download").textContent), false);
});

test("back on Account the Download section is emptied and the address is the page's own again", async (t) => {
  const h = await member(world({ download: "" }), { hash: "#download" }); clean(t, h);
  assert.equal(h.shown("member-download"), true);                 // the address opened it
  assert.equal(h.seen.feed.length, 1);
  assert.equal(h.links().length, 2);
  h.click("dl-account");
  await h.settle();
  assert.equal(h.shown("member-home"), true);
  assert.equal(h.shown("member-download"), false);
  assert.equal(h.$("member-download").children.length, 0);
  assert.equal(h.window.location.hash, "");
  assert.equal(h.window.location.pathname, "/member/");
  assert.equal(h.$("dl-account").getAttribute("aria-pressed"), "true");
});

test("with no installer address from the server, the Word card offers to choose an installer and that opens Download", async (t) => {
  const h = await member(world({ download: "" })); clean(t, h);
  const choose = h.document.querySelector("[data-word-download]");
  assert.equal(h.text(choose), "Choose an installer");
  assert.equal(h.$("word-download"), null);
  assert.equal(h.$("word-download-none"), null);
  h.click(choose);
  await h.settle();
  assert.equal(h.shown("member-download"), true);
  assert.equal(h.window.location.hash, "#download");
  assert.deepEqual(h.links(), wordUrls());
});

test("an installer address the server still gives stays the card's own link, and Download is there as well", async (t) => {
  const h = await member(world()); clean(t, h);
  assert.equal(h.$("word-download").getAttribute("href"), "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe");
  assert.equal(h.document.querySelector("[data-word-download]"), null);
  assert.equal(h.shown("dl-nav"), true);
});

test("a person with the MCP membership and Word has both on one page and Word's installers only", async (t) => {
  const w = world({ me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active", download: "" });
  const h = await member(w, { hash: "#download" }); clean(t, h);
  assert.equal(h.shown("dl-nav"), true);
  assert.deepEqual(h.seen.feed.map((f) => f.body), [{ account: "word" }]);
  assert.deepEqual(Object.keys(h.cards()), ["Opus Juris Word"]);
});

for (const [what, over] of [
  ["the MCP membership alone", Object.assign({ me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, member: "active" }, NO_WORD)],
  ["no product at all", Object.assign({ member: "word-only" }, NO_WORD)],
  ["a product that is not Word", Object.assign({ member: "active", me: { email: "max@zztest.test", name: "Max Member", id: "m5" } }, NO_WORD, { products: ["mcp", "desktop", "Word"] })]]) {
  test("a person with " + what + " has no Download, even by its address, and the catalog is never read", async (t) => {
    for (const hash of ["", "#download"]) {
      const h = await member(world(over), { hash }); clean(t, h);
      assert.equal(h.shown("dl-nav"), false);
      assert.equal(h.shown("member-download"), false);
      assert.equal(h.shown("member-home"), true);
      assert.equal(h.$("member-download").children.length, 0);
      assert.equal(h.document.querySelector("[data-word-download]"), null);
      assert.deepEqual(h.seen.feed, []);
      assert.deepEqual(h.seen.archive, []);
      // the hidden button pressed all the same opens nothing
      h.click("dl-word");
      await h.settle();
      assert.equal(h.shown("member-download"), false);
      assert.deepEqual(h.seen.feed, []);
    }
  });
}

test("while Word is switched off nobody has Download", async (t) => {
  const h = await member(world({ on: false, member: "active", me: { email: "max@zztest.test", name: "Max Member", id: "m5" } }), { hash: "#download" }); clean(t, h);
  assert.equal(h.shown("dl-nav"), false);
  assert.equal(h.shown("member-download"), false);
  assert.deepEqual(h.seen.feed, []);
});

test("when the server cannot say what the person has, Download is not offered", async (t) => {
  const w = world({ member: "active", me: { email: "max@zztest.test", name: "Max Member", id: "m5" }, refuse: { "/api/addin/whoami": { status: 500, error: "Something went wrong. Please try again." } } });
  const h = await member(w, { hash: "#download" }); clean(t, h);
  assert.equal(h.shown("dl-nav"), false);
  assert.equal(h.shown("member-download"), false);
  assert.deepEqual(h.seen.feed, []);
});

test("a Word person the feed refuses is told so, with no link and no archive", async (t) => {
  const h = await member(world({ download: "" }), { hash: "#download", feed: () => ({ status: 403, json: { ok: false } }) }); clean(t, h);
  assert.equal(h.text(h.$("member-download").querySelector(".dl-status")), DENIED);
  assert.deepEqual(h.links(), []);
  assert.deepEqual(h.seen.archive, []);
});

test("a Word person with the feed down is shown Word's labeled releases from the archive and nothing of the firm's", async (t) => {
  const h = await member(world({ download: "" }), { hash: "#download", feed: down(503), archive: () => ({ json: LABELED() }) }); clean(t, h);
  assert.equal(h.text(h.$("member-download").querySelector(".dl-status")), FROM_ARCHIVE);
  assert.deepEqual(h.links(), [RELEASES + "v1/OpusJurisWord-Setup-1.3.0.exe", RELEASES + "v1/OpusJurisWord-Setup-1.3.1.exe"]);
  assert.equal(h.seen.archive[0].auth, undefined);
});
