"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../..");
const origin = "https://portal.example.test";
const secret = "oj_api_" + "a".repeat(43);
const id = "90bacba7-a358-4876-9041-3397f858f7d5";
const preset = ["cases:read", "expenses:read", "time:read"];
const scopes = ["cases", "tasks", "time", "expenses", "shipping"]
  .flatMap(k => [k + ":read", k + ":write"]);

let browser;
test.before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || (process.platform === "win32"
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined)
  });
});
test.after(async () => browser?.close());

async function portal(t, { rejectCreate = false, legacy = false, editable = !legacy, initial = [], onUpdate } = {}) {
  const page = await browser.newPage({ offline: true, serviceWorkers: "block" });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    sessionStorage.setItem("oj-account-ref", "TEST");
    window.BILLING_CONFIG = { apiBase: location.origin };
    const getSession = async () => ({ data: { session: { access_token: "test-session" } } });
    const signOut = async ({ scope }) => { window.signedOut = scope; };
    window.supabase = { createClient: () => ({ auth: { getSession, signOut } }) };
  });
  // Serve only the local page, local script and synthetic responses. Block third-party requests.
  const requests = [];
  let tokens = structuredClone(initial);
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") return route.fulfill({ path: path.join(root, "index.html") });
    if (url.pathname === "/app.js") return route.fulfill({ path: path.join(root, "app.js") });
    if (!url.pathname.startsWith("/api/")) return route.abort();
    const body = req.postDataJSON();
    requests.push({ path: url.pathname, method: req.method(), auth: req.headers().authorization, body });
    const response = (json, status = 200) => route.fulfill({ status, json });
    switch (url.pathname) {
      case "/api/overview":
        return response({ ok: true, account: { firm_name: "Test firm", admin_email: "admin@example.test" },
          method: { type: "card", brand: "visa", last4: "0000" } });
      case "/api/dev/tokens":
        return response({ ok: true, tokens: [{ id: "mcp", name: "Existing MCP", hint: "…0011" }] });
      case "/api/dev/api-tokens": {
        const data = { tokens, available_scopes: scopes };
        if (!legacy) data.supports_never_expires = true;
        if (editable) data.supports_scope_edit = true;
        return response({ ok: true, data });
      }
      case "/api/dev/api-token-create": {
        if (legacy && "never_expires" in body) return response({ ok: false, error: "Invalid API token parameters." }, 400);
        if (rejectCreate) return response({ ok: false, error: "Revoke an unused API token first." }, 409);
        const item = { id, name: body.name, token_hint: secret.slice(-6), scopes: body.scopes, created_by: "admin@example.test",
          created_at: "2026-12-31T00:00:00Z", expires_at: body.never_expires ? null : "2027-01-30T00:00:00Z" };
        tokens = [item];
        return response({ ok: true, data: { item, token: secret } });
      }
      case "/api/dev/api-token-update": {
        const item = tokens.find(value => value.id === body.id);
        if (!editable || !item) return response({ ok: false, error: "Token unavailable." }, 404);
        const error = await onUpdate?.(item, body);
        if (error) return response({ ok: false, error: error.message }, error.status);
        item.scopes = [...body.scopes].sort();
        return response({ ok: true, data: { item } });
      }
      case "/api/dev/api-token-revoke":
        tokens = tokens.filter(token => token.id !== body.id);
        return response({ ok: true, data: {} });
      default:
        return response({ ok: false, error: "Unexpected request" }, 404);
    }
  });
  await page.goto(origin + "/#developer");
  await page.locator("#tok-list").getByText("Existing MCP").waitFor();
  await page.locator("#api-new:enabled").waitFor();
  await page.locator("#me").filter({ hasText: "admin@example.test" }).waitFor({ state: "attached" });
  const calls = action => requests.filter(r => r.path === "/api/dev/" + action).map(r => r.body);
  assert.deepEqual(calls("api-tokens"), [{ ref: "TEST" }]);
  if (!initial.length) {
    await page.click("#api-new");
    await page.fill("#api-name", "Intranet <b>demo</b>");
  }
  return { page, requests, calls, errors };
}

