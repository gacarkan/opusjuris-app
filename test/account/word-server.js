"use strict";
// The back end with Opus Juris Word ON, stubbed: /api/addin/... answering as the server answers. Every answer here
// is written from the server's own code, key for key and in the order it refuses (the function is named beside
// each): word_addin_routes.py for the routes, word_addin.py for what they state. word-stub.test.js reads those two
// files when they are beside this project and fails when an answer here has a key the server does not give, or
// lacks one it does, so this file cannot drift from them unseen.
// The members' own routes answer as they do today, but for the three the server refuses a Word-only person.
const { mcpServer, overview, TERMS_VERSION } = require("./harness.js");

const M1 = "machine-aaaaaaaaaaaaaaaa", M2 = "machine-bbbbbbbbbbbbbbbb";
// word_call_prices, as wa.prices_shown() gives it: each kind in tokens and dollars
const PRICES = { validate: { tokens: 0.01, usd: 0.5 }, search_opinions: { tokens: 0.0025, usd: 0.125 }, search_statutes: { tokens: 0.0025, usd: 0.125 },
  read_opinion: { tokens: 0, usd: 0 }, read_section: { tokens: 0, usd: 0 }, citing: { tokens: 0, usd: 0 }, tree: { tokens: 0, usd: 0 }, quotations: { tokens: 0.01, usd: 0.5 },
  toa: { tokens: 0, usd: 0 }, shortform: { tokens: 0, usd: 0 }, format: { tokens: 0, usd: 0 } };
// word_addin.py's numbers
const TOKEN_USD = 50, FIRST_MIN_USD = 400, STEP_USD = 100, MAX_USD = 10000, MACHINES = 2, INVITE_DAYS = 14, LOW_USD = 25, CAP_USD = 200;
// The server's own words for each refusal (word_addin.py, word_addin_routes.py), as the pages must show them.
const WORDS = {
  PAY_OFF: "Buying tokens is not open yet.",
  AMOUNT_FIRST: "The first purchase is at least $400, in steps of $100.",
  AMOUNT_STEP: "Buy tokens in steps of $100.",
  AMOUNT_MAX: "One purchase is at most $10000.",
  ONLY_HOLDER_BUYS: "Only the holder of the balance you draw on buys tokens. Ask Holly Holder.",
  NOT_HOLDER: "Only the holder of a balance can do this.",
  INVITE_SELF: "That is your own email.",
  INVITE_BAD_EMAIL: "Enter a valid email address.",
  INVITE_ALREADY: "That person already draws on your balance.",
  INVITE_GONE: "This invitation is no longer open. Ask for a new one.",
  INVITE_OTHER: "This invitation is for another email address. Sign in with the address it was sent to.",
  PERSON_NONE: "That person does not draw on your balance.",
  ALLOT_BAD: "Enter the allotment in tokens: a number from 0 to 10,000. Leave it empty for no limit.",
  ALLOT_USED: "You have used the tokens Holly Holder allotted to you. Ask them for more.",
  MACHINE_NONE: "That computer is not on your list.",
  DOWNLOAD_NONE: "The installer is not ready yet.",
  NO_PRODUCT: "This account does not have the Word add-in. Sign up for it on the Opus Juris accounts site.",
  NO_WALLET: "You have no balance yet. Buy tokens on your Opus Juris account page to start.",
  BUY_TOKENS_SHARED: "The balance you draw on is used up. Ask Holly Holder to buy tokens.",
  JOIN_CLOSED: "Sign-up for the Word add-in is not open yet.",
  JOIN_TERMS: "Read and accept the Word add-in agreement to sign up.",
  TERMS_NEEDED: "Read and accept the Opus Juris Word Terms to go on.",
  TERMS_CLOSED: "Sign-up for the Word add-in is not open yet.",
  MCP_NOT_JOINED: "This account is for Opus Juris Word only. To start the MCP membership, sign up for it on the Join page first.",
  THROTTLED: "Too many attempts. Wait ten minutes and try again.",
  NOT_PAID: "That payment has not gone through.",
  NOT_YOURS: "That payment belongs to another account.",
  MAIL_OFF: "The invitation was made. Email is not being sent yet: give the person the link yourself.",
  MAIL_FAILED: "The invitation was made, but its email could not be sent. Give the person the link yourself.",
  SUSPENDED: "Your account is suspended while we review unusual use.",
  TRIAL_ENDED: "Your 7-day trial has ended. Buy tokens to go on. The first purchase is $400.",
};

