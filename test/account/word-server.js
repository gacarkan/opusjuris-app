"use strict";
// The back end with Opus Juris Word ON, stubbed: /api/addin/... answering in the shapes word_addin_routes.py
// answers in (whoami, usage, buy, buy/done, download, machine/remove, share/invite | remove | accept, join), plus
// the one question the pages ask first, /api/addin/about. The members' own routes answer as they do today.
const { mcpServer, overview, TERMS_VERSION } = require("./harness.js");

const M1 = "machine-aaaaaaaaaaaaaaaa", M2 = "machine-bbbbbbbbbbbbbbbb";
const PRICES = { validate: { tokens: 0.01, usd: 0.5 }, search_opinions: { tokens: 0.0025, usd: 0.125 }, search_statutes: { tokens: 0.0025, usd: 0.125 },
  read_opinion: { tokens: 0, usd: 0 }, read_section: { tokens: 0, usd: 0 }, tree: { tokens: 0, usd: 0 }, quotations: { tokens: 0, usd: 0 }, toa: { tokens: 0, usd: 0 },
  shortform: { tokens: 0, usd: 0 }, format: { tokens: 0, usd: 0 } };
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
  MACHINE_NONE: "That computer is not on your list.",
  DOWNLOAD_NONE: "The installer is not ready yet.",
  NO_PRODUCT: "This account does not have the Word add-in. Sign up for it on the Opus Juris accounts site.",
  NO_WALLET: "You have no balance yet. Buy tokens on your Opus Juris account page to start.",
  JOIN_CLOSED: "Sign-up for the Word add-in is not open yet.",
  JOIN_TERMS: "Read and accept the Word add-in agreement to sign up.",
  THROTTLED: "Too many attempts. Wait ten minutes and try again.",
  NOT_PAID: "That payment has not gone through.",
  NOT_YOURS: "That payment belongs to another account.",
  MAIL_OFF: "The invitation was made. Email is not being sent yet: give the person the link yourself.",
  MAIL_FAILED: "The invitation was made, but its email could not be sent. Give the person the link yourself.",
  SUSPENDED: "Your account is suspended while we review unusual use.",
};

const HOLLY = () => ({
  me: { email: "holly@zztest.test", name: "Holly Holder", id: "m1" }, member: "word-only", products: ["word"],
  wallet: { role: "holder", balance_usd: 312.4, balance_tokens: 6.248, low: false, out: false },
  machines: [{ machine: M1, name: "OFFICE-PC", platform: "Windows", first_used: "2026-12-30T15:00:00+00:00", last_used: "2026-12-31T15:00:00+00:00" },
    { machine: M2, name: "", platform: "Windows", first_used: "2026-12-31T16:00:00+00:00", last_used: "2026-12-31T17:00:00+00:00" }],
  people: [{ member_id: "m2", email: "gus@zztest.test", name: "Gus Guest", holder: false, since: "2026-12-30T16:00:00+00:00", calls: 3, used_usd: 1.5, used_tokens: 0.03, last_used: "2026-12-31T12:00:00+00:00" }],
  invitations: [],
  mine: [{ machine: M1, kind: "validate", calls: 4, used_usd: 2, used_tokens: 0.04 }, { machine: M1, kind: "search_opinions", calls: 2, used_usd: 0.25, used_tokens: 0.005 },
    { machine: M2, kind: "validate", calls: 1, used_usd: 0.5, used_tokens: 0.01 }, { machine: M2, kind: "analyze", calls: 1, used_usd: 84.85, used_tokens: 1.697 }],
  spent: 12.5, download: "https://downloads.zztest.test/OpusJurisWord-Setup.exe", purchases: 1,
});

/** A world with Word on. Give what differs from Holly's (a holder with Word alone, $312.40 left, two computers, one person sharing). */
function world(over) {
  const w = Object.assign({ on: true, terms: TERMS_VERSION, buying: true, mail: "sent", refuse: {}, offline: {}, credited: [], bought: [],
    inviteToken: "oj_wi_abcdefghijklmnopqrstuvwxyz0123456789", invitedEmail: "gus@zztest.test" }, HOLLY(), JSON.parse(JSON.stringify(over || {})));   // a copy: one test's world is never another's
  return w;
}