test("A new Viewer restriction clears the signed-in portal, including previously shown secrets", async t => {
  const { page, errors } = await portal(t);
  await page.evaluate(() => {
    document.getElementById("tok-value").textContent = "previous";
    document.getElementById("tok-copy").dataset.copy = "previous";
  });
  await page.route("**/api/dev/api-token-create", route => route.fulfill({
    status: 403, json: {ok:false, code:"mini_only", error:"Use Opus Juris Mini."}
  }));
  await page.click("#api-create");
  await page.locator("#signin-err").filter({hasText:"Use Opus Juris Mini."}).waitFor();
  assert.equal(await page.locator("#app").isVisible(), false);
  assert.equal(await page.evaluate(() => window.signedOut), "local");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("oj-account-ref")), null);
  assert.equal(await page.locator("#tok-value").textContent(), "");
  assert.equal(await page.locator("#tok-copy").getAttribute("data-copy"), null);
  assert.equal(await page.locator("#tok-list").textContent(), "");
  assert.equal(await page.locator("#api-value").textContent(), "");
  assert.deepEqual(errors, []);
});

test("Developer creates a read-only intranet token, clears the secret and revokes only that token", async t => {
  const { page, requests, calls, errors } = await portal(t);
  const tools = await page.locator(".tool-list tr td:first-child code").allTextContents();
  assert.ok(tools.length > 0);
  assert.deepEqual(tools, [...tools].sort());
  const checked = await page.locator('#api-form input[name="scope"]:checked').evaluateAll(els => els.map(el => el.value));
  assert.match(await page.locator('#api-form').innerText(), /Only a Timesheet admin can read billing overrides/);
  assert.deepEqual(checked.sort(), preset);
  assert.equal(await page.isEnabled("#api-never"), true);
  assert.equal(await page.isVisible("#api-expiry-required"), false);
  assert.equal(await page.isChecked("#api-never"), true);
  assert.equal(await page.isDisabled("#api-days"), true);
  assert.equal(await page.inputValue("#api-days"), "");
  await page.click("#api-create");
  await page.locator("#api-value").waitFor();
  assert.equal(calls("api-token-create").length, 1);
  const [body] = calls("api-token-create");
  assert.deepEqual({ ...body, scopes: [...body.scopes].sort() },
    { ref: "TEST", name: "Intranet <b>demo</b>", never_expires: true, scopes: preset });
  assert.equal(await page.textContent("#api-list tbody tr td:nth-child(3)"), "Never");
  assert.equal(await page.textContent("#api-value"), secret);
  const list = await page.textContent("#api-list");
  assert.ok(list.includes(body.name));
  assert.ok(list.includes(secret.slice(-6)));
  assert.ok(!list.includes(secret));
  const storage = await page.evaluate(() => JSON.stringify([sessionStorage, localStorage, location.href]));
  assert.ok(!storage.includes(secret));
  await page.click("#api-done");
  assert.ok(!(await page.content()).includes(secret));
  await page.click("#api-list [data-api-ask]");
  assert.deepEqual(calls("api-token-revoke"), []);
  await page.click("#api-list [data-api-revoke]");
  await page.locator("#api-list").getByText(body.name).waitFor({ state: "detached" });
  assert.deepEqual(calls("api-token-revoke"), [{ ref: "TEST", id }]);
  assert.ok(!(await page.textContent("#api-list")).includes(body.name));
  assert.match(await page.textContent("#tok-list"), /Existing MCP/);
  assert.deepEqual(calls("token-create"), []);
  assert.deepEqual(calls("token-revoke"), []);
  assert.ok(requests.every(r => r.method === "POST" && r.auth === "Bearer test-session"));
  assert.ok(!JSON.stringify(requests).includes(secret));
  assert.deepEqual(errors, []);
});

