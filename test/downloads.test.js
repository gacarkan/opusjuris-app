"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const origin = "https://accounts.example.test";
const feed = "https://vendor.example.test/functions/v1/update/portal-installers";
const cdn = "https://release-assets.githubusercontent.com/";
const files = [
  ["desktop","alpha","Acarkan-Law-Opus-Juris-Setup-4.5.14.exe","4.5.14",148],
  ["desktop","beta","Opus-Juris-Setup-4.5.15.exe","4.5.15",147],
  ["mini","alpha","Opus-Juris-Mini-Setup-1.4.0.exe","1.4.0",96],
  ["mini","beta","Opus-Juris-Mini-Setup-1.4.1.exe","1.4.1",95],
  ["word","alpha","OpusJurisWord-Setup-1.3.0.exe","1.3.0",12],
  ["word","beta","OpusJurisWord-Setup-1.3.1.exe","1.3.1",11],
].map(([product,channel,name,version,mib]) => ({product,channel,name,version,size:mib*1048576,
  published:channel === "alpha" ? "2026-12-23" : "2026-12-31",url:cdn + name}));
let browser;
test.before(async () => {
  browser = await chromium.launch({executablePath: process.env.CHROME_PATH ||
    (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined) });
});
test.after(async () => browser?.close());

async function fixture(t, account, opts={}) {
  const page = await browser.newPage({offline:true, serviceWorkers:"block",viewport:{width:1280,height:760}});
  t.after(() => page.close());
  page.setDefaultTimeout(5500);
  const errors = [], requests = [], external = [];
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
    if (url.href === feed) {
      if (request.method() === "OPTIONS") return route.fulfill({status:204,headers:{
        "access-control-allow-origin":origin,"access-control-allow-headers":"Authorization, Content-Type", "access-control-allow-methods":"POST"}});
      requests.push({path:url.pathname,body:request.postDataJSON(),auth:request.headers().authorization});
      if (opts.error) return send({ok:false},opts.error);
      // Deliberately supply unrelated products, a dangerous URL and an incorrect filename.
      return send({ok:true, files:[{...files[0],url:"https://example.test/wrong.exe",published:"2035-01-01"},
        {...files[1],name:files[5].name,published:"2035-01-01"},...files]});
    }
    if (url.origin === "https://api.github.com") {
      external.push(request.headers().authorization);
      const url = "https://github.com/gacarkan/opus-juris-releases/releases/download/v1/";
      const asset = (i,label) => ({state:"uploaded",name:files[i].name,label,browser_download_url:url+files[i].name});
      return send([{draft:false,prerelease:true,published_at:"2026-12-31",assets:[
        asset(0,"Signed"),asset(1,"Unsigned"),asset(2,""),asset(4,"Signed"),{...asset(3,"Unsigned"),browser_download_url:"https://wrong.test/bad"}]},
      {draft:true,published_at:"2026-12-31",assets:[asset(2,"Signed")]}]);
    }
    if (url.origin !== origin) return route.abort();
    const p = url.pathname;
    if (p.startsWith("/api/")) {
      requests.push({path:p, body: request.postDataJSON()});
      if (p === "/api/request-code") return send({ok:true,download_seat:true});
      if (p === "/api/overview") return send({ok:true,account:{firm_name:"Cedarfield Law Group",admin_email:"alex@example.test"},
        method:{type:"card",brand:"visa",last4:"0011"}});
      if (p === "/api/download-seat") return send({ok:true,firm_name:"Cedarfield Law Group",email:"alex@example.test",products:["mini","desktop"]});
      if (p === "/api/member/overview") return send({ok:true,email:"alex@example.test",name:"Alex Collins",status:"active",
        invoices:[],cards:[],areas:["General Practice"]});
      if (p === "/api/addin/about") return send({ok:true,on:true});
      if (p === "/api/addin/whoami") return send({ok:true,products:account === "word" ? ["word"] : [],mcp_signed_up:true,terms_accepted:true});
      if (p === "/api/addin/usage" || p === "/api/addin/download") return send({ok:true});
      return send({ok:false},404);
    }
    if (p === "/assets/logo.png" && process.env.OPUS_LOGO) return route.fulfill({path:process.env.OPUS_LOGO});
    if (!/^\/(?:member\/)?(?:index\.html|app\.js|downloads\.(js|css)|member\.(js|css)|word\.js|forms\.js)?$/.test(p)) return route.abort();
    return route.fulfill({path:path.join(root, p.endsWith("/") ? p + "index.html" : p)});
  });
  await page.goto(origin + (member ? "/member/" : "/") + (account === "mcp" ? "" : "#download"));
  return {page,errors,requests,external};
}

for (const account of ["firm","seat","word"]) test("Download tab for " + account, async t => {
  const {page,errors,requests,external} = await fixture(t, account);
  const word = account === "word";
  try {
    await page.waitForSelector(".dl-line a");
  } catch (error) {
    throw new Error([error.message,...errors,await page.locator("body").innerText()].join("\n").slice(0,600));
  }
  const hrefs = await page.locator(".dl-line a").evaluateAll(all => all.map(a => a.href));
  assert.deepEqual(hrefs, files.filter(f => (f.product === "word") === word).map(f=>f.url));
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  const request = requests.find(r => r.path.includes("installers"));
  assert.equal(request.auth,"Bearer example-session");
  assert.deepEqual(request.body,word?{account:"word"}:{account:"firm",ref:"TEST"});
  if (account === "seat") {
    assert.deepEqual(requests.map(r=>r.path),["/api/download-seat","/functions/v1/update/portal-installers"]);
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
    await page.waitForSelector(".dl-line a");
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
  await page.waitForSelector(".dl-line a");
  assert.deepEqual(requests.map(r=>r.path),["/api/request-code","/api/download-seat","/functions/v1/update/portal-installers"]);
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
test("public fallback contains only labeled releases and receives no credentials", async t => {
  const {page,external}=await fixture(t,"firm",{error:503});
  await page.waitForSelector(".dl-line a");
  assert.deepEqual(external,[undefined]);
  assert.equal(await page.locator(".dl-line a").count(),2);
  assert.match(await page.locator(".dl-status").innerText(),/public archive/);
});
test("access denials never trigger a public fallback", async t => {
  const {page,external}=await fixture(t,"firm",{error:403});
  await page.getByText(/access could not be verified/).waitFor();
  assert.deepEqual(external,[]);
  assert.equal(await page.locator(".dl-line a").count(),0);
});