function whoami(w) {
  const holder = w.wallet && w.wallet.role === "holder";
  return { ok: true, email: w.me.email, name: w.me.name, products: (w.member === "active" || w.member === "past_due" ? ["mcp"] : []).concat(w.products),
    may_use: !!(w.products.includes("word") && w.wallet), why_not: !w.products.includes("word") ? WORDS.NO_PRODUCT : !w.wallet ? WORDS.NO_WALLET : "",
    wallet: w.wallet, low: !!(w.wallet && w.wallet.low), low_under_usd: 25, machines: w.machines, machine_limit: 2, this_machine: false,
    sharing: holder ? sharing(w) : null, prices: PRICES,
    spending: { limit_usd: 200, limit_tokens: 4, spent_usd: w.spent, spent_tokens: w.spent / 50, period: "day" }, favorites: {},
    buying_open: w.buying, token_usd: 50, first_purchase_usd: 400, purchase_step_usd: 100,
    ...(w.mcpSignedUp === undefined ? {} : { mcp_signed_up: w.mcpSignedUp }) };
}
function sharing(w) {
  const mine = w.mine.reduce((a, x) => ({ calls: a.calls + x.calls, usd: a.usd + x.used_usd, tok: a.tok + x.used_tokens }), { calls: 0, usd: 0, tok: 0 });
  return { people: [{ member_id: w.me.id, email: w.me.email, name: w.me.name, holder: true, calls: mine.calls, used_usd: mine.usd, used_tokens: mine.tok, last_used: "2026-12-31T17:00:00+00:00" }].concat(w.people),
    invitations: w.invitations };
}

