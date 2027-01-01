// Offline only. No request can leave the test browser.
// node --test test/sign/recipient.test.js   (Playwright and Chrome required)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const {chromium} = require("playwright");
const root = path.resolve(__dirname, "../..");
const origin = "https://app.opusjuris.com";
const service = "https://api.opusjuris.com/api/signing/";
const token = "Z".repeat(43);
const invitation = origin+"/sign/#"+token;
const sha = "a".repeat(64);
const fields = [1,2].flatMap(page=>[
  // First sheet uses the actual default dimensions from the sender. The
  // second tests an enlarged field on the same page size.
  {id:"s"+page,page,x:.087,y:.541-28*page/792,width:150*page/612,height:28*page/792,type:"signature"},
  {id:"d"+page,page,x:.626,y:.541-22*page/792,width:96*page/612,height:22*page/792,type:"date"}
]);
const data = {
  id:"1",title:"Acknowledgment of receipt.pdf",name:"Jordan Lee",email:"jordan@example.test",
  sender_name:"Alder & Pine",sender_email:"records@example.test",document_sha256:sha,
  signing_date:"01/04/2027",expires_at:"2099-01-08T00:00:00Z",status:"pending",
  pages:[{page:1,width:612,height:792},{page:2,width:612,height:792}],fields
};

// Optional offline integration with the same Python renderer that stamps
// the final PDF. Never fabricate a "signed" state for screenshots.
function renderSignature(renders, signature) {
  const backend = process.env.SIGNING_TEST_PDF;
  if (!backend) {
    assert.ok(!process.env.SIGNING_TEST_SHOTS, "Set SIGNING_TEST_PDF to the signing backend before capturing screenshots.");
    return;
  }
  const code = `
import sys,json,base64
import signing_pdf
d=json.load(sys.stdin)
sig=d['signature']
signer=dict(ink=signing_pdf.signature_image(sig),signed_at='fixture',method=sig['type'],em=sig.get('em'),date=d['date'])
fields=[dict(f,signer=0) for f in d['fields']]
out=[signing_pdf.signed_png(base64.b64decode(img),i,fields,[signer]) for i,img in enumerate(d['pages'],1)]
print(json.dumps([base64.b64encode(b).decode() for b in out]))
`;
  const result=require("node:child_process").spawnSync(process.env.SIGNING_TEST_PYTHON||"python",["-B","-c",code],{
    cwd:backend,input:JSON.stringify({signature,fields,date:data.signing_date,pages:renders.map(x=>x.blank.toString("base64"))}),
    encoding:"utf8",maxBuffer:8*1024*1024
  });
  assert.equal(result.status,0,result.stderr||result.error?.message);
  JSON.parse(result.stdout).forEach((img,i)=>renders[i].signed=Buffer.from(img,"base64"));
}

async function drawExample(page,pad,touch=false) {
  // Fictional initials, entered using the actual pointer handlers.
  const box=await pad.boundingBox();
  const finger=touch ? await page.context().newCDPSession(page) : null;
  const paths=[
    "M 98 26 C 72 7 36 57 77 48 S 145 4 132 32 C 123 59 66 142 52 101 Q 44 81 119 73",
    "M 109 77 Q 109 75 111 76",
    "M 149 61 C 119 40 231 5 209 32 C 183 72 144 95 137 84 C 129 70 173 80 210 80 C 230 78 256 50 232 60 S 222 100 257 70 C 290 45 255 65 256 78 C 263 89 289 69 317 66",
    "M 125 100 Q 216 73 354 91"
  ];
  for (const d of paths) {
    const points=await page.evaluate(d=>{
      const p=document.createElementNS("http://www.w3.org/2000/svg","path");
      p.setAttribute("d",d);
      const length=p.getTotalLength(),n=Math.ceil(length/6);
      return Array.from({length:n+1},(_,i)=>{const {x,y}=p.getPointAtLength(i*length/n);return [x,y]});
    },d);
    for (const [i,[x,y]] of points.entries()) {
      const px=box.x+x*box.width/400,py=box.y+y*box.height/120;
      if(finger) {
        await finger.send("Input.dispatchTouchEvent",{type:i?"touchMove":"touchStart",touchPoints:[{x:px,y:py,id:1}]});
      } else {
        await page.mouse.move(px,py);
        if(!i)await page.mouse.down();
      }
    }
    if(finger) await finger.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    else await page.mouse.up();
  }
  if(finger) {
    // Do not disconnect the touch source until the final stroke and its
    // pointerup have rendered. Use the browser's own event and paint cycle.
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    await finger.detach();
  }
}

