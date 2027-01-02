"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const origin = "https://accounts.example.test";
const project = "https://zmoxcoasqqozqkopbbrk.supabase.co";
const storage = project + "/storage/v1/object/sign/portal-installers/";
const fixtureBody = Buffer.from("MZ offline download fixture, no executable content");
const revision = require("node:crypto").createHash("sha256").update(fixtureBody).digest("hex");
const files = [
  ["desktop","alpha","Acarkan-Law-Opus-Juris-Setup-4.5.14.exe","4.5.14",148],
  ["desktop","beta","Opus-Juris-Setup-4.5.15.exe","4.5.15",147],
  ["mini","alpha","Opus-Juris-Mini-Setup-1.4.0.exe","1.4.0",96],
  ["mini","beta","Opus-Juris-Mini-Setup-1.4.1.exe","1.4.1",95],
  ["word","alpha","OpusJurisWord-Setup-1.0.0.0.exe","1.0.0.0",12],
  ["word","beta","OpusJurisWord-Setup-1.0.0.1.exe","1.0.0.1",11],
].map(([product,channel,name,version,mib],index) => ({product,channel,name,version,size:mib*1048576,
  published:channel === "alpha" ? "2026-12-23" : "2026-12-31",revision}));
let browser;
test.before(async () => {
  browser = await chromium.launch({executablePath: process.env.CHROME_PATH ||
    (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined) });
});
test.after(async () => browser?.close());

async function fixture(t, account, opts={}) {
  const page = await browser.newPage({offline:true, serviceWorkers:"block",viewport:{width:1280,height:760}});
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  const errors = [], requests = [], external = [], downloads = [];
  page.on("download", d => downloads.push(d.suggestedFilename()));
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(account => {
    if (account === "firm" || account === "seat") sessionStorage.setItem("oj-account-ref", account === "seat" ? "@seat/TEST" : "TEST");
    window.BILLING_CONFIG = { apiBase: location.origin, supabaseUrl:"https://vendor.example.test" };
    let signedIn = account !== "signin";
    const getSession = async () => ({ data:{session:signedIn ? {access_token:"example-session"} : null} });
    const verifyOtp = async ({email,token,type}) => {
      signedIn = email === "alex@example.test" && token === "123456" && type === "email";
      return getSession();
    };
    window.supabase = { createClient:() => ({auth:{getSession,signOut:async()=>{ signedIn = false; },verifyOtp}}) };
  }, account);
  const member = account === "word" || account === "mcp";
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    const send = (json,status = 200) => route.fulfill({status,json,headers:{"access-control-allow-origin":origin}});
    if (url.href.startsWith(storage)) {
      const index = Number(url.pathname.split("/").pop());
      if (request.method() !== "GET" || request.headers().authorization || request.headers().cookie ||
          request.headers().referer || url.href !== storage + revision + "/" + index + "?token=mock.token.sig") {
        external.push(url.origin);
        return route.abort();
      }
      const data = (opts.bytes || fixtureBody).subarray(index*8, index*8+8);
      if (index===0) await new Promise(resolve=>setTimeout(resolve,40));
      return route.fulfill({status:200,headers:{"access-control-allow-origin":origin,
        "content-type":opts.type || "application/octet-stream", "content-length":String(opts.length || data.length)},body:data});
    }
    if (url.origin !== origin && url.origin !== project) {
      if (request.resourceType() === "fetch" || request.headers().authorization) external.push(url.origin);
      return route.abort();
    }
    const p = url.pathname;
    if ((url.origin === origin && p.startsWith("/api/")) || (url.origin === project && p.startsWith("/functions/v1/"))) {
      const body = request.postDataJSON();
      requests.push({path:p,body,auth:request.headers().authorization,method:request.method(),search:url.search});
      if (p === "/functions/v1/portal-installers") {
        if (opts.error) return send({ok:false},opts.error);
        const catalog = files.map(file => opts.binary ? {...file, size:fixtureBody.length} : file);
        // Unrelated products, URL-bearing rows, invalid revisions and conflicting filenames must be ignored.
        const wrong = [{...catalog[0],url:"https://example.test/bad.exe"},{...catalog[1],name:files[5].name},
          {...catalog[0],revision:"../bad"},{...catalog[2],size:0}].map(file=>({...file,published:"2035-01-01"}));
        const own = catalog.filter(file => (file.product === "word") === (account === "word"));
        return send({ok:true, partial:false, files:opts.wrong ? [...wrong,...catalog] : own});
      }
      if (p === "/functions/v1/portal-installers/download") {
        if (opts.fileError) return send({ok:false},opts.fileError);
        const file = files.find(f=>f.revision === body.revision && f.product===body.product && f.channel===body.channel);
        if (!file) return send({ok:false},400);
        const parts = Array.from({length: Math.ceil(fixtureBody.length / 8)}, (_,i) => ({
          url: storage + revision + "/" + i + "?token=mock.token.sig", size:Math.min(8, fixtureBody.length-i*8)
        }));
        return send({ok:true, parts, revision, size:fixtureBody.length});
      }
      if (p === "/api/request-code") return send({ok:true,download_seat:true});
      if (p === "/api/overview") return send({ok:true,account:{firm_name:"Cedarfield Law Group",admin_email:"alex@example.test"},
        method:{type:"card",brand:"visa",last4:"0011"}});
      if (p === "/api/download-seat") return send({ok:true,firm_name:"Cedarfield Law Group",email:"alex@example.test",products:["mini","desktop"]});
      if (p === "/api/member/overview") return send({ok:true,email:"alex@example.test",name:"Alex Collins",status:"active",
        invoices:[],cards:[],areas:["General Practice"]});
      if (p === "/api/addin/about") return send({ok:true,on:true});
      if (p === "/api/addin/whoami") return send({ok:true,products:account === "word" ? ["word"] : [],mcp_signed_up:true,terms_accepted:true});
      if (p === "/api/addin/usage") return send({ok:true});
      return send({ok:false},404);
    }
    if (p === "/assets/logo.png" && process.env.OPUS_LOGO) return route.fulfill({path:process.env.OPUS_LOGO});
    if (!/^\/(?:member\/)?(?:index\.html|app\.js|downloads\.(js|css)|member\.(js|css)|word\.js|forms\.js)?$/.test(p)) return route.abort();
    return route.fulfill({path:path.join(root, p.endsWith("/") ? p + "index.html" : p)});
  });
  await page.goto(origin + (member ? "/member/" : "/") + (account === "mcp" ? "" : "#download"));
  return {page,errors,requests,external,downloads};
}