test("Developer can set an expiry in days and keep it when returning to the token list", async t => {
  const { page, calls, errors } = await portal(t);
  await page.uncheck("#api-never");
  assert.equal(await page.isEnabled("#api-days"), true);
  assert.equal(await page.inputValue("#api-days"), "90");
  for (const invalid of ["", "0", "366"]) {
    await page.fill("#api-days", invalid);
    await page.click("#api-create");
    assert.deepEqual(calls("api-token-create"), []);
  }
  await page.fill("#api-days", "30");
  await page.click("#api-create");
  await page.locator("#api-value").waitFor();
  const [body] = calls("api-token-create");
  assert.deepEqual({ ...body, scopes: [...body.scopes].sort() },
    { ref: "TEST", name: "Intranet <b>demo</b>", days: 30, scopes: preset });
  const expiry = page.locator("#api-list tbody tr td:nth-child(3)");
  assert.match(await expiry.innerText(), /2027/);
  await page.click('#nav-firm [data-tab="billing"]');
  await page.click('#nav-firm [data-tab="developer"]');
  assert.match(await expiry.innerText(), /2027/);
  await page.click("#api-new");
  assert.equal(await page.isChecked("#api-never"), true);
  assert.equal(await page.isDisabled("#api-days"), true);
  await page.uncheck("#api-never");
  await page.click("#api-preset");
  assert.equal(await page.isChecked("#api-never"), true);
  assert.equal(await page.isDisabled("#api-days"), true);
  assert.deepEqual(errors, []);
});

test("Servers without an expiry capability use a visible 90-day default and receive only days", async t => {
  const { page, calls, errors } = await portal(t, { legacy: true });
  assert.equal(await page.isDisabled("#api-never"), true);
  assert.equal(await page.isChecked("#api-never"), false);
  assert.equal(await page.isEnabled("#api-days"), true);
  assert.equal(await page.inputValue("#api-days"), "90");
  assert.equal(await page.isVisible("#api-expiry-required"), true);
  assert.match(await page.innerText("#api-expiry-required"), /requires an expiration date.*1–365 days.*90 days/);
  await page.click("#api-preset");
  assert.equal(await page.isChecked("#api-never"), false);
  await page.click("#api-create");
  await page.locator("#api-value").waitFor();
  assert.equal(calls("api-token-create").length, 1);
  const [body] = calls("api-token-create");
  assert.deepEqual({ ...body, scopes: [...body.scopes].sort() },
    { ref: "TEST", name: "Intranet <b>demo</b>", days: 90, scopes: preset });
  assert.deepEqual(errors, []);
});

test("Developer reports a rejected API token without retrying or disturbing MCP", async t => {
  const { page, calls, errors } = await portal(t, { rejectCreate: true });
  await page.click("#api-create");
  await page.locator("#api-msg").filter({ hasText: "Revoke an unused API token first" }).waitFor();
  assert.equal(calls("api-token-create").length, 1);
  assert.equal(calls("api-token-create")[0].never_expires, true);
  assert.equal(await page.isChecked("#api-never"), true);
  assert.equal(await page.textContent("#api-value"), "");
  assert.equal(await page.isDisabled("#api-create"), false);
  assert.match(await page.textContent("#tok-list"), /Existing MCP/);
  assert.deepEqual(errors, []);
});

test("Developer requires a scope, honors a custom selection and clears the token when leaving", async t => {
  const { page, calls, errors } = await portal(t);
  const boxes = page.locator('#api-form input[name="scope"]');
  for (const box of await boxes.all()) {
    if (await box.isChecked()) await box.uncheck();
  }
  if (await page.isEnabled("#api-create")) {
    await page.click("#api-create");
    await page.locator("#api-msg").filter({ hasText: /\S/ }).waitFor();
  }
  assert.deepEqual(calls("api-token-create"), []);
  assert.equal(await page.textContent("#api-value"), "");
  await page.check('#api-form input[name="scope"][value="tasks:read"]');
  await page.click("#api-create");
  await page.locator("#api-value").waitFor();
  assert.deepEqual(calls("api-token-create").map(body => body.scopes), [["tasks:read"]]);
  assert.equal(await page.textContent("#api-value"), secret);
  await page.click('#nav-firm [data-tab="billing"]');
  assert.ok(!(await page.content()).includes(secret));
  await page.click('#nav-firm [data-tab="developer"]');
  assert.equal(await page.textContent("#api-value"), "");
  assert.deepEqual(errors, []);
});

const active = { id, name: "Intranet <b>demo</b>", token_hint: "aa0022", created_by: "admin@example.test", scopes: ["time:write", "tasks:read"],
  created_at: "2026-12-31T00:00:00Z", expires_at: "2030-02-01T00:00:00Z" };