async function samplePage(ctx) {
  const page=await ctx.newPage();
  await page.setViewportSize({width:850,height:1100});
  await page.setContent(`<!doctype html>
    <style>
      body{margin:79px 74px;color:#162e4b;font:16px/1.65 Georgia}
      b{font-family:Georgia}header,footer{display:flex;justify-content:space-between;align-items:center}
      header{border-bottom:1px solid #304d6a; padding-bottom:20px}
      header b{font:small-caps bold 24px Georgia}
      span{font:12px/1.4 "Segoe UI",sans-serif;font-weight:600;letter-spacing:.13em;color:#35516e}
      h1{font: bold 34px/1.2 Georgia;letter-spacing:-1px;margin:50px 0 10px}
      .line{display:grid;grid-template-columns:306px 204px;gap:152px;position:absolute;top:603px}
      .line span{border-top:1px solid #173251;padding-top:12px}
      .clause{border-left:3px solid #bfa066;padding-left:20px;margin:30px 0 16px}
      p{font-size:17px}
      footer{position:absolute;left:74px;right:74px;bottom:64px;border-top:1px solid #d2dfea;padding-top:12px}
    </style>
    <header><b>Alder &amp; Pine</b><span>RECORDS OFFICE</span></header>
    <h1>Acknowledgment of receipt</h1>
    <span>DOCUMENT DELIVERY &nbsp; / &nbsp; JANUARY 4, 2027</span>
    <p class="clause">I, <b>Jordan Lee</b>, acknowledge receipt of the enclosed records and the accompanying document list.</p>
    <p>My signature confirms the delivery of these records. The list on the following page identifies each document included in the packet.</p>
    <div class="line"><span>SIGNATURE</span><span>DATE</span></div>
    <footer><span>ILLUSTRATIVE SAMPLE</span><span>1 OF 2</span></footer>`);
  const renders=[];
  for (let i=1;i<=2;i++) {
    if(i===2) await page.evaluate(()=>{
      document.querySelector("h1").textContent="Document list";
      document.querySelector(".clause").textContent="The packet includes the cover letter and records inventory.";
      document.querySelector("p:not(.clause)").textContent="I acknowledge that both documents listed above were included in the delivery.";
      document.querySelector("footer span:last-child").textContent="2 OF 2";
    });
    const blank=await page.screenshot({type:"png"});
    renders.push({blank,signed:blank});
  }
  await page.close();
  return renders;
}

