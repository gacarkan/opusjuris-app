// Opus Juris MCP members: the Join page (/join/) and the member's own page
// (/member/). A member is one person with no firm who uses research,
// validation and reading authorities in Claude or ChatGPT for a monthly fee
// after a free trial. Sign-in is an email and a one-time code emailed to it
// (Supabase Auth on the vendor project, as the firm portal does); everything
// else goes to the back end (/api/member/...), which checks the signed-in
// email against the member. Card numbers are typed into Stripe's own form,
// never here. The body's data-page says which page this is.
(function () {
  "use strict";
  const cfg = window.BILLING_CONFIG || {};
  const PAGE = document.body.dataset.page;
  // The session is kept in the tab only, apart from the firm portal's.
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey,
    { auth: { storage: window.sessionStorage, storageKey: "oj-member-auth" } });
  const API = String(cfg.apiBase || "").replace(/\/+$/, "");
  const $ = (id) => document.getElementById(id);
  // The menus, the warnings under a field and the questions are drawn by forms.js, not by the browser.
  const ui = window.OJForms;
  // Opus Juris Word, the add-in sold on its own (word.js). Nothing of it shows, and every line below that names W
  // does what it always did, unless the server says the add-in is on.
  const W = window.OJWord ? window.OJWord.start({ page: PAGE, sb, api: cfg.apiBase, ui,
    flash: (kind, text) => flash(kind, text), expired: (err) => expiredOut(err), refresh: () => refresh() }) : null;
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((cents || 0) / 100);
  const usd = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(n) || 0);
  // The MCP Membership Agreement version the Join page shows (../agreement/);
  // the back end refuses a registration that names any other.
  const TERMS_VERSION = "1.1";
  // Practice areas (the owner, 2026-12-27: "ask the user to choose three practice areas they have (one is mandatory and general practice is ok
  // too, the second and third are optional) they can change this in their accounts too"). The list is the back end's (members.py
  // PRACTICE_AREAS), read from it; this copy is what the page shows when it cannot be read.
  let areaList = ["General Practice", "Administrative Law", "Appellate", "Bankruptcy", "Business and Corporate", "Civil Litigation", "Civil Rights",
    "Commercial Litigation", "Construction", "Consumer Protection", "Criminal Defense", "Education", "Elder Law", "Employment and Labor", "Environmental",
    "Estate Planning and Probate", "Family Law", "Government and Municipal", "Health Care", "Immigration", "Insurance", "Intellectual Property",
    "Landlord and Tenant", "Personal Injury", "Real Estate", "Securities", "Social Security and Disability", "Tax", "Workers' Compensation", "Other"];
  const AREA_IDS = ["area1", "area2", "area3"];
  function fillAreas(chosen) {
    AREA_IDS.forEach((id, i) => {
      const s = $(id);
      if (!s) return;
      const now = chosen ? (chosen[i] || "") : s.value;
      s.innerHTML = '<option value="">' + (i ? "None" : "Choose one") + "</option>" + areaList.map((a) => "<option>" + esc(a) + "</option>").join("");
      s.value = areaList.includes(now) ? now : "";
    });
    ui.refresh();
  }
  const areasChosen = () => AREA_IDS.map((id) => $(id).value).filter(Boolean);
  function areasProblem() {
    const all = areasChosen();
    if (!$("area1").value) return "Choose your main practice area.";
    if (new Set(all).size !== all.length) return "Choose each practice area once.";
    return "";
  }
  const day = (secs) => (secs ? new Date(secs * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "");

  async function call(action, data, authed) {
    const headers = { "Content-Type": "application/json" };
    if (authed) {
      const { data: s } = await sb.auth.getSession();
      if (!s || !s.session) throw new Error("expired");
      headers.Authorization = "Bearer " + s.session.access_token;
    }
    let res;
    try { res = await fetch(API + "/api/member/" + action, { method: "POST", headers, body: JSON.stringify(data || {}) }); }
    catch (e) { throw new Error("The accounts service could not be reached. Try again in a moment."); }
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("expired");
    if (!res.ok || !j.ok) throw new Error(j.error || "Something went wrong. Please try again.");
    return j;
  }
  const say = (text) => { $("err").textContent = text || ""; };
  AREA_IDS.forEach((id) => { if ($(id)) ui.pick($(id)); });

  // ── the code: six boxes, as the firm portal draws them ──
  const DIGITS = 6;
  const boxes = [];
  let email = "", verifying = false;
  function codeValue() { return boxes.map((b) => b.value).join(""); }
  function focusBox(i) { const b = boxes[Math.max(0, Math.min(DIGITS - 1, i))]; if (b) { b.focus(); b.select(); } }
  function codeChanged() { boxes.forEach((b) => b.classList.toggle("filled", !!b.value)); $("verify").disabled = codeValue().length !== DIGITS; say(""); }
  function clearCode() { boxes.forEach((b) => { b.value = ""; }); codeChanged(); }
  (function buildCode() {
    const row = $("code-row");
    if (!row) return;
    for (let i = 0; i < DIGITS; i++) {
      const b = document.createElement("input");
      b.type = "text"; b.inputMode = "numeric"; b.maxLength = 1; b.autocomplete = i === 0 ? "one-time-code" : "off";
      b.setAttribute("aria-label", "Digit " + (i + 1));
      b.addEventListener("input", () => {
        const d = (b.value || "").replace(/[^0-9]/g, "").slice(-1);
        b.value = d;
        codeChanged();
        if (d && i < DIGITS - 1) focusBox(i + 1);
        if (d && codeValue().length === DIGITS) verify();
      });
      b.addEventListener("keydown", (e) => {
        if (e.key === "Backspace") { e.preventDefault(); if (b.value) b.value = ""; else if (i > 0) { boxes[i - 1].value = ""; focusBox(i - 1); } codeChanged(); }
        else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); focusBox(i - 1); }
        else if (e.key === "ArrowRight" && i < DIGITS - 1) { e.preventDefault(); focusBox(i + 1); }
      });
      b.addEventListener("paste", (e) => {
        const t = (e.clipboardData.getData("text") || "").replace(/[^0-9]/g, "").slice(0, DIGITS);
        if (!t) return;
        e.preventDefault();
        boxes.forEach((x, k) => { x.value = t[k] || ""; });
        codeChanged();
        focusBox(Math.min(t.length, DIGITS - 1));
        if (t.length === DIGITS) verify();
      });
      row.appendChild(b); boxes.push(b);
    }
  })();

  function showStart(msg) {
    $("form-start").classList.remove("hidden");
    $("form-code").classList.add("hidden");
    say(msg);
  }
  function showCode() {
    $("sent-to").textContent = email;
    $("form-start").classList.add("hidden");
    $("form-code").classList.remove("hidden");
    clearCode();
    focusBox(0);
    holdAgain(false);
  }
  // A new code can be asked for a minute after the last one was sent (the owner, 2026-12-29): the sign-in service
  // refuses one asked for sooner, and the back end does not pass that on, so the page would say "sent" when none was.
  const AGAIN_S = 60;
  let againTick = null;
  function holdAgain(sent) {
    const b = $("again");
    let left = AGAIN_S;
    const show = () => { b.textContent = (sent ? "Code sent. Another in " : "Send a new code in ") + left + "s"; };
    clearInterval(againTick);
    b.disabled = true;
    show();
    againTick = setInterval(() => {
      left -= 1;
      if (left > 0) { show(); return; }
      clearInterval(againTick);
      b.textContent = "Send a new code";
      b.disabled = false;
    }, 1000);
  }
  // What is missing, said under its own field; the first one takes the focus.
  function startProblems() {
    const list = [];
    if (PAGE === "join" && !$("name").value.trim()) list.push([$("name"), "Enter your name."]);
    const to = $("email").value.trim();
    if (!to) list.push([$("email"), "Enter your email."]);
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) list.push([$("email"), "Enter a valid email address."]);
    if (PAGE === "join") {
      // a person who signs up for Word alone is not asked for practice areas or the MCP's agreement
      if (!W || W.want() !== "word") {
        const why = areasProblem();
        if (why) list.push([$("area1"), why]);
        if (!$("agree").checked) list.push([$("agree"), "Read and accept the MCP Membership Agreement to join."]);
      }
      ["name", "area1", "agree"].forEach((id) => ui.problem($(id), ""));
    }
    if (W) W.problems(list);
    ui.problem($("email"), "");
    list.forEach((p) => ui.problem(p[0], p[1]));
    if (list.length) ui.focus(list[0][0]);
    return list.length;
  }
  function busy(id, on) { $(id).disabled = on; $(id).classList.toggle("busy", on); }
  $("form-start").addEventListener("submit", async (e) => {
    e.preventDefault();
    say("");
    if (startProblems()) return;
    email = $("email").value.trim().toLowerCase();
    busy("send", true);
    try {
      if (W && W.signsUp()) await W.register(email, $("name") ? $("name").value.trim() : "");
      else if (PAGE === "join") await call("join", { email, name: $("name").value.trim(), practice_areas: areasChosen(), accept_terms: true, terms_version: TERMS_VERSION });
      else await call("request-code", { email });
      showCode();
    } catch (err) { say(err.message); }
    busy("send", false);
  });
  $("again").addEventListener("click", async () => {
    say("");
    $("again").disabled = true;
    try { await call("request-code", { email }); clearCode(); focusBox(0); holdAgain(true); }
    catch (err) { say(err.message); $("again").disabled = false; }
  });
  async function verify() {
    const code = codeValue();
    if (verifying || code.length !== DIGITS) return;
    verifying = true;
    busy("verify", true);
    const { data, error } = await sb.auth.verifyOtp({ email, token: code, type: "email" });
    verifying = false;
    busy("verify", false);
    if (error || !data || !data.session) { clearCode(); focusBox(0); say("That code is wrong or has expired. Check it, or ask for a new one."); return; }
    if (PAGE === "join" && W && W.want() !== "mcp") { W.pay(); return; }
    if (PAGE === "join") { location.href = "../member/#welcome"; return; }
    enter();
  }
  $("form-code").addEventListener("submit", (e) => { e.preventDefault(); verify(); });
  $("back").addEventListener("click", () => { clearCode(); showStart(""); });

  if (PAGE === "join") {
    fillAreas();
    // one menu to start with; the second and the third come when asked for
    $("more-areas").addEventListener("click", () => {
      const f = document.querySelector("[data-extra].hidden");
      if (f) { f.classList.remove("hidden"); ui.focus(f.querySelector("select")); }
      $("more-areas").classList.toggle("hidden", !document.querySelector("[data-extra].hidden"));
    });
    call("areas").then((j) => { if (Array.isArray(j.areas) && j.areas.length) { areaList = j.areas; fillAreas(); } }, () => {});
    // a member already signed in in this tab goes straight to their page
    sb.auth.getSession().then(async ({ data }) => {
      if (!data || !data.session) return;
      const to = W ? await W.signedInOnJoin(data.session) : "";
      if (to !== null) location.href = "../member/" + to;
    });
    return;
  }

  // ── the member's page ──
  function showWordDownload(open) {
    const allowed = !!(window.OJDownloads && W?.hasWord?.());
    open = allowed && open;
    $("dl-nav").classList.toggle("hidden", !allowed);
    $("dl-account").setAttribute("aria-pressed", String(!open));
    $("dl-word").setAttribute("aria-pressed", String(open));
    $("member-home").classList.toggle("hidden", open);
    $("member-download").classList.toggle("hidden", !open);
    if (open) window.OJDownloads.show($("member-download"), sb, "word");
    else window.OJDownloads?.clear();
  }
  $("dl-word").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname + "#download");
    showWordDownload(true);
  });
  $("dl-account").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    showWordDownload(false);
  });
  $("member-home").addEventListener("click", e => {
    if (e.target.closest("[data-word-download]")) {
      $("dl-word").click();
      $("dl-word").focus();
    }
  });
  let current = null, stripeJs = null, embedded = null, welcome = location.hash === "#welcome";
  function flash(kind, text) { const f = $("flash"); f.className = "banner " + kind; f.textContent = text; f.classList.toggle("hidden", !text); }
  function showSignin(msg) {
    window.OJDownloads?.clear();
    $("account").classList.add("hidden");
    $("signin").classList.remove("hidden");
    showStart(msg);
  }
  async function expiredOut(err) {
    if (err.message !== "expired") return false;
    await sb.auth.signOut({ scope: "local" });
    showSignin("Please sign in again.");
    return true;
  }
  $("signout").addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); location.href = location.pathname; });

  async function enter() {
    $("signin").classList.add("hidden");
    $("account").classList.remove("hidden");
    // back from Stripe's own page (when its form could not open here): ?card=cs_... or ?card=cancel
    const q = new URLSearchParams(location.search).get("card");
    if (q || welcome) history.replaceState(null, "", location.pathname);
    try {
      if (q && /^cs_/.test(q)) {
        try { const j = await call("card-added", { session_id: q }, true); flash("ok", j.started ? startedText() : "Your card was saved."); }
        catch (err) { if (err.message === "expired") throw err; flash("bad", err.message); }
      } else if (q === "cancel") flash("warn", "No card was added.");
      if (W) await W.returned();
      await refresh();
    } catch (err) {
      if (await expiredOut(err)) return;
      if (/No MCP membership/.test(err.message)) { await sb.auth.signOut({ scope: "local" }); showSignin(err.message); return; }
      flash("bad", err.message);
    }
  }
  function startedText() {
    const t = current && current.trial_days;
    return current && !current.trial_used ? "Your card was saved. Your " + t + "-day free trial has started." : "Your card was saved and your membership is on.";
  }

  async function refresh() {
    const [j] = await Promise.all([call("overview", {}, true), W ? W.read() : null]);
    current = j;
    render(j);
  }

  const TAGS = { trialing: ["Free trial", "ok"], active: ["Active", "ok"], past_due: ["Payment due", "warn"], pending: ["No card yet", "warn"],
                 unpaid: ["Unpaid", "bad"], incomplete: ["Payment failed", "bad"], canceled: ["Ended", "bad"], incomplete_expired: ["Ended", "bad"] };
  function render(j) {
    $("me-name").textContent = j.name || "";
    $("me-email").textContent = j.email || "";
    const tag = TAGS[j.status] || [j.status, ""];
    $("status-tag").textContent = tag[0];
    $("status-tag").className = "tag " + tag[1];
    $("standing").textContent = j.standing || "";
    $("plan-amt").textContent = usd(j.monthly_usd);
    const facts = [];
    if (j.status === "pending") facts.push(["Free trial", j.trial_used ? "Already used" : j.trial_days + " days, starts when you add a card"]);
    if (j.trial_end) facts.push(["Trial ends", day(j.trial_end)]);
    if (j.next_charge && !["canceled", "incomplete_expired", "pending"].includes(j.status)) facts.push([j.cancel_at_period_end ? "Ends on" : "Next charge", day(j.next_charge) + (j.cancel_at_period_end ? "" : ", " + usd(j.monthly_usd))]);
    facts.push(["Tools in Claude and ChatGPT", j.serving ? "On" : "Off"]);
    $("facts").innerHTML = facts.map((f) => "<div><span>" + esc(f[0]) + "</span>" + esc(f[1]) + "</div>").join("");
    renderAreas(j);
    renderCards(j);
    $("mcp-url").textContent = j.mcp_url || "";
    $("connect-card").classList.toggle("hidden", !j.serving);
    const running = ["trialing", "active", "past_due"].includes(j.status);
    $("cancel").classList.toggle("hidden", !running || !!j.cancel_at_period_end);
    $("resume").classList.toggle("hidden", !running || !j.cancel_at_period_end);
    renderInvoices(j.invoices || []);
    // a person here for Word alone is not asked for a card: a card starts the MCP membership
    if (j.status === "pending" && !(W && W.only(j))) {
      if (welcome) flash("ok", "Welcome. Add a card to start your " + j.trial_days + "-day free trial. Nothing is charged until it ends.");
      welcome = false;
      if (!embedded) openCardForm();
    } else if (welcome) { welcome = false; flash("ok", "Welcome back."); }
    else if (["past_due", "unpaid", "incomplete"].includes(j.status)) flash("warn", j.standing);
    if (j.blocked) showBlocked(j);
    if (W) W.draw(j);
    showWordDownload(location.hash === "#download");
  }

  // Suspended or ended for a breach of the agreement (scraping): said at the top of the page, on the
  // membership card, and in its facts; Claude and ChatGPT are off and the connect card is hidden.
  function showBlocked(j) {
    const ended = j.block === "ended";
    const f = $("flash");
    f.className = "banner bad blocked";
    f.innerHTML = "<b>" + (ended ? "Your membership has ended" : "Your account is suspended") + "</b>" +
      (j.blocked_on ? "<span>" + (ended ? "Ended on " : "Suspended on ") + esc(day(j.blocked_on)) + "</span>" : "") +
      "<p>" + esc(j.blocked) + "</p>" +
      (ended ? "" : "<p>Opus Juris is off in Claude and ChatGPT until the review is finished. Your membership stays in place during the review.</p>");
    $("status-tag").textContent = ended ? "Ended" : "Suspended";
    $("status-tag").className = "tag bad";
    $("standing").textContent = ended ? "Ended for a breach of the MCP Membership Agreement." : "Suspended while we review unusual use.";
    const rows = $("facts");
    rows.insertAdjacentHTML("afterbegin", "<div><span>" + (ended ? "Ended on" : "Suspended on") + "</span>" + esc(j.blocked_on ? day(j.blocked_on) : "Now") + "</div>");
  }

  // The member's practice areas: shown, and changed with Save. A choice not saved yet is left as it is when the page reads again.
  let areasDirty = false;
  function renderAreas(j) {
    if (Array.isArray(j.practice_area_choices) && j.practice_area_choices.length) areaList = j.practice_area_choices;
    const have = Array.isArray(j.practice_areas) ? j.practice_areas : [];
    if (!areasDirty) fillAreas(have);
    if (!have.length && !areasDirty) $("areas-said").textContent = "Choose your main practice area.";
  }
  AREA_IDS.forEach((id) => $(id).addEventListener("change", () => { areasDirty = true; $("areas-said").textContent = ""; }));
  $("save-areas").addEventListener("click", async () => {
    const why = areasProblem();
    if (why) { ui.problem($("area1"), why); ui.focus($("area1")); return; }
    $("save-areas").disabled = true;
    try {
      const j = await call("practice-areas", { areas: areasChosen() }, true);
      areasDirty = false; renderAreas(j);
      $("areas-said").textContent = "Saved.";
    } catch (err) { if (await expiredOut(err)) return; $("areas-said").textContent = err.message; }
    finally { $("save-areas").disabled = false; }
  });

  function renderCards(j) {
    const cards = j.cards || [];
    const active = cards.filter((c) => !c.expired);
    if (!cards.length) { $("cards").innerHTML = '<div class="empty">No card yet.</div>'; return; }
    $("cards").innerHTML = cards.map((c) => {
      const isDefault = c.id === j.default_card;
      const onlyActive = !c.expired && active.length === 1;
      const exp = String(c.exp_month).padStart(2, "0") + "/" + String(c.exp_year).slice(-2);
      const acts = [];
      if (isDefault) acts.push('<span class="tag">Default</span>');
      else if (!c.expired) acts.push('<button type="button" class="link" data-default="' + esc(c.id) + '">Make default</button>');
      if (onlyActive) acts.push('<span class="sub" title="Add another card before removing this one">Required</span>');
      else acts.push('<button type="button" class="link danger" data-remove="' + esc(c.id) + '">Remove</button>');
      return '<div class="cardrow' + (isDefault ? " default" : "") + (c.expired ? " expired" : "") + '"><div class="what"><b>' + esc(c.brand || "Card") +
        "</b> ending " + esc(c.last4) + "<span>" + (c.expired ? "Expired " : "Expires ") + esc(exp) + '</span></div><div class="acts">' + acts.join("") + "</div></div>";
    }).join("");
  }
  $("cards").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const id = b.dataset.default || b.dataset.remove;
    if (!id) return;
    if (b.dataset.remove && !(await ui.ask({ title: "Remove this card?", text: "It will be taken off your account.", yes: "Remove card", no: "Keep it", danger: true }))) return;
    b.disabled = true;
    try {
      if (b.dataset.default) { await call("default-card", { card: id }, true); flash("ok", "That card is now your default."); }
      else { await call("remove-card", { card: id }, true); flash("ok", "The card was removed."); }
      await refresh();
    } catch (err) { if (await expiredOut(err)) return; flash("bad", err.message); b.disabled = false; }
  });

  function renderInvoices(list) {
    if (!list.length) { $("invoices").innerHTML = '<div class="empty">No invoices yet.</div>'; return; }
    $("invoices").innerHTML = "<table><thead><tr><th>Date</th><th>Number</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>" +
      list.map((i) => "<tr><td>" + esc(day(i.created)) + "</td><td>" + esc(i.number || "") + "</td><td>" + esc(money(i.amount)) + "</td><td>" +
        esc(i.paid ? "Paid" : String(i.status || "").replace(/_/g, " ")) + "</td><td>" +
        (i.url ? '<a href="' + esc(i.url) + '" target="_blank" rel="noopener">View</a>' : "") + "</td></tr>").join("") + "</tbody></table>";
  }

  // ── adding a card: Stripe's form inside this page, or Stripe's own page without the publishable key ──
  function stripeClient() {
    if (stripeJs) return stripeJs;
    if (!cfg.stripePublishableKey || !window.Stripe) return null;
    try { stripeJs = window.Stripe(cfg.stripePublishableKey); } catch (e) { stripeJs = null; }
    return stripeJs;
  }
  function closeCardForm() {
    if (embedded) { try { embedded.destroy(); } catch (e) { /* already gone */ } embedded = null; }
    $("card-host").innerHTML = "";
    $("card-host").classList.add("hidden");
    $("add-card").textContent = "Add a card";
  }
  async function openCardForm() {
    const st = stripeClient();
    $("add-card").disabled = true;
    try {
      const j = await call("card-session", { embedded: !!st }, true);
      if (!st || !j.client_secret) { location.href = j.url; return; }
      closeCardForm();
      $("card-host").classList.remove("hidden");
      $("add-card").textContent = "Cancel";
      embedded = await st.initEmbeddedCheckout({
        clientSecret: j.client_secret,
        onComplete: async () => {
          closeCardForm();
          // "Saved" and "your trial has started" are said once the page shows the card and the trial, not before
          // (the owner, 2026-12-29); a warning the page raises about the membership itself is left standing.
          const SAVING = "Saving your card.";
          flash("ok", SAVING);
          try {
            const r = await call("card-added", { session_id: j.session_id }, true);
            const said = r.started ? startedText() : "Your card was saved.";
            await refresh();
            if ($("flash").textContent === SAVING) flash("ok", said);
          }
          catch (err) { if (await expiredOut(err)) return; flash("bad", err.message); }
        },
      });
      embedded.mount("#card-host");
    } catch (err) { if (await expiredOut(err)) return; closeCardForm(); flash("bad", err.message); }
    finally { $("add-card").disabled = false; }
  }
  $("add-card").addEventListener("click", () => { if (embedded) closeCardForm(); else openCardForm(); });

  // Cancel (Agreement 11): no further charges; access to the end of the paid period or the trial.
  async function setCancel(undo) {
    const b = $(undo ? "resume" : "cancel");
    if (!undo && !(await ui.ask({ title: "Cancel your membership?", text: "You keep access until the end of the period already paid, and you will not be charged again.", yes: "Cancel membership", no: "Keep my membership", danger: true }))) return;
    b.disabled = true;
    try {
      const j = await call("cancel", { undo }, true);
      flash("ok", undo ? "Your membership continues." : "Your membership is cancelled. You keep access until " + day(j.ends) + " and will not be charged again.");
      await refresh();
    } catch (err) { if (await expiredOut(err)) return; flash("bad", err.message); }
    finally { b.disabled = false; }
  }
  $("cancel").addEventListener("click", () => setCancel(false));
  $("resume").addEventListener("click", () => setCancel(true));

  $("copy-url").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("mcp-url").textContent); $("copy-url").textContent = "Copied"; setTimeout(() => { $("copy-url").textContent = "Copy"; }, 1500); }
    catch (e) { /* the address stays on screen to copy by hand */ }
  });

  (async function boot() {
    const { data } = await sb.auth.getSession();
    if (data && data.session) enter();
    else showSignin("");
  })();
})();
