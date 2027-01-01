// Standalone signing invitation. No accounts portal state or third-party dependencies.
(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const mobile = matchMedia("(max-width:890px)");
  const base = "https://api.opusjuris.com/api/signing/";
  const validToken = /^[A-Za-z0-9_-]{43}$/;
  const icons = name => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + name);
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
  };
  const make = (tag, name, label) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (label !== undefined) node.textContent = label;
    return node;
  };
  const click = (id, fn) => el(id).addEventListener("click", fn);
  const reader = el("reader"), pages = el("pages"), dialog = el("signature");
  const draft = new Set();
  const blobs = new Set();
  const failed = new Set();
  let token = "", alias = "", doc, signatures = [], fields = [], sheets = [], adopted = null;
  let editing = null, mode = "typed", focusId = "", guided = null, zoom = 1, pageNumber = 1;
  let observer, controller = new AbortController(), expiry, credentialExpiry, busy = false;
  const unseal = () => {
    // A tab-local, short-lived reference is used only to survive a reload.
    // Scrub the fragment even when storage is unavailable. Never store a PDF or signature.
    let value = location.hash.slice(1);
    const old = history.state?.invitation;
    const fresh = !!location.hash;
    clearTimeout(credentialExpiry);
    alias = fresh ? crypto.randomUUID() : old;
    history.replaceState(alias ? {invitation:alias} : null, "", location.pathname);
    try {
      const key = "oj.sign." + alias;
      // Opening a different invitation in this tab retires its previous one,
      // even if the browser reached it via another page in between.
      for (const k of Object.keys(sessionStorage)) {
        if (k.startsWith("oj.sign.") && k !== key) sessionStorage.removeItem(k);
      }
      let until;
      if (fresh && validToken.test(value)) {
        until = Date.now()+1800000;
        sessionStorage.setItem(key, JSON.stringify({value,until}));
      } else if (!fresh && alias) {
        const cached = JSON.parse(sessionStorage.getItem(key));
        if (cached?.until > Date.now()) { value = cached.value; until = cached.until; }
        else sessionStorage.removeItem(key);
      }
      if (until) credentialExpiry = setTimeout(forget, until-Date.now());
    } catch { /* Storage disabled. The link still opens once. */ }
    return validToken.test(value) ? value : "";
  };
  const forget = () => {
    clearTimeout(credentialExpiry);
    try { if (alias) sessionStorage.removeItem("oj.sign." + alias); } catch {}
    alias = "";
    history.replaceState(null, "", location.pathname);
  };
  function discard() {
    observer?.disconnect();
    activity = Promise.resolve();
    controller.abort();
    clearTimeout(expiry);
    controller = new AbortController();
    if (dialog.open) dialog.close();
    clearInk();
    el("fullName").value = "";
    el("preview").removeAttribute("src");
    el("reviewInk").removeAttribute("src");
    el("reviewInk").alt = "";
    el("summary").hidden = true;
    el("advance").removeAttribute("aria-label");
    typedInk = null;
    el("consent").checked = false;
    el("alert").textContent = "";
    pages.replaceChildren();
    el("fields").replaceChildren();
    blobs.forEach(url => URL.revokeObjectURL(url));
    blobs.clear();
    draft.clear();
    failed.clear();
    fields = []; signatures = []; sheets = []; adopted = null; editing = null;
    doc = null; focusId = ""; guided = null; busy = false;
    zoom = 1; pageNumber = 1;
    el("workspace").hidden = el("heading").hidden = el("exit").hidden = true;
    for (const id of ["title","from","email","name","which","dateValue","announcement","mobileHint",
        "mobileStatus","signatureCount","dateCount","doneInfo","doneTitle"]) el(id).textContent = "";
  }
  function message(headline, reason, retry = false) {
    discard();
    if (!retry) { forget(); token = ""; }
    el("headline").textContent = headline;
    el("reason").textContent = reason;
    el("retry").hidden = !retry;
    el("state").hidden = false;
    el("headline").focus({preventScroll:true});
  }
  const messages = {
    invalid_token:["Invitation unavailable", "Open the complete link from your invitation, or ask the sender for a new one."],
    expired:["This invitation has expired", "This link can no longer open the document. Ask the sender for a new invitation."],
    cancelled:["Signing request cancelled", "The sender cancelled this request. You can close this page or contact the sender if you still need to sign."],
    locked:["This request is locked", "You can no longer sign with this link. Contact the sender if you need assistance."],
    changed:["The document or signing date changed", "Open the latest copy and review the fields again before signing.", true],
    rate_limited:["Please wait a moment", "There were too many requests. Wait a minute, then try again.", true],
    unavailable:["Could not open this document", "Check your connection and try again.", true]
  };
  const terminal = new Set(["locked","expired","cancelled","invalid_token","changed"]);
  function stop(code) {
    message(...(Object.hasOwn(messages, code) ? messages[code] : messages.unavailable));
  }
  async function post(route, input = {}, mime = "application/json") {
    const {signal} = controller;
    if (!token) throw {code:"invalid_token"};
    const requestSignal = typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.any([signal, AbortSignal.timeout(route === "activity" ? 6000 : 90000)]) : signal;
    const response = await fetch(base + route, {
      method:"POST", cache:"no-store", credentials:"omit", redirect:"error",
      signal:requestSignal, headers:{"Content-Type":"application/json"}, referrerPolicy:"no-referrer",
      body:JSON.stringify({token, ...input})
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (signal.aborted) throw {name:"AbortError"};
      throw {code:error?.code || "unavailable"};
    }
    if (response.headers.get("content-type")?.split(";")[0].trim() !== mime) throw {code:"unavailable"};
    const value = mime === "application/json" ? await response.json() : await response.blob();
    if (signal.aborted) throw {name:"AbortError"};
    return value;
  }
  function validDocument(data) {
    if (!data || !["pending","signed","finalized"].includes(data.status) ||
        !Array.isArray(data.pages) || !data.pages.length ||
        !data.pages.every((p,i) => p.page === i+1 && p.width > 0 && p.height > 0 &&
          Number.isFinite(p.width) && Number.isFinite(p.height))) return false;
    if (data.status !== "pending") return true;
    const list = data.fields;
    return /^[0-9a-f]{64}$/i.test(data.document_sha256) &&
      /^\d{2}\/\d{2}\/\d{4}$/.test(data.signing_date) && Array.isArray(list)
      && list.some(f => f.type === "signature")
      && list.every(f => typeof f.id === "string" && f.id && ["signature","date"].includes(f.type)
        && Number.isInteger(f.page) && !!data.pages[f.page-1]
        && [f.x,f.y,f.width,f.height].every(Number.isFinite)
        && f.x >= 0 && f.y >= 0 && f.width > 0 && f.height > 0
        && f.x+f.width <= 1.00001 && f.y+f.height <= 1.00001)
      && new Set(list.map(f => f.id)).size === list.length;
  }
  async function review() {
    el("retry").hidden = true;
    el("headline").textContent = "Opening your invitation…";
    el("reason").textContent = "Checking your document with Opus Juris.";
    // Each new visit, including a permitted refresh, records a fresh /review on the server.
    try {
      const data = await post("review");
      if (!validDocument(data)) return stop("unavailable");
      show(data);
    } catch (e) { if (e.name !== "AbortError") stop(e.code); }
  }
  function checkExpiry() {
    const left = Date.parse(doc?.expires_at) - Date.now();
    if (!Number.isFinite(left)) return;
    if (left <= 0) { stop("expired"); return; }
    clearTimeout(expiry);
    expiry = setTimeout(checkExpiry, Math.min(left, 2147483647));
  }
  function show(data) {
    discard();
    doc = data;
    checkExpiry();
    if (!doc) return;
    const pending = doc.status === "pending", final = doc.status === "finalized";
    el("workspace").classList.toggle("completed",!pending);
    el("mobileBar").hidden = !pending;
    el("refresh").disabled = el("download").disabled = el("advance").disabled = false;
    el("complete").hidden = pending;
    el("state").hidden = true;
    el("pending").hidden = !pending;
    el("workspace").hidden = el("heading").hidden = el("exit").hidden = false;
    el("title").textContent = doc.title || "Document for signature";
    el("from").textContent = "From " + [doc.sender_name,doc.sender_email].filter(Boolean).join(" · ");
    el("name").textContent = doc.name;
    el("email").textContent = doc.email;
    el("identity").textContent = pending ? "Signing as" : "Signed by";
    el("count").textContent = doc.pages.length;
    el("current").max = doc.pages.length;
    el("current").value = "1";
    el("current").style.width = Math.max(40, String(doc.pages.length).length * 10 + 14) + "px";
    pages.style.width = "";
    sheets = doc.pages.map(p => {
      const box = make("section","page");
      box.style.aspectRatio = p.width + " / " + p.height;
      box.setAttribute("aria-label","Page " + p.page);
      box.dataset.page = p.page;
      const placeholder = make("span","","Loading page " + p.page + "…");
      box.append(placeholder);
      pages.append(box);
      return {box, placeholder, page:p.page};
    });
    if (pending) {
      fields = [...doc.fields].sort((a,b) => a.page-b.page || a.y-b.y || a.x-b.x);
      signatures = fields.filter(f => f.type === "signature");
      fields.forEach(buildField);
      focusId = fields[0].id;
      render();
      expand(false);
    } else {
      forget();
      el("doneTitle").textContent = final ? "Signing complete" : "Signature received";
      el("doneInfo").textContent = final
        ? "Everyone has signed. Download the signed PDF for your records before this invitation expires."
        : "Your part is complete. Reopen the original invitation after everyone signs to download the signed PDF.";
      el("download").hidden = !final;
      el("refresh").hidden = final;
      el("mobileStatus").textContent = final ? "Signing complete" : "Signature received";
      el("advance").textContent = final ? "Download PDF" : "Check status";
      expand(true);
      el("doneTitle").focus({preventScroll:true});
    }
    reader.scrollTo(0,0);
    updateToolbar();
    observer = new IntersectionObserver(changes => {
      for (const entry of changes) {
        const sheet = sheets[Number(entry.target.dataset.page)-1];
        if (entry.isIntersecting && sheet?.box === entry.target) loadPage(sheet);
      }
    }, {root:reader, rootMargin:"120px 0px"});
    sheets.forEach(s => observer.observe(s.box));
  }
  async function loadPage(sheet) {
    if (sheet.loading || sheet.loaded) return;
    const {box,placeholder,page} = sheet, {signal} = controller;
    sheet.loading = true;
    placeholder.textContent = "Loading page " + page + "…";
    try {
      const blob = await post("page",{page},"image/png");
      const url = URL.createObjectURL(blob);
      blobs.add(url);
      const img = new Image();
      img.alt = "Document page " + page;
      img.draggable = false;
      img.src = url;
      await img.decode();
      if (signal.aborted) return;
      box.prepend(img);
      placeholder.remove();
      sheet.loaded = true;
      box.classList.add("ready");
      observer.unobserve(box);
      failed.delete(page);
      if (sheet.goTo && sheet.goTo.id === focusId) goTo(sheet.goTo);
      sheet.goTo = null;
    } catch (e) {
      if (signal.aborted) return;
        if (terminal.has(e.code)) return stop(e.code);
      failed.add(page);
      const retry = make("button","","Retry page " + page);
      retry.onclick = () => loadPage(sheet);
      placeholder.replaceChildren(retry);
    } finally {
      sheet.loading = false;
      if (!signal.aborted && doc?.status === "pending") updateSubmit();
    }
  }
  function updateToolbar() {
    if (!sheets.length) return;
    const top = reader.getBoundingClientRect().top + reader.clientHeight * .35;
    let ix = 0;
    while (ix < sheets.length-1 && sheets[ix].box.getBoundingClientRect().bottom < top) ix++;
    pageNumber = ix + 1;
    if (document.activeElement !== el("current")) el("current").value = pageNumber;
    el("prev").disabled = pageNumber === 1;
    el("next").disabled = pageNumber === sheets.length;
    el("smaller").disabled = zoom <= .5;
    el("bigger").disabled = zoom >= 3;
    el("fit").textContent = zoom === 1 ? "Fit width" : Math.round(zoom*100) + "%";
    if (mobile.matches && doc?.status === "pending") mobileAction();
  }
  function toPage(n) {
    const page = sheets[Math.max(0,Math.min(sheets.length-1, Math.round(n)-1))];
    if (!page) return;
    page.box.scrollIntoView({block:"start",inline:"center"});
    updateToolbar();
  }
  function resize(factor) {
    const item = sheets[pageNumber-1]?.box;
    if (!item) return;
    const offset = (reader.getBoundingClientRect().top-item.getBoundingClientRect().top)/item.offsetHeight;
    zoom = Math.min(3,Math.max(.5,factor));
    pages.style.width = zoom === 1 ? "" : "min(" + zoom*100 + "%," + zoom*850 + "px)";
    reader.scrollTop += item.getBoundingClientRect().top-reader.getBoundingClientRect().top+offset*item.offsetHeight;
    reader.scrollLeft = (reader.scrollWidth-reader.clientWidth)/2;
    updateToolbar();
  }
  const expand = on => {
    el("workspace").classList.toggle("expanded",on && mobile.matches);
    el("toggle").setAttribute("aria-expanded",String(on && mobile.matches));
    if (doc?.status === "pending") mobileAction();
    if (on) el("details").scrollTop = 0;
  };
  function buildField(f, index) {
    f.target = make("button","field " + f.type);
    f.label = (f.type === "signature" ? "Signature" : "Signing date");
    for (const [prop,n] of Object.entries({left:f.x,top:f.y,width:f.width,height:f.height})) {
      f.target.style[prop] = n*100+"%";
    }
    f.target.onclick = () => {
      if (busy || !sheets[f.page-1].loaded) return;
      focusId = f.id;
      if (f.type === "signature") edit(f);
      else confirmField(f,!draft.has(f.id));
    };
    sheets[f.page-1].box.append(f.target);
    f.entry = make("button","entry");
    f.entry.onclick = () => goTo(f);
    el("fields").append(f.entry);
    f.index = index;
  }
  const remaining = () => fields.filter(f => !draft.has(f.id));
  const ready = () => !!adopted && fields.length > 0 && remaining().length === 0;
  function announce(value) {
    if (el("announcement").textContent !== value) el("announcement").textContent = value;
  }
  // Mobile PDF coordinates can produce fields smaller than a fingertip.
  // Only offer a placement action when the guided field is on screen.
  function visibleGuide() {
    if (!guided || guided.id !== focusId || draft.has(guided.id) || !sheets[guided.page-1]?.loaded ||
        el("workspace").classList.contains("expanded")) return null;
    const box = guided.target.getBoundingClientRect(), clip = reader.getBoundingClientRect();
    const x = box.x + box.width/2, y = box.y + box.height/2;
    return x >= clip.left && x <= clip.right && y >= clip.top && y <= clip.bottom ? guided : null;
  }
  function mobileAction() {
    const guide = visibleGuide(), next = el("advance"), hint = el("mobileHint");
    const review = ready(), expanded = el("workspace").classList.contains("expanded");
    let label = "Next field", description = "Next required field", detail = "View signing details";
    if (review) {
      label = expanded ? "View document" : "Review";
      description = expanded ? "Return to document" : "Review before submitting";
      detail = "All fields complete";
    } else if (guide) {
      const date = guide.type === "date";
      label = date ? "Confirm date" : "Sign here";
      detail = (date ? doc.signing_date : "Signature") + " · Page " + guide.page;
      description = (date ? "Confirm date " + doc.signing_date : "Sign here") + ", page " + guide.page;
    } else if (expanded) detail = "Return to document";
    if (next.textContent !== label) next.textContent = label;
    if (hint.textContent !== detail) hint.textContent = detail;
    next.setAttribute("aria-label",description);
  }
  function goTo(f) {
    if (!f || busy) return;
    expand(false);
    focusId = f.id;
    guided = f;
    render();
    const sheet = sheets[f.page-1];
    if (sheet.loaded) {
      f.target.scrollIntoView({block:"center",inline:"center"});
      f.target.focus({preventScroll:true});
        mobileAction();
    } else {
      sheet.goTo = f;
      toPage(f.page);
      if (!failed.has(f.page)) loadPage(sheet);
    }
  }
  function advance() {
    const rest = remaining();
    if (rest.length) goTo(rest.find(f => f.id === focusId) || rest[0]);
    else {
      expand(true);
      el("stepTitle").focus({preventScroll:true});
      el("stepTitle").scrollIntoView({block:"nearest"});
    }
  }
  function confirmField(f,on) {
    guided = null;
    el("consent").checked = false;
    if (on !== draft.has(f.id)) record(f, on);
    if (on) draft.add(f.id);
    else draft.delete(f.id);
    const rest = remaining();
    const next = rest.find(x => x.index > f.index) || rest[0];
    focusId = next?.id || "";
    render();
    if (on && next) goTo(next);
    if (!rest.length) advance();
  }
  function render() {
    if (doc?.status !== "pending") return;
    // Preview the same adopted image sent to the server for every placement.
    for (const f of fields) {
      const done = draft.has(f.id), selected = f.id === focusId, isDate = f.type === "date";
      const action = isDate ? (done ? "Unconfirm" : "Confirm") + " date " + doc.signing_date :
        (done ? "Edit signature" : "Sign here");
      f.target.classList.toggle("active",selected);
      f.target.classList.toggle("done",done);
      f.target.title = action;
      f.target.setAttribute("aria-label",action + ", page " + f.page + ", field " + (f.index+1));
      f.entry.setAttribute("aria-label", f.label + ", page " + f.page + ", field " + (f.index+1) +
        (done ? ", complete" : ", required"));
      if (selected) f.entry.setAttribute("aria-current","step");
      else f.entry.removeAttribute("aria-current");
      if (isDate) f.target.setAttribute("aria-pressed",String(done));
      f.entry.classList.toggle("active",selected);
      f.entry.classList.toggle("done",done);
      f.entry.replaceChildren(icons(done?"check":isDate?"cal":"pen"),make("span","",f.label),make("small","","Page "+f.page));
      if (isDate) f.target.replaceChildren(make("span","",doc.signing_date));
      else if (!done) f.target.replaceChildren(icons("pen"), make("span","","Sign here"));
      else {
        const img = new Image();
        img.src = adopted.png;
        img.alt = adopted.type === "typed" ? "Your adopted signature" : "Your drawn signature";
        // 14 pt at a 28 pt field, scaled with the height. CSS object-fit
        // also caps the width and keeps the entire name in a narrow box.
        if (adopted.type === "typed") img.style.height = Math.min(90, 50*adopted.height/adopted.em)+"%";
        f.target.replaceChildren(img);
      }
    }
    const total = fields.length, review = ready(), left = total - draft.size;
    el("amount").textContent = draft.size + " of " + total;
    el("mobileStatus").textContent = "Fields · " + draft.size + " of " + total;
    for (const id of ["bar","mobileBar"]) {
      el(id).max = total;
      el(id).value = draft.size;
      el(id).setAttribute("aria-valuetext", draft.size + " of " + total + " fields complete");
    }
    el("jump").hidden = review;
    el("stepTitle").textContent = review ? "Review before submitting" : "Review and sign";
    el("summary").hidden = !review;
    if (review) {
      const number = signatures.length, dates = total - number;
      el("signatureCount").textContent = number === 1 ? "1 signature" : number + " signatures";
      el("reviewInk").src = adopted.png;
      el("reviewInk").alt = adopted.type === "typed" ? "Signature of " + adopted.text : "Your drawn signature";
      el("reviewDates").hidden = !dates;
      el("dateCount").textContent = dates === 1 ? "1 date" : dates + " dates";
      el("dateValue").textContent = dates ? doc.signing_date : "";
    } else {
      el("reviewInk").removeAttribute("src");
      el("reviewInk").alt = "";
    }
    el("instructions").textContent = review ? "Check your entries. Select a field to revisit it before you submit."
      : fields.find(f => f.id === focusId)?.type === "date"
        ? "Select the highlighted date to confirm it. The signing date uses Eastern time."
        : "Select each highlighted field. You’ll review your entries before submitting.";
    const active = fields.find(f => f.id === focusId);
    announce(review ? "All required fields are complete. Review your entries before submitting." :
      left + (left === 1 ? " required field left." : " required fields left.") +
      (active ? " " + active.label + " on page " + active.page + "." : ""));
    if (active) {
      const holder = el("fields");
      holder.scrollTop += active.entry.getBoundingClientRect().top - holder.getBoundingClientRect().top
        - Math.max(0, (holder.clientHeight-active.entry.offsetHeight)/2);
    }
    updateSubmit();
    mobileAction();
  }
  function updateSubmit() {
    el("advance").disabled = el("jump").disabled = busy;
    el("consent").disabled = !ready() || busy;
    el("submit").disabled = !ready() || busy || !el("consent").checked || !!failed.size;
    el("submit").textContent = busy ? "Submitting…" : "Submit";
    if (failed.size) el("alert").textContent = "Retry page " + [...failed][0] + " before submitting.";
    else if (el("alert").textContent.startsWith("Retry page")) el("alert").textContent = "";
  }

  // The event stream is supplementary. Submission sends all applied IDs for
  // server-side completeness checks even if an activity request was interrupted.
  let activity = Promise.resolve();
  function record(field, applied) {
    const {signal} = controller;
    activity = activity.then(async () => {
      if (signal.aborted) return;
      try {
        await post("activity",{event:applied ? "field_applied" : "field_removed",field_id:field.id});
      } catch (e) {
        if (!signal.aborted && terminal.has(e.code)) stop(e.code);
      }
    });
  }

  const pad = el("pad"), ctx = pad.getContext("2d");
  let pointer, hasInk, dirty, savedInk, last;
  ctx.lineWidth = 6; ctx.lineJoin = ctx.lineCap = "round"; ctx.strokeStyle = "#0c1d3a";
  function clearInk() {
    savedInk = "";
    pointer = last = null;
    hasInk = false;
    dirty = true;
    ctx.clearRect(0,0,pad.width,pad.height);
  }
  function point(e) {
    const box = pad.getBoundingClientRect();
    return [(e.clientX-box.left)*pad.width/box.width,(e.clientY-box.top)*pad.height/box.height];
  }
  pad.onpointerdown = e => {
    if (e.button !== 0 || pointer != null) return;
    e.preventDefault();
    pointer = e.pointerId;
    pad.setPointerCapture(pointer);
    last = point(e);
  };
  pad.onpointermove = e => {
    if (pointer !== e.pointerId) return;
    const p = point(e);
    if (Math.hypot(p[0]-last[0],p[1]-last[1]) < 1) return;
    ctx.beginPath();
    ctx.moveTo(...last);
    ctx.lineTo(...p);
    ctx.stroke();
    last = p;
    hasInk = dirty = true;
    el("apply").disabled = true;
  };
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    refreshDraft();
  };
  function changeMode(value) {
    mode = value;
    el("type").setAttribute("aria-pressed", String(mode === "typed"));
    el("draw").setAttribute("aria-pressed", String(mode === "drawn"));
    el("typed").hidden = mode !== "typed";
    el("drawn").hidden = mode !== "drawn";
    refreshDraft();
  }
  function trimmedInk(canvas = pad) {
    const {width,height} = canvas;
    const pixels = canvas.getContext("2d").getImageData(0,0,width,height).data;
    let left = width, right = 0, top = height, bottom = 0;
    for (let y=0; y<height; y++) {
      for (let x=0; x<width; x++) {
        if (pixels[4*(y*width+x)+3] < 23) continue;
        left = Math.min(left,x); right = Math.max(right,x);
        top = Math.min(top,y); bottom = Math.max(bottom,y);
      }
    }
    const w = right-left+1, h = bottom-top+1;
    if (w < 6 || h < 3) return "";
    const cropped = make("canvas");
    cropped.width = w;
    cropped.height = h;
    cropped.getContext("2d").drawImage(canvas,left,top,w,h,0,0,w,h);
    return {png:cropped.toDataURL("image/png"),height:h};
  }
  let typedInk = null, scriptFace = "loading";
  function fontReady(loaded) {
    scriptFace = loaded ? "ready" : "failed";
    if (dialog.open) refreshDraft();
  }
  // A missing local font must never substitute a different signature.
  if (document.fonts) document.fonts.load("160px Allura", "Signature")
    .then(faces => fontReady(faces.length > 0), () => fontReady(false));
  else fontReady(false);

  function scriptInk(text) {
    if (adopted?.type === "typed" && adopted.text === text) return adopted;
    if (typedInk?.text === text) return typedInk;
    const surface = make("canvas"), pen = surface.getContext("2d");
    let em = 192, metrics;
    do {
      pen.font = em + "px Allura";
      metrics = pen.measureText(text);
      const width = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) + 16;
      const height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) + 16;
      if (width <= 1600 && height <= 600) {
        surface.width = width;
        surface.height = height;
        pen.font = em + "px Allura";
        pen.fillStyle = "#0c1d3a";
        pen.fillText(text, 8 + metrics.actualBoundingBoxLeft, 8 + metrics.actualBoundingBoxAscent);
        const image = trimmedInk(surface);
        if (image) return typedInk = {type:"typed",text,em,...image};
        break;
      }
      em = Math.min(em-1, Math.floor(em*Math.min(1560/width,560/height)));
    } while (em >= 8);
    return null;
  }
  function currentSignature() {
    if (mode === "typed") {
      const text = el("fullName").value.trim().normalize("NFC");
      if (scriptFace === "ready" && text && text.length <= 100) {
        try { return scriptInk(text) || {type:mode,text}; } catch { /* offer Draw */ }
      }
      return {type:mode,text};
    }
    if (dirty) {
      savedInk = hasInk ? trimmedInk()?.png || "" : "";
      dirty = false;
    }
    return {type:mode,png:savedInk};
  }
  function different(sig) {
    return !!adopted && (adopted.type !== sig.type || adopted.text !== sig.text || adopted.png !== sig.png);
  }
  function refreshDraft() {
    const sig = currentSignature();
    let error = "";
    if (sig.type === "typed") {
      const sample = el("preview");
      sample.hidden = !sig.png;
      if (sig.png) sample.src = sig.png;
      else sample.removeAttribute("src");
      if (!/\p{L}/u.test(sig.text) || sig.text.length > 100) error = "Enter your signing name.";
      else if (!/^[\x20-\x7e\u00a1-\u017f\u2010-\u2019\u201c-\u201d]+$/.test(sig.text)) {
        error = "Use Draw to preserve the characters in your name.";
      } else if (scriptFace === "loading") error = "Preparing your signature…";
      else if (!sig.png || sig.png.length > 699072) error = "Use Draw to create your signature.";
    } else if (!sig.png) error = "Draw with your finger, pen or mouse.";
    else if (sig.png.length > 699072) error = "Clear the drawing and try a simpler signature.";
    const changed = different(sig) && signatures.some(f => f !== editing && draft.has(f.id));
    el("caution").textContent = error || (changed
      ? "Changing your signature clears earlier signature placements. Apply the new one at each location."
      : "This adds your signature here. You can make changes until you select Submit.");
    el("apply").textContent = !adopted || different(sig) ? "Adopt signature" : "Apply here";
    el("apply").disabled = !!error;
  }
  function edit(f) {
    editing = f;
    el("sigTitle").textContent = draft.has(f.id) ? "Edit your signature" : "Add your signature";
    el("which").textContent = "Page " + f.page + " · Signature " + (signatures.indexOf(f)+1) + " of " + signatures.length;
    el("remove").hidden = !draft.has(f.id);
    el("fullName").value = adopted?.text || doc.name || "";
    clearInk();
    if (adopted?.type === "drawn") {
      ctx.putImageData(adopted.bitmap,0,0);
      savedInk = adopted.png;
      hasInk = true;
      dirty = false;
    }
    dialog.showModal();
    changeMode(adopted?.type || "typed");
    // Leave the phone keyboard closed until the signer taps their name.
    if (mode === "typed" && !mobile.matches) el("fullName").select();
    else el(mode === "typed" ? "type" : "draw").focus({preventScroll:true});
  }
  function apply() {
    if (!editing || busy || pointer != null || el("apply").disabled) return;
    const sig = currentSignature();
    if (different(sig)) {
      for (const f of signatures) if (draft.delete(f.id)) record(f,false);
    }
    if (sig.type === "drawn") sig.bitmap = ctx.getImageData(0,0,pad.width,pad.height);
    adopted = sig;
    dialog.close();
    confirmField(editing,true);
  }
  function remove() {
    if (!editing || busy) return;
    dialog.close();
    confirmField(editing,false);
    if (!signatures.some(f => draft.has(f.id))) adopted = null;
  }
  async function submit() {
    if (busy || !ready() || !el("consent").checked || failed.size || dialog.open) return;
    busy = true;
    el("alert").textContent = "";
    updateSubmit();
    const {signal} = controller;
    try {
      await Promise.race([activity, new Promise(resolve => setTimeout(resolve, 2500))]);
      if (signal.aborted) return;
      const result = await post("submit",{
        consent:true, document_sha256:doc.document_sha256, signing_date:doc.signing_date,
        signature_field_ids:signatures.map(f => f.id),
        date_field_ids:fields.filter(f => f.type === "date").map(f => f.id),
        signature:adopted.type === "typed" ? {type:"typed",text:adopted.text,png:adopted.png,em:adopted.em} :
                                             {type:"drawn",png:adopted.png}
      });
      if (!["signed","finalized"].includes(result?.status)) throw {code:"unavailable"};
      show({...doc, ...result, fields:[]});
    } catch (e) {
      if (signal.aborted) return;
      if (e.code === "invalid") {
        busy = false;
        el("consent").checked = false;
        updateSubmit();
        el("alert").textContent = "Check the highlighted fields or try drawing your signature again.";
        expand(true);
        el("alert").scrollIntoView({block:"nearest"});
      } else if (terminal.has(e.code) || e.code === "rate_limited") stop(e.code);
      else message("Check your signing status", "We couldn’t confirm the submission. Check the latest status before signing again.",true);
    }
  }
  async function checkStatus() {
    if (doc?.status !== "signed" || busy) return;
    const {signal} = controller;
    busy = el("refresh").disabled = el("advance").disabled = true;
    el("alert").textContent = "";
    announce("Checking signing status.");
    try {
      const data = await post("review");
      if (!validDocument(data) || data.id !== doc.id || data.status === "pending") return stop("changed");
      if (data.status === "finalized") return show(data);
      el("doneInfo").textContent = "Still waiting for the remaining signatures. Reopen this invitation later to download the completed PDF.";
      announce(el("doneInfo").textContent);
      expand(true);
    } catch (e) {
      if (signal.aborted) return;
      if (terminal.has(e.code)) return stop(e.code);
      el("alert").textContent = "Could not check the signing status. Try again in a moment.";
      expand(true);
    } finally {
      if (!signal.aborted) busy = el("refresh").disabled = el("advance").disabled = false;
    }
  }
  async function download() {
    if (doc?.status !== "finalized" || el("download").disabled) return;
    const {signal} = controller;
    el("download").disabled = el("advance").disabled = true;
    el("alert").textContent = "";
    try {
      const blob = await post("download",{},"application/pdf");
      const link = make("a");
      link.href = URL.createObjectURL(blob);
      link.download = "Signed-document.pdf";
      blobs.add(link.href);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => { URL.revokeObjectURL(link.href); blobs.delete(link.href); }, 60000);
    } catch (e) {
      if (signal.aborted) return;
      if (terminal.has(e.code)) return stop(e.code);
      expand(true);
      el("alert").textContent = "Could not download your PDF. Try again in a moment.";
    } finally {
      if (!signal.aborted) el("download").disabled = el("advance").disabled = false;
    }
  }

  click("retry", review);
  click("exit", () => message("Document closed", "Open the original invitation if you need to return."));
  click("prev", () => toPage(pageNumber-1));
  click("next", () => toPage(pageNumber+1));
  el("current").onchange = e => { e.target.blur(); toPage(Number(e.target.value) || 1); };
  el("current").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  reader.addEventListener("scroll",updateToolbar,{passive:true});
  click("fit", () => resize(1));
  click("smaller", () => resize(zoom-.25));
  click("bigger", () => resize(zoom+.25));
  click("toggle", () => expand(!el("workspace").classList.contains("expanded")));
  click("advance", () => {
    if (doc?.status === "pending") {
      const guide = visibleGuide();
      if (guide) guide.target.click();
      else if (ready() && el("workspace").classList.contains("expanded")) expand(false);
      else advance();
    }
    else if (doc?.status === "finalized") download();
    else checkStatus();
  });
  click("jump",advance);
  click("type", () => changeMode("typed"));
  click("draw", () => changeMode("drawn"));
  click("clear", () => {clearInk();refreshDraft();});
  click("cancel", () => dialog.close());
  click("cancelX", () => dialog.close());
  click("remove", remove);
  click("apply", apply);
  click("submit", submit);
  click("download",download);
  click("refresh",checkStatus);
  el("consent").onchange = updateSubmit;
  el("fullName").oninput = refreshDraft;
  window.addEventListener("resize", () => { if (dialog.open) refreshDraft(); updateToolbar(); });
  mobile.addEventListener("change", () => { if (doc) expand(doc.status !== "pending" || ready()); });
  window.addEventListener("pagehide", () => { discard(); token = ""; });
  window.addEventListener("pageshow", e => { if (e.persisted) start(); });
  window.addEventListener("hashchange", () => { discard(); start(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && doc) checkExpiry(); });

  function start() {
    if (self !== top) return message("Open your invitation directly", "Open the original link in a separate browser tab.");
    try { token = unseal(); } catch { return stop("invalid_token"); }
    if (!token) return stop("invalid_token");
    el("state").hidden = false;
    review();
  }
  start();
})();