test("recipient reviews each field and explicitly submits", {timeout:150000}, async t=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,ignoreDefaultArgs:["--hide-scrollbars"]});
  t.after(()=>browser.close());
  const context = await browser.newContext({viewport:{width:1320,height:920},hasTouch:true,serviceWorkers:"block"});
  const renders=await samplePage(context);
  let state="pending", condition="", submitError="", expected="finalized", omitField=false, cancelledAt="";
  const calls=[],unexpected=[],errors=[];
  const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store"};
  await context.route("**/*", async route=>{
    const req=route.request(), url=req.url();
    if (url.startsWith(origin+"/sign/")) {
      const name=new URL(url).pathname.substring(6)||"index.html";
      if(["index.html","sign.css","sign.js","allura.css"].includes(name)) {
        return route.fulfill({path:path.join(root,"sign",name)});
      }
    }
    if (url===origin+"/assets/logo.png") {
      const file=process.env.SIGNING_TEST_LOGO?.endsWith(".png") ? process.env.SIGNING_TEST_LOGO :
        path.join(root,"assets/logo.png");
      const body=fs.existsSync(file)?fs.readFileSync(file):
        (process.env.SIGNING_TEST_LOGO?Buffer.from(fs.readFileSync(process.env.SIGNING_TEST_LOGO,"utf8"),"base64"):renders[0].blank);
      return route.fulfill({body,contentType:"image/png"});
    }
    if (url.startsWith(service)) {
      if (req.method()==="OPTIONS") return route.fulfill({status:204,headers});
      const action=url.substring(service.length);
      if (req.method()!=="POST" || url.includes(token) || req.headers().referer || req.headers().cookie) {
        unexpected.push(action);return route.abort();
      }
      const args=req.postDataJSON();
      if (args.token!==token) {unexpected.push("Bad token");return route.abort();}
      calls.push({action,args});
      if (action===cancelledAt) {
        return route.fulfill({status:410,headers,json:{error:"Never expose server internals",code:"cancelled"}});
      }
      if (condition || (action==="submit" && submitError)) {
        return route.fulfill({status:409,headers,json:{error:"Never expose server internals",code:condition||submitError}});
      }
      if (action==="page") return route.fulfill({body:renders[args.page-1][state==="pending"?"blank":"signed"],contentType:"image/png",headers});
      if (action==="download") return route.fulfill({body:Buffer.from("%PDF-1.7"),contentType:"application/pdf",headers});
      if (action==="activity") return route.fulfill({headers,json:{ok:true}});
      if (action==="submit") {
        renderSignature(renders,args.signature);
        state=expected;
      }
      if (["submit","review"].includes(action)) {
        return route.fulfill({json:{...data,status:state,fields:omitField?[]:fields},headers});
      }
    }
    unexpected.push(new URL(url).origin);return route.abort();
  });
  const page=await context.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if (m.text().includes(token)||/content security policy/i.test(m.text())) errors.push("Privacy or CSP failure");});
  page.setDefaultTimeout(10000);
  const loc=id=>page.locator("#"+id);
  const field=i=>page.locator(".field").nth(i);
  const count=action=>calls.filter(x=>x.action===action).length;
  const completedFields=n=>page.waitForFunction(value=>
    document.getElementById("mobileBar").value===value && !document.getElementById("signature").open,n);
  const active=()=>field(0).waitFor();
  const open=async()=>{ await page.goto("about:blank");await page.goto(invitation);};
  const snapshot=async file=>{if(process.env.SIGNING_TEST_SHOTS)await page.screenshot({path:path.join(process.env.SIGNING_TEST_SHOTS,file),animations:"disabled"});};
  await open();
  await active();
  assert.equal(page.url(),origin+"/sign/");
  assert.equal(count("review"),1);
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  await page.reload();await active();
  assert.equal(count("review"),2);
  assert.equal(await loc("submit").isEnabled(),false);
  assert.equal(await loc("amount").innerText(),"0 of 4");
  assert.equal(await field(1).innerText(),data.signing_date);
  await snapshot("Opus-Signing-Recipient.png");
  assert.match(await loc("announcement").innerText(),/4 required fields left/);
  await page.getByRole("button",{name:"Next required field"}).focus();
  await page.keyboard.press("Enter");
  assert.equal(await field(0).evaluate(n=>document.activeElement===n),true);
  assert.ok(await loc("summary").isHidden());
  await loc("bigger").click();
  assert.equal(await loc("fit").innerText(),"125%");
  await loc("fit").click();
  await loc("jump").click();
  await page.keyboard.press("Enter");
  await loc("preview").waitFor();
  assert.equal(await loc("apply").innerText(),"Adopt signature");
  assert.equal(await page.evaluate(()=>document.fonts.check("160px Allura")),true);
  await loc("preview").evaluate(img=>img.decode());
  let previewPNG=await loc("preview").getAttribute("src");
  assert.match(previewPNG,/^data:image\/png;base64,/);
  await snapshot("Opus-Signing-Type.png");
  await loc("draw").click();
  await drawExample(page,loc("pad"));
  assert.equal(await loc("apply").isEnabled(),true);
  await snapshot("Opus-Signing-Draw.png");
  await loc("type").click();
  await loc("fullName").fill("Jordan E. Lee");
  await loc("apply").click();
  assert.equal(await loc("amount").innerText(),"1 of 4");
  assert.equal(await field(1).evaluate(n=>document.activeElement===n),true);
  assert.equal(await field(1).getAttribute("aria-pressed"),"false");
  assert.equal(await loc("bar").getAttribute("aria-valuetext"),"1 of 4 fields complete");
  assert.equal(await loc("consent").isEnabled(),false);
  await page.keyboard.press("Space");
  assert.equal(await field(1).getAttribute("aria-pressed"),"true");
  await field(2).click();
  await loc("apply").click();
  await field(3).click();
  assert.equal(await loc("amount").innerText(),"4 of 4");
  assert.equal(await loc("stepTitle").innerText(),"Review before submitting");
  assert.equal(await loc("stepTitle").evaluate(n=>document.activeElement===n),true);
  assert.equal(await loc("signatureCount").innerText(),"2 signatures");
  assert.equal(await loc("dateValue").innerText(),data.signing_date);
  assert.equal(await loc("submit").isDisabled(),true);
  assert.equal(count("submit"),0);
  await loc("consent").check();
  assert.equal(await loc("submit").isEnabled(),true);
  // A changed signature invalidates the old placements and previous consent.
  await field(2).click();
  await loc("fullName").fill("Jordan Lee");
  await loc("preview").evaluate(img=>img.decode());
  previewPNG=await loc("preview").getAttribute("src");
  await loc("apply").click();
  assert.equal(await loc("amount").innerText(),"3 of 4");
  assert.equal(await loc("consent").isChecked(),false);
  assert.equal(await loc("summary").isHidden(),true);
  assert.equal(await loc("reviewInk").getAttribute("src"),null);
  await field(0).click();
  await loc("apply").click();
  await field(0).click();
  await loc("remove").click();
  assert.equal(await loc("amount").innerText(),"3 of 4");
  await field(0).click();await loc("apply").click();
  await loc("consent").check();
  assert.equal(count("submit"),0);
  await loc("reader").evaluate(reader=>reader.scrollTop=0);
  const mark=field(0).locator("img");
  await mark.evaluate(img=>img.decode());
  assert.ok(await mark.getAttribute("src")===previewPNG, "Placed and adopted signatures must match");
  assert.ok(await loc("reviewInk").getAttribute("src")===previewPNG, "Review and placement must match");
  const font=await field(1).evaluate(btn=>parseFloat(getComputedStyle(btn.firstChild).fontSize));
  assert.ok(Math.abs(font/(await field(1).boundingBox()).height-14/22)<.01);
  const titleSize=await mark.evaluate(el=>el.getBoundingClientRect().height*192/el.naturalHeight);
  const pageScale=(await page.locator(".page").first().boundingBox()).height/792;
  assert.ok(Math.abs(titleSize/pageScale-14)<.2, "Default typed text is 14 PDF points");
  assert.ok(Math.abs(font/pageScale-14)<.2, "Default date is 14 PDF points");
  const enlarged=await field(3).evaluate(btn=>parseFloat(getComputedStyle(btn.firstChild).fontSize));
  assert.ok(Math.abs(enlarged/pageScale-28)<.2, "Double-height dates are 28 PDF points");
  await snapshot("Opus-Signing-Submit.png");
  await loc("submit").click();
  await loc("complete").waitFor();
  await page.locator(".page.ready").first().waitFor();
  await snapshot("Opus-Signing-Complete.png");
  assert.equal(await loc("doneTitle").innerText(),"Signing complete");
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(await page.locator(".field").count(),0);
  assert.equal(count("submit"),1);
  assert.ok(calls.some(x=>x.action==="activity"&&x.args.event==="field_removed"));
  const submitted=calls.find(x=>x.action==="submit").args;
  const {png,...signature}=submitted.signature;
  assert.ok(png===previewPNG, "Submitted and adopted signatures must match");
  assert.deepEqual({...submitted,signature},{
    token,consent:true,signature:{type:"typed",text:"Jordan Lee",em:192},document_sha256:sha,
    signing_date:data.signing_date,signature_field_ids:["s1","s2"],date_field_ids:["d1","d2"]
  });
  const delivered=page.waitForEvent("download");
  await loc("download").click();
  assert.equal((await delivered).suggestedFilename(),"Signed-document.pdf");
  assert.equal(count("download"),1);
  await loc("exit").click();
  assert.equal(await page.locator(".page").count(),0);
  assert.equal(await loc("name").textContent(),"");
  await page.reload();await page.getByText("Invitation unavailable").waitFor();
  assert.equal(count("review"),2);

  state="pending"; expected="signed";
  await page.setViewportSize({width:390,height:844});
  await open();await active();
  assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
  assert.equal(await loc("advance").getAttribute("aria-label"),"Next required field");
  assert.ok((await loc("advance").boundingBox()).height>=44);
  await snapshot("Opus-Signing-Mobile.png");
  await loc("advance").tap();
  assert.equal(await loc("advance").innerText(),"Sign here");
  await loc("advance").tap();
  await loc("preview").waitFor();
  await loc("preview").evaluate(img=>img.decode());
  assert.equal(await loc("fullName").evaluate(n=>document.activeElement===n),false);
  await snapshot("Opus-Signing-Mobile-Type.png");
  await loc("draw").tap();
  assert.equal(await loc("apply").isEnabled(),false);
  await drawExample(page,loc("pad"),true);
  assert.equal(await loc("apply").isEnabled(),true);
  await snapshot("Opus-Signing-Mobile-Draw.png");
  await loc("apply").tap();
  await completedFields(1);
  assert.equal(await loc("mobileBar").getAttribute("aria-valuetext"),"1 of 4 fields complete");
  assert.equal(await loc("advance").innerText(),"Confirm date");
  assert.match(await loc("mobileHint").innerText(),/01\/04\/2027/);
  await snapshot("Opus-Signing-Mobile-Date.png");
  await loc("advance").tap();
  await completedFields(2);
  assert.equal(await loc("advance").innerText(),"Sign here");
  await loc("advance").tap();
  await loc("apply").tap();
  await completedFields(3);
  assert.equal(await loc("advance").innerText(),"Confirm date");
  await loc("advance").tap();
  await completedFields(4);
  assert.equal(await loc("toggle").getAttribute("aria-expanded"),"true");
  assert.equal(await loc("submit").isDisabled(),true);
  assert.equal(await loc("summary").isVisible(),true);
  await loc("advance").tap();
  assert.equal(await loc("advance").innerText(),"Review");
  await loc("advance").tap();
  await loc("consent").check();
  assert.ok(await loc("submit").evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  await snapshot("Opus-Signing-Mobile-Review.png");
  assert.equal(count("submit"),1);
  await loc("submit").click();
  await loc("complete").waitFor();
  assert.equal(await loc("doneTitle").innerText(),"Signature received");
  assert.equal(await loc("download").isVisible(),false);
  assert.equal(count("submit"),2);
  await page.locator(".page.ready").first().waitFor();
  await snapshot("Opus-Signing-Mobile-Signed.png");
  await loc("advance").tap();
  await loc("doneInfo").filter({hasText:/Still waiting/}).waitFor();
  state="finalized";
  await loc("advance").tap();
  await page.getByText("Everyone has signed.",{exact:false}).waitFor();
  assert.equal(await loc("advance").innerText(),"Download PDF");
  await page.locator(".page.ready").first().waitFor();
  await snapshot("Opus-Signing-Mobile-Complete.png");
  assert.equal(count("submit"),2);
  const drawn=calls.filter(x=>x.action==="submit")[1].args.signature;
  assert.equal(drawn.type,"drawn");assert.match(drawn.png,/^data:image\/png;base64,/);
  assert.deepEqual(Object.keys(drawn).sort(),["png","type"]);
  const uploadedInk=Buffer.from(drawn.png.split(",")[1],"base64");
  assert.ok(uploadedInk.readUInt32BE(16)<1200 && uploadedInk.readUInt32BE(20)<360);
  await open();await loc("complete").waitFor();assert.equal(await page.locator(".field").count(),0);
  for (const [error,headline] of [["locked","This request is locked"],["expired","This invitation has expired"],
    ["invalid_token","Invitation unavailable"],["cancelled","Signing request cancelled"]]) {
    condition=error;
    await open();await page.getByText(headline).waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.length),0);
    assert.equal(await page.locator(".page").count(),0);
    assert.ok(!(await page.locator("body").innerText()).includes("Never expose"));
    if(error==="expired")await snapshot("Opus-Signing-Expired.png");
    if(error==="cancelled")await snapshot("Opus-Signing-Cancelled.png");
  }
  state="pending";condition="";omitField=true;
  await open();await loc("retry").waitFor();
  assert.equal(await loc("submit").isVisible(),false);
  assert.equal(count("submit"),2);

  // A date or document change clears every placement and requires fresh consent.
  omitField=false; submitError="changed";
  await page.setViewportSize({width:320,height:568});
  await open();await active();
  assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
  await loc("toggle").click();
  await page.locator(".entry").nth(2).click();
  await field(2).click();
  await loc("apply").click();
  await field(3).click();
  await field(0).click();
  await loc("apply").click();
  await field(1).click();
  await loc("consent").check();
  await loc("submit").click();
  await page.getByText("The document or signing date changed").waitFor();
  assert.equal(count("submit"),3);
  await loc("retry").click();
  await active();
  assert.equal(await loc("amount").textContent(),"0 of 4");
  assert.equal(await loc("submit").isEnabled(),false);
  assert.equal(await loc("consent").isChecked(),false);
  assert.equal(count("submit"),3);
  await loc("exit").click();
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  submitError="";
  await page.setViewportSize({width:390,height:844});
  for (const route of ["review","page","activity","submit","download"]) {
    state=route==="download"?"finalized":"pending";
    cancelledAt=route;
    await open();
    if(route==="activity" || route==="submit") {
      await active();
      await field(0).tap();
      await loc("apply").tap();
      if(route==="submit") {
        await loc("advance").tap();
        await loc("advance").tap();
        await loc("apply").tap();
        await loc("advance").tap();
        await loc("consent").check();
        await loc("submit").tap();
      }
    } else if(route==="download") {
      await loc("complete").waitFor();
      await loc("advance").tap();
    }
    await page.getByText("Signing request cancelled").waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.length),0);
    assert.equal(await page.locator(".page").count(),0);
    assert.equal(await loc("reviewInk").getAttribute("src"),null);
    assert.equal(await loc("fullName").inputValue(),"");
    assert.equal(await loc("retry").isHidden(),true);
    assert.equal(await loc("headline").evaluate(n=>document.activeElement===n),true);
    assert.equal(await loc("workspace").isHidden(),true);
  }
  assert.equal(count("submit"),4);
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
});