const HOLLY = () => ({
  me: { email: "holly@zztest.test", name: "Holly Holder", id: "m1" }, member: "word-only", products: ["word"],
  wallet: { role: "holder", balance_usd: 312.4, balance_tokens: 6.248, low: false, out: false },
  machines: [{ machine: M1, name: "OFFICE-PC", platform: "Windows", first_used: "2026-12-30T15:00:00+00:00", last_used: "2026-12-31T15:00:00+00:00" },
    { machine: M2, name: "", platform: "Windows", first_used: "2026-12-31T16:00:00+00:00", last_used: "2026-12-31T17:00:00+00:00" }],
  people: [{ member_id: "m2", email: "gus@zztest.test", name: "Gus Guest", holder: false, since: "2026-12-30T16:00:00+00:00", calls: 3, used_usd: 1.5, used_tokens: 0.03, used_month_tokens: 0.02, last_used: "2026-12-31T12:00:00+00:00" }],
  invitations: [],
  mine: [{ machine: M1, kind: "validate", calls: 4, used_usd: 2, used_tokens: 0.04 }, { machine: M1, kind: "search_opinions", calls: 2, used_usd: 0.25, used_tokens: 0.005 },
    { machine: M2, kind: "validate", calls: 1, used_usd: 0.5, used_tokens: 0.01 }, { machine: M2, kind: "analyze", calls: 1, used_usd: 84.85, used_tokens: 1.697 }],
  // what each other person drew, computer by computer (wa.usage_computers), by member id
  computers: { m2: [{ machine: "machine-cccccccccccccccc", name: "GUS-LAPTOP", calls: 2, used_usd: 1, used_tokens: 0.02, last_used: "2026-12-31T12:00:00+00:00" },
    { machine: "machine-dddddddddddddddd", name: "", calls: 1, used_usd: 0.5, used_tokens: 0.01, last_used: "2026-12-30T18:00:00+00:00" }] },
  days: [],
  spent: 12.5, download: "https://downloads.zztest.test/OpusJurisWord-Setup-1.0.0.exe", purchases: 1,
});

/** A world with Word on. Give what differs from Holly's (a holder with Word alone, $312.40 left, two computers, one person sharing).
 *  member        "word-only" (no MCP membership: the account carries the add-in's agreement), or the MCP member's kind
 *  mcpSignedUp   whoami's mcp_signed_up, when it is to differ from what `member` says
 *  termsAccepted whoami's terms_accepted; left out, a person who signed up for Word or has it accepted its terms then
 *  cap, capPeriod  the spending limit in dollars (null: none) and what it is counted over ("day", "month", "all")
 *  free, trialDays the server's WORD_ADDIN_FREE_TOKENS and WORD_ADDIN_TRIAL_DAYS (0 and 0 unless given: no free token, no trial)
 *  trial         whoami's trial, where it is to differ from a person who was given no free token */
function world(over) {
  const w = Object.assign({ on: true, terms: TERMS_VERSION, buying: true, mail: "sent", refuse: {}, offline: {}, credited: [], bought: [], cap: CAP_USD, capPeriod: "day", free: 0, trialDays: 0,
    inviteToken: "oj_wi_abcdefghijklmnopqrstuvwxyz0123456789", invitedEmail: "gus@zztest.test" }, HOLLY(), JSON.parse(JSON.stringify(over || {})));   // a copy: one test's world is never another's
  return w;
}

