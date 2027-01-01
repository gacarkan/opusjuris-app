// Opus Juris Word on the accounts site: the Word add-in sold on its own (the owner, 2026-12-30). A person may have
// the MCP membership, Opus Juris Word, or both; each is its own choice. Word has no monthly fee: the person prepays
// tokens. Everything the Join page (/join/) and the member's page (/member/) show about it is in this file;
// member.js calls in at a few named places and is otherwise as it was.
//
// NOTHING here shows unless the server says the add-in is on. One question is asked as the page loads,
// POST /api/addin/about, open to anyone. No answer, an error, or anything but { ok: true, on: true } leaves both
// pages exactly as they were: no element is added, no text is changed.
//
// The back end's side is /api/addin/... (word_addin_routes.py): about, join, whoami, usage, buy, buy/done, download,
// machine/remove, share/invite | remove | accept. They take this site's own session (the emailed code). Card
// numbers are typed on the payment processor's page, never here: this page only goes to the address the server gives.
//
// What the server says is what the page goes by: whoami's mcp_signed_up (did this person sign up for the MCP
// membership), first_purchase (is their next purchase a first one), terms_version and terms_accepted (the Word
// terms as now shown, and whether they accepted them); and a purchase or an invitation refused with terms_needed
// brings up the terms to accept, then goes again with the acceptance.
//
// A free token and a trial (the owner, 2026-12-30). When the server says free_tokens is above 0 (about and whoami;
// trial_days beside it, 0 for no end), a person signs up with no card and nothing to pay: join gives them the
// add-in, their page gives the installer, and the free token is added the first time they sign in from Word on
// their computer. Their page says how the trial stands from whoami's trial ({ started, ends_at, days_left, ended,
// bought, free_tokens, free_left_tokens }), and once it has ended with nothing bought it says so in the server's
// own words (why_not) with the way to buy. A person already signed in adds Word with the same route and no email.
// With free_tokens at 0, as it is unless the server says otherwise, both pages are as they were.
(function () {
  "use strict";

  // ── the prices and the rules: stated here once and read from here everywhere ──
  // The server's own numbers replace these when it gives them (learn()); the wording is built from the numbers,
  // so a change is one edit here (and the same change in the terms file, ../agreement/word-terms.html).
  const R = {
    name: "Opus Juris Word",
    mail: "info@opusjuris.com",        // refunds, and raising the daily limit
    tokenUsd: 50,                      // one token
    firstUsd: 400,                     // the first purchase, at least
    stepUsd: 100,                      // every purchase is a whole number of these
    maxUsd: 10000,                     // one purchase, at most
    dayLimitUsd: 200,                  // what one person may spend in a day (null: the server names no daily limit)
    lowUsd: 25,                        // under this the page says the balance is low
    machines: 2,                       // computers for each person
    inviteDays: 14,                    // how long an invitation's link works
    freeTokens: 0,                     // tokens a new person is given to try it (0: none; only the server turns this on)
    trialDays: 0,                      // how long they may be used, in days (0: no end)
    ai: { label: "AI tools in Word", price: "By use, at the Opus Juris desktop app's rates" },
    priced: [                          // tokens for one call
      { kind: "validate", label: "Citation validation", tokens: 0.01, unit: "a call" },
      { kind: "quotations", label: "Quotation check", tokens: 0.01, unit: "a check" },   // a lookup, not free (the owner, 2026-12-30)
      { kind: "search_opinions", label: "Opinion search", tokens: 0.0025, unit: "a search" },
      { kind: "search_statutes", label: "Statute and rule search", tokens: 0.0025, unit: "a search" },
    ],
    free: [
      { kinds: ["read_opinion", "read_section"], label: "Reading" },
      { kinds: ["tree"], label: "the library tree" },
      { kinds: ["shortform"], label: "short form" },
      { kinds: ["toa"], label: "table of authorities" },
      { kinds: ["format"], label: "format check" },
    ],
    // what a kind of call is called in the usage tables
    kinds: {
      validate: "Citation validation", search_opinions: "Opinion search", search_statutes: "Statute and rule search",
      read_opinion: "Reading an opinion", read_section: "Reading a statute or rule", citing: "Citing decisions", tree: "Library tree", shortform: "Short form",
      toa: "Table of authorities", quotations: "Quotation check", format: "Format check",
      analyze: "AI analysis", "memo-analyze": "AI analysis of a memo", "apply-case": "AI: applying a case", "ai-revise": "AI revision",
      "brief-ready": "AI: brief ready", ask: "AI question", "edit-chat": "AI editing", proofread: "AI proofreading", "detect-redactions": "AI: finding what to redact",
    },
    // The three steps, in the installer's own words for where the button is (its last page says: "Open Word, then
    // click Draft on the Home tab (group Opus Juris) and sign in."). {file} is the file the download gives.
    installer: "OpusJurisWord-Setup",  // the download is this, its version and .exe: OpusJurisWord-Setup-<version>.exe
    install: [
      "Close Word, then run the installer you downloaded ({file}).",
      "Open Word, then click Draft on the Home tab, in the group Opus Juris.",
      "Sign in with your email address.",
    ],
    terms: { page: "../agreement/word-terms.html", name: "Opus Juris Word Terms" },
  };

  // ── money and tokens, as the pages write them ──
  const USD2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const USD3 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const USD0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);
  // a balance: to the cent, never more than is there
  const dollars = (n) => USD2.format(Math.floor(num(n) * 100 + 1e-7) / 100);
  // a price or a charge: a search is 12.5 cents, and the half cent is kept
  const charge = (n) => USD3.format(Math.round(num(n) * 1000) / 1000);
  const whole = (n) => (Number.isInteger(num(n)) ? USD0.format(num(n)) : dollars(n));
  function tokens(n) {
    const v = Math.floor(num(n) * 1e4 + 1e-7) / 1e4;
    return v.toLocaleString("en-US", { maximumFractionDigits: 4 }) + (v > 0 && v <= 1 ? " token" : " tokens");
  }
  // "$312.40 (6.248 tokens)": dollars and tokens together, wherever a balance is written
  const balanceLine = (usd, tok) => dollars(usd) + " (" + tokens(tok) + ")";
  const used = (usd, tok) => charge(usd) + " (" + tokens(tok) + ")";
  const count = (n) => ({ 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five" }[n] || String(n));
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const date = (iso) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : ""; };

  // The least a purchase may be, and an amount held to the rules: whole steps, the first purchase's least, one purchase's most.
  const least = (first) => (first ? Math.ceil(R.firstUsd / R.stepUsd) * R.stepUsd : R.stepUsd);
  const most = () => Math.floor(R.maxUsd / R.stepUsd) * R.stepUsd;
  function amountOf(usd, first) {
    const asked = Number(usd);
    const n = Number.isNaN(asked) ? 0 : Math.round(Math.max(0, Math.min(asked, R.maxUsd)) / R.stepUsd) * R.stepUsd;
    return Math.max(least(first), Math.min(most(), n));
  }

  // What it costs, as rows of a short table; and the rules, as lines.
  function priceRows() {
    const rows = [
      ["One token", whole(R.tokenUsd)],
      ["First purchase", "At least " + whole(least(true)) + " (" + tokens(least(true) / R.tokenUsd) + ")"],
      ["Later purchases", "Steps of " + whole(R.stepUsd) + " (" + tokens(R.stepUsd / R.tokenUsd) + ")"],
      ["Monthly fee", "None"],
      [R.ai.label, R.ai.price],
    ];
    R.priced.forEach((p) => rows.push([p.label, tokens(p.tokens) + " (" + charge(p.tokens * R.tokenUsd) + ") " + p.unit]));
    const free = R.free.map((f) => f.label).join(", ");
    if (free) rows.push([free.charAt(0).toUpperCase() + free.slice(1), "Free"]);
    return rows;
  }
  // What a person is told before they sign up while a free token is given, from the server's two numbers.
  const days = (n) => n + (n === 1 ? " day" : " days");
  const freeTokens = () => tokens(R.freeTokens).replace(/ (tokens?)$/, " free $1");     // "1 free token"
  function trialLines() {
    if (!(R.freeTokens > 0)) return [];
    const t = R.trialDays, one = R.freeTokens <= 1, first = whole(least(true));
    return [
      "No monthly fee.",
      "No card is needed to start.",
      "You get " + freeTokens() + (t ? " and " + days(t) : "") + " to try it.",
      t ? "The trial starts the first time you sign in from Word on your computer." :
        (one ? "It is" : "They are") + " added the first time you sign in from Word on your computer.",
      (one ? "The free token is" : "The free tokens are") + " given once for each person and once for each computer.",
      (t ? "After " + days(t) : one ? "When it is used up" : "When they are used up") + ", you buy tokens to go on. The first purchase is at least " + first + ".",
      t ? "What is left of the free " + (one ? "token" : "tokens") + " ends with the trial." : "",
    ].filter(Boolean);
  }
  function ruleLines() {
    const free = R.freeTokens > 0;
    return [
      free ? "Tokens you buy do not expire." : "Tokens do not expire.",
      free ? "Unused tokens you bought are refunded when you ask by email at " + R.mail + ". A free token is not refunded." :
        "Unused tokens are refunded when you ask by email at " + R.mail + ".",
      R.dayLimitUsd ? "Each person may spend up to " + whole(R.dayLimitUsd) + " a day. To raise the limit, write to " + R.mail + "." : "",
      count(R.machines) + " computers for each person.",
      "You may share your tokens: each person you add signs in with their own account.",
      "Windows desktop Word only, for now.",
      "The MCP membership does not cover use in Word.",
    ].filter(Boolean);
  }
  // limit: the person's own daily limit, when they have one
  const refundLine = (limit) => (R.freeTokens > 0 ? "Tokens you buy do not expire. A free token is not refunded. For a refund of unused tokens you bought" :
    "Tokens do not expire. For a refund of unused tokens") + (limit ? ", or to raise your daily limit of " + whole(limit) : "") +
    ', write to <a href="mailto:' + esc(R.mail) + '">' + esc(R.mail) + "</a>.";
  // The installer's steps; the first names the file the download gives (the server's address ends in it).
  function installSteps(url) {
    const last = (/^https:\/\/[^?#]*\/([^\/?#]+)(?:[?#]|$)/.exec(String(url || "")) || [])[1] || "";
    const named = new RegExp("^" + R.installer + "[A-Za-z0-9._-]*\\.exe$").test(last) ? last : "";
    return R.install.map((s) => s.replace("{file}", named || "its name starts with " + R.installer));
  }
  // The server's own numbers, when it gives them.
  function learn(j) {
    const take = (to, v) => { if (Number.isFinite(Number(v)) && Number(v) > 0) R[to] = Number(v); };
    take("tokenUsd", j.token_usd); take("firstUsd", j.first_purchase_usd); take("stepUsd", j.purchase_step_usd); take("maxUsd", j.max_purchase_usd);
    take("machines", j.machine_limit); take("inviteDays", j.invite_days); take("lowUsd", j.low_under_usd);
    learnTrial(j);
    // the daily limit: a number, or null when the server has none (the limit is off, or is not counted by the day)
    if ("daily_limit_usd" in j) R.dayLimitUsd = Number.isFinite(Number(j.daily_limit_usd)) && Number(j.daily_limit_usd) > 0 ? Number(j.daily_limit_usd) : null;
    const prices = j.prices && typeof j.prices === "object" ? j.prices : null;
    if (!prices) return;
    const of = (kind) => (prices[kind] && Number.isFinite(Number(prices[kind].tokens)) ? Number(prices[kind].tokens) : null);
    R.priced.forEach((p) => { const t = of(p.kind); if (t !== null) p.tokens = t; });
    // a call that has a price is not listed as free, and one that costs nothing is not listed with a price
    const nowFree = R.priced.filter((p) => p.tokens <= 0), nowPriced = [];
    R.free = R.free.filter((f) => { const t = Math.max.apply(null, f.kinds.map((k) => of(k) || 0)); if (t > 0) nowPriced.push({ kind: f.kinds[0], label: f.label.charAt(0).toUpperCase() + f.label.slice(1), tokens: t, unit: "a call" }); return t <= 0; });
    R.priced = R.priced.filter((p) => p.tokens > 0).concat(nowPriced);
    nowFree.forEach((p) => R.free.push({ kinds: [p.kind], label: p.label.charAt(0).toLowerCase() + p.label.slice(1) }));
  }

  // The free token and the trial are the server's alone to turn on: its numbers, or none.
  function learnTrial(j) {
    if (!j || !("free_tokens" in j)) return;
    const n = Number(j.free_tokens), d = Number(j.trial_days);
    R.freeTokens = Number.isFinite(n) && n > 0 ? n : 0;
    R.trialDays = R.freeTokens && Number.isInteger(d) && d > 0 ? d : 0;
  }

  // What the page says when the server gives no words of its own.
  const UNREACHED = "The accounts service could not be reached. Try again in a moment.";
  const FAILED = "Something went wrong. Please try again.";
  const NOT_NOW = R.name + " is not available right now. Try again later.";
  const UNREAD = R.name + " could not be read just now. Try again in a moment.";
  const TERMS_WAIT = "Buying tokens is closed until the " + R.terms.name + " are published here.";
  const NOT_OPEN = "Sign-up for " + R.name + " is not open yet.";
  const PAY_CLOSED = "Buying tokens is not open yet.";
  const PAY_SOON = "Buying tokens is not open yet. It opens soon.";
  const AGREE = "Read and accept the " + R.terms.name + " to continue.";
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // A person's allotment (the server's word_addin.py: allot_of, ALLOT_MAX): tokens, from 0 to 10,000; empty is no limit.
  const ALLOT_BAD = "Enter a number of tokens from 0 to 10,000. Leave it empty for no limit.";
  const allotTyped = (box) => { const t = String((box && box.value) || "").trim().replace(/,/g, ""); return { empty: t === "", ok: t === "" || (/^\d+(\.\d+)?$/.test(t) && Number(t) <= 10000), n: t === "" ? null : Number(t) }; };
  const allotted = (x) => !!x && x.allot_tokens != null && Number.isFinite(Number(x.allot_tokens));

  function start(ctx) {
    const PAGE = ctx.page, ui = ctx.ui;
    const API = String(ctx.api || "").replace(/\/+$/, "");
    const $ = (id) => document.getElementById(id);
    const state = { on: false, terms: "", join: false, buying: false, who: null, usage: null, download: null, error: "", done: null };
    const view = { amount: 0, open: false, agreed: false, needTerms: false, inviteForm: false, link: "", said: {}, busy: "" };
    let over = null;      // the member's overview, as member.js last read it
    const freeOn = () => R.freeTokens > 0;      // the server gives a free token: signing up needs no purchase
    let top = null, end = null, title = "", tab = "";

    // what the address asked for, read before anything changes it
    const asked = new URLSearchParams(location.search);
    const forWhat = asked.get("for") || "";
    let paid = PAGE === "member" ? asked.get("paid") || "" : "";
    let wordStep = PAGE === "member" && location.hash === "#word";
    const kept = (k) => { try { return window.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } };
    const keep = (k, v) => { try { if (v) window.sessionStorage.setItem(k, v); else window.sessionStorage.removeItem(k); } catch (e) { /* the tab keeps nothing */ } };
    const linked = (/^#invite=(oj_wi_[A-Za-z0-9_-]{10,200})$/.exec(location.hash) || [])[1] || "";
    let invite = PAGE === "member" ? linked || kept("oj-word-invite") : "";
    const cleanAddress = () => history.replaceState(null, "", location.pathname);

    function refusal(words, status, data) { const e = new Error(words); e.status = status || 0; e.data = data || null; return e; }
    async function call(action, data, authed) {
      const headers = { "Content-Type": "application/json" };
      if (authed) {
        const { data: s } = await ctx.sb.auth.getSession();
        if (!s || !s.session) throw new Error("expired");
        headers.Authorization = "Bearer " + s.session.access_token;
      }
      let res;
      try { res = await fetch(API + "/api/addin/" + action, { method: "POST", headers, body: JSON.stringify(data || {}) }); }
      catch (e) { throw refusal(UNREACHED); }
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error("expired");
      if (!res.ok || !j.ok) throw refusal((j && typeof j.error === "string" && j.error) || (res.status === 404 ? NOT_NOW : FAILED), res.status, j);
      return j;
    }

    // ── the Word terms ──
    // Sign-up is open when the terms shown here are the version the server names: the file says its own version.
    async function checkTerms(signal) {
      state.join = false;
      if (!state.terms) return;
      try {
        const page = await fetch(R.terms.page, { signal });
        const text = page.ok ? await page.text() : "";
        const shown = (/<meta\s+name="oj-terms-version"\s+content="([^"]*)"/i.exec(text) || [])[1] || "";
        state.join = shown.trim() === state.terms;
      } catch (e) { state.join = false; }
    }
    // Must this person still accept the terms? The server says (whoami's terms_accepted), or has just said so by
    // refusing a purchase or an invitation; until it is known that they accepted, they are asked.
    const mustAgree = () => view.needTerms || !(state.who && state.who.terms_accepted === true);
    // A refusal that asks for the terms (terms_needed, with the version now shown): from here on the terms are
    // asked for, in the version the server named. -> was it that refusal?
    async function termsAsked(e) {
      if (!e || !e.data || e.data.terms_needed !== true) return false;
      view.needTerms = true;
      const v = typeof e.data.terms_version === "string" ? e.data.terms_version.trim() : "";
      if (v && v !== state.terms) { state.terms = v; await checkTerms(); }
      return true;
    }

    // ── is Word on? Asked once. Anything but a plain yes is a no. ──
    async function about() {
      const stop = typeof AbortController === "function" ? new AbortController() : null;
      const timer = setTimeout(() => { if (stop) stop.abort(); }, 5000);
      try {
        const res = await fetch(API + "/api/addin/about", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: stop ? stop.signal : undefined });
        if (!res.ok) return false;
        const j = await res.json();
        if (!j || j.ok !== true || j.on !== true) return false;
        learn(j);
        state.terms = typeof j.terms_version === "string" ? j.terms_version.trim() : "";
        state.buying = j.buying_open === true;
        await checkTerms(stop ? stop.signal : undefined);
        state.on = true;
        return true;
      } catch (e) { return false; }
      finally { clearTimeout(timer); }
    }
    const ready = about().then((on) => {
      if (!on) return false;
      try { if (PAGE === "join") mountJoin(); else mountSignin(); } catch (e) { /* the page stays as it was */ }
      return true;
    });

    // ── pieces both pages use ──
    function priceTable() {
      return '<table class="prices"><caption>What ' + esc(R.name) + " costs</caption><tbody>" +
        priceRows().map((r) => '<tr><th scope="row">' + esc(r[0]) + "</th><td>" + esc(r[1]) + "</td></tr>").join("") + "</tbody></table>";
    }
    function chooser(first) {
      view.first = !!first;
      view.amount = amountOf(view.amount || least(first), first);
      return '<div class="field" id="word-amount-field"><label for="word-amount">' + (first ? "First purchase" : "Amount") + "</label>" +
        '<div class="amount"><button type="button" class="btn quiet sm" data-act="less" aria-controls="word-amount">' + esc(whole(R.stepUsd)) + " less</button>" +
        '<output id="word-amount" aria-live="polite"></output>' +
        '<button type="button" class="btn quiet sm" data-act="more" aria-controls="word-amount">' + esc(whole(R.stepUsd)) + " more</button></div>" +
        '<div class="sub">' + esc(first ? "At least " + whole(least(true)) + " the first time, in steps of " + whole(R.stepUsd) + "." : "In steps of " + whole(R.stepUsd) + ".") + "</div></div>";
    }
    function showAmount() {
      const o = $("word-amount");
      if (!o) return;
      o.textContent = balanceLine(view.amount, view.amount / R.tokenUsd);
      const field = $("word-amount-field");
      field.querySelector('[data-act="less"]').disabled = view.amount <= least(view.first);
      field.querySelector('[data-act="more"]').disabled = view.amount >= most();
    }
    function step(by) { view.amount = amountOf(view.amount + by * R.stepUsd, view.first); showAmount(); }
    // The box to tick: "word-agree" in the form a person signs up or signs in with, "word-accept" in a card of their page.
    function termsField(id) {
      id = id || "word-agree";
      return '<div class="field" id="' + id + '-field"><label class="agree"><input type="checkbox" id="' + id + '"> <span>I have read and agree to the <a href="' +
        esc(R.terms.page) + '" target="_blank" rel="noopener">' + esc(R.terms.name) + "</a>, including prepaid tokens" + (R.dayLimitUsd ? ", the charges for use and the daily spending limit" : " and the charges for use") + ".</span></label></div>";
    }
    function install(url, why) {
      const safe = typeof url === "string" && /^https:\/\//.test(url);
      return "<h3>Install " + esc(R.name) + "</h3>" +
        (safe ? '<p><a class="btn" id="word-download" href="' + esc(url) + '" rel="noopener">Download the installer</a></p>' :
          window.OJDownloads && hasWord() ? '<p><button type="button" class="btn" data-word-download>Choose an installer</button></p>' :
          '<p class="sub" id="word-download-none">' + esc(why || "The installer is not ready yet.") + "</p>") +
        '<ol class="steps">' + installSteps(safe ? url : "").map((s) => "<li>" + esc(s) + "</li>").join("") + '</ol><p class="sub word-note">Windows desktop Word only, for now.</p>';
    }
    // Paying: the server names the payment page, and the page goes there and nowhere else.
    async function buy(usd, agreeing) {
      const body = { usd };
      if (agreeing) { body.accept_terms = true; body.terms_version = state.terms; }
      const j = await call("buy", body, true);
      if (typeof j.url !== "string" || !/^https:\/\//.test(j.url)) throw refusal(FAILED);
      api.go(j.url);
    }

    // ── the Join page: what to sign up for ──
    let joined = false, nextWas = "";
    const want = () => { const r = joined ? document.querySelector('input[name="word-want"]:checked') : null; return r ? r.value : "mcp"; };
    function mountJoin() {
      if (!state.join || !(state.buying || freeOn())) return;      // nobody can sign up yet: the page stays the MCP's alone
      const free = freeOn();                          // a free token: nothing is bought on the way in
      const form = $("form-start"), pitch = document.querySelector(".pitch"), agree = $("agree").closest(".field");
      const price = $("price").textContent, trial = $("trial").textContent;
      const option = (value, name, words) => '<label class="choice"><input type="radio" name="word-want" value="' + value + '"' + (value === "mcp" ? " checked" : "") +
        "> <span><b>" + esc(name) + "</b><span>" + esc(words) + "</span></span></label>";
      form.querySelector("h2").insertAdjacentHTML("afterend", '<fieldset class="choices" id="word-want"><legend>What would you like?</legend>' +
        option("mcp", "MCP membership", "Research, validation and drafting in Claude or ChatGPT. " + price + " a month after a " + trial + "-day free trial.") +
        option("word", R.name, free ? "The add-in for Microsoft Word. No monthly fee. " + trialLines()[2] :
          "The add-in for Microsoft Word. No monthly fee: you prepay tokens and pay for what you use.") +
        option("both", "Both", "The MCP membership and " + R.name + ". Each is paid for on its own.") + "</fieldset>");
      if (!free) agree.insertAdjacentHTML("beforebegin", chooser(true));
      agree.insertAdjacentHTML("afterend", termsField());
      const list = (lines, id) => '<ul class="ticks"' + (id ? ' id="' + id + '"' : "") + ">" + lines.map((l) => "<li>" + esc(l) + "</li>").join("") + "</ul>";
      pitch.insertAdjacentHTML("beforeend", '<div id="word-pitch"><p class="name">' + esc(R.name) + "</p>" + (free ?
        '<h1 id="word-pitch-title">' + esc(R.trialDays ? "Try it for " + days(R.trialDays) + "." : "Try it with " + freeTokens() + ".") + "</h1>" +
        '<p class="then">' + esc(trialLines().slice(0, 2).join(" ")) + "</p>" + list(trialLines().slice(2), "word-trial") :
        '<h1 id="word-pitch-title">Pay only for what you use.</h1><p class="then">No monthly fee. You prepay tokens, and they do not expire.</p>') +
        priceTable() + list(ruleLines()) + "</div>");
      nextWas = form.querySelector(".next").textContent;
      joined = true;
      const first = document.querySelector('input[name="word-want"][value="' + (forWhat === "word" || forWhat === "both" ? forWhat : "mcp") + '"]');
      if (first) first.checked = true;
      $("word-want").addEventListener("change", applyWant);
      if ($("word-amount-field")) $("word-amount-field").addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) step(b.dataset.act === "less" ? -1 : 1); });
      applyWant();
    }
    function applyWant() {
      const w = want(), word = w !== "mcp", mcp = w !== "word";
      document.querySelectorAll("label.choice").forEach((l) => l.classList.toggle("on", l.querySelector("input").checked));
      // the MCP's own fields and its side of the page
      const form = $("form-start"), pitch = document.querySelector(".pitch");
      ["area1", "area2", "area3", "agree"].forEach((id) => { const f = $(id).closest(".field"); if (f) f.hidden = !mcp; });
      $("more-areas").hidden = !mcp;
      [...pitch.children].forEach((el) => { if (el.id !== "word-pitch") el.hidden = !mcp; });
      // Word's
      if ($("word-amount-field")) $("word-amount-field").hidden = !word;
      $("word-agree-field").hidden = !word;
      $("word-pitch").hidden = !word;
      $("word-pitch-title").hidden = w !== "word";
      const next = freeOn() ? ["Next, we email you a code. Then your account page gives you the installer. No card is needed.",
        "Next, we email you a code. Your MCP trial starts when you add a card. " + R.name + " needs no card to start."] :
        ["Next, we email you a code. Then you pay on our payment processor's page.",
          "Next, we email you a code. Then you pay for your tokens, and your trial starts when you add a card."];
      form.querySelector(".next").textContent = w === "mcp" ? nextWas : next[w === "word" ? 0 : 1];
      showAmount();
    }
    // A member already signed in who opens the Join page: "" sends them to their page as always, "#word" to the
    // Word step there, and null keeps them here (a person with Word alone, adding the MCP membership).
    async function signedInOnJoin(session) {
      if (!/^(word|both|mcp)$/.test(forWhat) || !(await ready)) return "";
      if (forWhat !== "mcp") return "#word";
      const mail = session && session.user && session.user.email;
      if (mail && !$("email").value) $("email").value = mail;
      return null;
    }
    // After the code on the Join page, for Word or both: straight to the payment page. While a free token is
    // given there is nothing to pay: on to their own page, which has the installer. (For both, the MCP's
    // registration made the account; Word is added to it now that the person is signed in.)
    async function pay() {
      const b = $("verify");
      b.disabled = true; b.classList.add("busy");
      let said = $("word-status");
      if (!said) { $("form-code").insertAdjacentHTML("beforeend", '<p class="next" id="word-status" role="status"></p>'); said = $("word-status"); }
      if (freeOn()) {
        const both = want() === "both";
        said.textContent = "Taking you to your account page.";
        let note = "";
        if (both) {
          try { await call("join", { accept_terms: true, terms_version: state.terms }, true); }
          catch (e) { note = e.message === "expired" ? "" : e.message; }
        }
        keep("oj-word-note", note);
        keep("oj-word-new", note || both ? "" : "1");
        api.go(both && !note ? "../member/#welcome" : "../member/#word");
        return;
      }
      said.textContent = "Taking you to the payment page.";
      try { await buy(view.amount, true); }
      catch (e) {
        // they are signed in and registered: their own page says what went wrong and offers the step again
        keep("oj-word-note", e.message === "expired" ? "" : e.message);
        keep("oj-word-amount", String(view.amount));
        api.go("../member/#word");
      }
    }

    // ── Word's own sign-up: Word alone on the Join page, or an invitation taken on the member's page ──
    const signsUp = () => (PAGE === "join" ? joined && want() === "word" : view.inviteForm);
    function problems(list) {
      if (PAGE === "join") {
        if (!joined || want() === "mcp") return;
        ui.problem($("word-agree"), "");
        if (!$("word-agree").checked) list.push([$("word-agree"), AGREE]);
        return;
      }
      if (!view.inviteForm) return;
      ui.problem($("word-name"), ""); ui.problem($("word-agree"), "");
      if (!$("word-name").value.trim()) list.unshift([$("word-name"), "Enter your name."]);
      if (!$("word-agree").checked) list.push([$("word-agree"), AGREE]);
    }
    async function register(email, name) {
      const j = await call("join", { email, name: name || ($("word-name") ? $("word-name").value.trim() : ""), accept_terms: true, terms_version: state.terms });
      if (PAGE === "member") view.agreed = true;
      return j;
    }

    // ── the member's page: signing in ──
    function mountSignin() {
      const form = $("form-start");
      form.querySelector("p").textContent = "Your Opus Juris account.";
      if (!invite) return;
      keep("oj-word-invite", invite);
      form.querySelector("h1").textContent = "You are invited";
      form.querySelector("p").textContent = "Sign in, or create your account, to use " + R.name + " on the tokens of the person who invited you. Use the email address the invitation was sent to.";
      const alt = form.querySelector(".alt");
      if (alt) alt.hidden = true;
      if (!state.join) return;        // no terms to show yet: a person who has an account signs in as always
      const mail = $("email").closest(".field");
      mail.insertAdjacentHTML("beforebegin", '<div class="field"><label for="word-name">Full name</label><input id="word-name" autocomplete="name" maxlength="120" required></div>');
      mail.insertAdjacentHTML("afterend", termsField());
      view.inviteForm = true;
    }
    function dropInvite() { invite = ""; keep("oj-word-invite", ""); view.agreed = false; if (/^#invite=/.test(location.hash)) cleanAddress(); }
    // agreeing: the person ticked the terms' box for this (in the form they signed up with, or in the invitation's card)
    async function accept(agreeing) {
      const body = { token: invite };
      if (agreeing && state.join) { body.accept_terms = true; body.terms_version = state.terms; }
      try {
        const j = await call("share/accept", body, true);
        dropInvite();
        state.done = { kind: "invited", holder: j.holder || "" };
        ctx.flash("ok", "You now use " + (j.holder ? j.holder + "'s tokens" : "the tokens you were invited to") + " in " + R.name + ".");
        return true;
      } catch (e) {
        if (e.message === "expired") throw e;
        if (e.status === 410) dropInvite();       // closed, taken or out of time: the link is of no more use
        view.agreed = false;
        await termsAsked(e);                      // the terms are not accepted yet: the invitation's card asks for them
        ctx.flash("bad", e.message);
        return false;
      }
    }

    // Called as the member's page opens, before it is read: back from the payment page, an invitation's link,
    // or the Word step asked for by name.
    async function returned() {
      if (PAGE !== "member" || (!paid && !invite && !wordStep)) return;
      if (!(await ready)) return;
      if (wordStep) {
        wordStep = false; view.open = true; view.show = true;
        const note = kept("oj-word-note"), amount = Number(kept("oj-word-amount")), fresh = kept("oj-word-new");
        keep("oj-word-note", ""); keep("oj-word-amount", ""); keep("oj-word-new", "");
        if (amount) view.amount = amount;
        if (note) ctx.flash("bad", note);
        else if (fresh && freeOn()) ctx.flash("ok", "You are signed up for " + R.name + ". Download the installer below, then sign in from Word.");
        cleanAddress();
      }
      if (paid) {
        const id = paid;
        cleanAddress();
        if (id === "cancel") { paid = ""; view.open = true; view.show = true; ctx.flash("warn", "No tokens were bought, and nothing was charged."); }
        else if (/^cs_[A-Za-z0-9_]+$/.test(id)) {
          try {
            const j = await call("buy/done", { session_id: id }, true);
            paid = "";
            state.done = { kind: "paid", credited: j.credited !== false, wallet: j.wallet || null, download: j.download || "" };
            ctx.flash("ok", j.wallet ? "Payment received. Your balance is " + balanceLine(j.wallet.balance_usd, j.wallet.balance_tokens) + "." : "Payment received.");
          } catch (e) {
            if (e.message === "expired") throw e;       // asked again once they have signed in
            paid = "";
            ctx.flash("bad", e.message);
          }
        } else paid = "";
      }
      if (invite && view.agreed) await accept(true);
    }

    // ── the member's page: what the person has ──
    const hasWord = () => !!(state.who && Array.isArray(state.who.products) && state.who.products.includes("word"));
    // Never rejects: trouble reading Word never stops the MCP's part of the page.
    async function read() {
      if (PAGE !== "member" || !(await ready)) return null;
      state.error = "";
      try { state.who = await call("whoami", {}, true); }
      catch (e) { state.who = null; state.usage = null; state.download = null; state.error = e.message === "expired" ? UNREAD : e.message; return null; }
      // the terms' version as the server names it now (what anyone is told about the product may be a minute old)
      const named = typeof state.who.terms_version === "string" ? state.who.terms_version.trim() : state.terms;
      if (named !== state.terms) { state.terms = named; await checkTerms(); }
      learnTrial(state.who);        // the free token and the trial, as the server names them now
      if (state.who.terms_accepted === true) view.needTerms = false;
      if (hasWord()) {
        const got = await Promise.all([call("usage", {}, true).catch(() => null), call("download", {}, true).catch((e) => ({ why: e.message === "expired" ? "" : e.message }))]);
        state.usage = got[0]; state.download = got[1];
      } else { state.usage = null; state.download = null; }
      return state.who;
    }
    // A person who is here for Word and never signed up for the MCP membership: its cards and its card form are
    // not for them (the server refuses them a card, 403). The server says who they are: whoami's mcp_signed_up.
    // Only when whoami could not be read at all is the page left to tell by itself, so that trouble reading Word
    // does not put a card form before a person who has no membership: a person who registered for the MCP chose a
    // practice area on the way in, and one who registered for Word was not asked.
    function only(j) {
      if (!state.on || !j || j.status !== "pending") return false;
      if (state.who) return state.who.mcp_signed_up === false;
      return !(Array.isArray(j.practice_areas) && j.practice_areas.length);
    }
    // Is this person's next purchase a first one (the first purchase's least)? The server says: whoami's first_purchase.
    const firstBuy = () => !state.who || state.who.first_purchase !== false;

    function tag(words, kind) { return '<span class="tag' + (kind ? " " + kind : "") + '">' + esc(words) + "</span>"; }
    function said(id) { return '<span class="sub" id="' + id + '" role="status">' + esc(view.said[id] || "") + "</span>"; }
    function table(head, rows) {
      return '<div class="scroll"><table><thead><tr>' + head.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") + "</tr></thead><tbody>" +
        rows.map((r) => "<tr>" + r.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
    }
    const machineName = (id) => {
      const list = (state.who && state.who.machines) || [], i = list.findIndex((m) => m.machine === id);
      return i < 0 ? "A computer removed since" : list[i].name || "Computer " + (i + 1);
    };

    // The sign-up step: what it costs, how much to buy first, the terms, and on to the payment page.
    function stepCard(heading, open) {
      const head = '<section class="card" id="word-add"><div class="head"><div><h2 id="word-add-title">' + esc(heading) + '</h2><div class="sub">The Opus Juris tools inside Microsoft Word. No monthly fee: you prepay tokens and pay for what you use.</div></div></div>';
      if (!state.join) return head + '<p class="sub" id="word-closed">' + esc(NOT_OPEN) + "</p></section>";
      if (freeOn()) {
        // a free token is given: nothing to buy and no card. The step adds Word to the account they are signed in to.
        if (!open) return head + '<button type="button" class="btn quiet" data-act="open">Add ' + esc(R.name) + "</button></section>";
        const agree = mustAgree(), items = (lines) => lines.map((l) => "<li>" + esc(l) + "</li>").join("");
        return head + '<ul class="includes" id="word-trial">' + items(trialLines()) + "</ul>" + priceTable() + '<ul class="includes">' + items(ruleLines()) + "</ul>" +
          (agree ? termsField("word-accept") : "") +
          '<div class="areas-foot"><button type="button" class="btn" data-act="start"' + (agree ? ' data-agree="1"' : "") + ">Get " + esc(R.name) + "</button>" + said("word-said") + "</div></section>";
      }
      if (!state.buying) return head + '<p class="sub" id="word-closed">' + esc(PAY_CLOSED) + "</p></section>";
      if (!open) return head + '<button type="button" class="btn quiet" data-act="open">Add ' + esc(R.name) + "</button></section>";
      const agree = mustAgree();        // a person who accepted the terms when they signed up is not asked again
      return head + priceTable() + '<ul class="includes">' + ruleLines().map((l) => "<li>" + esc(l) + "</li>").join("") + "</ul>" +
        chooser(firstBuy()) + (agree ? termsField("word-accept") : "") +
        '<div class="areas-foot"><button type="button" class="btn" data-act="buy"' + (agree ? ' data-agree="1"' : "") + ">Continue to payment</button>" + said("word-said") + "</div>" +
        '<div class="secure">You pay on our payment processor\'s page. Card details are never stored by Opus Juris.</div></section>';
    }

    function wordCard() {
      const who = state.who, w = who.wallet, holder = !w || w.role === "holder", owner = w && w.holder ? w.holder : "the holder";
      const spend = who.spending || {};
      const out = !!(w && w.out), low = !!(w && w.low) && !out;
      const capped = Number.isFinite(Number(spend.limit_usd)) && spend.limit_usd !== null && num(spend.spent_usd) >= num(spend.limit_usd);
      const lowUnder = Number.isFinite(Number(who.low_under_usd)) ? Number(who.low_under_usd) : R.lowUsd;
      // The free token and the trial, for the holder of a balance of their own (the server's word: whoami's trial).
      const t = holder && freeOn() && w && who.trial && typeof who.trial === "object" ? who.trial : null;
      const waiting = !!t && !t.started && !t.bought;                  // signed up, and not given the free token yet
      const signedIn = (who.machines || []).length > 0;                // they have signed in from Word: a computer of theirs is registered
      const trying = !!t && t.started === true && !t.ended;            // the free token is theirs to use
      const ended = !!t && t.ended === true && !t.bought && who.may_use === false;     // the trial is over and nothing was bought: no tool until they buy
      const one = R.freeTokens <= 1, left = Math.max(0, Math.round(num(t && t.days_left)));
      // someone the holder allotted so many tokens: what they are shown as their balance is what they may still use
      const lot = !holder && allotted(w), lotOut = lot && num(w.allot_left_tokens) <= 0;
      const notes = [];
      if (!w) notes.push(["warn", who.why_not || "You have no balance yet. Buy tokens to start."]);
      else if (ended) notes.push(["bad", who.why_not || "Your trial has ended. Buy tokens to go on."]);
      else if (waiting && out && signedIn) notes.push(["warn", one ? "No free token has been added. One is added when you sign in from Word on a computer that has not had one." :
        "No free tokens have been added. They are added when you sign in from Word on a computer that has not had them."]);
      else if (waiting && out) notes.push(["ok", "Your " + (one ? "free token is" : "free tokens are") + " added the first time you sign in from Word on your computer." +
        (R.trialDays ? " Your " + R.trialDays + "-day trial starts then." : "")]);
      else if (out) notes.push(["bad", holder ? "Your balance is used up. The charged tools in Word are off until you buy tokens. Reading and the free checks still work." :
        lotOut ? "You have used the tokens " + owner + " allotted to you. Ask them for more. Reading and the free checks still work." :
        "The balance you use is used up. Ask " + owner + " to buy tokens. Reading and the free checks still work."]);
      else if (low) notes.push(["warn", holder ? "Your balance is low: under " + whole(lowUnder) + ". Buy tokens so your work in Word is not stopped." :
        lot ? "You have " + tokens(w.balance_tokens) + " left to use. Ask " + owner + " for more." :
        "The balance you use is low: under " + whole(lowUnder) + ". Ask " + owner + " to buy tokens."]);
      if (capped) notes.push(["warn", "You have reached your spending limit for " + ({ month: "this month", all: "now" }[spend.period] || "today") + ". To raise it, write to " + R.mail + "."]);
      if (trying && t.ends_at) notes.push(["ok", "Your trial has " + days(left) + " left. It ends on " + date(t.ends_at) + ". What is left of your free " +
        (one ? "token" : "tokens") + " ends then." + (t.bought ? "" : " After that, you buy tokens to go on.")]);
      const facts = [];
      if (trying) facts.push([one ? "Free token left" : "Free tokens left", tokens(t.free_left_tokens)]);
      if (trying && t.ends_at) facts.push(["Trial", days(left) + " left"]);
      if (spend.spent_usd != null) facts.push([{ month: "Spent this month", all: "Spent so far" }[spend.period] || "Spent today",
        charge(spend.spent_usd) + (spend.limit_usd != null ? " of " + whole(spend.limit_usd) : "")]);
      facts.push(["Computers", ((who.machines || []).length) + " of " + (who.machine_limit || R.machines)]);
      if (holder && who.sharing) facts.push(["People sharing", String((who.sharing.people || []).filter((p) => !p.holder && !p.removed).length)]);
      if (!holder) facts.push(["Tokens bought by", owner]);
      if (lot) facts.push(["Allotted to you", tokens(w.allot_tokens) + ", " + tokens(w.allot_left_tokens) + " left"]);
      let buying;
      if (!holder) buying = '<p class="sub" id="word-no-buy">Only ' + esc(owner) + " buys tokens for this balance.</p>";
      else if (who.buying_open === false) buying = '<p class="sub" id="word-no-buy">' + esc(freeOn() ? PAY_SOON : PAY_CLOSED) + "</p>";
      else if (mustAgree() && !state.join) buying = '<p class="sub" id="word-no-buy">' + esc(TERMS_WAIT) + "</p>";
      else {
        // the terms as now shown are asked for with the purchase when the person has not accepted them (a new version, or never)
        const agree = mustAgree();
        buying = "<h3>Buy tokens</h3>" + chooser(firstBuy()) + (agree ? termsField("word-accept") : "") +
          '<div class="areas-foot"><button type="button" class="btn" data-act="buy"' + (agree ? ' data-agree="1"' : "") + ">Buy tokens</button>" + said("word-said") + "</div>";
      }
      const dayLimit = spend.period === "day" && num(spend.limit_usd) > 0 ? num(spend.limit_usd) : 0;
      const dl = state.download || {};
      return '<section class="card" id="word-card"><div class="head"><div><h2 id="word-card-title">' + esc(R.name) + '</h2><div class="sub" id="word-whose">' +
        esc(holder ? "Your prepaid tokens for the Word add-in. No monthly fee." : "You use " + owner + "'s tokens.") + "</div></div>" +
        (ended ? tag("Trial ended", "bad") : waiting && out && !signedIn ? tag("Not started", "warn") : trying && !t.bought && !out && !low ? tag("On trial", "ok") :
          tag(!w || out ? "No tokens" : low ? "Low balance" : "Ready", !w || out ? "bad" : low ? "warn" : "ok")) + "</div>" +
        notes.map((n, i) => '<div class="banner ' + n[0] + ' word-note" id="word-note-' + (i + 1) + '" role="status">' + esc(n[1]) + "</div>").join("") +
        '<div class="plan" id="word-balance"><b>' + esc(dollars(w ? w.balance_usd : 0)) + '</b> <span class="sub">(' + esc(tokens(w ? w.balance_tokens : 0)) + ")</span></div>" +
        '<div class="facts">' + facts.map((f) => "<div><span>" + esc(f[0]) + "</span>" + esc(f[1]) + "</div>").join("") + "</div>" +
        buying + (state.done ? "" : install(dl.url, dl.why)) +
        '<div class="cancel-row"><p class="sub" id="word-refunds">' + refundLine(dayLimit) + '</p><a class="link muted" href="' + esc(R.terms.page) + '" target="_blank" rel="noopener">' + esc(R.terms.name) + "</a></div></section>";
    }

    function usageCard() {
      const u = state.usage;
      let body;
      if (!u) body = '<div class="empty">Usage could not be read just now.</div>';
      else {
        const mine = Array.isArray(u.mine) ? u.mine : [];
        const sum = (key) => {
          const by = new Map();
          mine.forEach((x) => { const a = by.get(x[key]) || { calls: 0, usd: 0, tok: 0 }; a.calls += num(x.calls); a.usd += num(x.used_usd); a.tok += num(x.used_tokens); by.set(x[key], a); });
          return [...by.entries()];
        };
        const parts = [];
        if (Array.isArray(u.days) && u.days.length) parts.push("<h3>By day</h3>" + table(["Day", "Calls", "Used"],
          u.days.map((d) => [date(String(d.day) + "T12:00:00"), String(num(d.calls)), used(d.used_usd, d.used_tokens)])));
        if (mine.length) {
          parts.push("<h3>By kind</h3>" + table(["Kind", "Calls", "Used"], sum("kind").map((e) => [R.kinds[e[0]] || String(e[0] || "Other").replace(/[_-]+/g, " "), String(e[1].calls), used(e[1].usd, e[1].tok)])));
          parts.push("<h3>By computer</h3>" + table(["Computer", "Calls", "Used"], sum("machine").map((e) => [e[0] ? machineName(e[0]) : "Not from a computer", String(e[1].calls), used(e[1].usd, e[1].tok)])));
        }
        const people = (u.sharing || (state.who && state.who.sharing) || {}).people;
        if (Array.isArray(people) && people.some((p) => !p.holder)) parts.push("<h3>By person</h3>" + table(["Person", "Calls", "Used", "This month", "Last used"],
          people.map((p) => [(p.name || p.email || "") + (p.holder ? " (you)" : p.removed ? " (removed)" : ""), String(num(p.calls)), used(p.used_usd, p.used_tokens),
            tokens(p.used_month_tokens), date(p.last_used)])));
        // the holder sees each person's use computer by computer (usage's sharing.people[i].computers)
        const each = [];
        if (Array.isArray(people) && people.some((p) => !p.holder)) people.forEach((p) => (Array.isArray(p.computers) ? p.computers : []).forEach((c, i) => each.push([
          (p.name || p.email || "") + (p.holder ? " (you)" : p.removed ? " (removed)" : ""),
          !c.machine ? "Not from a computer" : c.name || (p.holder ? machineName(c.machine) : "Computer " + (i + 1)),
          String(num(c.calls)), used(c.used_usd, c.used_tokens), date(c.last_used)])));
        if (each.length) parts.push("<h3>By person and computer</h3>" + table(["Person", "Computer", "Calls", "Used", "Last used"], each));
        body = parts.join("") || '<div class="empty">Nothing used yet.</div>';
      }
      return '<section class="card" id="word-usage"><div class="head"><div><h2>Usage</h2><div class="sub">What your work in Word has used.</div></div></div>' + body + "</section>";
    }

    function shareCard() {
      const s = state.who.sharing || {}, people = (s.people || []).filter((p) => !p.holder), waiting = s.invitations || [];
      // each person: what they used (ever, and this month), what the holder allotted them and what is left of it
      const allotForm = (p) => '<form class="addrow" id="word-allot-form" data-id="' + esc(p.member_id) + '" data-who="' + esc(p.name || p.email) + '" novalidate><div class="field"><label for="word-allot">Tokens ' +
        esc(p.name || p.email) + ' may use in all (leave empty for no limit)</label><input id="word-allot" type="text" inputmode="decimal" autocomplete="off" value="' + (allotted(p) ? esc(String(p.allot_tokens)) : "") +
        '"></div><button class="btn quiet" id="word-allot-save">Save</button><button type="button" class="link muted" data-act="allot-cancel">Cancel</button></form>';
      const person = (p) => '<div class="cardrow plain"><div class="what"><b>' + esc(p.name || p.email) + "</b><span>" + esc((p.name ? p.email + ". " : "") + "Used " + used(p.used_usd, p.used_tokens) +
        (p.used_month_tokens != null ? ", " + tokens(p.used_month_tokens) + " this month" : "") + (p.last_used ? ", last on " + date(p.last_used) : "") + ".") + "</span>" +
        (p.removed ? "" : '<span class="lot">' + esc(allotted(p) ? "Allotted " + tokens(p.allot_tokens) + ": " + tokens(p.allot_left_tokens) + " left." : "No allotment: may use the whole balance.") + "</span>") +
        '</div><div class="acts">' +
        (p.removed ? '<span class="sub">Removed</span>' : '<button type="button" class="link" data-act="allot" data-id="' + esc(p.member_id) + '">' + (allotted(p) ? "Change allotment" : "Allot tokens") + "</button>" +
          '<button type="button" class="link danger" data-act="remove-person" data-id="' + esc(p.member_id) + '" data-who="' + esc(p.name || p.email) + '">Remove</button>') + "</div></div>" +
        (!p.removed && view.allot === p.member_id ? allotForm(p) : "");
      const asked_ = (i) => '<div class="cardrow plain"><div class="what"><b>' + esc(i.email) + "</b><span>" +
        esc((i.mail_sent ? "Invitation sent." : "Invitation made. The email was not sent: give the person the link yourself.") + (i.expires ? " It works until " + date(i.expires) + "." : "") +
          (allotted(i) ? " Allotted " + tokens(i.allot_tokens) + "." : "")) +
        '</span></div><div class="acts"><button type="button" class="link danger" data-act="remove-invite" data-id="' + esc(i.id) + '" data-who="' + esc(i.email) + '">Cancel invitation</button></div></div>';
      return '<section class="card" id="word-share"><div class="head"><div><h2 id="word-share-title">Who shares my tokens</h2><div class="sub">People you add use your tokens in Word, each with their own account. You see what each one uses, and you can allot each one a number of tokens. Only you buy tokens.</div></div></div>' +
        '<div class="cards" id="word-people">' + (people.length ? people.map(person).join("") : '<div class="empty">No one shares your tokens yet.</div>') + "</div>" +
        (waiting.length ? '<h3>Invitations waiting</h3><div class="cards" id="word-invitations">' + waiting.map(asked_).join("") + "</div>" : "") +
        '<form class="addrow" id="word-invite-form" novalidate><div class="field"><label for="word-invite">Add a person by email</label><input id="word-invite" type="email" autocomplete="off" inputmode="email"></div>' +
        '<div class="field"><label for="word-invite-allot">Tokens they may use (optional)</label><input id="word-invite-allot" type="text" inputmode="decimal" autocomplete="off"></div>' +
        '<button class="btn quiet" id="word-invite-send">Send invitation</button></form>' +
        '<div class="word-note">' + said("word-share-said") + "</div>" +
        (view.link ? '<div class="copy"><code id="word-link">' + esc(view.link) + '</code><button type="button" class="btn quiet sm" data-act="copy-link">Copy</button></div>' : "") + "</section>";
    }

    function machinesCard() {
      const list = state.who.machines || [], limit = state.who.machine_limit || R.machines;
      const row = (m, i) => '<div class="cardrow plain"><div class="what"><b>' + esc(m.name || "Computer " + (i + 1)) + "</b><span>" +
        esc([m.platform, m.first_used ? "First used " + date(m.first_used) : "", m.last_used ? "Last used " + date(m.last_used) : ""].filter(Boolean).map((x) => x + ".").join(" ")) +
        '</span></div><div class="acts"><button type="button" class="link danger" data-act="remove-machine" data-id="' + esc(m.machine) + '" data-who="' + esc(m.name || "Computer " + (i + 1)) + '">Remove</button></div></div>';
      return '<section class="card" id="word-machines"><div class="head"><div><h2 id="word-machines-title">My computers</h2><div class="sub">' + esc(R.name + " works on " + count(limit).toLowerCase() + " computers for each person. Remove one to use another.") +
        "</div></div>" + tag(list.length + " of " + limit) + "</div>" +
        '<div class="cards">' + (list.length ? list.map(row).join("") : '<div class="empty">No computer yet. One is added when you sign in from Word.</div>') + "</div></section>";
    }

    function doneCard() {
      const d = state.done, w = (state.who && state.who.wallet) || d.wallet, dl = state.download || {};
      const line = w ? balanceLine(w.balance_usd, w.balance_tokens) : "";
      const heading = d.kind === "paid" ? "Payment received" : "You are in";
      const words = d.kind === "paid" ? (d.credited ? "Your tokens were added." : "This payment was already added to your balance.") + (line ? " Your balance is " + line + "." : "") :
        "You use " + (d.holder ? d.holder + "'s tokens" : "the tokens you were invited to") + "." + (line ? " The balance is " + line + "." : "");
      return '<section class="card" id="word-done"><div class="head"><div><h2 id="word-done-title">' + esc(heading) + '</h2><div class="sub" id="word-done-said">' + esc(words) + "</div></div>" + tag("Ready", "ok") + "</div>" +
        install(d.download || dl.url, dl.why) + "</section>";
    }

    function inviteCard() {
      const mail = (over && over.email) || "";
      return '<section class="card" id="word-invited"><div class="head"><div><h2 id="word-invited-title">You are invited to use ' + esc(R.name) + '</h2><div class="sub">Accept to use the tokens of the person who invited you. You are signed in as ' +
        esc(mail) + ". The invitation must have been sent to this address.</div></div></div>" + (state.join && mustAgree() ? termsField("word-accept") : "") +
        '<div class="areas-foot"><button type="button" class="btn" data-act="accept">Accept the invitation</button><button type="button" class="link muted" data-act="decline">Not now</button></div></section>';
    }

    function draw(j) {
      if (j) over = j;
      if (PAGE !== "member" || !state.on || !over) return;
      const page = document.querySelector("#account .page"), h1 = page.querySelector("h1");
      if (!top) {
        title = h1.textContent; tab = document.title;
        $("flash").insertAdjacentHTML("afterend", '<div class="wordgroup" id="word-top"></div>');
        page.insertAdjacentHTML("beforeend", '<div class="wordgroup" id="word-end"></div>');
        top = $("word-top"); end = $("word-end");
        [top, end].forEach((root) => { root.addEventListener("click", clicked); root.addEventListener("submit", sent); });
      }
      const has = hasWord(), alone = only(over), both = has && !alone;
      // the MCP's own cards are not shown to a person who has no MCP membership and never signed up for one
      [...page.children].forEach((el) => { if (el.matches("section.card")) el.hidden = alone; });
      h1.textContent = has || alone ? "Your Opus Juris account" : title;
      document.title = has || alone ? "Your account | Opus Juris" : tab;
      const parts = [];
      if (invite && !view.agreed && !state.done) parts.push(inviteCard());
      if (state.done) parts.push(doneCard());
      if (state.error) { if (alone || invite) parts.push('<section class="card" id="word-error"><div class="head"><h2>' + esc(R.name) + '</h2></div><p class="sub">' + esc(state.error) + "</p></section>"); }
      else if (has) {
        if (both) parts.push('<h2 class="group">' + esc(R.name) + "</h2>");
        parts.push(wordCard(), usageCard());
        if (state.who.wallet && state.who.wallet.role === "holder" && state.who.sharing) parts.push(shareCard());
        parts.push(machinesCard());
        if (both) parts.push('<h2 class="group">MCP membership</h2>');
      } else if (alone && !invite && !state.done) parts.push(stepCard(R.name, true));
      top.innerHTML = parts.join("");
      let last = "";
      if (!state.error && !has && !alone && state.join && (state.buying || freeOn()) && !invite) last = stepCard("Add " + R.name, view.open);
      else if (alone) last = '<section class="card" id="word-add-mcp"><div class="head"><div><h2>MCP membership</h2><div class="sub">Opus Juris research, validation and drafting in Claude or ChatGPT, for a monthly fee after a free trial. It is separate from ' +
        esc(R.name) + '.</div></div></div><a class="btn quiet" href="../join/?for=mcp">Add the MCP membership</a></section>';
      end.innerHTML = last;
      showAmount();
      // asked for by name, or just come back to: the step is brought into view, once
      if (view.show && $("word-add")) { view.show = false; $("word-add").scrollIntoView({ block: "start" }); }
    }
    const redraw = (focus) => { draw(); const el = focus && $(focus); if (el) { el.tabIndex = -1; el.focus(); } };
    const say = (id, words) => { view.said[id] = words || ""; const el = $(id); if (el) el.textContent = words || ""; };
    // What went wrong, in the server's own plain words; a sign-in that ran out goes back to signing in.
    async function failed(e, id) {
      if (e.message === "expired") { await ctx.expired(e); return; }
      if (id) say(id, e.message); else ctx.flash("bad", e.message);
    }

    // The terms' box in a card: ticked, or the warning under it and the keyboard on it.
    function agreed() {
      const box = $("word-accept");
      ui.problem(box, "");
      if (box.checked) return true;
      ui.problem(box, AGREE); ui.focus(box);
      return false;
    }
    async function clicked(e) {
      const b = e.target.closest("[data-act]");
      if (!b || b.disabled) return;
      const act = b.dataset.act, id = b.dataset.id, name = b.dataset.who || "";
      if (act === "less" || act === "more") { step(act === "less" ? -1 : 1); return; }
      if (act === "open") { view.open = true; redraw("word-add-title"); return; }
      if (act === "decline") { dropInvite(); redraw(); return; }
      if (act === "copy-link") {
        try { await navigator.clipboard.writeText(view.link); b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1500); }
        catch (err) { /* the link stays on screen to copy by hand */ }
        return;
      }
      if (act === "buy") {
        const agreeing = b.dataset.agree === "1";
        if (agreeing && !agreed()) return;
        say("word-said", "");
        b.disabled = true; b.classList.add("busy");
        try { await buy(view.amount, agreeing); }
        catch (err) {
          b.disabled = false; b.classList.remove("busy");
          // the terms are not accepted yet (the server says so): they are shown with the purchase, which then goes again with the acceptance
          if (await termsAsked(err)) { view.said["word-said"] = err.message; redraw(); if ($("word-accept")) ui.focus($("word-accept")); return; }
          await failed(err, "word-said");
        }
        return;
      }
      if (act === "start") {
        // Word added to the account they are signed in to, with the terms when they are still to accept: no purchase
        const agreeing = b.dataset.agree === "1";
        if (agreeing && !agreed()) return;
        say("word-said", "");
        b.disabled = true; b.classList.add("busy");
        try {
          await call("join", agreeing ? { accept_terms: true, terms_version: state.terms } : {}, true);
          ctx.flash("ok", R.name + " was added. Download the installer below, then sign in from Word.");
          await ctx.refresh();
        } catch (err) {
          b.disabled = false; b.classList.remove("busy");
          if (await termsAsked(err)) { view.said["word-said"] = err.message; redraw(); if ($("word-accept")) ui.focus($("word-accept")); return; }
          await failed(err, "word-said");
        }
        return;
      }
      if (act === "accept") {
        const boxed = !!$("word-accept");
        if (boxed && !agreed()) return;
        b.disabled = true;
        try { if (await accept(boxed)) { await ctx.refresh(); return; } }
        catch (err) { await failed(err); return; }
        redraw();
        return;
      }
      if (act === "allot" || act === "allot-cancel") {
        view.allot = act === "allot" ? id : "";
        say("word-share-said", "");
        if (act === "allot") { redraw(); if ($("word-allot")) $("word-allot").focus(); } else redraw("word-share-title");
        return;
      }
      if (act === "remove-person" || act === "remove-invite") {
        const person = act === "remove-person";
        const sure = person ? { title: "Remove " + name + "?", text: "They stop using your tokens at once. What they used stays in your usage.", yes: "Remove", no: "Keep", danger: true } :
          { title: "Cancel this invitation?", text: "The link sent to " + name + " stops working.", yes: "Cancel invitation", no: "Keep it", danger: true };
        if (!(await ui.ask(sure))) return;
        b.disabled = true;
        try {
          const j = await call("share/remove", person ? { member_id: id } : { invitation_id: id }, true);
          state.who.sharing = j.sharing || state.who.sharing;
          if (!person) view.link = "";
          view.said["word-share-said"] = person ? name + " no longer uses your tokens." : "The invitation to " + name + " was cancelled.";
          redraw("word-share-title");
        } catch (err) { b.disabled = false; await failed(err, "word-share-said"); }
        return;
      }
      if (act === "remove-machine") {
        if (!(await ui.ask({ title: "Remove " + name + "?", text: "The add-in on that computer is signed out. Another computer can then sign in.", yes: "Remove", no: "Keep", danger: true }))) return;
        b.disabled = true;
        try {
          const j = await call("machine/remove", { remove: id }, true);
          state.who.machines = j.machines || [];
          ctx.flash("ok", name + " was removed. Another computer can now sign in.");
          redraw("word-machines-title");
        } catch (err) { b.disabled = false; await failed(err); }
      }
    }
    // the holder allots a person so many tokens, or (the box left empty) takes the limit away
    async function allot(e) {
      e.preventDefault();
      const f = e.target, box = $("word-allot"), b = $("word-allot-save"), name = f.dataset.who, typed = allotTyped(box);
      ui.problem(box, "");
      if (!typed.ok) { ui.problem(box, ALLOT_BAD); box.focus(); return; }
      say("word-share-said", "");
      b.disabled = true;
      try {
        const j = await call("share/allot", { member_id: f.dataset.id, tokens: typed.n }, true);
        state.who.sharing = j.sharing || state.who.sharing;
        view.allot = "";
        view.said["word-share-said"] = typed.n === null ? name + " may now use the whole balance." : name + " may now use " + tokens(typed.n) + " in all. To give more, raise it.";
        redraw("word-share-title");
      } catch (err) { b.disabled = false; await failed(err, "word-share-said"); }
    }
    async function sent(e) {
      if (e.target.id === "word-allot-form") return allot(e);
      if (e.target.id !== "word-invite-form") return;
      e.preventDefault();
      const box = $("word-invite"), to = box.value.trim().toLowerCase(), b = $("word-invite-send"), lot = $("word-invite-allot"), typed = allotTyped(lot);
      ui.problem(box, ""); if (lot) ui.problem(lot, "");
      if (!EMAIL.test(to)) { ui.problem(box, to ? "Enter a valid email address." : "Enter the person's email."); box.focus(); return; }
      if (!typed.ok) { ui.problem(lot, ALLOT_BAD); lot.focus(); return; }
      say("word-share-said", "");
      b.disabled = true;
      try {
        const j = await call("share/invite", typed.empty ? { email: to } : { email: to, allot_tokens: typed.n }, true);
        state.who.sharing = j.sharing || state.who.sharing;
        view.link = j.mail === "sent" ? "" : j.link || "";
        view.said["word-share-said"] = j.mail === "sent" ? "Invitation sent to " + to + ". The link works for " + R.inviteDays + " days." :
          j.note || "The invitation was made. Give the person this link yourself.";
        redraw("word-share-title");
      } catch (err) { b.disabled = false; await failed(err, "word-share-said"); }
    }

    return { ready, want, problems, signsUp, register, pay, signedInOnJoin, returned, read, only, draw, hasWord };
  }

  // go(): the one place the page leaves for another address (the payment page, or the member's page).
  const api = { start, rules: R, amountOf, least, most, priceRows, ruleLines, trialLines, installSteps, format: { dollars, charge, whole, tokens, balanceLine, used }, go(url) { location.href = url; } };
  window.OJWord = api;
})();