function wordServer(w) {
  const member = mcpServer(w.member === "word-only" ? "pending" : w.member, "404");
  const no = (words, status) => ({ status: status || 400, json: { ok: false, error: words } });
  return (p, body, headers, who) => {
    if (w.offline[p]) return "offline";
    if (w.refuse[p]) return w.refuse[p].raw ? { status: w.refuse[p].status, json: undefined, text: "<html>Server error</html>" } : no(w.refuse[p].error, w.refuse[p].status);
    if (p.indexOf("/api/addin/") !== 0) {
      if (p === "/api/member/overview") {
        if (w.member === "word-only") return { json: overview("pending", { email: w.me.email, name: w.me.name, practice_areas: [] }) };
        return { json: overview(w.member, { email: w.me.email, name: w.me.name }) };
      }
      return member(p, body);
    }
    if (!w.on) return { status: 404, json: undefined, text: "<title>404 Not Found</title>" };
    const signedIn = /^Bearer tok-/.test(headers.Authorization || "");
    switch (p.slice("/api/addin/".length)) {
      case "about": return { json: { ok: true, on: true, terms_version: w.terms, buying_open: w.buying, token_usd: 50, first_purchase_usd: 400, purchase_step_usd: 100,
        max_purchase_usd: 10000, machine_limit: 2, invite_days: 14, daily_limit_usd: 200, low_under_usd: 25, prices: PRICES, ...(w.about || {}) } };
      case "join":
        if (!w.terms) return no(WORDS.JOIN_CLOSED, 503);
        if (body.accept_terms !== true || body.terms_version !== w.terms) return no(WORDS.JOIN_TERMS);
        if (!body.name) return no("Enter your name.");
        return { json: { ok: true, existing: false } };
    }
    if (!signedIn) return no("Sign in again.", 401);
    switch (p.slice("/api/addin/".length)) {
      case "whoami": return { json: whoami(w) };
      case "usage": return { json: { ok: true, mine: w.mine, spending: whoami(w).spending, sharing: w.wallet && w.wallet.role === "holder" ? sharing(w) : null, ...(w.days ? { days: w.days } : {}) } };
      case "download": return !w.products.includes("word") ? no(WORDS.NO_PRODUCT, 403) : w.download ? { json: { ok: true, url: w.download } } : no(WORDS.DOWNLOAD_NONE, 503);
      case "buy": {
        if (!w.buying) return no(WORDS.PAY_OFF, 503);
        if (w.wallet && w.wallet.role === "member") return no(WORDS.ONLY_HOLDER_BUYS, 403);
        const first = !w.purchases, usd = body.usd;
        if (!Number.isInteger(usd) || usd <= 0 || usd % 100) return no(first ? WORDS.AMOUNT_FIRST : WORDS.AMOUNT_STEP);
        if (first && usd < 400) return no(WORDS.AMOUNT_FIRST);
        if (usd > 10000) return no(WORDS.AMOUNT_MAX);
        const id = "cs_test_" + (w.bought.length + 1);
        w.bought.push({ id, usd });
        return { json: { ok: true, url: w.payUrl || "https://checkout.stripe.test/c/pay/" + id, session_id: id } };
      }
      case "buy/done": {
        if (!/^cs_[A-Za-z0-9_]+$/.test(body.session_id || "")) return no("Bad session.");
        const sale = w.bought.find((b) => b.id === body.session_id) || (w.paidFor && w.paidFor[body.session_id]);
        if (!sale) return no(WORDS.NOT_PAID);
        const fresh = !w.credited.includes(body.session_id);
        if (fresh) {
          w.credited.push(body.session_id);
          const before = w.wallet || { role: "holder", balance_usd: 0, balance_tokens: 0 };
          w.wallet = { role: "holder", balance_usd: before.balance_usd + sale.usd, balance_tokens: before.balance_tokens + sale.usd / 50, low: false, out: false };
          if (!w.products.includes("word")) w.products.push("word");
          w.purchases = (w.purchases || 0) + 1;
        }
        return { json: { ok: true, credited: fresh, wallet: w.wallet, download: w.download || null } };
      }
      case "machine/remove": {
        if (!w.machines.some((m) => m.machine === body.remove)) return no(WORDS.MACHINE_NONE, 404);
        w.machines = w.machines.filter((m) => m.machine !== body.remove);
        return { json: { ok: true, machines: w.machines, machine_limit: 2 } };
      }
      case "share/invite": {
        const to = String(body.email || "").toLowerCase();
        if (!/^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(to)) return no(WORDS.INVITE_BAD_EMAIL);
        if (to === w.me.email) return no(WORDS.INVITE_SELF);
        if (w.people.some((x) => x.email === to && !x.removed)) return no(WORDS.INVITE_ALREADY, 409);
        w.invitations = w.invitations.filter((i) => i.email !== to).concat([{ id: "inv" + (w.invitations.length + 1), email: to, mail_sent: w.mail === "sent", expires: "2027-01-13T15:00:00+00:00" }]);
        const out = { ok: true, mail: w.mail, sharing: sharing(w) };
        if (w.mail !== "sent") Object.assign(out, { link: "https://app.opusjuris.com/member/#invite=oj_wi_made", note: w.mail === "off" ? WORDS.MAIL_OFF : WORDS.MAIL_FAILED });
        return { json: out };
      }
      case "share/remove": {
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
      case "share/list": return { json: { ok: true, sharing: sharing(w) } };
      case "share/accept": {
        if (body.token !== w.inviteToken || w.inviteTaken) return no(WORDS.INVITE_GONE, 410);
        if (who.email !== w.invitedEmail) return no(WORDS.INVITE_OTHER, 403);
        w.inviteTaken = true;
        if (!w.products.includes("word")) w.products.push("word");
        w.wallet = { role: "member", holder: "Holly Holder", balance_usd: 400, balance_tokens: 8, low: false, out: false };
        return { json: { ok: true, holder: "Holly Holder", wallet: w.wallet } };
      }
      default: return null;
    }
  };
}

module.exports = { world, wordServer, WORDS, M1, M2, PRICES };