for (const account of ["firm","seat","word"]) test("Download tab for " + account, async t => {
  const {page,errors,requests,external} = await fixture(t, account);
  const word = account === "word";
  try {
    await page.waitForSelector(".dl-line button");
  } catch (error) {
    throw new Error([error.message,...errors,await page.locator("body").innerText()].join("\n").slice(0,600));
  }
  const names = await page.locator(".dl-line button").evaluateAll(all => all.map(a => a.title));
  assert.deepEqual(names, files.filter(f => (f.product === "word") === word)
    .sort((a,b) => a.product.localeCompare(b.product) || Date.parse(b.published)-Date.parse(a.published)).map(f=>f.name));
  assert.equal(await page.locator(".dl-status").textContent(),"");
  assert.equal(requests.some(r=>r.path === "/api/addin/download"),false);
  assert.equal(await page.locator(".dl-line a").count(),0);
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  const request = requests.find(r => r.path.includes("installers"));
  assert.equal(request.auth,"Bearer example-session");
  assert.deepEqual(request.body,word?{account:"word"}:{account:"firm",ref:"TEST"});
  if (account === "seat") {
    assert.deepEqual(requests.map(r=>r.path),["/api/download-seat","/functions/v1/portal-installers"]);
    assert.equal(await page.locator("#nav-firm .nav-item:visible").count(),1);
  } else if (process.env.OPUS_SHOTS) {
    await page.screenshot({path:path.join(process.env.OPUS_SHOTS,"Portal-Download-"+(word?"Word":"Desktop")+".png"),fullPage:true});
  }
  for (const width of [360,660,720,910]) {
    await page.setViewportSize({width,height:760});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"width "+width);
  }
  if (account !== "seat") {
    await page.click(word ? "#dl-account" : '#nav-firm [data-tab="usage"]');
    assert.equal(await page.locator(".dl-line").count(),0);
    await page.click(word ? "[data-word-download]" : '#nav-firm [data-tab="download"]');
    await page.waitForSelector(".dl-line button");
  }
});
test("a regular desktop OTP session goes directly to Download",async t => {
  const {page,requests,errors} = await fixture(t,"signin");
  await page.fill("#email","alex@example.test");
  await page.fill("#ref","TEST");
  await page.click("#send");
  // All six boxes exist while the request is pending. pressSequentially
  // alone can send the digits to the still-visible first form.
  const firstDigit = page.locator("#code-row input").first();
  await firstDigit.waitFor({state:"visible"});
  assert.equal(await page.locator("#sent-to").textContent(),"alex@example.test");
  await firstDigit.pressSequentially("123456");
  await page.waitForSelector(".dl-line button");
  assert.deepEqual(requests.map(r=>r.path),["/api/request-code","/api/download-seat","/functions/v1/portal-installers"]);
  assert.equal(requests[0].body.allow_download_seat,true);
  assert.deepEqual(errors,[]);
});
test("MCP-only account has no Download tab", async t => {
  const {page,requests,errors}=await fixture(t,"mcp");
  await page.waitForSelector("#word-top",{state:"attached"});
  assert.equal(await page.locator("#dl-word").isVisible(),false);
  assert.equal(requests.some(x=>x.path.includes("installers")),false);
  assert.deepEqual(errors,[]);
});
for (const [account,product,channel] of [["firm","desktop","alpha"],["seat","mini","beta"],["word","word","alpha"]]) {
  test("a click delivers only the selected " + product + " revision", async t => {
    const {page,requests,external,errors} = await fixture(t,account,{binary:true,wrong:true});
    const file = files.find(f => f.product === product && f.channel === channel);
    const button = page.locator('.dl-line button[title="' + file.name + '"]');
    await button.waitFor();
    assert.equal(await page.locator(".dl-line button").count(),account==="word"?2:4);
    assert.match(await page.locator(".dl-status").textContent(),/Some releases/);
    const [item] = await Promise.all([page.waitForEvent("download"),button.click()]);
    assert.equal(item.suggestedFilename(),file.name);
    assert.ok(item.url().startsWith("blob:" + origin + "/"));
    const bytes = [];
    for await (const chunk of await item.createReadStream()) bytes.push(chunk);
    assert.deepEqual(Buffer.concat(bytes),fixtureBody);
    const catalog = requests.find(r => r.path === "/functions/v1/portal-installers");
    const selected = requests.filter(r => r.path === "/functions/v1/portal-installers/download");
    assert.equal(selected.length,1);
    assert.deepEqual(selected[0].body,{...catalog.body,product,channel,revision:file.revision});
    for (const r of [catalog,selected[0]]) {
      assert.equal(r.auth,"Bearer example-session");
      assert.equal(r.method,"POST");
      assert.equal(r.search,"");
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
  });
}
test("a superseded installer refreshes the catalog and waits for a new choice", async t => {
  const {page,downloads,requests} = await fixture(t,"firm",{fileError:409});
  await page.locator(".dl-line button").first().click();
  await page.getByText(/That release changed/).waitFor();
  assert.equal(requests.filter(r=>r.path === "/functions/v1/portal-installers").length,2);
  assert.equal(requests.filter(r=>r.path === "/functions/v1/portal-installers/download").length,1);
  assert.deepEqual(downloads,[]);
});
for (const [name,opts,message] of [
  ["wrong content type",{type:"text/html"},/did not match/],
  ["wrong size",{length:1},/did not match/],
  ["non-installer bytes",{bytes:Buffer.alloc(fixtureBody.length)},/did not match/],
  ["changed bytes after the MZ header",{bytes:Buffer.concat([Buffer.from("MZ"),Buffer.alloc(fixtureBody.length-2)])},/did not match/],
  ["unavailable service",{fileError:503},/temporarily unavailable/],
  ["revoked access",{fileError:403},/access could not be verified/],
]) test("blocks a download with " + name, async t => {
  const {page,downloads,external,errors} = await fixture(t,"seat",{...opts,binary:true});
  const button = page.locator(".dl-line button").first();
  await button.click();
  await page.getByText(message).waitFor();
  assert.ok(await button.isEnabled());
  assert.deepEqual(downloads,[]);
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
});
for (const error of [403,503]) test("catalog error " + error + " does not expose links or send credentials elsewhere", async t => {
  const {page,external}=await fixture(t,"firm",{error});
  await page.getByText(error === 403 ? /access could not be verified/ : /temporarily unavailable/).waitFor();
  assert.deepEqual(external,[]);
  assert.equal(await page.locator(".dl-line button").count(),0);
});