const second = { ...active, id: "c108a3ec-6e04-4daa-91e4-2a84b5cc99ab", token_hint: "cc0044",
  scopes: ["cases:write"], expires_at: null };
const edit = '#api-list [data-api-edit="' + id + '"]';
const checked = page => page.locator("#api-scopes input:checked").evaluateAll(boxes => boxes.map(b => b.value).sort());

test("editing the selected token preserves its secret, name, expiry and other tokens", async t => {
  const { page, requests, calls, errors } = await portal(t, { initial: [second, active] });
  await page.click(edit);
  assert.match(await page.innerText("#api-edit-title"), /Intranet <b>demo<\/b>.*aa0022/);
  assert.equal(await page.locator("#api-edit-title b").count(), 0);
  for (const field of ["#api-name", "#api-days", "#api-never"]) {
    assert.equal(await page.isVisible(field), false);
    assert.equal(await page.isDisabled(field), true);
  }
  assert.match(await page.innerText("#api-form"), /Only a Timesheet admin/);
  assert.match(await page.innerText("#api-form"), /Timesheet admins can also manage expenses on accessible cases with Expenses write access/);
  assert.deepEqual(await checked(page), [...active.scopes].sort());
  await page.click("#api-preset");
  assert.deepEqual(await checked(page), preset);
  await page.click("#api-cancel");
  assert.deepEqual(calls("api-token-update"), []);
  await page.click(edit);
  assert.deepEqual(await checked(page), [...active.scopes].sort());
  for (const scope of active.scopes) await page.uncheck('#api-scopes input[value="' + scope + '"]');
  await page.click("#api-create");
  assert.match(await page.innerText("#api-msg"), /at least one permission/);
  assert.deepEqual(calls("api-token-update"), []);
  await page.click("#api-preset");
  await page.check('#api-scopes input[value="time:write"]');
  await page.getByRole("button", { name: "Save permissions" }).click();
  await page.locator("#api-status").filter({ hasText: "Permissions saved" }).waitFor();
  const updated = ["cases:read", "time:read", "time:write", "expenses:read"];
  assert.deepEqual(calls("api-token-update"), [{ ref: "TEST", id, expected_scopes: active.scopes, scopes: updated }]);
  const rows = page.locator("#api-list tbody tr");
  assert.equal(await rows.count(), 2);
  assert.equal(await rows.first().locator(".api-grants").innerText(), "cases:write");
  assert.equal(await rows.first().locator("td:nth-child(3)").innerText(), "Never");
  assert.match(await rows.last().locator("td:nth-child(3)").innerText(), /2030/);
  assert.equal(await rows.last().locator(".api-grants").innerText(), updated.sort().join(", "));
  assert.equal(await page.textContent("#api-value"), "");
  assert.equal(await page.isVisible("#api-made"), false);
  assert.ok(requests.every(r => r.method === "POST" && r.auth === "Bearer test-session"));
  assert.ok(!JSON.stringify(requests).includes(secret));
  for (const action of ["api-token-create", "api-token-revoke", "token-create", "token-revoke"])
    assert.deepEqual(calls(action), []);
  await page.click(edit);
  assert.deepEqual(await checked(page), updated);
  await page.click("#api-cancel");
  await page.click("#api-new");
  assert.equal(await page.isEnabled("#api-name"), true);
  assert.equal(await page.isChecked("#api-never"), true);
  assert.deepEqual(await checked(page), preset);
  assert.deepEqual(errors, []);
});