const hasWord = (w) => w.products.includes("word");
const isHolder = (w) => !!(w.wallet && w.wallet.role === "holder");
// wa.mcp_signed_up: the account carries the MCP agreement's version, not the add-in's
const mcpSignedUp = (w) => (w.mcpSignedUp === undefined ? w.member !== "word-only" : !!w.mcpSignedUp);
// wa.terms_ok: accepted the add-in's agreement as now shown
const termsOk = (w) => (w.termsAccepted === undefined ? w.member === "word-only" || hasWord(w) : !!w.termsAccepted);
// wa.spending
const spending = (w) => ({ limit_usd: w.cap, limit_tokens: w.cap == null ? null : w.cap / TOKEN_USD, spent_usd: w.spent, spent_tokens: w.spent / TOKEN_USD, period: w.capPeriod });
// war._wallet_view: the balance, the role, and for someone drawing on another's balance its holder. For someone the
// holder allotted so many tokens (wa.shown_for): the balance is what they may still use, with the three allot_ figures.
function walletView(w) {
  if (!w.wallet) return null;
  const v = { balance_tokens: w.wallet.balance_tokens, balance_usd: w.wallet.balance_usd, low: !!w.wallet.low, out: !!w.wallet.out, role: w.wallet.role };
  if (w.wallet.role === "member") v.holder = w.wallet.holder || "";
  if (w.wallet.role === "member" && w.wallet.allot_tokens != null) Object.assign(v, { allot_tokens: w.wallet.allot_tokens, allot_used_tokens: w.wallet.allot_used_tokens || 0, allot_left_tokens: w.wallet.allot_left_tokens || 0 });
  return v;
}
// wa.trial: the person's own trial (started when their free tokens were given; bought: anything ever bought into their wallet)
function trialOf(w) {
  return Object.assign({ started: false, ends_at: null, days_left: null, ended: false, bought: isHolder(w) && w.purchases > 0, free_tokens: 0, free_left_tokens: 0 }, w.trial || {});
}
// wa.trial_days: nothing while no free tokens are given
const trialDays = (w) => (w.free > 0 ? w.trialDays : 0);
// wa.may_use; a holder whose trial has ended and who never bought may use nothing (wa.trial_refusal)
function mayUse(w) {
  if (!hasWord(w)) return [false, WORDS.NO_PRODUCT];
  if (!w.wallet) return [false, WORDS.NO_WALLET];
  if (w.wallet.role === "holder") { const t = trialOf(w); return trialDays(w) > 0 && t.ended && !t.bought ? [false, WORDS.TRIAL_ENDED] : [true, ""]; }
  if (w.wallet.out) return [false, WORDS.BUY_TOKENS_SHARED];
  return [true, ""];
}
// wa.enroll: while free tokens are given, registering gives the product and a wallet of their own with nothing in it
function enroll(w) {
  if (!(w.free > 0)) return;
  if (!hasWord(w)) w.products.push("word");
  if (!w.wallet) w.wallet = { role: "holder", balance_usd: 0, balance_tokens: 0, low: true, out: true };
}
// wa.sharing: the holder first, the people on the balance, then anyone removed since who used something
function sharing(w) {
  const mine = w.mine.reduce((a, x) => ({ calls: a.calls + x.calls, usd: a.usd + x.used_usd, tok: a.tok + x.used_tokens }), { calls: 0, usd: 0, tok: 0 });
  // a person on the balance carries allot_tokens (null: no limit of their own) and, when one is set, allot_left_tokens
  const lot = (p) => (p.allot_tokens == null ? { allot_tokens: null } : { allot_tokens: p.allot_tokens, allot_left_tokens: Math.max(0, Math.round((p.allot_tokens - p.used_tokens) * 1e4) / 1e4) });
  const row = (p) => (p.removed ? { member_id: p.member_id, email: p.email, name: "", holder: false, removed: true, calls: p.calls, used_usd: p.used_usd, used_tokens: p.used_tokens,
      used_month_tokens: p.used_month_tokens || 0, last_used: p.last_used } :
    Object.assign({ member_id: p.member_id, email: p.email, name: p.name || "", holder: false, since: p.since || null, calls: p.calls, used_usd: p.used_usd, used_tokens: p.used_tokens,
      used_month_tokens: p.used_month_tokens || 0, last_used: p.last_used }, lot(p)));
  const here = w.people.filter((p) => !p.removed), gone = w.people.filter((p) => p.removed && p.calls > 0);
  return { people: [{ member_id: w.me.id, email: w.me.email, name: w.me.name, holder: true, calls: mine.calls, used_usd: mine.usd, used_tokens: mine.tok, used_month_tokens: mine.tok, last_used: "2026-12-31T17:00:00+00:00" }]
    .concat(here.map(row), gone.map(row)),
    invitations: w.invitations.map((i) => ({ id: i.id, email: i.email, mail_sent: !!i.mail_sent, expires: i.expires, allot_tokens: i.allot_tokens == null ? null : i.allot_tokens })) };
}
// wa.allot_of: nothing typed is no limit (null); a number from 0 to 10,000; anything else is refused
function allotOf(v) {
  if (v == null || (typeof v === "string" && !v.trim())) return { ok: true, n: null };
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim().replace(/,/g, "")) ? Number(v.trim().replace(/,/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 10000 ? { ok: true, n } : { ok: false };
}
// war.whoami
function whoami(w) {
  const [ok, why] = mayUse(w), wallet = walletView(w);
  return { ok: true, email: w.me.email, name: w.me.name, products: (w.member === "active" || w.member === "past_due" ? ["mcp"] : []).concat(w.products),
    may_use: ok, why_not: why, wallet, low: !!(wallet && wallet.low), low_under_usd: LOW_USD, machines: w.machines, machine_limit: MACHINES, this_machine: false,
    sharing: isHolder(w) ? sharing(w) : null, prices: PRICES, spending: spending(w), favorites: { opinion_jurisdictions: [], statute_jurisdictions: [] },
    buying_open: w.buying, token_usd: TOKEN_USD, first_purchase_usd: FIRST_MIN_USD, purchase_step_usd: STEP_USD,
    mcp_signed_up: mcpSignedUp(w), first_purchase: !(isHolder(w) && w.purchases > 0), terms_version: w.terms, terms_accepted: termsOk(w),
    free_tokens: w.free, trial_days: trialDays(w), trial: trialOf(w) };
}
// wa.about, with the route's ok
function about(w) {
  return Object.assign({ ok: true, on: true, terms_version: w.terms, buying_open: w.buying, token_usd: TOKEN_USD, first_purchase_usd: FIRST_MIN_USD, purchase_step_usd: STEP_USD,
    max_purchase_usd: MAX_USD, machine_limit: MACHINES, invite_days: INVITE_DAYS, free_tokens: w.free, trial_days: trialDays(w),
    daily_limit_usd: w.cap != null && w.capPeriod === "day" ? w.cap : null,
    low_under_usd: LOW_USD, prices: PRICES }, w.about || {});
}
// war.usage: the person's own use by machine and kind and day by day; for the holder, the people, each with their computers
function usage(w) {
  let shared = null;
  if (isHolder(w)) {
    shared = sharing(w);
    const by = new Map();
    w.mine.forEach((x) => { const a = by.get(x.machine) || { calls: 0, usd: 0, tok: 0 }; a.calls += x.calls; a.usd += x.used_usd; a.tok += x.used_tokens; by.set(x.machine, a); });
    const own = [...by.entries()].map(([machine, a]) => ({ machine, name: (w.machines.find((m) => m.machine === machine) || {}).name || "", calls: a.calls, used_usd: a.usd, used_tokens: a.tok, last_used: "2026-12-31T17:00:00+00:00" }));
    shared.people.forEach((p) => { p.computers = p.holder ? own : (w.computers && w.computers[p.member_id]) || []; });
  }
  return { ok: true, mine: w.mine, days: w.days || [], spending: spending(w), sharing: shared };
}
// the body of a refusal: _refusal()
const no = (words, status) => ({ status: status || 400, json: { ok: false, error: words } });
// wa.terms_carried: accepted already, or this request carries the acceptance of the version shown; else what the route refuses with
function termsCarried(w, body) {
  if (termsOk(w)) return null;
  if (!w.terms) return no(WORDS.TERMS_CLOSED, 503);
  if (body.accept_terms === true && String(body.terms_version || "") === w.terms) return null;
  return { status: 400, json: { ok: false, error: WORDS.TERMS_NEEDED, terms_needed: true, terms_version: w.terms } };
}

function wordServer(w) {
  const member = mcpServer(w.member === "word-only" ? "pending" : w.member, "404");
  return (p, body, headers, who) => {
    if (w.offline[p]) return "offline";
    if (w.refuse[p]) return w.refuse[p].raw ? { status: w.refuse[p].status, json: undefined, text: "<html>Server error</html>" } : no(w.refuse[p].error, w.refuse[p].status);
    if (p.indexOf("/api/addin/") !== 0) {
      if (p === "/api/member/overview") {
        if (w.member === "word-only") return { json: overview("pending", { email: w.me.email, name: w.me.name, practice_areas: [] }) };
        return { json: overview(w.member, { email: w.me.email, name: w.me.name }) };
      }
      // app.py: the card that starts the MCP membership is refused a person who never signed up for it (war.mcp_joined)
      if (/^\/api\/member\/(card-session|card-added|default-card)$/.test(p) && !mcpSignedUp(w)) return no(WORDS.MCP_NOT_JOINED, 403);
      return member(p, body);
    }
    if (!w.on) return { status: 404, json: undefined, text: "<title>404 Not Found</title>" };
    const signedIn = /^Bearer tok-/.test(headers.Authorization || "");
    switch (p.slice("/api/addin/".length)) {
      case "about": return { json: about(w) };
      case "join":                                                   // war.join, in the order it refuses
        if (!w.terms) return no(WORDS.JOIN_CLOSED, 503);
        if (w.free > 0 && !("email" in body)) {                      // war._join_signed_in: the person signed in adds Word to their own account
          if (!signedIn) return no("Sign in again.", 401);
          const terms = termsCarried(w, body);
          if (terms) return terms;
          w.termsAccepted = true;
          enroll(w);
          return { json: { ok: true, existing: true, signed_in: true } };
        }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(body.email || ""))) return no("Enter a valid email address.");
        if (!String(body.name || "").trim()) return no("Enter your name.");
        if (body.accept_terms !== true || String(body.terms_version || "") !== w.terms) return no(WORDS.JOIN_TERMS);
        w.termsAccepted = true;
        if (!w.joinedBefore) enroll(w);                                // war.join: only a new person is enrolled here; an account that exists adds Word signed in
        return { json: { ok: true, existing: !!w.joinedBefore } };
    }
    if (!signedIn) return no("Sign in again.", 401);
    switch (p.slice("/api/addin/".length)) {
      case "whoami": return { json: whoami(w) };
      case "usage": return { json: usage(w) };
      case "machines": return { json: { ok: true, machines: w.machines, machine_limit: MACHINES } };
      case "download": return !hasWord(w) ? no(WORDS.NO_PRODUCT, 403) : w.download ? { json: { ok: true, url: w.download } } : no(WORDS.DOWNLOAD_NONE, 503);
      case "buy": {                                                  // war.buy, in the order it refuses
        if (!w.buying) return no(WORDS.PAY_OFF, 503);
        if (w.wallet && w.wallet.role === "member") return no(WORDS.ONLY_HOLDER_BUYS, 403);
        const first = !w.purchases, usd = body.usd;
        if (!Number.isInteger(usd) || usd <= 0 || usd % STEP_USD) return no(first ? WORDS.AMOUNT_FIRST : WORDS.AMOUNT_STEP);
        if (first && usd < FIRST_MIN_USD) return no(WORDS.AMOUNT_FIRST);
        if (usd > MAX_USD) return no(WORDS.AMOUNT_MAX);
        const terms = termsCarried(w, body);
        if (terms) return terms;
        w.termsAccepted = true;
        const id = "cs_test_" + (w.bought.length + 1);
        w.bought.push({ id, usd });
        return { json: { ok: true, url: w.payUrl || "https://checkout.stripe.test/c/pay/" + id, session_id: id } };
      }
      case "buy/done": {                                             // war.buy_done and credit_session
        if (!w.buying) return no(WORDS.PAY_OFF, 503);
        if (!/^cs_[A-Za-z0-9_]+$/.test(body.session_id || "")) return no("Bad session.");
        const sale = w.bought.find((b) => b.id === body.session_id) || (w.paidFor && w.paidFor[body.session_id]);
        if (!sale) return no(WORDS.NOT_PAID);
        if (sale.other) return no(WORDS.NOT_YOURS, 403);
        const fresh = !w.credited.includes(body.session_id);
        if (fresh) {
          w.credited.push(body.session_id);
          const before = w.wallet || { role: "holder", balance_usd: 0, balance_tokens: 0 };
          w.wallet = { role: "holder", balance_usd: before.balance_usd + sale.usd, balance_tokens: before.balance_tokens + sale.usd / TOKEN_USD, low: false, out: false };
          if (!hasWord(w)) w.products.push("word");
          w.purchases = (w.purchases || 0) + 1;
        }
        return { json: { ok: true, credited: fresh, wallet: walletView(w), download: w.download || null } };
      }
      case "machine/remove": {
        if (!w.machines.some((m) => m.machine === body.remove)) return no(WORDS.MACHINE_NONE, 404);
        w.machines = w.machines.filter((m) => m.machine !== body.remove);
        return { json: { ok: true, machines: w.machines, machine_limit: MACHINES } };
      }
      case "share/invite": {                                         // war.share_invite and wa.invite
        if (!isHolder(w)) return no(WORDS.NOT_HOLDER, 403);
        const lot = allotOf(body.allot_tokens);                        // wa.invite: the allotment is read first
        if (!lot.ok) return no(WORDS.ALLOT_BAD);
        const to = String(body.email || "").trim().toLowerCase();
        if (!/^[^@\s]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/.test(to)) return no(WORDS.INVITE_BAD_EMAIL);
        if (to === w.me.email) return no(WORDS.INVITE_SELF);
        if (w.people.some((x) => x.email === to && !x.removed)) return no(WORDS.INVITE_ALREADY, 409);
        w.invitations = w.invitations.filter((i) => i.email !== to).concat([{ id: "inv" + (w.invitations.length + 1), email: to, mail_sent: w.mail === "sent", expires: "2027-01-13T15:00:00+00:00", allot_tokens: lot.n }]);
        const out = { ok: true, mail: w.mail, sharing: sharing(w) };
        if (w.mail !== "sent") Object.assign(out, { link: "https://app.opusjuris.com/member/#invite=oj_wi_made", note: w.mail === "off" ? WORDS.MAIL_OFF : WORDS.MAIL_FAILED });
        return { json: out };
      }
      case "share/allot": {                                          // war.share_allot and wa.set_allot
        if (!isHolder(w)) return no(WORDS.NOT_HOLDER, 403);
        const lot = allotOf(body.tokens);
        if (!lot.ok) return no(WORDS.ALLOT_BAD);
        const x = w.people.find((q) => q.member_id === body.member_id && !q.removed);
        if (!x) return no(WORDS.PERSON_NONE, 404);
        x.allot_tokens = lot.n;
        return { json: { ok: true, sharing: sharing(w) } };
      }
      case "share/remove": {
        if (!isHolder(w)) return no(WORDS.NOT_HOLDER, 403);
        if (body.invitation_id) {
          if (!w.invitations.some((i) => i.id === body.invitation_id)) return no(WORDS.INVITE_GONE, 410);
          w.invitations = w.invitations.filter((i) => i.id !== body.invitation_id);
          return { json: { ok: true, sharing: sharing(w) } };
        }
        const x = w.people.find((q) => q.member_id === body.member_id && !q.removed);
        if (!x) return no(WORDS.PERSON_NONE, 404);
        x.removed = true;
        return { json: { ok: true, sharing: sharing(w) } };
      }
      case "share/list": return isHolder(w) ? { json: { ok: true, sharing: sharing(w) } } : no(WORDS.NOT_HOLDER, 403);
      case "share/accept": {                                         // war.share_accept: the link first, then the terms, then taken
        if (body.token !== w.inviteToken || w.inviteTaken) return no(WORDS.INVITE_GONE, 410);
        if (who.email !== w.invitedEmail) return no(WORDS.INVITE_OTHER, 403);
        const terms = termsCarried(w, body);
        if (terms) return terms;
        w.termsAccepted = true;
        w.inviteTaken = true;
        if (!hasWord(w)) w.products.push("word");
        w.wallet = { role: "member", holder: "Holly Holder", balance_usd: 400, balance_tokens: 8, low: false, out: false };
        return { json: { ok: true, holder: "Holly Holder", wallet: walletView(w) } };
      }
      default: return null;
    }
  };
}

module.exports = { world, wordServer, whoami, about, usage, sharing, termsCarried, trialOf, WORDS, M1, M2, PRICES };