test("old servers show permissions read-only, and unsupported scopes cannot be lost", async t => {
  const old = await portal(t, { initial: [active], editable: false });
  await old.page.click(edit);
  assert.deepEqual(await checked(old.page), [...active.scopes].sort());
  assert.ok(await old.page.isDisabled("#api-create"));
  assert.equal(await old.page.locator("#api-scopes input:enabled").count(), 0);
  await old.page.locator("#api-form").evaluate(form => form.requestSubmit());
  await old.page.click("#api-cancel");
  await old.page.click("#api-new");
  assert.ok(await old.page.isEnabled("#api-create"));
  await old.page.click("#api-cancel");
  assert.equal(await old.page.isVisible("#api-edit-unavailable"), true);
  assert.match(await old.page.innerText("#api-edit-unavailable"), /API server update/);
  assert.equal(await old.page.isVisible("[data-api-ask]"), true);
  const newer = await portal(t, { initial: [{ ...active, scopes: ["cases:read", "unknown:read"] }] });
  await newer.page.click(edit);
  assert.match(await newer.page.innerText("#api-msg"), /cannot display/);
  assert.equal(await newer.page.isVisible("#api-form"), false);
  for (const view of [old, newer]) {
    assert.deepEqual(view.calls("api-token-update"), []);
    assert.deepEqual(view.errors, []);
  }
});

test("only the token creator can edit permissions, while the current admin can revoke any firm token", async t => {
  const { page, calls, errors } = await portal(t, { initial: [active, { ...second, created_by: "past@example.test" }] });
  assert.equal(await page.isVisible("#api-edit-unavailable"), false);
  assert.equal(await page.locator("[data-api-edit]").count(), 1);
  assert.equal(await page.isVisible(edit), true);
  const other = page.locator("#api-list tbody tr").last();
  assert.match(await other.innerText(), /Only the creator can edit/);
  await other.locator("[data-api-ask]").click();
  await other.locator("[data-api-revoke]").click();
  await page.locator("#api-list tbody tr").nth(1).waitFor({ state: "detached" });
  assert.deepEqual(calls("api-token-revoke"), [{ ref: "TEST", id: second.id }]);
  assert.deepEqual(calls("api-token-update"), []);
  assert.equal(await page.isVisible(edit), true);
  assert.deepEqual(errors, []);
});

test("a failed save keeps the draft, and a competing update refreshes permissions without overwriting them", async t => {
  let attempt = 0;
  const { page, calls, errors } = await portal(t, { initial: [active], onUpdate(item) {
    if (++attempt === 1) return { status: 503, message: "Service unavailable." };
    item.scopes = ["shipping:read"];
    return { status: 409, message: "Permissions have changed." };
  } });
  await page.click(edit);
  await page.click("#api-preset");
  await page.click("#api-create");
  await page.locator("#api-msg").filter({ hasText: "Service unavailable" }).waitFor();
  assert.equal(await page.isEnabled("#api-create"), true);
  assert.deepEqual(await checked(page), preset);
  await page.click("#api-create");
  await page.locator("#api-msg").filter({ hasText: "Permissions have changed" }).waitFor();
  assert.equal(await page.isVisible("#api-form"), false);
  assert.equal(await page.innerText("#api-list .api-grants"), "shipping:read");
  await page.click(edit);
  assert.deepEqual(await checked(page), ["shipping:read"]);
  assert.equal(calls("api-tokens").length, 2);
  assert.equal(calls("api-token-update").length, 2);
  assert.deepEqual(errors, []);
});

test("a late response from a previous tab visit cannot disturb another editor", async t => {
  let finish;
  const paused = new Promise(resolve => { finish = resolve; });
  const { page, calls, errors } = await portal(t, { initial: [active, second], onUpdate: () => paused });
  const request = page.waitForRequest(origin + "/api/dev/api-token-update");
  await page.click(edit);
  await page.click("#api-preset");
  await page.click("#api-create");
  await request;
  for (const selector of ["#api-create", "#api-cancel", "#api-preset", edit, "#api-list [data-api-ask]"])
    assert.equal(await page.isDisabled(selector), true);
  await page.click('#nav-firm [data-tab="billing"]');
  await page.click('#nav-firm [data-tab="developer"]');
  await page.click('[data-api-edit="' + second.id + '"]');
  const completed = page.waitForResponse(origin + "/api/dev/api-token-update");
  finish();
  await (await completed).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.match(await page.innerText("#api-edit-title"), /cc0044/);
  assert.deepEqual(await checked(page), second.scopes);
  assert.equal(await page.innerText("#api-status"), "");
  assert.equal(await page.isEnabled("#api-create"), true);
  assert.equal(calls("api-token-update").length, 1);
  assert.deepEqual(errors, []);
});
